/**
 * In-App Notification Pre-Permission Prompt State, Trigger & Persistence Helpers
 *
 * Pure, deterministic helpers shared by NotificationPermissionPrompt, Navbar,
 * SettingsModal, AppContext, and automated tests.
 *
 * Scoping follows the same per-account / guest isolation convention as
 * `raseediCredits.ts` (`<prefix>:<uid>` or `<prefix>:guest`) so one user's
 * dismissal or prompt state never leaks to another account on the same device.
 */

export const NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX = 'raseedi_notif_prompt_v1';

export type NotificationPermissionStatus =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export type NotificationPromptOutcome =
  | 'none'
  | 'shown'
  | 'dismissed'
  | 'granted'
  | 'denied'
  | 'unsupported';

export type NotificationPromptTrigger = 'first_expense' | 'reminders_open';

export interface NotificationPromptRecord {
  version: 1;
  shown: boolean;
  outcome: NotificationPromptOutcome;
  trigger?: NotificationPromptTrigger;
  updatedAt: number;
}

export interface NotificationPromptStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const NOTIFICATION_PROMPT_COPY = {
  ar: {
    title: 'تفعيل تذكيرات رصيدي؟',
    body: 'ننبّهك بهدوء بمواعيد الديون والأقساط وتجاوز الميزانية وتذكير التسجيل اليومي — بدون إزعاج.',
    primaryAction: 'تفعيل التذكيرات',
    enablingAction: 'جاري طلب الإذن...',
    dismissAction: 'ليس الآن',
    grantedStatus: 'تم تفعيل التذكيرات بنجاح.',
    deniedNote:
      'تم رفض إذن الإشعارات من المتصفح أو الجهاز — تذكيراتك ستظل تعمل داخل التطبيق بشكل طبيعي.',
    unsupportedNote:
      'هذا المتصفح لا يدعم الإشعارات الخارجية — تذكيراتك ستظل تعمل داخل التطبيق بشكل طبيعي.',
    dismissedNote: 'لا مشكلة — تذكيراتك متاحة دائماً داخل التطبيق.',
    settingsDeniedNote:
      'الإشعارات الخارجية محظورة من إعدادات المتصفح أو الجهاز. تذكيراتك داخل التطبيق ما زالت تعمل بالكامل، ويمكنك السماح بها يدوياً من إعدادات المتصفح.',
    settingsUnsupportedNote:
      'المتصفح الحالي لا يدعم إشعارات الجهاز. تذكيراتك ستظل تعمل داخل التطبيق بشكل طبيعي.',
    settingsEnableAction: 'تفعيل إشعارات الجهاز',
    navbarDeniedNote:
      'الإشعارات الخارجية محظورة — تذكيراتك تعمل داخل التطبيق.',
    navbarUnsupportedNote:
      'الإشعارات الخارجية غير مدعومة هنا — تذكيراتك تعمل داخل التطبيق.',
    closeLabel: 'إغلاق',
  },
  en: {
    title: 'Enable Raseedi reminders?',
    body: 'Get calm alerts for upcoming debts, budget limits, and daily expense logging — no spam.',
    primaryAction: 'Enable reminders',
    enablingAction: 'Requesting permission...',
    dismissAction: 'Not now',
    grantedStatus: 'Reminders enabled.',
    deniedNote:
      'Notification permission was denied — your in-app reminders will keep working normally.',
    unsupportedNote:
      'This browser does not support external notifications — your in-app reminders will keep working normally.',
    dismissedNote: 'No problem — your reminders are always available inside the app.',
    settingsDeniedNote:
      'External notifications are blocked in browser/device settings. In-app reminders remain fully active; you can re-enable them manually in browser settings.',
    settingsUnsupportedNote:
      'This browser does not support device notifications. In-app reminders remain fully active.',
    settingsEnableAction: 'Enable device alerts',
    navbarDeniedNote:
      'External alerts are blocked — in-app reminders stay active.',
    navbarUnsupportedNote:
      'External alerts are unsupported here — in-app reminders stay active.',
    closeLabel: 'Close',
  },
} as const;

export function getNotificationPromptScopeId(userId?: string | null): string {
  return userId && userId.trim() ? userId.trim() : 'guest';
}

export function buildNotificationPromptStorageKey(userId?: string | null): string {
  return `${NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX}:${getNotificationPromptScopeId(userId)}`;
}

