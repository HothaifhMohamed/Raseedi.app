import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildNotificationPromptStorageKey,
  createDefaultNotificationPromptRecord,
  getNotificationPromptScopeId,
  hasUserAddedFirstExpense,
  isNotificationPromptStorageKey,
  NOTIFICATION_PROMPT_COPY,
  NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX,
  readNotificationPromptState,
  resolveOutcomeFromPermission,
  shouldKeepInAppRemindersEnabled,
  shouldShowNotificationPrimer,
  writeNotificationPromptState,
  type NotificationPromptStorageLike,
} from './notificationPrompt';
import {
  buildAppNotifications,
  requestBrowserNotificationPermission,
  requestPlatformNotificationPermission,
} from './notifications';
import { DEFAULT_SETTINGS, shouldPreserveLocalStorageKeyOnLogout } from './db';

function createMemoryStorage(): NotificationPromptStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function readSource(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function withMockedWindowNotification<T>(
  mock:
    | {
        permission: 'granted' | 'denied' | 'default';
        requestPermission: () => Promise<'granted' | 'denied' | 'default'>;
      }
    | undefined,
  fn: () => Promise<T>
): Promise<T> {
  const g = globalThis as unknown as { window?: unknown; Notification?: unknown };
  const prevWindow = g.window;
  const prevNotification = g.Notification;
  if (mock) {
    const win = { Notification: mock };
    g.window = win;
    g.Notification = mock;
  } else {
    g.window = {};
    delete g.Notification;
  }
  return fn().finally(() => {
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
    if (prevNotification === undefined) delete g.Notification;
    else g.Notification = prevNotification;
  });
}

test('shouldShowNotificationPrimer never fires before trigger, during onboarding/loading, or repeatedly', () => {
  const fresh = createDefaultNotificationPromptRecord();

  // Cold start / landing / onboarding
  assert.equal(
    shouldShowNotificationPrimer({
      record: fresh,
      permissionStatus: 'default',
      hasTriggerFired: false,
      isMainShellReady: true,
    }),
    false
  );
  assert.equal(
    shouldShowNotificationPrimer({
      record: fresh,
      permissionStatus: 'default',
      hasTriggerFired: true,
      isMainShellReady: false,
    }),
    false
  );

  // Eligible once main shell is ready, trigger fired, permission is default, and never shown
  assert.equal(
    shouldShowNotificationPrimer({
      record: fresh,
      permissionStatus: 'default',
      hasTriggerFired: true,
      isMainShellReady: true,
    }),
    true
  );

  // Blocked after shown or any recorded outcome
  for (const outcome of ['shown', 'dismissed', 'granted', 'denied', 'unsupported'] as const) {
    assert.equal(
      shouldShowNotificationPrimer({
        record: { version: 1, shown: true, outcome, updatedAt: 1000 },
        permissionStatus: 'default',
        hasTriggerFired: true,
        isMainShellReady: true,
      }),
      false
    );
  }
});

test('shouldShowNotificationPrimer respects existing OS/browser granted, denied, and unsupported states', () => {
  const fresh = createDefaultNotificationPromptRecord();

  for (const permissionStatus of ['granted', 'denied', 'unsupported'] as const) {
    assert.equal(
      shouldShowNotificationPrimer({
        record: fresh,
        permissionStatus,
        hasTriggerFired: true,
        isMainShellReady: true,
      }),
      false
    );
  }
});

test('hasUserAddedFirstExpense triggers only on the first expense entry', () => {
  assert.equal(hasUserAddedFirstExpense(0, 'expense'), true);
  assert.equal(hasUserAddedFirstExpense(0, 'income'), false);
  assert.equal(hasUserAddedFirstExpense(0, 'transfer'), false);
  assert.equal(hasUserAddedFirstExpense(1, 'expense'), false);
  assert.equal(hasUserAddedFirstExpense(5, 'expense'), false);
});

test('one-tap permission helper invokes Notification.requestPermission only when default and handles unsupported/throw safely', async () => {
  let calls = 0;
  await withMockedWindowNotification(
    {
      permission: 'default',
      requestPermission: async () => {
        calls += 1;
        return 'granted';
      },
    },
    async () => {
      const result = await requestPlatformNotificationPermission();
      assert.equal(result, 'granted');
      assert.equal(calls, 1);
    }
  );

  // Already granted: must NOT re-prompt
  calls = 0;
  await withMockedWindowNotification(
    {
      permission: 'granted',
      requestPermission: async () => {
        calls += 1;
        return 'granted';
      },
    },
    async () => {
      const result = await requestBrowserNotificationPermission();
      assert.equal(result, 'granted');
      assert.equal(calls, 0);
    }
  );

  // Already denied: must NOT re-prompt
  calls = 0;
  await withMockedWindowNotification(
    {
      permission: 'denied',
      requestPermission: async () => {
        calls += 1;
        return 'denied';
      },
    },
    async () => {
      const result = await requestBrowserNotificationPermission();
      assert.equal(result, 'denied');
      assert.equal(calls, 0);
    }
  );

  // Unsupported browser
  await withMockedWindowNotification(undefined, async () => {
    const result = await requestPlatformNotificationPermission();
    assert.equal(result, 'unsupported');
  });

  // Exception thrown by requestPermission falls back safely to denied
  await withMockedWindowNotification(
    {
      permission: 'default',
      requestPermission: async () => {
        throw new Error('blocked');
      },
    },
    async () => {
      const result = await requestBrowserNotificationPermission();
      assert.equal(result, 'denied');
    }
  );
});

test('denied, dismissed, and unsupported states keep in-app reminders fully active', () => {
  for (const status of ['granted', 'denied', 'default', 'unsupported'] as const) {
    assert.equal(shouldKeepInAppRemindersEnabled(status), true);
  }
  assert.equal(resolveOutcomeFromPermission('granted'), 'granted');
  assert.equal(resolveOutcomeFromPermission('denied'), 'denied');
  assert.equal(resolveOutcomeFromPermission('unsupported'), 'unsupported');
  assert.equal(resolveOutcomeFromPermission('default'), 'dismissed');

  // Verify buildAppNotifications still emits daily + debt reminders independent of browser permission
  const now = new Date('2026-12-21T10:00:00Z');
  const notifications = buildAppNotifications({
    budgets: [],
    transactions: [],
    debts: [
      {
        id: 'd1',
        type: 'owed_to_me',
        personName: 'Ahmed',
        totalAmount: 500,
        paidAmount: 0,
        currency: 'EGP',
        dueDate: '2026-12-22',
        payments: [],
        isSettled: false,
        createdAt: now.getTime(),
      },
    ],
    settings: {
      ...DEFAULT_SETTINGS,
      notificationsEnabled: true,
      debtRemindersEnabled: true,
      budgetAlertsEnabled: true,
    },
    now,
  });
  assert.ok(notifications.some((n) => n.type === 'daily_reminder'));
  assert.ok(notifications.some((n) => n.type === 'debt_due'));
});

test('persistence is strictly isolated per user/guest and preserved across logout', () => {
  const storage = createMemoryStorage();

  assert.equal(getNotificationPromptScopeId(null), 'guest');
  assert.equal(getNotificationPromptScopeId('   '), 'guest');
  assert.equal(getNotificationPromptScopeId(' user-1 '), 'user-1');

  const keyA = buildNotificationPromptStorageKey('user-a');
  const keyB = buildNotificationPromptStorageKey('user-b');
  const keyGuest = buildNotificationPromptStorageKey(null);
  assert.equal(keyA, `${NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX}:user-a`);
  assert.equal(keyB, `${NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX}:user-b`);
  assert.equal(keyGuest, `${NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX}:guest`);

  // User A dismisses after first expense
  writeNotificationPromptState(storage, 'user-a', {
    shown: true,
    outcome: 'dismissed',
    trigger: 'first_expense',
    updatedAt: 1700000000000,
  });

  // User A will NOT be prompted again
  assert.equal(
    shouldShowNotificationPrimer({
      record: readNotificationPromptState(storage, 'user-a'),
      permissionStatus: 'default',
      hasTriggerFired: true,
      isMainShellReady: true,
    }),
    false
  );

  // User B and Guest are unaffected and remain eligible
  assert.equal(
    shouldShowNotificationPrimer({
      record: readNotificationPromptState(storage, 'user-b'),
      permissionStatus: 'default',
      hasTriggerFired: true,
      isMainShellReady: true,
    }),
    true
  );
  assert.equal(
    shouldShowNotificationPrimer({
      record: readNotificationPromptState(storage, null),
      permissionStatus: 'default',
      hasTriggerFired: true,
      isMainShellReady: true,
    }),
    true
  );

  // Logout cleanup keeps per-account keys isolated
  assert.equal(isNotificationPromptStorageKey(keyA), true);
  assert.equal(isNotificationPromptStorageKey(keyGuest), true);
  assert.equal(shouldPreserveLocalStorageKeyOnLogout(keyA), true);
  assert.equal(shouldPreserveLocalStorageKeyOnLogout(keyGuest), true);
  assert.equal(shouldPreserveLocalStorageKeyOnLogout('raseedi_settings_v1'), false);

  // Corrupted JSON falls back cleanly without throwing
  storage.setItem(keyB, '{broken-json');
  assert.deepEqual(readNotificationPromptState(storage, 'user-b'), createDefaultNotificationPromptRecord());
});

test('UI wiring contracts: single shared primer, no duplicate Navbar prompt, direct one-tap call, and reduced-motion/RTL accessibility', () => {
  const appSrc = readSource('src/App.tsx');
  const appContextSrc = readSource('src/context/AppContext.tsx');
  const navbarSrc = readSource('src/components/Navbar.tsx');
  const settingsSrc = readSource('src/components/more/SettingsModal.tsx');
  const debtsSrc = readSource('src/components/debts/DebtsPage.tsx');
  const promptSrc = readSource('src/components/common/NotificationPermissionPrompt.tsx');

  // Mounted once in MainLayout
  assert.ok(appSrc.includes('<NotificationPermissionPrompt isMainShellReady={isMainShellReady} />'));

  // Triggered on first expense in AppContext and on reminders/debts open
  assert.ok(appContextSrc.includes('hasUserAddedFirstExpense(previousExpenseCount, newTx.type)'));
  assert.ok(appContextSrc.includes("triggerNotificationPrompt('first_expense')"));
  assert.ok(navbarSrc.includes("triggerNotificationPrompt('reminders_open')"));
  assert.ok(debtsSrc.includes("triggerNotificationPrompt('reminders_open')"));

  // Duplicate unpersisted Navbar prompt removed; honest fallback note present
  assert.equal(navbarSrc.includes('تفعيل إشعارات المتصفح للتنبيهات؟'), false);
  assert.ok(navbarSrc.includes('navbar-notifications-status-note'));

  // SettingsModal respects denied/unsupported without re-prompting and provides honest note
  assert.ok(settingsSrc.includes('if (checked && notifPerm === \'default\')'));
  assert.ok(settingsSrc.includes('settings-notifications-fallback-note'));
  assert.ok(settingsSrc.includes('settings-enable-notifications-btn'));

  // Shared prompt component uses one-tap call, RTL, aria-live, reduced-motion, and ad suppression
  assert.ok(promptSrc.includes('const permissionPromise = requestPlatformNotificationPermission();'));
  assert.ok(promptSrc.includes('aria-live="polite"'));
  assert.ok(promptSrc.includes('usePrefersReducedMotion()'));
  assert.ok(promptSrc.includes("useAdSuppressingOverlay('notification-permission-prompt'"));
  assert.equal(NOTIFICATION_PROMPT_COPY.ar.primaryAction, 'تفعيل التذكيرات');
  assert.equal(NOTIFICATION_PROMPT_COPY.ar.dismissAction, 'ليس الآن');
});
