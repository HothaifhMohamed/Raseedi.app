import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildRestoredPersonalDatabaseState,
  clearLocalRestoreMarkerSync,
  formatFirestoreErrorForDisplay,
  isLocalRestoreNewerThanCloud,
  loadLocalRestoreMarkerSync,
  mergeCloudAndLocalState,
  reconcileWalletsState,
  resolvePersonalSyncSnapshot,
  saveLocalRestoreMarkerSync,
  shouldRestoreCloudOnStartup,
} from './safeRecovery';
import { applyWalletUpdates } from './calculations';
import { AppDatabaseData, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './db';
import { Transaction } from '../types';

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-1',
  type: 'expense',
  amount: 100,
  currency: 'EGP',
  date: '2026-11-17',
  time: '12:00',
  categoryId: 'cat-restaurants',
  walletId: 'w-1',
  priority: 'normal',
  doesNotAffectBalance: false,
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

test('shouldRestoreCloudOnStartup triggers when localStorage transactions are empty or cloud is newer', () => {
  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 0,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 5000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    true
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 3,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 9000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    true
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 3,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 5000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    false
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 0,
      hasCloudBackup: false,
      cloudUpdatedAtMs: 0,
    }),
    false
  );
});

test('mergeCloudAndLocalState recovers all cloud transactions, merges local ones without loss, and sorts descending', () => {
  const merged = mergeCloudAndLocalState({
    localData: {
      transactions: [
        makeTx({ id: 'tx-local-only', date: '2026-11-18', time: '09:00', amount: 75 }),
      ],
      wallets: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: DEFAULT_SETTINGS,
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [
        makeTx({ id: 'tx-cloud-1', date: '2026-11-10', time: '10:00', amount: 300 }),
        makeTx({ id: 'tx-cloud-2', date: '2026-11-15', time: '14:00', amount: 500 }),
      ],
      wallets: [
        {
          id: 'w-1',
          name: 'Main Wallet',
          currency: 'EGP',
          initialBalance: 1000,
          balance: 1000,
          color: '#0E5A43',
          icon: 'Wallet',
          isArchived: false,
          order: 1,
        },
      ],
    },
  });

  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ['tx-local-only', 'tx-cloud-2', 'tx-cloud-1']
  );
  assert.equal(merged.wallets.length, 1);
  assert.equal(merged.wallets[0].id, 'w-1');
});

test('formatFirestoreErrorForDisplay produces clear diagnostic messages for index, permission, and offline errors', () => {
  const idxMsg = formatFirestoreErrorForDisplay(
    { code: 'failed-precondition', message: 'The query requires an index.' },
    true
  );
  assert.doesNotMatch(idxMsg, /failed-precondition|requires an index/);

  const permAr = formatFirestoreErrorForDisplay(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    true
  );
  assert.match(permAr, /صلاحية/);
  assert.doesNotMatch(permAr, /Missing or insufficient permissions/);

  const permEn = formatFirestoreErrorForDisplay(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    false
  );
  assert.match(permEn, /Permission denied/i);

  const offlineMsg = formatFirestoreErrorForDisplay(
    { code: 'unavailable', message: 'client is offline' },
    false
  );
  assert.doesNotMatch(offlineMsg, /\[unavailable\]|client is offline/);
});

