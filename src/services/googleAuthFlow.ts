/**
 * Pure Google Authentication flow helpers:
 * - Prevents onAuthStateChanged race conditions during interactive sign-in
 * - Classifies Firebase Auth & Firestore errors into accurate user-facing messages
 * - Recovers cleanly from post-popup transient token/profile sync blips and popup races
 */

import type { CloudUserProfile } from './firebase';
import type { AppDatabaseData } from './db';
import type { AppSettings, Category, UserAccount, Wallet } from '../types';

export type GoogleAuthErrorKind =
  | 'popup_closed'
  | 'popup_blocked'
  | 'popup_cancelled'
  | 'operation_not_supported'
  | 'redirect_cancelled'
  | 'redirect_failed'
  | 'web_storage_unsupported'
  | 'network'
  | 'unauthorized_domain'
  | 'too_many_requests'
  | 'account_conflict'
  | 'permission_denied'
  | 'transient'
  | 'unknown';

export interface AuthUserLike {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  getIdToken?: (forceRefresh?: boolean) => Promise<string>;
}

/**
 * While an interactive `signInWithGoogleAccount()` flow is in flight, `onAuthStateChanged`
 * fires as soon as `signInWithPopup` resolves (and may also fire an initial `null` event).
 * Ignoring `onAuthStateChanged` BEFORE mutating `syncRequestIdRef` prevents the first-attempt
 * race condition that previously invalidated `signInWithGoogleAccount()` mid-flight.
 */
export function shouldIgnoreAuthStateChangeDuringInteractiveSignIn(
  activeInteractiveGoogleSignIn: boolean
): boolean {
  return Boolean(activeInteractiveGoogleSignIn);
}

function extractErrorCodeAndMessage(err: unknown): { code: string; message: string; combined: string } {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '').trim().toLowerCase()
      : '';
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : String(err || '');
  return {
    code,
    message,
    combined: `${code} ${message}`.toLowerCase(),
  };
}

export function classifyGoogleAuthError(err: unknown): GoogleAuthErrorKind {
  const { code, combined } = extractErrorCodeAndMessage(err);

  if (code === 'auth/popup-closed-by-user' || combined.includes('popup-closed-by-user')) {
    return 'popup_closed';
  }
  if (code === 'auth/popup-blocked' || combined.includes('popup-blocked')) {
    return 'popup_blocked';
  }
  if (
    code === 'auth/cancelled-popup-request' ||
    combined.includes('cancelled-popup-request')
  ) {
    return 'popup_cancelled';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    combined.includes('operation-not-supported-in-this-environment')
  ) {
    return 'operation_not_supported';
  }
  if (
    code === 'auth/redirect-cancelled-by-user' ||
    combined.includes('redirect-cancelled-by-user')
  ) {
    return 'redirect_cancelled';
  }
  if (
    code === 'auth/web-storage-unsupported' ||
    combined.includes('web-storage-unsupported')
  ) {
    return 'web_storage_unsupported';
  }
  if (
    code === 'google_redirect_failed' ||
    code === 'auth/redirect-operation-pending' ||
    combined.includes('redirect-operation-pending')
  ) {
    return 'redirect_failed';
  }
  if (
    code === 'auth/network-request-failed' ||
    combined.includes('network-request-failed') ||
    combined.includes('failed to fetch') ||
    combined.includes('client is offline') ||
    combined.includes('offline') ||
    code === 'unavailable'
  ) {
    return 'network';
  }
  if (
    code === 'auth/unauthorized-domain' ||
    combined.includes('unauthorized-domain')
  ) {
    return 'unauthorized_domain';
  }
  if (
    code === 'auth/too-many-requests' ||
    combined.includes('too-many-requests')
  ) {
    return 'too_many_requests';
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    combined.includes('account-exists-with-different-credential')
  ) {
    return 'account_conflict';
  }
  if (
    code === 'permission-denied' ||
    combined.includes('permission-denied') ||
    combined.includes('permission_denied') ||
    combined.includes('missing or insufficient permissions')
  ) {
    return 'permission_denied';
  }
  if (
    code === 'auth/internal-error' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    combined.includes('internal-error') ||
    combined.includes('deadline-exceeded')
  ) {
    return 'transient';
  }
  return 'unknown';
}

