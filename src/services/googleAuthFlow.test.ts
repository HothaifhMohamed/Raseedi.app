import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCleanPersonalStateForNewAccount,
  buildFallbackCloudUserProfile,
  classifyGoogleAuthError,
  executeGoogleSignInWithRecovery,
  formatDetailedGoogleAuthError,
  isTransientProfileSyncError,
  resolveAccountSwitchAction,
  resolveCompleteOnboardingPersonalState,
  shouldAttemptCurrentUserRecovery,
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