test('formatFirestoreErrorForDisplay never leaks wrapped backup/meta JSON', () => {
  const wrapped = new Error(JSON.stringify({
    error: 'Missing or insufficient permissions.',
    authInfo: { providerInfo: [] },
    operationType: 'get',
    path: 'users/someUid/backup/meta',
  }));
  const ar = formatFirestoreErrorForDisplay(wrapped, true);
  assert.match(ar, /صلاحية/);
  assert.doesNotMatch(ar, /backup\/meta|authInfo|insufficient|someUid|\{/);
  const unknown = formatFirestoreErrorForDisplay(new Error('{"path":"users/x/backup/meta"}'), true);
  assert.doesNotMatch(unknown, /backup|users|\{/);
});

test('mergeCloudAndLocalState never lets stale cloud light theme overwrite newer local dark mode', () => {
  const merged = mergeCloudAndLocalState({
    preferCloud: true,
    localData: {
      transactions: [],
      wallets: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: {
        ...DEFAULT_SETTINGS,
        theme: 'dark',
        themeUpdatedAt: 1_760_000_050_000,
      },
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [],
      settings: {
        ...DEFAULT_SETTINGS,
        theme: 'light',
        themeUpdatedAt: 1_760_000_010_000,
        mainCurrency: 'USD',
      },
    },
  });

  assert.equal(merged.settings.mainCurrency, 'USD');
  assert.equal(merged.settings.theme, 'dark');
  assert.equal(merged.settings.themeUpdatedAt, 1_760_000_050_000);
});

test('formatFirestoreErrorForDisplay formats BACKUP_TOO_LARGE and BACKUP_META_TOO_LARGE clearly in Arabic and English', () => {
  const tooLargeAr = formatFirestoreErrorForDisplay(new Error('BACKUP_TOO_LARGE'), true);
  assert.match(tooLargeAr, /حجم النسخة الاحتياطية|تصدير/);

  const tooLargeEn = formatFirestoreErrorForDisplay(new Error('BACKUP_TOO_LARGE'), false);
  assert.match(tooLargeEn, /backup size exceeds|export/i);

  const metaTooLargeAr = formatFirestoreErrorForDisplay(new Error('BACKUP_META_TOO_LARGE'), true);
  assert.match(metaTooLargeAr, /حجم بيانات النسخة الاحتياطية|الحد الأقصى المسموح/);

  const metaTooLargeEn = formatFirestoreErrorForDisplay(new Error('BACKUP_META_TOO_LARGE'), false);
  assert.match(metaTooLargeEn, /metadata exceeds|limit/i);

  const recalcAr = formatFirestoreErrorForDisplay(new Error('BALANCE_RECALC_FAILED: timeout'), true);
  assert.match(recalcAr, /BALANCE_RECALC_FAILED/);
  assert.match(recalcAr, /إعادة احتساب الأرصدة/);

  const recalcEn = formatFirestoreErrorForDisplay(new Error('BALANCE_RECALC_FAILED: timeout'), false);
  assert.match(recalcEn, /BALANCE_RECALC_FAILED/);
  assert.match(recalcEn, /Recalculate Balances/i);

  const adminGuardAr = formatFirestoreErrorForDisplay(new Error('ONLY_OWNER_CAN_MANAGE_ADMIN'), true);
  assert.match(adminGuardAr, /مالك المؤسسة/);

  const ownerLeaveEn = formatFirestoreErrorForDisplay(new Error('OWNER_CANNOT_LEAVE_ORG'), false);
  assert.match(ownerLeaveEn, /owner cannot leave/i);
});

test('reconcileWalletsState and mergeCloudAndLocalState preserve newly added real-estate / excludeFromTotal wallets and newer edits over stale cloud snapshots', () => {
  const cloudWalletOld = {
    id: 'w-1',
    name: 'Main Cash',
    currency: 'EGP',
    initialBalance: 1000,
    balance: 1000,
    color: '#0E5E58',
    icon: 'Wallet',
    isArchived: false,
    order: 0,
    updatedAt: 1000,
  };

  const cloudWalletDeletedLocally = {
    id: 'w-deleted',
    name: 'Old Card',
    currency: 'EGP',
    initialBalance: 0,
    balance: 0,
    color: '#1E3A4C',
    icon: 'CreditCard',
    isArchived: false,
    order: 1,
    updatedAt: 1000,
  };

  const editedLocalWallet = applyWalletUpdates(cloudWalletOld, {
    name: 'Main Cash Updated',
    initialBalance: 2500,
    updatedAt: 5000,
  });

  const newRealEstateExcludedWallet = {
    id: 'w-asset-re',
    name: 'شقة التجمع',
    currency: 'EGP',
    initialBalance: 3500000,
    balance: 3500000,
    color: '#7A5B2B',
    icon: 'Landmark',
    isArchived: false,
    order: 2,
    assetClass: 'asset' as const,
    assetSubtype: 'real_estate' as const,
    excludeFromTotal: true,
    updatedAt: 6000,
  };

  const reconciled = reconcileWalletsState({
    cloudWallets: [cloudWalletOld, cloudWalletDeletedLocally],
    localWallets: [editedLocalWallet, newRealEstateExcludedWallet],
    pendingMutatedIds: ['w-1', 'w-asset-re'],
    pendingDeletedIds: ['w-deleted'],
    cloudUpdatedAtMs: 4000,
    preferCloud: true,
  });

  assert.deepEqual(
    reconciled.map((w) => w.id),
    ['w-1', 'w-asset-re']
  );
  assert.equal(reconciled[0].name, 'Main Cash Updated');
  assert.equal(reconciled[0].balance, 2500);
  assert.equal(reconciled[1].assetSubtype, 'real_estate');
  assert.equal(reconciled[1].excludeFromTotal, true);

  const mergedState = mergeCloudAndLocalState({
    preferCloud: true,
    cloudUpdatedAtMs: 4000,
    pendingMutatedWalletIds: ['w-1', 'w-asset-re'],
    pendingDeletedWalletIds: ['w-deleted'],
    localData: {
      transactions: [],
      wallets: [editedLocalWallet, newRealEstateExcludedWallet],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: DEFAULT_SETTINGS,
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [],
      wallets: [cloudWalletOld, cloudWalletDeletedLocally],
    },
  });

  assert.equal(mergedState.wallets.length, 2);
  assert.ok(mergedState.wallets.some((w) => w.id === 'w-asset-re' && w.excludeFromTotal === true));
  assert.ok(!mergedState.wallets.some((w) => w.id === 'w-deleted'));
});

test('B4 JSON restore uploads the restored payload instead of pre-restore ref snapshot and wires BackupModal -> AppContext', () => {
  const preRestoreWallet = {
    id: 'w-1',
    name: 'Old Pre-Restore Wallet',
    currency: 'EGP',
    initialBalance: 100,
    balance: 100,
    color: '#0E5E58',
    icon: 'Wallet',
    isArchived: false,
    order: 0,
    updatedAt: 9_000,
  };

  const preRestoreRefSnapshot: AppDatabaseData = {
    transactions: [makeTx({ id: 'tx-pre-restore-old', amount: 250 })],
    wallets: [preRestoreWallet],
    categories: DEFAULT_CATEGORIES,
    budgets: [
      {
        id: 'b-old',
        name: 'Old Food Budget',
        categoryId: 'cat-restaurants',
        amount: 400,
        month: '2026-12',
        rollover: false,
      },
    ],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: { ...DEFAULT_SETTINGS, lastKnownCloudUpdatedAtMs: 9_000 },
    user: { id: 'u-1', name: 'Test User', email: 'test@example.com', isLoggedIn: true },
    hasCompletedOnboarding: true,
  };

  const restoredJson = {
    transactions: [makeTx({ id: 'tx-from-json', amount: 1750, date: '2026-12-10' })],
    wallets: [
      {
        id: 'w-1',
        name: 'Restored Wallet',
        currency: 'EGP',
        initialBalance: 5000,
        balance: 5000,
        color: '#0E5E58',
        icon: 'Wallet',
        isArchived: false,
        order: 0,
        updatedAt: 1_000, // older timestamp inside the exported JSON file
      },
      {
        id: 'w-json-extra',
        name: 'Savings Vault',
        currency: 'EGP',
        initialBalance: 12000,
        balance: 12000,
        color: '#C6A15B',
        icon: 'PiggyBank',
        isArchived: false,
        order: 1,
      },
    ],
    budgets: [
      {
        id: 'b-restored',
        name: 'Restored Food Budget',
        categoryId: 'cat-restaurants',
        amount: 2200,
        month: '2026-12',
        rollover: false,
      },
    ],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: { ...DEFAULT_SETTINGS, language: 'en' as const },
  };

  const restoredPayload = buildRestoredPersonalDatabaseState({
    parsed: restoredJson,
    fallbackCategories: DEFAULT_CATEGORIES,
    fallbackSettings: DEFAULT_SETTINGS,
    currentUser: preRestoreRefSnapshot.user,
    restoredAtMs: 25_000,
  });

  // Sync resolution with explicit restored payload MUST ignore stale pre-restore ref
  const payloadForUpload = resolvePersonalSyncSnapshot(preRestoreRefSnapshot, restoredPayload);
  assert.deepEqual(
    payloadForUpload.transactions.map((t) => t.id),
    ['tx-from-json']
  );
  assert.equal(payloadForUpload.wallets.length, 2);
  assert.equal(payloadForUpload.wallets[0].balance, 5000);
  assert.equal(payloadForUpload.wallets[1].balance, 12000);
  assert.deepEqual(
    payloadForUpload.budgets.map((b) => b.id),
    ['b-restored']
  );
  assert.equal(payloadForUpload.settings.lastLocalRestoreAtMs, 25_000);
  assert.equal(payloadForUpload.settings.lastKnownCloudUpdatedAtMs, undefined);

  // Source wiring guard: BackupModal applies restored payload to context + passes overridePersonalData
  const backupModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/more/BackupModal.tsx'),
    'utf8'
  );
  assert.match(backupModalSrc, /await applyRestoredPersonalBackup\(restoredPayload\)/);
  assert.match(backupModalSrc, /overridePersonalData:\s*restoredPayload/);
  assert.match(backupModalSrc, /isJsonRestore:\s*true/);

  const appContextSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
    'utf8'
  );
  assert.match(
    appContextSrc,
    /const applyRestoredPersonalBackup = useCallback[\s\S]*?latestPersonalRef\.current = restoredData;/
  );
  assert.match(
    appContextSrc,
    /resolvePersonalSyncSnapshot\(\s*latestPersonalRef\.current,\s*options\?\.overridePersonalData/
  );
});

test('B4 JSON restore preserves restored wallet balances across restore, sync, and wallet reconciliation', () => {
  const staleCloudWallet = {
    id: 'w-cash',
    name: 'Cash',
    currency: 'EGP',
    initialBalance: 200,
    balance: 200,
    color: '#0E5E58',
    icon: 'Wallet',
    isArchived: false,
    order: 0,
    updatedAt: 15_000,
  };

  const restoredPayload = buildRestoredPersonalDatabaseState({
    parsed: {
      transactions: [makeTx({ id: 'tx-r1', walletId: 'w-cash', amount: 450 })],
      wallets: [
        {
          ...staleCloudWallet,
          initialBalance: 8400,
          balance: 8400,
          updatedAt: 1_200, // older timestamp in backup JSON than current cloud doc
        },
      ],
    },
    fallbackCategories: DEFAULT_CATEGORIES,
    fallbackSettings: DEFAULT_SETTINGS,
    currentUser: null,
    restoredAtMs: 30_000,
  });

  assert.equal(restoredPayload.wallets[0].balance, 8400);
  assert.ok((restoredPayload.wallets[0].updatedAt || 0) >= 30_000);

  const reconciled = reconcileWalletsState({
    cloudWallets: [staleCloudWallet],
    localWallets: restoredPayload.wallets,
    pendingMutatedIds: ['w-cash'],
    cloudUpdatedAtMs: 15_000,
    preferCloud: true,
  });
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].balance, 8400);
  assert.equal(reconciled[0].initialBalance, 8400);
});