const IN_APP_WEBVIEW_UA_REGEX =
  /\b(?:FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|WhatsApp|BytedanceWebview|ByteLocale|TikTok|musical_ly|Snapchat|LinkedInApp|MicroMessenger|Pinterest|Twitter(?:Android)?|Telegram)\b|\bLine\/|;\s*wv\)/i;

/**
 * Detects embedded in-app browsers (WhatsApp, Facebook, Instagram, LINE, TikTok, Android WebView)
 * where popup OAuth windows dead-end, without misclassifying normal Chrome, Safari, Edge, or Firefox.
 */
export function isInAppWebviewUserAgent(userAgent?: string | null): boolean {
  if (typeof userAgent !== 'string' || !userAgent.trim()) {
    return false;
  }
  return IN_APP_WEBVIEW_UA_REGEX.test(userAgent);
}

export function selectGoogleAuthTransport(userAgent?: string | null): 'popup' | 'redirect' {
  return isInAppWebviewUserAgent(userAgent) ? 'redirect' : 'popup';
}

export function shouldFallbackToRedirectOnPopupError(
  err: unknown,
  options?: { isWebView?: boolean }
): boolean {
  const kind = classifyGoogleAuthError(err);
  if (
    kind === 'popup_blocked' ||
    kind === 'operation_not_supported' ||
    kind === 'popup_cancelled'
  ) {
    return true;
  }
  if (options?.isWebView && (kind === 'popup_closed' || kind === 'unknown')) {
    return true;
  }
  return false;
}

export function isTransientProfileSyncError(err: unknown): boolean {
  const kind = classifyGoogleAuthError(err);
  return kind === 'network' || kind === 'permission_denied' || kind === 'transient';
}

export function shouldAttemptCurrentUserRecovery(err: unknown): boolean {
  const kind = classifyGoogleAuthError(err);
  // Popup blocked / unsupported env / unauthorized domain / account conflict never produce a signed-in user
  return (
    kind === 'popup_cancelled' ||
    kind === 'popup_closed' ||
    kind === 'transient' ||
    kind === 'network' ||
    kind === 'unknown'
  );
}

export function buildFallbackCloudUserProfile(
  user: Pick<AuthUserLike, 'uid' | 'email' | 'displayName' | 'photoURL'>
): CloudUserProfile {
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  return {
    uid: user.uid,
    email,
    displayName: user.displayName || undefined,
    photoURL: user.photoURL || undefined,
    hasCompletedOnboarding: false,
    isPro: false,
    proActive: false,
    proPlan: 'free',
    planTier: 'free',
    billingCycle: 'free',
    startedAt: null,
    expiresAt: null,
    proExpiresAt: null,
    hasUsedBusinessTrial: false,
  };
}

