import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCleanPersonalStateForNewAccount,
  buildFallbackCloudUserProfile,
  classifyGoogleAuthError,
  clearGoogleRedirectPendingSync,
  executeGoogleSignInWithRecovery,
  executeInteractiveGoogleSignIn,
  formatDetailedGoogleAuthError,
  hasGoogleRedirectPendingSync,
  isInAppWebviewUserAgent,
  isTransientProfileSyncError,
  markGoogleRedirectPendingSync,
  resolveAccountSwitchAction,
  resolveCompleteOnboardingPersonalState,
  resolveGoogleRedirectResultOnLoad,
  selectGoogleAuthTransport,
  shouldAttemptCurrentUserRecovery,
  shouldFallbackToRedirectOnPopupError,
  shouldIgnoreAuthStateChangeDuringInteractiveSignIn,
  shouldIsolateStateOnUidChange,
  shouldWipePersonalStateOnAccountSwitch,
} from './googleAuthFlow';
import { resolvePostGoogleSignInAction } from './subscriptionHelpers';
import { reconcileWorkspaceTransactions } from './workspaceSync';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './db';
import type { Transaction, Wallet } from '../types';

describe('googleAuthFlow race guard, recovery, and error classification', () => {
  it('ignores onAuthStateChanged while interactive Google sign-in is active so syncRequestId is never invalidated on Attempt 1', async () => {
    let syncRequestId = 1;
    let activeInteractive = false;
    let onAuthStateChangedCalls = 0;

    // Simulate onAuthStateChanged listener with the fixed guard order
    const simulateOnAuthStateChanged = () => {
      onAuthStateChangedCalls += 1;
      if (shouldIgnoreAuthStateChangeDuringInteractiveSignIn(activeInteractive)) {
        return 'ignored';
      }
      syncRequestId += 1;
      return 'processed';
    };

    // Start interactive Google Sign-In (Attempt 1)
    activeInteractive = true;
    const reqId = ++syncRequestId; // reqId = 2

    const result = await executeGoogleSignInWithRecovery({
      signInWithPopup: async () => {
        // Firebase fires onAuthStateChanged synchronously/immediately as popup resolves
        const status = simulateOnAuthStateChanged();
        assert.equal(status, 'ignored');
        return {
          uid: 'uid_first_attempt',
          email: 'user@example.com',
          displayName: 'User One',
          getIdToken: async () => 'jwt_token',
        };
      },
      getCurrentUser: () => null,
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });

    // reqId MUST still match syncRequestId on Attempt 1!
    assert.equal(onAuthStateChangedCalls, 1);
    assert.equal(reqId, syncRequestId);
    assert.equal(result.firebaseUser.uid, 'uid_first_attempt');
    assert.equal(result.profileSyncDeferred, false);
    assert.equal(result.recoveredFromCurrentUser, false);

    // After interactive sign-in finishes, normal auth state changes are processed again
    activeInteractive = false;
    assert.equal(simulateOnAuthStateChanged(), 'processed');
    assert.equal(syncRequestId, reqId + 1);
  });

  it('recovers automatically when ensureUserProfile hits a transient permission/network error on the first try', async () => {
    let profileAttempts = 0;
    let tokenWarms = 0;

    const result = await executeGoogleSignInWithRecovery({
      signInWithPopup: async () => ({
        uid: 'uid_transient_retry',
        email: 'retry@example.com',
        getIdToken: async () => {
          tokenWarms += 1;
          return 'jwt_token';
        },
      }),
      getCurrentUser: () => null,
      ensureUserProfile: async (u) => {
        profileAttempts += 1;
        if (profileAttempts === 1) {
          throw { code: 'permission-denied', message: 'Missing or insufficient permissions.' };
        }
        return { ...buildFallbackCloudUserProfile(u), hasCompletedOnboarding: true };
      },
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });

    assert.equal(profileAttempts, 2);
    assert.equal(tokenWarms, 2);
    assert.equal(result.profileSyncDeferred, false);
    assert.equal(result.profile.hasCompletedOnboarding, true);
  });

  it('degrades gracefully to a fallback profile and schedules deferred sync instead of failing login if Firestore stays unreachable after OAuth succeeds', async () => {
    let profileAttempts = 0;
    let deferredUid: string | null = null;

    const result = await executeGoogleSignInWithRecovery({
      signInWithPopup: async () => ({
        uid: 'uid_offline_after_oauth',
        email: 'offline@example.com',
        displayName: 'Offline User',
      }),
      getCurrentUser: () => null,
      ensureUserProfile: async () => {
        profileAttempts += 1;
        throw { code: 'unavailable', message: 'The client is offline.' };
      },
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      scheduleDeferredProfileSync: (u) => {
        deferredUid = u.uid;
      },
      delay: async () => {},
    });

    assert.equal(profileAttempts, 2); // 1 initial + 1 bounded retry (no infinite loop)
    assert.equal(result.profileSyncDeferred, true);
    assert.equal(result.profile.uid, 'uid_offline_after_oauth');
    assert.equal(deferredUid, 'uid_offline_after_oauth');
  });

  it('recovers cleanly if signInWithPopup throws cancelled-popup-request while auth.currentUser is already signed in', async () => {
    const existingUser = {
      uid: 'uid_recovered_popup',
      email: 'recovered@example.com',
      displayName: 'Recovered User',
    };

    const result = await executeGoogleSignInWithRecovery({
      signInWithPopup: async () => {
        throw { code: 'auth/cancelled-popup-request', message: 'Popup cancelled' };
      },
      getCurrentUser: () => existingUser,
      waitAuthStateReady: async () => {},
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });

    assert.equal(result.recoveredFromCurrentUser, true);
    assert.equal(result.firebaseUser.uid, 'uid_recovered_popup');
    assert.equal(result.profileSyncDeferred, false);
  });

  it('rethrows popup error cleanly when user truly closed popup and auth.currentUser is null', async () => {
    await assert.rejects(
      () =>
        executeGoogleSignInWithRecovery({
          signInWithPopup: async () => {
            throw { code: 'auth/popup-closed-by-user', message: 'User closed popup' };
          },
          getCurrentUser: () => null,
          waitAuthStateReady: async () => {},
          ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
          buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
          delay: async () => {},
        }),
      (err: unknown) => classifyGoogleAuthError(err) === 'popup_closed'
    );
  });

  it('classifies Firebase Auth errors accurately and produces distinct Arabic & English copy', () => {
    assert.equal(classifyGoogleAuthError({ code: 'auth/popup-closed-by-user' }), 'popup_closed');
    assert.equal(classifyGoogleAuthError({ code: 'auth/popup-blocked' }), 'popup_blocked');
    assert.equal(
      classifyGoogleAuthError({ code: 'auth/cancelled-popup-request' }),
      'popup_cancelled'
    );
    assert.equal(
      classifyGoogleAuthError({ code: 'auth/network-request-failed' }),
      'network'
    );
    assert.equal(
      classifyGoogleAuthError({ code: 'auth/unauthorized-domain' }),
      'unauthorized_domain'
    );
    assert.equal(
      classifyGoogleAuthError({ code: 'auth/too-many-requests' }),
      'too_many_requests'
    );

    assert.equal(shouldAttemptCurrentUserRecovery({ code: 'auth/popup-blocked' }), false);
    assert.equal(shouldAttemptCurrentUserRecovery({ code: 'auth/unauthorized-domain' }), false);
    assert.equal(shouldAttemptCurrentUserRecovery({ code: 'auth/cancelled-popup-request' }), true);
    assert.equal(isTransientProfileSyncError({ code: 'unavailable' }), true);
    assert.equal(isTransientProfileSyncError({ code: 'auth/popup-blocked' }), false);

    const closedAr = formatDetailedGoogleAuthError({ code: 'auth/popup-closed-by-user' }, true);
    const blockedAr = formatDetailedGoogleAuthError({ code: 'auth/popup-blocked' }, true);
    const networkAr = formatDetailedGoogleAuthError({ code: 'auth/network-request-failed' }, true);
    const networkEn = formatDetailedGoogleAuthError({ code: 'auth/network-request-failed' }, false);

    assert.equal(closedAr.includes('إغلاق نافذة'), true);
    assert.equal(blockedAr.includes('النوافذ المنبثقة'), true);
    assert.equal(networkAr.includes('الإنترنت'), true);
    assert.equal(networkEn.includes('Network connection error'), true);
  });

  it('resolves account switch actions correctly on UID change, clearing pending mutations and dirty flag while forcing cloud-only restore', () => {
    const action = resolveAccountSwitchAction({
      previousUid: 'user_old_123',
      newUid: 'user_new_456',
      hasPendingLocalMutations: true,
      hasUnsyncedDirtyFlag: true,
    });

    assert.equal(action.isUidChanged, true);
    assert.equal(action.preserveLocalWalletMutations, false);
    assert.equal(action.shouldClearPendingMutations, true);
    assert.equal(action.shouldClearDirtyFlag, true);
  });

  it('wipes all previous-user personal state on UID change to a new account so zero User A data survives onboarding or uploads under User B UID', () => {
    const userAId = 'user_A_111';
    const userBId = 'user_B_222';
    const userATransactions: Transaction[] = [
      {
        id: 'tx_user_a_secret',
        workspaceId: 'personal',
        type: 'expense',
        amount: 5000,
        currency: 'EGP',
        walletId: 'w_user_a',
        categoryId: 'cat-food',
        notes: 'User A Confidential Expense',
        priority: 'essential',
        doesNotAffectBalance: false,
        date: '2026-12-10',
        time: '10:00',
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ];
    const userAWallet: Wallet = {
      id: 'w_user_a',
      name: 'User A Bank',
      currency: 'USD',
      initialBalance: 10000,
      balance: 5000,
      color: '#111111',
      icon: 'Wallet',
      isArchived: false,
      order: 1,
    };

    // 1. Account switch detector triggers immediate isolation & wipe when previousUid !== newUid
    assert.equal(shouldIsolateStateOnUidChange(userAId, userBId), true);
    assert.equal(
      shouldWipePersonalStateOnAccountSwitch({
        previousUid: userAId,
        newUid: userBId,
        postAction: 'start_onboarding',
      }),
      true
    );

    // Guest (null previousUid) -> first Google sign-in MUST NOT wipe
    assert.equal(shouldIsolateStateOnUidChange(null, userBId), false);
    assert.equal(
      shouldWipePersonalStateOnAccountSwitch({
        previousUid: null,
        newUid: userBId,
      }),
      false
    );

    // Same user re-auth / reload MUST NOT wipe
    assert.equal(shouldIsolateStateOnUidChange(userAId, userAId), false);
    assert.equal(
      shouldWipePersonalStateOnAccountSwitch({
        previousUid: userAId,
        newUid: userAId,
      }),
      false
    );

    // 2. Clean state built upon UID change strips all User A collections & settings (e.g. PIN, credits, budgets, tx)
    const wipedState = buildCleanPersonalStateForNewAccount({
      nextUser: {
        id: userBId,
        name: 'User B',
        email: 'userb@example.com',
        isLoggedIn: true,
      },
      defaultCategories: DEFAULT_CATEGORIES,
      cleanSettings: {
        ...DEFAULT_SETTINGS,
        language: 'ar',
      },
    });

    assert.equal(wipedState.user?.id, userBId);
    assert.equal(wipedState.hasCompletedOnboarding, false);
    assert.deepEqual(wipedState.transactions, []);
    assert.deepEqual(wipedState.wallets, []);
    assert.deepEqual(wipedState.budgets, []);
    assert.deepEqual(wipedState.debts, []);
    assert.deepEqual(wipedState.goals, []);
    assert.deepEqual(wipedState.templates, []);
    assert.deepEqual(wipedState.moneyCircles, []);
    assert.equal(wipedState.settings.appPin, undefined);
    assert.equal(wipedState.settings.isAppLockEnabled, false);

    // Post-wipe snapshot drives start_onboarding cleanly for brand-new User B
    const postAction = resolvePostGoogleSignInAction({
      hasCloudBackup: false,
      wasActiveGuest: false,
      hasLocalOnboarding: wipedState.hasCompletedOnboarding,
      localTransactionsCount: wipedState.transactions.length,
      sameSignedInUser: false,
      hasCloudOnboarding: false,
    });
    assert.equal(postAction, 'start_onboarding');

    // 3. Even if User B completes onboarding, User B only persists User B's brand-new wallet
    // and ZERO User A transactions/budgets/debts/goals/templates/wallets exist to upload under User B UID
    const userBWallet: Wallet = {
      id: 'w-primary',
      name: 'User B Wallet',
      currency: 'EGP',
      initialBalance: 200,
      balance: 200,
      color: '#3A605B',
      icon: 'Wallet',
      isArchived: false,
      order: 1,
    };
    const onboardingState = resolveCompleteOnboardingPersonalState({
      firstWallet: userBWallet,
      defaultCategories: DEFAULT_CATEGORIES,
      updatedSettings: { ...wipedState.settings, mainCurrency: 'EGP' },
    });

    assert.equal(onboardingState.hasCompletedOnboarding, true);
    assert.deepEqual(onboardingState.wallets, [userBWallet]);
    assert.deepEqual(onboardingState.transactions, []);
    assert.deepEqual(onboardingState.budgets, []);
    assert.deepEqual(onboardingState.debts, []);
    assert.deepEqual(onboardingState.goals, []);
    assert.deepEqual(onboardingState.templates, []);
    assert.deepEqual(onboardingState.moneyCircles, []);
    assert.equal(
      onboardingState.transactions.some((tx) => tx.id === userATransactions[0].id),
      false
    );
    assert.equal(
      onboardingState.wallets.some((w) => w.id === userAWallet.id),
      false
    );

    // 4. Even when switching to User B who has an empty cloud backup (0 tx), reconciling with
    // wiped state (NOT stale User A transactions) prevents zero-data guard from keeping User A txs
    const reconciledForUserB = reconcileWorkspaceTransactions([], wipedState.transactions, {
      activeWorkspaceId: 'personal',
      hasServerSnapshot: true,
    });
    assert.deepEqual(reconciledForUserB, []);
  });

  it('enforces structural guards in AppContext.tsx for account-switch wipe and onboarding isolation', () => {
    const appContextPath = path.resolve(process.cwd(), 'src/context/AppContext.tsx');
    const source = fs.readFileSync(appContextPath, 'utf8');

    // UID change must invoke wipePersonalStateOnAccountSwitch in both auth paths
    assert.equal(source.includes('shouldIsolateStateOnUidChange('), true);
    assert.equal(source.includes('wipePersonalStateOnAccountSwitch('), true);
    assert.equal(source.includes('buildCleanPersonalStateForNewAccount('), true);
    // completeOnboarding must reset collections via resolveCompleteOnboardingPersonalState
    assert.equal(source.includes('resolveCompleteOnboardingPersonalState('), true);
  });
});

describe('B17 Google sign-in webview detection & redirect fallback', () => {
  it('detects in-app webview user agents without misclassifying standard browsers', () => {
    const webviewUAs = [
      // Facebook iOS & Android
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 [FBAN/FBIOS;FBAV/455.0.0.0;FBBV/574208100;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/17.4]',
      'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/123.0.6312.99 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/458.0.0.48.92;]',
      // Instagram
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F79 Instagram 331.0.0.21.97 (iPhone15,2; iOS 17_5)',
      // WhatsApp
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 WhatsApp/24.7.76',
      // LINE
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Line/14.2.0/IAB',
      // Generic Android WebView (; wv)
      'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240205.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/122.0.6261.105 Mobile Safari/537.36',
      // TikTok
      'Mozilla/5.0 (Linux; Android 14; SM-A546B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/123.0.0.0 Mobile Safari/537.36 BytedanceWebview/d8a21c6',
    ];

    for (const ua of webviewUAs) {
      assert.equal(isInAppWebviewUserAgent(ua), true, `Expected webview UA to match: ${ua}`);
      assert.equal(selectGoogleAuthTransport(ua), 'redirect');
    }

    const normalBrowserUAs: Array<string | null | undefined> = [
      // Desktop Chrome
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      // Android Chrome
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.113 Mobile Safari/537.36',
      // iOS Safari
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      // iOS Chrome
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1',
      // Firefox
      'Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0',
      // Edge
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0',
      '',
      null,
      undefined,
    ];

    for (const ua of normalBrowserUAs) {
      assert.equal(
        isInAppWebviewUserAgent(ua),
        false,
        `Expected normal/empty UA NOT to match webview: ${String(ua)}`
      );
      assert.equal(selectGoogleAuthTransport(ua), 'popup');
    }
  });

  it('uses popup directly on normal browsers without triggering redirect when popup succeeds', async () => {
    let popupCalls = 0;
    let redirectCalls = 0;
    let markedPending = false;

    const result = await executeInteractiveGoogleSignIn({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.113 Mobile Safari/537.36',
      signInWithPopup: async () => {
        popupCalls += 1;
        return {
          uid: 'uid_normal_popup',
          email: 'popup@example.com',
          displayName: 'Popup User',
        };
      },
      signInWithRedirect: async () => {
        redirectCalls += 1;
      },
      markRedirectPending: () => {
        markedPending = true;
      },
      getCurrentUser: () => null,
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });

    assert.equal(popupCalls, 1);
    assert.equal(redirectCalls, 0);
    assert.equal(markedPending, false);
    assert.equal(result.status, 'completed');
    if (result.status === 'completed') {
      assert.equal(result.authMethod, 'popup');
      assert.equal(result.firebaseUser.uid, 'uid_normal_popup');
    }
  });

  it('chooses redirect immediately inside WhatsApp/Facebook/Instagram webviews without attempting popup', async () => {
    let popupCalls = 0;
    let redirectCalls = 0;
    let pendingMarked = false;
    let pendingCleared = false;

    const result = await executeInteractiveGoogleSignIn({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 WhatsApp/24.7.76',
      signInWithPopup: async () => {
        popupCalls += 1;
        throw new Error('should not call popup in webview');
      },
      signInWithRedirect: async () => {
        redirectCalls += 1;
      },
      markRedirectPending: () => {
        pendingMarked = true;
      },
      clearRedirectPending: () => {
        pendingCleared = true;
      },
      getCurrentUser: () => null,
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });

    assert.equal(popupCalls, 0);
    assert.equal(redirectCalls, 1);
    assert.equal(pendingMarked, true);
    assert.equal(pendingCleared, false);
    assert.deepEqual(result, { status: 'redirect_started', authMethod: 'redirect' });
  });

  it('falls back to redirect when popup is blocked, unsupported, or cancelled without currentUser, while preserving real user-cancel/network errors', async () => {
    const fallbackErrorCodes = [
      'auth/popup-blocked',
      'auth/operation-not-supported-in-this-environment',
      'auth/cancelled-popup-request',
    ];

    for (const code of fallbackErrorCodes) {
      let popupCalls = 0;
      let redirectCalls = 0;
      let pendingMarked = false;

      const res = await executeInteractiveGoogleSignIn({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        signInWithPopup: async () => {
          popupCalls += 1;
          throw { code, message: `Popup error: ${code}` };
        },
        signInWithRedirect: async () => {
          redirectCalls += 1;
        },
        markRedirectPending: () => {
          pendingMarked = true;
        },
        getCurrentUser: () => null,
        waitAuthStateReady: async () => {},
        ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
        buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
        delay: async () => {},
      });

      assert.equal(popupCalls, 1);
      assert.equal(redirectCalls, 1, `Expected redirect fallback for ${code}`);
      assert.equal(pendingMarked, true);
      assert.deepEqual(res, { status: 'redirect_started', authMethod: 'redirect' });
    }

    // If cancelled-popup-request still produced an authenticated currentUser, popup recovery wins (no redirect)
    let redirectOnRecoveredCalls = 0;
    const recoveredRes = await executeInteractiveGoogleSignIn({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      signInWithPopup: async () => {
        throw { code: 'auth/cancelled-popup-request', message: 'Popup cancelled' };
      },
      signInWithRedirect: async () => {
        redirectOnRecoveredCalls += 1;
      },
      getCurrentUser: () => ({ uid: 'uid_recovered_no_redirect', email: 'ok@example.com' }),
      waitAuthStateReady: async () => {},
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });
    assert.equal(redirectOnRecoveredCalls, 0);
    assert.equal(recoveredRes.status, 'completed');

    // Normal browser popup-closed-by-user / network / unauthorized-domain must NOT trigger redirect
    assert.equal(shouldFallbackToRedirectOnPopupError({ code: 'auth/popup-closed-by-user' }), false);
    assert.equal(shouldFallbackToRedirectOnPopupError({ code: 'auth/network-request-failed' }), false);
    assert.equal(shouldFallbackToRedirectOnPopupError({ code: 'auth/unauthorized-domain' }), false);

    let redirectOnUserClose = 0;
    await assert.rejects(
      () =>
        executeInteractiveGoogleSignIn({
          userAgent:
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          signInWithPopup: async () => {
            throw { code: 'auth/popup-closed-by-user', message: 'Closed' };
          },
          signInWithRedirect: async () => {
            redirectOnUserClose += 1;
          },
          getCurrentUser: () => null,
          waitAuthStateReady: async () => {},
          ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
          buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
          delay: async () => {},
        }),
      (err: unknown) => classifyGoogleAuthError(err) === 'popup_closed'
    );
    assert.equal(redirectOnUserClose, 0);

    // If signInWithRedirect itself fails, clear pending marker and rethrow
    let clearedAfterRedirectFailure = false;
    await assert.rejects(
      () =>
        executeInteractiveGoogleSignIn({
          userAgent: 'WhatsApp/24.7.76',
          signInWithPopup: async () => ({ uid: 'unused' }),
          signInWithRedirect: async () => {
            throw { code: 'auth/network-request-failed', message: 'Offline' };
          },
          clearRedirectPending: () => {
            clearedAfterRedirectFailure = true;
          },
          getCurrentUser: () => null,
          ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
          buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
          delay: async () => {},
        }),
      (err: unknown) => classifyGoogleAuthError(err) === 'network'
    );
    assert.equal(clearedAfterRedirectFailure, true);
  });

  it('handles getRedirectResult null, user completion, and error states without redirect loops and returns honest Arabic copy', async () => {
    // 1. No pending redirect result -> returns 'none' and clears stale pending flag
    let clearedOnNull = false;
    const noneResult = await resolveGoogleRedirectResultOnLoad({
      getRedirectResult: async () => null,
      clearRedirectPending: () => {
        clearedOnNull = true;
      },
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });
    assert.deepEqual(noneResult, { status: 'none' });
    assert.equal(clearedOnNull, true);

    // 2. Redirect returned a signed-in user -> completes profile sync identically to popup once
    let clearedOnSuccess = false;
    let profileSyncCalls = 0;
    const completedResult = await resolveGoogleRedirectResultOnLoad({
      getRedirectResult: async () => ({
        uid: 'uid_redirect_user',
        email: 'webview@example.com',
        displayName: 'WebView User',
        getIdToken: async () => 'redirect_jwt',
      }),
      clearRedirectPending: () => {
        clearedOnSuccess = true;
      },
      ensureUserProfile: async (u) => {
        profileSyncCalls += 1;
        return { ...buildFallbackCloudUserProfile(u), hasCompletedOnboarding: true };
      },
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });
    assert.equal(clearedOnSuccess, true);
    assert.equal(profileSyncCalls, 1);
    assert.equal(completedResult.status, 'completed');
    if (completedResult.status === 'completed') {
      assert.equal(completedResult.authMethod, 'redirect');
      assert.equal(completedResult.firebaseUser.uid, 'uid_redirect_user');
      assert.equal(completedResult.profile.hasCompletedOnboarding, true);
      assert.equal(completedResult.profileSyncDeferred, false);
    }

    // 3. Redirect failed -> clears pending marker, surfaces error (never loops), honest Arabic error message
    let clearedOnError = false;
    const errorResult = await resolveGoogleRedirectResultOnLoad({
      getRedirectResult: async () => {
        throw { code: 'auth/web-storage-unsupported', message: 'Storage blocked' };
      },
      clearRedirectPending: () => {
        clearedOnError = true;
      },
      ensureUserProfile: async (u) => buildFallbackCloudUserProfile(u),
      buildFallbackProfile: (u) => buildFallbackCloudUserProfile(u),
      delay: async () => {},
    });
    assert.equal(clearedOnError, true);
    assert.equal(errorResult.status, 'error');

    const storageBlockedAr = formatDetailedGoogleAuthError(
      { code: 'auth/web-storage-unsupported' },
      true
    );
    const redirectCancelledAr = formatDetailedGoogleAuthError(
      { code: 'auth/redirect-cancelled-by-user' },
      true
    );
    const redirectFailedAr = formatDetailedGoogleAuthError(
      { code: 'GOOGLE_REDIRECT_FAILED' },
      true
    );
    assert.equal(storageBlockedAr.includes('Chrome أو Safari'), true);
    assert.equal(redirectCancelledAr.includes('تم إلغاء تسجيل الدخول'), true);
    assert.equal(redirectFailedAr.includes('التحويل'), true);
  });

  it('tracks and expires redirect pending markers cleanly across storage', () => {
    const createMemoryStorage = (): Storage => {
      const map = new Map<string, string>();
      return {
        get length() {
          return map.size;
        },
        clear: () => map.clear(),
        getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
        key: (index: number) => Array.from(map.keys())[index] ?? null,
        removeItem: (key: string) => {
          map.delete(key);
        },
        setItem: (key: string, value: string) => {
          map.set(key, String(value));
        },
      };
    };

    const g = globalThis as { window?: unknown };
    const hadWindow = Object.prototype.hasOwnProperty.call(g, 'window');
    const prevWindow = g.window;

    try {
      g.window = {
        sessionStorage: createMemoryStorage(),
        localStorage: createMemoryStorage(),
      };

      const startMs = 1_700_000_000_000;
      assert.equal(hasGoogleRedirectPendingSync(startMs), false);
      markGoogleRedirectPendingSync(startMs);
      assert.equal(hasGoogleRedirectPendingSync(startMs + 60_000), true);

      // Expired (>10 min) automatically clears
      assert.equal(hasGoogleRedirectPendingSync(startMs + 11 * 60 * 1000), false);
      assert.equal(hasGoogleRedirectPendingSync(startMs + 60_000), false);

      // Explicit clear removes marker
      markGoogleRedirectPendingSync(startMs);
      assert.equal(hasGoogleRedirectPendingSync(startMs), true);
      clearGoogleRedirectPendingSync();
      assert.equal(hasGoogleRedirectPendingSync(startMs), false);
    } finally {
      if (hadWindow) {
        g.window = prevWindow;
      } else {
        delete g.window;
      }
    }
  });

  it('wires redirect sign-in and single startup getRedirectResult recovery in firebase.ts and AppContext.tsx', () => {
    const firebaseSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/firebase.ts'),
      'utf8'
    );
    const appContextSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
      'utf8'
    );

    // firebase.ts imports & wires signInWithRedirect + getRedirectResult + singleton consumePendingGoogleRedirectSignIn
    assert.equal(firebaseSource.includes('signInWithRedirect'), true);
    assert.equal(firebaseSource.includes('getRedirectResult'), true);
    assert.equal(/executeInteractiveGoogleSignIn\s*[<(]/.test(firebaseSource), true);
    assert.equal(/resolveGoogleRedirectResultOnLoad\s*[<(]/.test(firebaseSource), true);
    assert.equal(firebaseSource.includes('consumePendingGoogleRedirectSignIn'), true);

    // AppContext.tsx consumes redirect result once on load and routes both popup & redirect through shared finalizeSignedInGoogleUser
    assert.equal(appContextSource.includes('consumePendingGoogleRedirectSignIn('), true);
    assert.equal(appContextSource.includes('finalizeSignedInGoogleUser'), true);
    assert.equal(appContextSource.includes('hasConsumedRedirectOnLoadRef'), true);
    assert.equal(appContextSource.includes("authOutcome.status === 'redirect_started'"), true);
  });
});