test('B4 startup check and startup merge never revert a just-restored local state with older cloud data', () => {
  const restoredPayload = buildRestoredPersonalDatabaseState({
    parsed: {
      transactions: [makeTx({ id: 'tx-restored-1', amount: 900, date: '2026-12-11' })],
      wallets: [
        {
          id: 'w-main',
          name: 'Main Wallet',
          currency: 'EGP',
          initialBalance: 15000,
          balance: 15000,
          color: '#0E5E58',
          icon: 'Wallet',
          isArchived: false,
          order: 0,
          updatedAt: 500,
        },
      ],
      budgets: [
        {
          id: 'b-restored',
          name: 'Restored Budget',
          categoryId: 'cat-restaurants',
          amount: 3000,
          month: '2026-12',
          rollover: false,
        },
      ],
      debts: [
        {
          id: 'd-restored',
          personName: 'Restored Contact',
          totalAmount: 1200,
          paidAmount: 0,
          currency: 'EGP',
          type: 'owed_to_me',
          dueDate: '2026-12-30',
          payments: [],
          isSettled: false,
          createdAt: 500,
        },
      ],
      goals: [
        {
          id: 'g-restored',
          name: 'Emergency Fund',
          targetAmount: 50000,
          currentAmount: 20000,
          currency: 'EGP',
          icon: 'PiggyBank',
          color: '#C6A15B',
          isCompleted: false,
          createdAt: 500,
        },
      ],
      templates: [],
      moneyCircles: [],
    },
    fallbackCategories: DEFAULT_CATEGORIES,
    fallbackSettings: DEFAULT_SETTINGS,
    currentUser: { id: 'u-1', name: 'User', email: 'u@example.com', isLoggedIn: true },
    restoredAtMs: 40_000,
  });

  // Startup guard blocks auto-restore from an older cloud backup even when cloudUpdatedAtMs > 0
  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: restoredPayload.transactions.length,
      localWalletsCount: restoredPayload.wallets.length,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 25_000,
      localLastKnownCloudUpdatedAtMs: 0,
      localRestoreAtMs: restoredPayload.settings.lastLocalRestoreAtMs,
    }),
    false
  );

  // Startup merge keeps restored transactions, wallet balances, budgets, debts, and goals untouched
  const merged = mergeCloudAndLocalState({
    preferCloud: true,
    cloudUpdatedAtMs: 25_000,
    localRestoreAtMs: restoredPayload.settings.lastLocalRestoreAtMs,
    localData: restoredPayload,
    cloudData: {
      transactions: [makeTx({ id: 'tx-stale-cloud', amount: 99, date: '2026-12-14' })],
      wallets: [
        {
          id: 'w-main',
          name: 'Main Wallet',
          currency: 'EGP',
          initialBalance: 100,
          balance: 100,
          color: '#0E5E58',
          icon: 'Wallet',
          isArchived: false,
          order: 0,
          updatedAt: 25_000,
        },
      ],
      budgets: [
        {
          id: 'b-stale-cloud',
          name: 'Stale Cloud Budget',
          categoryId: 'cat-restaurants',
          amount: 111,
          month: '2026-12',
          rollover: false,
        },
      ],
      debts: [],
      goals: [],
      settings: {
        ...DEFAULT_SETTINGS,
        mainCurrency: 'USD',
      },
    },
  });

  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ['tx-restored-1']
  );
  assert.equal(merged.wallets.length, 1);
  assert.equal(merged.wallets[0].balance, 15000);
  assert.deepEqual(
    merged.budgets.map((b) => b.id),
    ['b-restored']
  );
  assert.deepEqual(
    merged.debts.map((d) => d.id),
    ['d-restored']
  );
  assert.deepEqual(
    merged.goals.map((g) => g.id),
    ['g-restored']
  );
  assert.equal(merged.settings.lastLocalRestoreAtMs, 40_000);

  // Local restore marker storage helpers roundtrip cleanly
  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  try {
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).localStorage = fakeStorage;

    saveLocalRestoreMarkerSync(40_000, 'u-1');
    assert.equal(loadLocalRestoreMarkerSync('u-1'), 40_000);
    assert.equal(loadLocalRestoreMarkerSync('u-other'), 0);
    assert.equal(isLocalRestoreNewerThanCloud({ localRestoreAtMs: 40_000, cloudUpdatedAtMs: 25_000 }), true);
    assert.equal(isLocalRestoreNewerThanCloud({ localRestoreAtMs: 40_000, cloudUpdatedAtMs: 45_000 }), false);

    // Not cleared while cloud timestamp is still older than restore marker
    clearLocalRestoreMarkerSync(25_000, 'u-1');
    assert.equal(loadLocalRestoreMarkerSync('u-1'), 40_000);

    // Cleared once cloud sync reaches/exceeds restore marker
    clearLocalRestoreMarkerSync(40_000, 'u-1');
    assert.equal(loadLocalRestoreMarkerSync('u-1'), 0);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
  }
});