export function formatDetailedGoogleAuthError(err: unknown, isRTL: boolean): string {
  const { message } = extractErrorCodeAndMessage(err);
  const kind = classifyGoogleAuthError(err);

  switch (kind) {
    case 'popup_closed':
      return isRTL
        ? 'تم إغلاق نافذة تسجيل الدخول بحساب جوجل قبل إتمام العملية. يمكنك المحاولة مرة أخرى.'
        : 'Google sign-in window was closed before finishing. Please try again.';
    case 'popup_blocked':
      return isRTL
        ? 'منع المتصفح فتح نافذة تسجيل الدخول بحساب جوجل. اسمح بالنوافذ المنبثقة لهذا الموقع ثم حاول مرة أخرى.'
        : 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'popup_cancelled':
      return isRTL
        ? 'تم إلغاء طلب تسجيل الدخول السابق بحساب جوجل. اضغط مرة أخرى للمتابعة.'
        : 'Previous Google sign-in request was cancelled. Please click again to continue.';
    case 'operation_not_supported':
      return isRTL
        ? 'هذا المتصفح لا يدعم نافذة تسجيل الدخول وتعذر إكمال التحويل إلى جوجل. افتح الرابط في متصفح Chrome أو Safari ثم أعد المحاولة.'
        : 'This browser does not support popup sign-in and redirect could not complete. Open the link in Chrome or Safari and try again.';
    case 'redirect_cancelled':
      return isRTL
        ? 'تم إلغاء تسجيل الدخول عبر جوجل قبل إتمامه. يمكنك المحاولة مرة أخرى أو فتح الموقع في متصفح Chrome أو Safari.'
        : 'Google redirect sign-in was cancelled before completing. Please try again or open in Chrome or Safari.';
    case 'redirect_failed':
      return isRTL
        ? 'تعذر إتمام تسجيل الدخول عبر التحويل في هذا المتصفح. جرّب فتح رَصِيدِي في متصفح Chrome أو Safari أو أعد المحاولة.'
        : 'Could not complete Google redirect sign-in in this browser. Try opening Raseedi in Chrome or Safari or retry.';
    case 'web_storage_unsupported':
      return isRTL
        ? 'هذا المتصفح الداخلي يمنع حفظ جلسة تسجيل الدخول. افتح رَصِيدِي في متصفح Chrome أو Safari ثم سجّل الدخول بحساب جوجل.'
        : 'This in-app browser blocks sign-in session storage. Open Raseedi in Chrome or Safari to sign in with Google.';
    case 'network':
      return isRTL
        ? 'تعذر الاتصال بالإنترنت أثناء تسجيل الدخول. تحقق من الشبكة وحاول مرة أخرى.'
        : 'Network connection error during sign-in. Check your connection and try again.';
    case 'unauthorized_domain':
      return isRTL
        ? 'نطاق هذا الموقع غير مُفعّل حالياً لتسجيل الدخول بحساب جوجل في إعدادات Firebase.'
        : 'This domain is not authorized for Google sign-in in Firebase settings.';
    case 'too_many_requests':
      return isRTL
        ? 'تم إرسال عدة محاولات متتالية لتسجيل الدخول. انتظر لحظة ثم حاول مرة أخرى.'
        : 'Too many sign-in attempts. Please wait a moment and try again.';
    case 'account_conflict':
      return isRTL
        ? 'هذا البريد مسجل بالفعل بطريقة دخول مختلفة. جرّب الحساب المرتبط أو تواصل مع الدعم.'
        : 'An account already exists with this email using a different sign-in method.';
    case 'permission_denied':
      return isRTL
        ? 'جاري إكمال تهيئة حسابك السحابي. يرجى المحاولة مرة أخرى خلال لحظة.'
        : 'Finalizing your cloud account setup. Please try again in a moment.';
    default:
      break;
  }

  // Avoid leaking raw serialized FirestoreErrorInfo JSON payloads to end users
  if (message.trim().startsWith('{') && message.includes('"operationType"')) {
    return isRTL
      ? 'حدث تعذر مؤقت أثناء الاتصال بالسحابة. يرجى المحاولة مرة أخرى.'
      : 'A temporary cloud connection issue occurred. Please try again.';
  }

  return isRTL
    ? 'تعذر إتمام تسجيل الدخول بحساب جوجل. حاول مرة أخرى أو جرب الدخول كزائر.'
    : 'Could not complete Google sign-in. Please try again or continue as Guest.';
}

export interface GoogleSignInRecoveryDeps<TUser extends AuthUserLike, TProfile> {
  signInWithPopup: () => Promise<TUser>;
  getCurrentUser: () => TUser | null;
  waitAuthStateReady?: () => Promise<void>;
  ensureUserProfile: (user: TUser) => Promise<TProfile>;
  buildFallbackProfile: (user: TUser) => TProfile;
  scheduleDeferredProfileSync?: (user: TUser) => void;
  delay?: (ms: number) => Promise<void>;
}

