import { AppDatabaseData, mergeSettingsWithDefaults } from './db';
import {
  AppSettings,
  Budget,
  Category,
  Debt,
  MoneyCircle,
  OrgWorkspaceData,
  SavingsGoal,
  Template,
  Transaction,
  UserAccount,
  Wallet,
} from '../types';
import {
  isFirestoreMissingIndexError,
  mergeTransactionsById,
  sortTransactionsDescending,
} from './orgTransactionQuery';
import {
  mergeSettingsPreservingTheme,
  readStoredThemePreference,
  tagTransactionsWithWorkspace,
  tagWalletsWithWorkspace,
} from './workspaceSync';
import {
  filterDeletedOrgWorkspaces,
  loadDeletedOrgIds,
  resolveSafeActiveWorkspace,
} from './workspaceCleanup';
import { sortWalletsByOrder } from './walletOrder';

const PENDING_WALLET_MUTATIONS_KEY = 'raseedi_pending_wallet_mutations_v1';
const LOCAL_RESTORE_MARKER_KEY = 'raseedi_local_restore_marker_v1';

export interface PendingWalletMutations {
  mutatedIds: string[];
  deletedIds: string[];
}

export function loadPendingWalletMutations(): PendingWalletMutations {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { mutatedIds: [], deletedIds: [] };
  }
  try {
    const raw = localStorage.getItem(PENDING_WALLET_MUTATIONS_KEY);
    if (!raw) return { mutatedIds: [], deletedIds: [] };
    const parsed = JSON.parse(raw) as Partial<PendingWalletMutations>;
    return {
      mutatedIds: Array.isArray(parsed?.mutatedIds)
        ? parsed.mutatedIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
      deletedIds: Array.isArray(parsed?.deletedIds)
        ? parsed.deletedIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
    };
  } catch {
    return { mutatedIds: [], deletedIds: [] };
  }
}