test('normal sync without restore remains unchanged (uses current ref and honors preferCloud merges)', () => {
  const currentRef = {
    transactions: [makeTx({ id: 'tx-current', amount: 120 })],
    wallets: [
      {
        id: 'w-1',
        name: 'Current Wallet',
        currency: 'EGP',
        initialBalance: 1000,
        balance: 1000,
        color: '#0E5E58',
        icon: 'Wallet',
        isArchived: false,
        order: 0,
        updatedAt: 5_000,
      },
    ],
    categories: DEFAULT_CATEGORIES,
    budgets: [],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: DEFAULT_SETTINGS,
    user: null,
    hasCompletedOnboarding: true,
  };

  assert.strictEqual(resolvePersonalSyncSnapshot(currentRef, undefined), currentRef);
  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 1,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 12_000,
      localLastKnownCloudUpdatedAtMs: 5_000,
    }),
    true
  );

  const normalMerged = mergeCloudAndLocalState({
    preferCloud: true,
    cloudUpdatedAtMs: 12_000,
    localData: currentRef,
    cloudData: {
      transactions: [makeTx({ id: 'tx-cloud-newer', amount: 450, date: '2026-11-18' })],
      wallets: [
        {
          id: 'w-1',
          name: 'Current Wallet',
          currency: 'EGP',
          initialBalance: 2500,
          balance: 2500,
          color: '#0E5E58',
          icon: 'Wallet',
          isArchived: false,
          order: 0,
          updatedAt: 12_000,
        },
      ],
      budgets: [
        {
          id: 'b-cloud',
          name: 'Cloud Budget',
          categoryId: 'cat-restaurants',
          amount: 900,
          month: '2026-12',
          rollover: false,
        },
      ],
    },
  });

  assert.deepEqual(
    normalMerged.transactions.map((t) => t.id),
    ['tx-cloud-newer', 'tx-current']
  );
  assert.equal(normalMerged.wallets[0].balance, 2500);
  assert.deepEqual(
    normalMerged.budgets.map((b) => b.id),
    ['b-cloud']
  );
});