export interface GoogleSignInRecoveryResult<TUser extends AuthUserLike, TProfile> {
  firebaseUser: TUser;
  profile: TProfile;
  profileSyncDeferred: boolean;
  recoveredFromCurrentUser: boolean;
}

const defaultDelay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function completeAuthenticatedGoogleUser<
  TUser extends AuthUserLike,
  TProfile
>(
  firebaseUser: TUser,
  deps: Pick<
    GoogleSignInRecoveryDeps<TUser, TProfile>,
    'ensureUserProfile' | 'buildFallbackProfile' | 'scheduleDeferredProfileSync' | 'delay'
  >
): Promise<{ profile: TProfile; profileSyncDeferred: boolean }> {
  const delay = deps.delay ?? defaultDelay;

  // Ensure the newly minted ID token is settled before Firestore executes initial reads/writes
  if (typeof firebaseUser.getIdToken === 'function') {
    await firebaseUser.getIdToken(false).catch(() => {});
  }

  let profile: TProfile;
  let profileSyncDeferred = false;

  try {
    profile = await deps.ensureUserProfile(firebaseUser);
  } catch (firstProfileErr) {
    // Retry once on transient token/network/permission propagation blips
    if (isTransientProfileSyncError(firstProfileErr)) {
      await delay(300);
      if (typeof firebaseUser.getIdToken === 'function') {
        await firebaseUser.getIdToken(false).catch(() => {});
      }
      try {
        profile = await deps.ensureUserProfile(firebaseUser);
      } catch {
        // Google OAuth already succeeded; never trap the authenticated user on AuthGateScreen
        profile = deps.buildFallbackProfile(firebaseUser);
        profileSyncDeferred = true;
        deps.scheduleDeferredProfileSync?.(firebaseUser);
      }
    } else {
      // Even on unexpected profile error, Google Auth already succeeded; degrade gracefully
      profile = deps.buildFallbackProfile(firebaseUser);
      profileSyncDeferred = true;
      deps.scheduleDeferredProfileSync?.(firebaseUser);
    }
  }

  return { profile, profileSyncDeferred };
}

/**
 * Executes Google popup sign-in with:
 * 1) Recovery if Firebase Auth actually completed sign-in (`auth.currentUser`) despite a popup race error
 * 2) Auth ID token warm-up before the first Firestore read/write
 * 3) One bounded retry on transient `ensureUserProfile` errors
 * 4) Graceful fallback profile + background retry if Firestore is transiently unreachable after OAuth succeeds
 */
export async function executeGoogleSignInWithRecovery<
  TUser extends AuthUserLike,
  TProfile
>(
  deps: GoogleSignInRecoveryDeps<TUser, TProfile>
): Promise<GoogleSignInRecoveryResult<TUser, TProfile>> {
  const delay = deps.delay ?? defaultDelay;
  let firebaseUser: TUser | null = null;
  let recoveredFromCurrentUser = false;

  try {
    firebaseUser = await deps.signInWithPopup();
  } catch (popupErr) {
    if (shouldAttemptCurrentUserRecovery(popupErr)) {
      if (deps.waitAuthStateReady) {
        await deps.waitAuthStateReady().catch(() => {});
      }
      let candidate = deps.getCurrentUser();
      if (!candidate) {
        await delay(150);
        candidate = deps.getCurrentUser();
      }
      if (candidate) {
        firebaseUser = candidate;
        recoveredFromCurrentUser = true;
      } else {
        throw popupErr;
      }
    } else {
      throw popupErr;
    }
  }

  const { profile, profileSyncDeferred } = await completeAuthenticatedGoogleUser(
    firebaseUser,
    deps
  );

  return {
    firebaseUser,
    profile,
    profileSyncDeferred,
    recoveredFromCurrentUser,
  };
}

