import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractAccountDeleteErrorCode,
  formatAccountDeletionFailureMessage,
  resolveAccountDeletionOutcome,
  shouldFallbackAccountDeleteError,
} from './accountDeletion';

describe('B8 accountDeletion honest result classification & fallback prevention', () => {
  it('returns ok:true with status deleted_server only when server confirms deletion', () => {
    const result = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      serverResponse: { mode: 'server', serverDeleted: true },
      localCleared: true,
      isRTL: true,
    });

    assert.equal(result.ok, true);
    assert.equal(result.status, 'deleted_server');
    assert.equal(result.serverDeleted, true);
    assert.equal(result.localCleared, true);
    assert.equal(result.errorCode, undefined);
  });

  it('never falls back silently or returns ok:true on server failure or unavailable admin', () => {
    const errUnavailable = Object.assign(new Error('DELETE_ACCOUNT_FAILED'), {
      code: 'DELETE_ACCOUNT_FAILED',
    });
    const errAdmin = Object.assign(new Error('CLOUD_ADMIN_UNAVAILABLE'), {
      code: 'CLOUD_ADMIN_UNAVAILABLE',
    });
    const errNetwork = new TypeError('Failed to fetch');

    assert.equal(shouldFallbackAccountDeleteError(errUnavailable), false);
    assert.equal(shouldFallbackAccountDeleteError(errAdmin), false);
    assert.equal(shouldFallbackAccountDeleteError(errNetwork), false);

    for (const err of [errUnavailable, errAdmin, errNetwork]) {
      const result = resolveAccountDeletionOutcome({
        hadCloudAccount: true,
        localCleared: false,
        error: err,
        isRTL: true,
        isOnline: err !== errNetwork,
      });
      assert.equal(result.ok, false);
      assert.equal(result.status, 'failed_server_pending');
      assert.equal(result.serverDeleted, false);
      assert.equal(result.localCleared, false);
      assert.ok(result.errorMessage);
      assert.match(result.errorMessage, /لم يكتمل حذف الحساب/);
      assert.match(result.errorMessage, /الخادم/);
    }

    const offlineMsg = formatAccountDeletionFailureMessage({
      errorCode: 'DELETE_ACCOUNT_FAILED',
      isRTL: true,
      isOnline: false,
    });
    assert.match(offlineMsg, /لم يكتمل حذف الحساب/);
    assert.match(offlineMsg, /تأكد من اتصالك بالإنترنت/);
  });

  it('surfaces explicit reauth_required state for RECENT_AUTH_REQUIRED and never yields ok:true', () => {
    const errReauth = Object.assign(new Error('RECENT_AUTH_REQUIRED'), {
      code: 'RECENT_AUTH_REQUIRED',
    });
    assert.equal(shouldFallbackAccountDeleteError(errReauth), false);
    assert.equal(extractAccountDeleteErrorCode(errReauth), 'RECENT_AUTH_REQUIRED');

    const result = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      localCleared: false,
      error: errReauth,
      isRTL: true,
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 'reauth_required');
    assert.equal(result.serverDeleted, false);
    assert.equal(result.localCleared, false);
    assert.equal(result.errorCode, 'RECENT_AUTH_REQUIRED');
    assert.match(result.errorMessage || '', /لم يكتمل حذف الحساب/);
    assert.match(result.errorMessage || '', /أعد تسجيل الدخول بحساب جوجل/);

    // Also normalize Firebase client auth/requires-recent-login
    const firebaseReauth = Object.assign(new Error('requires recent login'), {
      code: 'auth/requires-recent-login',
    });
    assert.equal(extractAccountDeleteErrorCode(firebaseReauth), 'RECENT_AUTH_REQUIRED');
    const firebaseResult = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      localCleared: false,
      error: firebaseReauth,
      isRTL: true,
    });
    assert.equal(firebaseResult.ok, false);
    assert.equal(firebaseResult.status, 'reauth_required');
  });

  it('surfaces blocked_org_ownership without wiping local state', () => {
    const errOwnership = Object.assign(new Error('أنت مالك لمؤسسة وبها أعضاء نشطون'), {
      code: 'ORG_OWNERSHIP_TRANSFER_REQUIRED',
    });
    assert.equal(extractAccountDeleteErrorCode(errOwnership), 'ORG_OWNERSHIP_TRANSFER_REQUIRED');
    assert.equal(shouldFallbackAccountDeleteError(errOwnership), false);

    const result = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      localCleared: false,
      error: errOwnership,
      isRTL: true,
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'blocked_org_ownership');
    assert.equal(result.serverDeleted, false);
    assert.equal(result.errorCode, 'ORG_OWNERSHIP_TRANSFER_REQUIRED');
    assert.match(result.errorMessage || '', /لم يكتمل حذف الحساب/);
  });

  it('local fallback alone never yields ok:true for a cloud account, while guest local-only is deleted_local_only', () => {
    const localFallbackOnly = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      serverResponse: { mode: 'local_fallback', serverDeleted: false },
      localCleared: true,
      isRTL: true,
    });
    assert.equal(localFallbackOnly.ok, false);
    assert.equal(localFallbackOnly.status, 'failed_server_pending');
    assert.equal(localFallbackOnly.serverDeleted, false);
    assert.equal(localFallbackOnly.errorCode, 'LOCAL_FALLBACK_ONLY');
    assert.match(localFallbackOnly.errorMessage || '', /لم يكتمل حذف الحساب/);

    const missingServerConfirmation = resolveAccountDeletionOutcome({
      hadCloudAccount: true,
      serverResponse: null,
      localCleared: true,
      isRTL: true,
    });
    assert.equal(missingServerConfirmation.ok, false);
    assert.equal(missingServerConfirmation.status, 'failed_server_pending');
    assert.equal(missingServerConfirmation.serverDeleted, false);

    const guestLocalOnly = resolveAccountDeletionOutcome({
      hadCloudAccount: false,
      localCleared: true,
      isRTL: true,
    });
    assert.equal(guestLocalOnly.ok, true);
    assert.equal(guestLocalOnly.status, 'deleted_local_only');
    assert.equal(guestLocalOnly.serverDeleted, false);
    assert.equal(guestLocalOnly.localCleared, true);
  });

  it('enforces source wiring in firebase.ts, AppContext.tsx, and SettingsModal.tsx', () => {
    const firebaseSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/firebase.ts'),
      'utf8'
    );
    assert.doesNotMatch(firebaseSrc, /mode:\s*'local_fallback'/);
    assert.match(firebaseSrc, /CLOUD_ADMIN_UNAVAILABLE/);
    assert.match(firebaseSrc, /response\.ok\s*&&\s*payload\?\.ok\s*===\s*true/);

    const appContextSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
      'utf8'
    );
    const deleteFnStart = appContextSrc.indexOf('const deleteAccountAndData = useCallback');
    const deleteFnEnd = appContextSrc.indexOf('const latestAutoBackupEligibilityRef', deleteFnStart);
    assert.ok(deleteFnStart > -1 && deleteFnEnd > deleteFnStart);
    const deleteFnBody = appContextSrc.slice(deleteFnStart, deleteFnEnd);
    assert.match(deleteFnBody, /resolveAccountDeletionOutcome/);
    assert.doesNotMatch(deleteFnBody, /return\s*\{\s*ok:\s*true\s*\}/);

    const settingsModalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/more/SettingsModal.tsx'),
      'utf8'
    );
    assert.match(settingsModalSrc, /deleteAccountStatus === 'failed_server_pending'/);
    assert.match(settingsModalSrc, /مسح بيانات هذا الجهاز فقط \(لا يحذف الحساب السحابي\)/);
  });
});