export function savePendingWalletMutations(next: PendingWalletMutations): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    if (next.mutatedIds.length === 0 && next.deletedIds.length === 0) {
      localStorage.removeItem(PENDING_WALLET_MUTATIONS_KEY);
      return;
    }
    localStorage.setItem(
      PENDING_WALLET_MUTATIONS_KEY,
      JSON.stringify({
        mutatedIds: Array.from(new Set(next.mutatedIds)),
        deletedIds: Array.from(new Set(next.deletedIds)),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function markWalletLocallyMutated(walletId: string): void {
  if (!walletId) return;
  const current = loadPendingWalletMutations();
  savePendingWalletMutations({
    mutatedIds: Array.from(new Set([...current.mutatedIds, walletId])),
    deletedIds: current.deletedIds.filter((id) => id !== walletId),
  });
}

export function markWalletLocallyDeleted(walletId: string): void {
  if (!walletId) return;
  const current = loadPendingWalletMutations();
  savePendingWalletMutations({
    mutatedIds: current.mutatedIds.filter((id) => id !== walletId),
    deletedIds: Array.from(new Set([...current.deletedIds, walletId])),
  });
}

export function clearPendingWalletMutations(snapshot?: PendingWalletMutations): void {
  if (!snapshot) {
    savePendingWalletMutations({ mutatedIds: [], deletedIds: [] });
    return;
  }
  const current = loadPendingWalletMutations();
  const syncedMutated = new Set(snapshot.mutatedIds);
  const syncedDeleted = new Set(snapshot.deletedIds);
  savePendingWalletMutations({
    mutatedIds: current.mutatedIds.filter((id) => !syncedMutated.has(id)),
    deletedIds: current.deletedIds.filter((id) => !syncedDeleted.has(id)),
  });
}

export function clearAllPendingWalletMutations(): void {
  savePendingWalletMutations({ mutatedIds: [], deletedIds: [] });
}

export interface LocalRestoreMarkerRecord {
  uid?: string | null;
  restoredAtMs: number;
}

export function loadLocalRestoreMarkerSync(uid?: string | null): number {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return 0;
  }
  try {
    const raw = localStorage.getItem(LOCAL_RESTORE_MARKER_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<LocalRestoreMarkerRecord> | null;
    const restoredAtMs = Number(parsed?.restoredAtMs || 0);
    if (!Number.isFinite(restoredAtMs) || restoredAtMs <= 0) return 0;
    const markerUid = typeof parsed?.uid === 'string' && parsed.uid ? parsed.uid : null;
    const targetUid = typeof uid === 'string' && uid ? uid : null;
    if (markerUid && targetUid && markerUid !== targetUid) {
      return 0;
    }
    return restoredAtMs;
  } catch {
    return 0;
  }
}

export function saveLocalRestoreMarkerSync(restoredAtMs: number, uid?: string | null): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const safeTs = Number(restoredAtMs);
    if (!Number.isFinite(safeTs) || safeTs <= 0) {
      localStorage.removeItem(LOCAL_RESTORE_MARKER_KEY);
      return;
    }
    localStorage.setItem(
      LOCAL_RESTORE_MARKER_KEY,
      JSON.stringify({
        uid: typeof uid === 'string' && uid ? uid : null,
        restoredAtMs: Math.floor(safeTs),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalRestoreMarkerSync(
  syncedCloudUpdatedAtMs?: number,
  uid?: string | null
): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    if (syncedCloudUpdatedAtMs === undefined) {
      localStorage.removeItem(LOCAL_RESTORE_MARKER_KEY);
      return;
    }
    const current = loadLocalRestoreMarkerSync(uid);
    if (current > 0 && syncedCloudUpdatedAtMs >= current) {
      localStorage.removeItem(LOCAL_RESTORE_MARKER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isLocalRestoreNewerThanCloud(params: {
  localRestoreAtMs?: number | null;
  cloudUpdatedAtMs?: number | null;
}): boolean {
  const localTs = Number(params.localRestoreAtMs || 0);
  if (!Number.isFinite(localTs) || localTs <= 0) return false;
  const cloudTs = Number(params.cloudUpdatedAtMs || 0);
  return localTs > (Number.isFinite(cloudTs) && cloudTs > 0 ? cloudTs : 0);
}

export interface BuildRestoredPersonalBackupInput {
  parsed: {
    transactions?: Transaction[];
    wallets?: Wallet[];
    categories?: Category[];
    budgets?: Budget[];
    debts?: Debt[];
    goals?: SavingsGoal[];
    templates?: Template[];
    moneyCircles?: MoneyCircle[];
    settings?: Partial<AppSettings>;
  };
  fallbackCategories: Category[];
  fallbackSettings: AppSettings;
  currentUser: UserAccount | null;
  restoredAtMs?: number;
}

/**
 * Builds an authoritative personal database snapshot from a validated JSON backup,
 * stamping wallets and settings with the restore timestamp so subsequent syncs and
 * startup merges preserve exact restored balances and records.
 */
export function buildRestoredPersonalDatabaseState(
  input: BuildRestoredPersonalBackupInput
): AppDatabaseData {
  const restoredAtMs =
    typeof input.restoredAtMs === 'number' &&
    Number.isFinite(input.restoredAtMs) &&
    input.restoredAtMs > 0
      ? Math.floor(input.restoredAtMs)
      : Date.now();

  const rawTxs = Array.isArray(input.parsed.transactions) ? input.parsed.transactions : [];
  const taggedTransactions = sortTransactionsDescending(
    tagTransactionsWithWorkspace(rawTxs, 'personal')
  );

  const rawWallets = Array.isArray(input.parsed.wallets) ? input.parsed.wallets : [];
  const restoredWallets = sortWalletsByOrder(
    tagWalletsWithWorkspace(rawWallets, 'personal').map((w) => ({
      ...w,
      updatedAt: Math.max(Number(w.updatedAt || 0), restoredAtMs),
    }))
  );

  const baseSettings = mergeSettingsWithDefaults(input.parsed.settings || input.fallbackSettings);
  const restoredSettings: AppSettings = {
    ...baseSettings,
    lastLocalRestoreAtMs: restoredAtMs,
    lastKnownCloudUpdatedAtMs: undefined,
  };

  return {
    transactions: taggedTransactions,
    wallets: restoredWallets,
    categories: Array.isArray(input.parsed.categories)
      ? input.parsed.categories
      : input.fallbackCategories,
    budgets: Array.isArray(input.parsed.budgets) ? input.parsed.budgets : [],
    debts: Array.isArray(input.parsed.debts) ? input.parsed.debts : [],
    goals: Array.isArray(input.parsed.goals) ? input.parsed.goals : [],
    templates: Array.isArray(input.parsed.templates) ? input.parsed.templates : [],
    moneyCircles: Array.isArray(input.parsed.moneyCircles) ? input.parsed.moneyCircles : [],
    settings: restoredSettings,
    user: input.currentUser || null,
    hasCompletedOnboarding: true,
  };
}

/**
 * Selects the explicit override snapshot (e.g. a freshly restored JSON payload) when provided
 * instead of falling back to an older React ref snapshot; normal syncs without an override
 * continue reading `refSnapshot` unchanged.
 */
export function resolvePersonalSyncSnapshot<T extends AppDatabaseData>(
  refSnapshot: T,
  explicitSnapshot?: T | null
): T {
  return explicitSnapshot ?? refSnapshot;
}

export interface ReconcileWalletsStateInput {
  cloudWallets: Wallet[];
  localWallets: Wallet[];
  pendingMutatedIds?: Iterable<string>;
  pendingDeletedIds?: Iterable<string>;
  cloudUpdatedAtMs?: number;
  preferCloud?: boolean;
}

/**
 * Reconciles cloud and local wallets without ever dropping unsynced local additions/edits
 * or resurrecting locally deleted wallets before they sync to cloud.
 */
export function reconcileWalletsState(params: ReconcileWalletsStateInput): Wallet[] {
  const {
    cloudWallets,
    localWallets,
    pendingMutatedIds,
    pendingDeletedIds,
    cloudUpdatedAtMs = 0,
    preferCloud = true,
  } = params;

  const mutatedSet = new Set(pendingMutatedIds || []);
  const deletedSet = new Set(pendingDeletedIds || []);

  const filteredLocal = (localWallets || []).filter((w) => w && w.id && !deletedSet.has(w.id));
  const filteredCloud = (cloudWallets || []).filter((w) => w && w.id && !deletedSet.has(w.id));

  const localById = new Map(filteredLocal.map((w) => [w.id, w]));
  const cloudById = new Map(filteredCloud.map((w) => [w.id, w]));

  const isLocalStrictlyNewerOrPending = (localW: Wallet, cloudW?: Wallet): boolean => {
    if (mutatedSet.has(localW.id)) return true;
    const localTs = Number(localW.updatedAt || 0);
    if (cloudW) {
      const cloudTs = Number(cloudW.updatedAt || 0);
      if (localTs > cloudTs) return true;
      return !preferCloud && localTs === cloudTs;
    }
    if (cloudUpdatedAtMs > 0 && localTs > cloudUpdatedAtMs) return true;
    return !preferCloud;
  };

  // Start with merged union (respecting deletedSet and per-wallet freshness)
  const mergedById = new Map<string, Wallet>();

  for (const w of filteredCloud) {
    const localW = localById.get(w.id);
    if (localW && isLocalStrictlyNewerOrPending(localW, w)) {
      mergedById.set(w.id, localW);
    } else {
      mergedById.set(w.id, w);
    }
  }

  for (const localW of filteredLocal) {
    if (mergedById.has(localW.id)) continue;
    // Always preserve pending local additions, wallets newer than the cloud backup,
    // or all local-only wallets when merging (unless explicitly cloud-authoritative without pending flags)
    const isPendingOrNewer =
      mutatedSet.has(localW.id) ||
      (cloudUpdatedAtMs > 0 && Number(localW.updatedAt || 0) > cloudUpdatedAtMs);
    if (!preferCloud || isPendingOrNewer || filteredCloud.length === 0) {
      mergedById.set(localW.id, localW);
    } else if (!cloudById.has(localW.id) && mutatedSet.size === 0 && deletedSet.size === 0) {
      // Even when preferCloud is true and no explicit pending mutation tracking existed,
      // preserve local wallets with an explicit updatedAt >= 0 unless cloud has them deleted.
      // Wait: if another device synced a deletion cleanly (`deletedSet` empty), should cloud win?
      // Only preserve local-only wallets if they were updated locally or cloud has none.
      if (Number(localW.updatedAt || 0) > 0 && cloudUpdatedAtMs === 0) {
        mergedById.set(localW.id, localW);
      }
    }
  }

  return Array.from(mergedById.values());
}

export interface CloudStartupCheckInput {
  localTransactionsCount: number;
  localWalletsCount?: number;
  hasCloudBackup: boolean;
  cloudUpdatedAtMs: number;
  localLastKnownCloudUpdatedAtMs?: number;
  localRestoreAtMs?: number;
}

/**
 * Cloud-First startup decision:
 * Restores/merges from Cloud Firestore whenever a cloud backup exists AND either:
 * - local transactions are empty (e.g. fresh cache / cleared localStorage), OR
 * - cloud snapshot is strictly newer than the last known synced timestamp on this device.
 * Exception: when a local JSON backup restore is strictly newer than the cloud snapshot
 * (`localRestoreAtMs > cloudUpdatedAtMs`) and local data exists, never let stale cloud overwrite it.
 */
export function shouldRestoreCloudOnStartup(input: CloudStartupCheckInput): boolean {
  if (!input.hasCloudBackup) return false;
  const hasRestoredLocalState =
    input.localTransactionsCount > 0 || Number(input.localWalletsCount || 0) > 0;
  if (
    hasRestoredLocalState &&
    isLocalRestoreNewerThanCloud({
      localRestoreAtMs: input.localRestoreAtMs,
      cloudUpdatedAtMs: input.cloudUpdatedAtMs,
    })
  ) {
    return false;
  }
  if (input.localTransactionsCount === 0) return true;
  const localSyncedAt = Number(input.localLastKnownCloudUpdatedAtMs || 0);
  return input.cloudUpdatedAtMs > localSyncedAt;
}

function mergeArrayById<T extends { id: string; updatedAt?: number }>(
  primary: T[],
  secondary: T[]
): T[] {
  const byId = new Map<string, T>();
  for (const item of secondary) {
    if (item && item.id) byId.set(item.id, item);
  }
  for (const item of primary) {
    if (!item || !item.id) continue;
    const prev = byId.get(item.id);
    if (!prev || Number(item.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

export interface MergeCloudAndLocalInput {
  localData: Omit<AppDatabaseData, 'user'> & {
    orgWorkspaces?: Record<string, OrgWorkspaceData>;
    activeWorkspace?: string;
  };
  cloudData: Partial<Omit<AppDatabaseData, 'user'>> & {
    orgWorkspaces?: Record<string, OrgWorkspaceData>;
    activeWorkspace?: string;
  };
  preferCloud?: boolean;
  deletedOrgIds?: Iterable<string>;
  pendingMutatedWalletIds?: Iterable<string>;
  pendingDeletedWalletIds?: Iterable<string>;
  cloudUpdatedAtMs?: number;
  localRestoreAtMs?: number;
}

export function mergeCloudAndLocalState(params: MergeCloudAndLocalInput): Omit<AppDatabaseData, 'user'> & {
  orgWorkspaces?: Record<string, OrgWorkspaceData>;
  activeWorkspace?: string;
} {
  const {
    localData,
    cloudData,
    preferCloud = true,
    deletedOrgIds,
    pendingMutatedWalletIds,
    pendingDeletedWalletIds,
    cloudUpdatedAtMs = 0,
    localRestoreAtMs,
  } = params;
  const effectiveDeletedIds =
    deletedOrgIds !== undefined ? Array.from(deletedOrgIds) : loadDeletedOrgIds();

  const effectiveLocalRestoreAtMs = Math.max(
    Number(localRestoreAtMs || 0),
    Number(localData.settings?.lastLocalRestoreAtMs || 0)
  );
  const cloudTxs = Array.isArray(cloudData.transactions) ? cloudData.transactions : [];
  const localTxs = Array.isArray(localData.transactions) ? localData.transactions : [];
  const cloudWallets = Array.isArray(cloudData.wallets) ? cloudData.wallets : [];
  const localWallets = Array.isArray(localData.wallets) ? localData.wallets : [];
  const localCategories = Array.isArray(localData.categories) ? localData.categories : [];

  const mergedOrgWorkspaces = filterDeletedOrgWorkspaces(
    {
      ...(localData.orgWorkspaces || {}),
      ...(cloudData.orgWorkspaces || {}),
    },
    effectiveDeletedIds
  );

  // If a JSON restore happened locally more recently than the cloud backup timestamp,
  // startup merge MUST honor the just-restored snapshot (especially wallet balances)
  // rather than reverting to stale cloud data.
  if (
    isLocalRestoreNewerThanCloud({
      localRestoreAtMs: effectiveLocalRestoreAtMs,
      cloudUpdatedAtMs,
    }) &&
    (localTxs.length > 0 || localWallets.length > 0)
  ) {
    const localSettingsWithTheme = mergeSettingsPreservingTheme(
      localData.settings,
      null,
      false,
      readStoredThemePreference()
    ).settings;
    return {
      transactions: sortTransactionsDescending(localTxs),
      wallets: localWallets,
      categories: localCategories,
      budgets: localData.budgets || [],
      debts: localData.debts || [],
      goals: localData.goals || [],
      templates: localData.templates || [],
      moneyCircles: localData.moneyCircles || [],
      orgWorkspaces: mergedOrgWorkspaces,
      activeWorkspace: resolveSafeActiveWorkspace(
        localData.activeWorkspace || cloudData.activeWorkspace,
        effectiveDeletedIds
      ),
      settings: {
        ...localSettingsWithTheme,
        lastLocalRestoreAtMs: effectiveLocalRestoreAtMs,
      },
      hasCompletedOnboarding: Boolean(localData.hasCompletedOnboarding ?? true),
    };
  }

  const storedPendingWallets = loadPendingWalletMutations();
  const effectiveMutatedWalletIds =
    pendingMutatedWalletIds !== undefined
      ? Array.from(pendingMutatedWalletIds)
      : storedPendingWallets.mutatedIds;
  const effectiveDeletedWalletIds =
    pendingDeletedWalletIds !== undefined
      ? Array.from(pendingDeletedWalletIds)
      : storedPendingWallets.deletedIds;

  const mergedTransactions: Transaction[] = preferCloud
    ? mergeTransactionsById(cloudTxs, localTxs)
    : mergeTransactionsById(localTxs, cloudTxs);

  const mergedWallets =
    effectiveMutatedWalletIds.length > 0 || effectiveDeletedWalletIds.length > 0 || !preferCloud
      ? reconcileWalletsState({
          cloudWallets,
          localWallets,
          pendingMutatedIds: effectiveMutatedWalletIds,
          pendingDeletedIds: effectiveDeletedWalletIds,
          cloudUpdatedAtMs,
          preferCloud,
        })
      : mergeArrayById(cloudWallets, localWallets);

  const cloudCategories = Array.isArray(cloudData.categories) ? cloudData.categories : [];
  const mergedCategories = preferCloud
    ? mergeArrayById(cloudCategories, localCategories)
    : mergeArrayById(localCategories, cloudCategories);

  return {
    transactions: sortTransactionsDescending(mergedTransactions),
    wallets: mergedWallets,
    categories: mergedCategories,
    budgets: preferCloud
      ? mergeArrayById(cloudData.budgets || [], localData.budgets || [])
      : mergeArrayById(localData.budgets || [], cloudData.budgets || []),
    debts: preferCloud
      ? mergeArrayById(cloudData.debts || [], localData.debts || [])
      : mergeArrayById(localData.debts || [], cloudData.debts || []),
    goals: preferCloud
      ? mergeArrayById(cloudData.goals || [], localData.goals || [])
      : mergeArrayById(localData.goals || [], cloudData.goals || []),
    templates: preferCloud
      ? mergeArrayById(cloudData.templates || [], localData.templates || [])
      : mergeArrayById(localData.templates || [], cloudData.templates || []),
    moneyCircles: preferCloud
      ? mergeArrayById(cloudData.moneyCircles || [], localData.moneyCircles || [])
      : mergeArrayById(localData.moneyCircles || [], cloudData.moneyCircles || []),
    orgWorkspaces: mergedOrgWorkspaces,
    activeWorkspace: resolveSafeActiveWorkspace(
      cloudData.activeWorkspace || localData.activeWorkspace,
      effectiveDeletedIds
    ),
    settings: mergeSettingsPreservingTheme(
      localData.settings,
      cloudData.settings,
      preferCloud,
      readStoredThemePreference()
    ).settings,
    hasCompletedOnboarding: Boolean(
      cloudData.hasCompletedOnboarding ?? localData.hasCompletedOnboarding ?? true
    ),
  };
}

export function formatFirestoreErrorForDisplay(err: unknown, isRTL: boolean): string {
  if (!err) {
    return isRTL ? 'حدث خطأ غير معروف أثناء الاتصال بقاعدة البيانات.' : 'Unknown database error.';
  }
  const obj =
    typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null;
  const code = obj?.code ? String(obj.code) : '';
  const rawMessage = err instanceof Error ? err.message : String(obj?.message || err);

  if (rawMessage.includes('BALANCE_RECALC_FAILED')) {
    return isRTL
      ? 'تم حفظ بعض المعاملات لكن تعذّر تحديث أو إعادة احتساب أرصدة المحافظ تلقائياً (BALANCE_RECALC_FAILED). يُرجى فتح «مركز المؤسسة ← التقارير ← إعادة احتساب الأرصدة» لضمان دقة أرصدة المحافظ.'
      : 'Some transactions were saved, but automatic wallet balance update/recalculation failed (BALANCE_RECALC_FAILED). Please open Organization Hub → Reports → Recalculate Balances to restore accurate balances.';
  }
  if (rawMessage.includes('ONLY_OWNER_CAN_MANAGE_ADMIN')) {
    return isRTL
      ? 'لا يمكن للمدير تعديل أو إزالة مدير آخر. هذه الصلاحية محصورة بمالك المؤسسة فقط.'
      : 'Admins cannot modify or remove another admin. Only the organization owner can manage admin members.';
  }
  if (rawMessage.includes('OWNER_CANNOT_LEAVE_ORG')) {
    return isRTL
      ? 'لا يمكن لمالك المؤسسة المغادرة مباشرة. يرجى نقل الملكية لعضو آخر أو حذف المؤسسة.'
      : 'The organization owner cannot leave directly. Please transfer ownership first or delete the organization.';
  }
  if (rawMessage.includes('BACKUP_TOO_LARGE')) {
    return isRTL
      ? 'حجم النسخة السحابية يتجاوز الحد الأقصى المسموح به (حتى 40,000 معاملة / 99 حزمة). لم يتم حفظ النسخة لمنع فقدان أي معاملات — يُنصح بتصدير نسخة JSON محلية أو أرشفة المعاملات القديمة.'
      : 'Cloud backup exceeds the maximum allowed size (up to 40,000 transactions / 99 chunks). The backup was cancelled to prevent silent data loss — please export a local JSON backup or archive older transactions.';
  }
  if (rawMessage.includes('BACKUP_META_TOO_LARGE')) {
    return isRTL
      ? 'حجم بيانات النسخة الاحتياطية يتجاوز الحد الأقصى المسموح به في السحابة. يُنصح بتصدير نسخة JSON محلية.'
      : 'Cloud backup metadata exceeds the maximum allowed document size. Please export a local JSON backup.';
  }
  if (isFirestoreMissingIndexError(err)) {
    return isRTL
      ? 'تعذر إكمال المزامنة السحابية حالياً. حاول مرة أخرى بعد لحظة.'
      : 'Cloud sync could not finish right now. Please try again in a moment.';
  }
  const normalizedRaw = rawMessage.toLowerCase();
  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    normalizedRaw.includes('missing or insufficient permissions') ||
    normalizedRaw.includes('permission-denied') ||
    normalizedRaw.includes('insufficient permissions')
  ) {
    console.warn('[firestore] permission-denied:', rawMessage, err);
    return isRTL
      ? 'ليس لديك صلاحية تنفيذ هذه العملية حالياً. تأكد من تسجيل الدخول بحساب Google المفعّل وتحديث الصفحة ثم حاول مرة أخرى.'
      : 'Permission denied for this action. Please ensure you are signed in with a verified Google account, refresh the page, and try again.';
  }
  if (code === 'unavailable' || normalizedRaw.includes('offline')) {
    return isRTL
      ? 'السحابة غير متاحة حالياً أو الجهاز غير متصل بالإنترنت. تحقق من الشبكة وحاول مرة أخرى.'
      : 'Cloud is unavailable or the device is offline. Check your connection and try again.';
  }
  // Never surface raw Firestore/JSON payloads (paths, uids, authInfo) to users.
  console.warn('[firestore] unclassified error:', rawMessage, err);
  return isRTL
    ? 'حدث تعذر مؤقت أثناء الاتصال بالسحابة. بياناتك المحلية محفوظة، حاول مرة أخرى بعد لحظة.'
    : 'A temporary cloud connection issue occurred. Your local data is safe; please try again in a moment.';
}