const GOOGLE_REDIRECT_PENDING_KEY = 'raseedi_google_redirect_pending_v1';
const GOOGLE_REDIRECT_PENDING_TTL_MS = 10 * 60 * 1000;

export function markGoogleRedirectPendingSync(nowMs: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  const payload = JSON.stringify({ startedAtMs: nowMs });
  try {
    window.sessionStorage?.setItem(GOOGLE_REDIRECT_PENDING_KEY, payload);
  } catch {
    // Ignore storage errors in restricted webviews
  }
  try {
    window.localStorage?.setItem(GOOGLE_REDIRECT_PENDING_KEY, payload);
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

export function clearGoogleRedirectPendingSync(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore
  }
  try {
    window.localStorage?.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore
  }
}

export function hasGoogleRedirectPendingSync(nowMs: number = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  const readFrom = (storage: Storage | undefined): number => {
    if (!storage) return 0;
    try {
      const raw = storage.getItem(GOOGLE_REDIRECT_PENDING_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { startedAtMs?: number } | null;
      const ts = Number(parsed?.startedAtMs || 0);
      return Number.isFinite(ts) && ts > 0 ? ts : 0;
    } catch {
      return 0;
    }
  };
  const startedAt =
    readFrom(window.sessionStorage) || readFrom(window.localStorage);
  if (!startedAt) return false;
  if (nowMs - startedAt > GOOGLE_REDIRECT_PENDING_TTL_MS) {
    clearGoogleRedirectPendingSync();
    return false;
  }
  return true;
}

export interface InteractiveGoogleSignInDeps<TUser extends AuthUserLike, TProfile>
  extends GoogleSignInRecoveryDeps<TUser, TProfile> {
  userAgent?: string | null;
  signInWithRedirect: () => Promise<void>;
  markRedirectPending?: () => void;
  clearRedirectPending?: () => void;
}

export type InteractiveGoogleSignInResult<TUser extends AuthUserLike, TProfile> =
  | {
      status: 'completed';
      authMethod: 'popup';
      firebaseUser: TUser;
      profile: TProfile;
      profileSyncDeferred: boolean;
      recoveredFromCurrentUser: boolean;
    }
  | {
      status: 'redirect_started';
      authMethod: 'redirect';
    };

/**
 * Coordinates interactive Google sign-in:
 * - Normal browsers use popup first (existing flow preserved).
 * - In-app webviews (WhatsApp, Facebook, Instagram, LINE, etc.) or browsers where popup is
 *   blocked/unsupported fall back cleanly to `signInWithRedirect`.
 */
export async function executeInteractiveGoogleSignIn<
  TUser extends AuthUserLike,
  TProfile
>(
  deps: InteractiveGoogleSignInDeps<TUser, TProfile>
): Promise<InteractiveGoogleSignInResult<TUser, TProfile>> {
  const isWebView = isInAppWebviewUserAgent(deps.userAgent);
  const startRedirect = async (): Promise<InteractiveGoogleSignInResult<TUser, TProfile>> => {
    deps.markRedirectPending?.();
    try {
      await deps.signInWithRedirect();
      return { status: 'redirect_started', authMethod: 'redirect' };
    } catch (redirectErr) {
      deps.clearRedirectPending?.();
      throw redirectErr;
    }
  };

  if (selectGoogleAuthTransport(deps.userAgent) === 'redirect') {
    return startRedirect();
  }

  try {
    const popupResult = await executeGoogleSignInWithRecovery(deps);
    return {
      status: 'completed',
      authMethod: 'popup',
      ...popupResult,
    };
  } catch (popupErr) {
    if (shouldFallbackToRedirectOnPopupError(popupErr, { isWebView })) {
      return startRedirect();
    }
    throw popupErr;
  }
}

export interface ResolveGoogleRedirectOnLoadDeps<TUser extends AuthUserLike, TProfile> {
  getRedirectResult: () => Promise<TUser | null>;
  clearRedirectPending?: () => void;
  ensureUserProfile: (user: TUser) => Promise<TProfile>;
  buildFallbackProfile: (user: TUser) => TProfile;
  scheduleDeferredProfileSync?: (user: TUser) => void;
  delay?: (ms: number) => Promise<void>;
}

export type GoogleRedirectOnLoadResult<TUser extends AuthUserLike, TProfile> =
  | { status: 'none' }
  | {
      status: 'completed';
      authMethod: 'redirect';
      firebaseUser: TUser;
      profile: TProfile;
      profileSyncDeferred: boolean;
    }
  | {
      status: 'error';
      error: unknown;
    };

/**
 * Processes a single `getRedirectResult` check on app startup without ever re-triggering
 * `signInWithRedirect` automatically (prevents infinite redirect loops).
 */
export async function resolveGoogleRedirectResultOnLoad<
  TUser extends AuthUserLike,
  TProfile
>(
  deps: ResolveGoogleRedirectOnLoadDeps<TUser, TProfile>
): Promise<GoogleRedirectOnLoadResult<TUser, TProfile>> {
  let firebaseUser: TUser | null = null;
  try {
    firebaseUser = await deps.getRedirectResult();
  } catch (err) {
    deps.clearRedirectPending?.();
    return { status: 'error', error: err };
  }

  deps.clearRedirectPending?.();
  if (!firebaseUser) {
    return { status: 'none' };
  }

  const { profile, profileSyncDeferred } = await completeAuthenticatedGoogleUser(
    firebaseUser,
    deps
  );

  return {
    status: 'completed',
    authMethod: 'redirect',
    firebaseUser,
    profile,
    profileSyncDeferred,
  };
}

export function resolveAccountSwitchAction(params: {
  previousUid: string | null;
  newUid: string;
  hasPendingLocalMutations: boolean;
  hasUnsyncedDirtyFlag: boolean;
}): {
  isUidChanged: boolean;
  preserveLocalWalletMutations: boolean;
  shouldClearPendingMutations: boolean;
  shouldClearDirtyFlag: boolean;
} {
  const isUidChanged = Boolean(params.previousUid && params.previousUid !== params.newUid);
  const sameSignedInUser = Boolean(params.previousUid && params.previousUid === params.newUid);

  return {
    isUidChanged,
    preserveLocalWalletMutations: sameSignedInUser && !isUidChanged,
    shouldClearPendingMutations: isUidChanged,
    shouldClearDirtyFlag: isUidChanged,
  };
}

export function shouldIsolateStateOnUidChange(previousUid: string | null, newUid: string): boolean {
  return Boolean(previousUid && previousUid !== newUid);
}

export function shouldWipePersonalStateOnAccountSwitch(params: {
  previousUid: string | null;
  newUid: string;
  postAction?: string;
}): boolean {
  return shouldIsolateStateOnUidChange(params.previousUid, params.newUid);
}

export function buildCleanPersonalStateForNewAccount(params: {
  nextUser?: UserAccount | null;
  defaultCategories: Category[];
  cleanSettings: AppSettings;
}): Omit<AppDatabaseData, 'user'> & { user?: UserAccount | null } {
  return {
    ...(params.nextUser !== undefined ? { user: params.nextUser } : {}),
    transactions: [],
    wallets: [],
    categories: params.defaultCategories,
    budgets: [],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: params.cleanSettings,
    hasCompletedOnboarding: false,
  };
}

export function resolveCompleteOnboardingPersonalState(params: {
  firstWallet: Wallet;
  nextCategories?: Category[];
  defaultCategories: Category[];
  updatedSettings: AppSettings;
}): Omit<AppDatabaseData, 'user'> {
  const categories =
    params.nextCategories && params.nextCategories.length > 0
      ? params.nextCategories
      : params.defaultCategories;
  return {
    transactions: [],
    wallets: [params.firstWallet],
    categories,
    budgets: [],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: params.updatedSettings,
    hasCompletedOnboarding: true,
  };
}

