/**
 * Pure policy helpers and result classification for account deletion.
 *
 * CRITICAL INVARIANT:
 * For signed-in cloud accounts, local-only cleanup must NEVER mask a failed or
 * unconfirmed server-side deletion and must NEVER yield `{ ok: true }`.
 */

export type AccountDeletionStatus =
  | 'deleted_server'
  | 'deleted_local_only'
  | 'reauth_required'
  | 'blocked_org_ownership'
  | 'failed_server_pending';

export interface AccountDeletionResult {
  ok: boolean;
  status: AccountDeletionStatus;
  serverDeleted: boolean;
  localCleared: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface ServerDeleteCheckResult {
  serverDeleted?: boolean;
  mode?: 'server' | 'local_fallback' | 'not_authenticated';
}

export interface ResolveAccountDeletionOutcomeInput {
  hadCloudAccount: boolean;
  serverResponse?: ServerDeleteCheckResult | null;
  localCleared: boolean;
  error?: unknown;
  isRTL?: boolean;
  isOnline?: boolean;
}

export function extractAccountDeleteErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      const normalized = code.trim();
      if (normalized === 'auth/requires-recent-login') {
        return 'RECENT_AUTH_REQUIRED';
      }
      return normalized;
    }
  }
  if (err instanceof Error && err.message.trim()) {
    const msg = err.message.trim();
    if (msg.includes('RECENT_AUTH_REQUIRED') || msg.includes('requires-recent-login')) {
      return 'RECENT_AUTH_REQUIRED';
    }
    if (msg.includes('ORG_OWNERSHIP_TRANSFER_REQUIRED')) {
      return 'ORG_OWNERSHIP_TRANSFER_REQUIRED';
    }
    if (msg.includes('CLOUD_ADMIN_UNAVAILABLE')) {
      return 'CLOUD_ADMIN_UNAVAILABLE';
    }
    return msg;
  }
  return '';
}

function extractRawErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  if (err && typeof err === 'object') {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message.trim();
    }
  }
  return '';
}

/**
 * Signed-in server deletion must NEVER silently fall back to local wipe + `{ ok: true }`.
 * All server/network/admin/reauth failures surface explicitly so the UI never lies
 * about permanent server deletion when cloud data or PRO subscription may still exist.
 */
export function shouldFallbackAccountDeleteError(_err: unknown): boolean {
  return false;
}

export function formatAccountDeletionFailureMessage(params: {
  errorCode?: string;
  rawMessage?: string;
  isRTL: boolean;
  isOnline?: boolean;
}): string {
  const { errorCode, rawMessage = '', isRTL, isOnline = true } = params;

  if (errorCode === 'RECENT_AUTH_REQUIRED' || errorCode === 'auth/requires-recent-login') {
    return isRTL
      ? 'لم يكتمل حذف الحساب — قد تظل بياناتك السحابية واشتراك PRO موجودين على الخادم. لدواعي الأمان، أعد تسجيل الدخول بحساب جوجل خلال آخر 5 دقائق ثم أعد المحاولة.'
      : 'Account deletion was not completed — your cloud data and PRO subscription may still exist on the server. For security, please sign in with Google again and retry.';
  }

  if (errorCode === 'ORG_OWNERSHIP_TRANSFER_REQUIRED') {
    const hasCustomReason =
      rawMessage.length > 0 && rawMessage !== 'ORG_OWNERSHIP_TRANSFER_REQUIRED';
    if (isRTL) {
      return hasCustomReason
        ? `لم يكتمل حذف الحساب — بياناتك ما زالت محفوظة على الخادم. ${rawMessage}`
        : 'لم يكتمل حذف الحساب — أنت مالك لمؤسسة تضم أعضاء آخرين. انقل الملكية أو احذف المؤسسة أولاً ثم أعد المحاولة.';
    }
    return hasCustomReason
      ? `Account deletion was not completed — your data remains on the server. ${rawMessage}`
      : 'Account deletion was not completed — you own an organization with active members. Transfer ownership or delete it first.';
  }

  const lowerMsg = rawMessage.toLowerCase();
  const isNetworkFailure =
    isOnline === false ||
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('offline');

  if (isNetworkFailure) {
    return isRTL
      ? 'لم يكتمل حذف الحساب — تعذر الاتصال بالخادم، وقد تظل بياناتك السحابية واشتراك PRO موجودين على الخادم. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.'
      : 'Account deletion was not completed — could not reach the server, and your cloud data and PRO subscription may still exist on the server. Check your connection and try again.';
  }

  return isRTL
    ? 'لم يكتمل حذف الحساب على الخادم — قد تظل بياناتك السحابية واشتراك PRO موجودين على الخادم. يرجى إعادة المحاولة لاحقاً، أو اختيار مسح بيانات هذا الجهاز فقط دون حذف الحساب السحابي.'
    : 'Account deletion was not completed on the server — your cloud data and PRO subscription may still exist on the server. Please retry later, or wipe only this device locally without deleting your cloud account.';
}

export function resolveAccountDeletionOutcome(
  input: ResolveAccountDeletionOutcomeInput
): AccountDeletionResult {
  const {
    hadCloudAccount,
    serverResponse,
    localCleared,
    error,
    isRTL = true,
    isOnline = true,
  } = input;

  if (!hadCloudAccount) {
    return {
      ok: Boolean(localCleared),
      status: 'deleted_local_only',
      serverDeleted: false,
      localCleared: Boolean(localCleared),
      ...(!localCleared
        ? {
            errorCode: 'LOCAL_WIPE_FAILED',
            errorMessage: isRTL
              ? 'تعذر مسح البيانات المحلية من هذا الجهاز.'
              : 'Failed to wipe local data from this device.',
          }
        : {}),
    };
  }

  if (error !== undefined && error !== null) {
    const errorCode = extractAccountDeleteErrorCode(error) || 'DELETE_ACCOUNT_FAILED';
    const rawMessage = extractRawErrorMessage(error);
    const status: AccountDeletionStatus =
      errorCode === 'RECENT_AUTH_REQUIRED'
        ? 'reauth_required'
        : errorCode === 'ORG_OWNERSHIP_TRANSFER_REQUIRED'
        ? 'blocked_org_ownership'
        : 'failed_server_pending';

    return {
      ok: false,
      status,
      serverDeleted: false,
      localCleared: Boolean(localCleared),
      errorCode,
      errorMessage: formatAccountDeletionFailureMessage({
        errorCode,
        rawMessage,
        isRTL,
        isOnline,
      }),
    };
  }

  const confirmedServerDeleted =
    Boolean(serverResponse?.serverDeleted) || serverResponse?.mode === 'server';

  if (!confirmedServerDeleted) {
    const errorCode =
      serverResponse?.mode === 'local_fallback'
        ? 'LOCAL_FALLBACK_ONLY'
        : 'SERVER_DELETE_UNCONFIRMED';
    return {
      ok: false,
      status: 'failed_server_pending',
      serverDeleted: false,
      localCleared: Boolean(localCleared),
      errorCode,
      errorMessage: formatAccountDeletionFailureMessage({
        errorCode,
        isRTL,
        isOnline,
      }),
    };
  }

  return {
    ok: true,
    status: 'deleted_server',
    serverDeleted: true,
    localCleared: Boolean(localCleared),
  };
}