export function isNotificationPromptStorageKey(key: string): boolean {
  return (
    key === NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX ||
    key.startsWith(`${NOTIFICATION_PROMPT_STORAGE_KEY_PREFIX}:`)
  );
}

export function createDefaultNotificationPromptRecord(): NotificationPromptRecord {
  return {
    version: 1,
    shown: false,
    outcome: 'none',
    updatedAt: 0,
  };
}

function isValidOutcome(value: unknown): value is NotificationPromptOutcome {
  return (
    value === 'none' ||
    value === 'shown' ||
    value === 'dismissed' ||
    value === 'granted' ||
    value === 'denied' ||
    value === 'unsupported'
  );
}

function isValidTrigger(value: unknown): value is NotificationPromptTrigger {
  return value === 'first_expense' || value === 'reminders_open';
}

export function readNotificationPromptState(
  storage: NotificationPromptStorageLike | null | undefined,
  userId?: string | null
): NotificationPromptRecord {
  if (!storage) return createDefaultNotificationPromptRecord();
  const key = buildNotificationPromptStorageKey(userId);
  try {
    const raw = storage.getItem(key);
    if (!raw) return createDefaultNotificationPromptRecord();
    const parsed = JSON.parse(raw) as Partial<NotificationPromptRecord>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultNotificationPromptRecord();
    }
    const outcome = isValidOutcome(parsed.outcome) ? parsed.outcome : 'none';
    const trigger = isValidTrigger(parsed.trigger) ? parsed.trigger : undefined;
    const shown = Boolean(parsed.shown) || outcome !== 'none';
    const updatedAt =
      typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : 0;
    return {
      version: 1,
      shown,
      outcome,
      ...(trigger ? { trigger } : {}),
      updatedAt,
    };
  } catch {
    return createDefaultNotificationPromptRecord();
  }
}

export function writeNotificationPromptState(
  storage: NotificationPromptStorageLike | null | undefined,
  userId: string | null | undefined,
  patch: Partial<Omit<NotificationPromptRecord, 'version'>> & {
    outcome?: NotificationPromptOutcome;
    shown?: boolean;
    trigger?: NotificationPromptTrigger;
    updatedAt?: number;
  }
): NotificationPromptRecord {
  const prev = readNotificationPromptState(storage, userId);
  const nextOutcome = patch.outcome ?? prev.outcome;
  const next: NotificationPromptRecord = {
    version: 1,
    shown: Boolean(patch.shown ?? prev.shown) || nextOutcome !== 'none',
    outcome: nextOutcome,
    ...(patch.trigger ?? prev.trigger ? { trigger: patch.trigger ?? prev.trigger } : {}),
    updatedAt:
      typeof patch.updatedAt === 'number' && Number.isFinite(patch.updatedAt)
        ? patch.updatedAt
        : Date.now(),
  };

  if (storage) {
    try {
      storage.setItem(buildNotificationPromptStorageKey(userId), JSON.stringify(next));
    } catch {
      // Storage quota/privacy errors must never break reminder UX
    }
  }
  return next;
}

export function shouldShowNotificationPrimer(params: {
  record: NotificationPromptRecord;
  permissionStatus: NotificationPermissionStatus;
  hasTriggerFired: boolean;
  isMainShellReady: boolean;
}): boolean {
  const { record, permissionStatus, hasTriggerFired, isMainShellReady } = params;
  if (!isMainShellReady) return false;
  if (!hasTriggerFired) return false;
  if (permissionStatus !== 'default') return false;
  if (record.shown || record.outcome !== 'none') return false;
  return true;
}

export function resolveOutcomeFromPermission(
  permission: NotificationPermissionStatus
): NotificationPromptOutcome {
  if (permission === 'granted') return 'granted';
  if (permission === 'denied') return 'denied';
  if (permission === 'unsupported') return 'unsupported';
  return 'dismissed';
}

/**
 * In-app reminders (list, badges, Smart Alerts) remain enabled regardless of
 * external notification permission outcome.
 */
export function shouldKeepInAppRemindersEnabled(
  _permission: NotificationPermissionStatus
): boolean {
  return true;
}

export function hasUserAddedFirstExpense(
  previousExpenseCount: number,
  newTransactionType: string
): boolean {
  return previousExpenseCount === 0 && newTransactionType === 'expense';
}

export function getBrowserLocalStorageSafe(): NotificationPromptStorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}
