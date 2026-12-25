/**
 * Pure, deterministic helpers for Raseedi Admin Gaps (items 1–8):
 * 1. Signup day & account age formatting (backfill-safe: unknown -> '—')
 * 2. Bounded server-side search, sort, filter & pagination (no regex injection)
 * 3. Append-only admin audit log entry builder (zero secrets / financial data)
 * 4. Ban / disable validation (blocks self & primary admin, requires reason)
 * 5. Last-login 1-hour throttle & active 7d / 30d counts
 * 6. Feature kill switches (defaults preserve current behavior, fail-safe)
 * 7. Privacy-safe error log sanitization & pseudonymous actor hashing
 * 8. Safe read-only user summary builder (replaces unsafe impersonation)
 */

export const ADMIN_USERS_MAX_SCAN = 500;
export const ADMIN_USERS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USERS_MAX_PAGE_SIZE = 100;
export const ADMIN_SEARCH_MAX_LENGTH = 80;
export const ADMIN_LAST_LOGIN_THROTTLE_MS = 60 * 60 * 1000; // 1 hour
export const ADMIN_BAN_REASON_MIN_LENGTH = 3;
export const ADMIN_BAN_REASON_MAX_LENGTH = 240;
export const ADMIN_ERROR_MESSAGE_MAX_LENGTH = 240;
export const ADMIN_ERROR_LOG_MAX_MEMORY = 250;
export const ADMIN_AUDIT_LOG_MAX_MEMORY = 300;
export const ADMIN_AUDIT_DEFAULT_PAGE_SIZE = 25;
export const ADMIN_AUDIT_MAX_PAGE_SIZE = 100;
export const DAY_MS = 24 * 60 * 60 * 1000;

export type AdminUserSortKey =
  | 'signup_desc'
  | 'signup_asc'
  | 'last_login_desc'
  | 'plan_desc'
  | 'email_asc';

export type AdminUserStatusFilter = 'all' | 'active' | 'disabled' | 'pro' | 'free';

export interface AdminUserLike {
  uid: string;
  email: string;
  displayName?: string;
  hasCompletedOnboarding?: boolean;
  isAdmin?: boolean;
  isPro: boolean;
  proActive?: boolean;
  planTier?: string;
  billingCycle?: string;
  startedAt?: number | null;
  expiresAt?: number | null;
  proExpiresAt?: number | null;
  createdAt?: number | null;
  registeredAt?: number | null;
  lastSyncedAt?: number | null;
  lastLoginAt?: number | null;
  disabled?: boolean;
  disabledAt?: number | null;
  disabledReason?: string | null;
  disabledByUid?: string | null;
  hasUsedBusinessTrial?: boolean;
  orgCount?: number;
}

export interface AdminUsersQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  sort?: AdminUserSortKey | string;
  status?: AdminUserStatusFilter | string;
  signupFromMs?: number | null;
  signupToMs?: number | null;
}

export interface AdminActiveCounts {
  totalScanned: number;
  active7d: number;
  active30d: number;
  disabledCount: number;
  proCount: number;
}

export interface AdminUsersPageResult<T extends AdminUserLike> {
  users: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: AdminActiveCounts;
}

export type AdminAuditAction =
  | 'user_subscription_update'
  | 'user_disable'
  | 'user_enable'
  | 'org_subscription_update'
  | 'feature_flags_update'
  | 'launch_offer_update'
  | 'admin_pin_change';

export interface AdminAuditEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: AdminAuditAction;
  targetType: 'user' | 'organization' | 'feature_flags' | 'launch_offer' | 'admin_security';
  targetUid: string;
  beforeSummary: string;
  afterSummary: string;
  reason: string;
  timestampMs: number;
}

export interface FeatureFlags {
  receiptScanEnabled: boolean;
  rewardedAdsEnabled: boolean;
  /**
   * Kill-switch for server-side launch-offer evaluation.
   * Defaults to `false` (and enabling it never turns on the launch offer itself
   * unless the separate launch-offer config explicitly has `enabled: true`).
   */
  launchOfferEvalEnabled: boolean;
  academyTemplateEnabled: boolean;
  pushNotificationsEnabled: boolean;
  downloadsPageEnabled: boolean;
  updatedAtMs?: number | null;
  updatedByUid?: string | null;
}

export const FEATURE_FLAG_KEYS = [
  'receiptScanEnabled',
  'rewardedAdsEnabled',
  'launchOfferEvalEnabled',
  'academyTemplateEnabled',
  'pushNotificationsEnabled',
  'downloadsPageEnabled',
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

/**
 * Defaults preserve current app behavior cleanly.
 * Launch offer remains OFF (`enabled: false` in launchOffer config,
 * and `launchOfferEvalEnabled: false` here as a double safety belt).
 */
export const DEFAULT_FEATURE_FLAGS: Readonly<FeatureFlags> = Object.freeze({
  receiptScanEnabled: true,
  rewardedAdsEnabled: true,
  launchOfferEvalEnabled: false,
  academyTemplateEnabled: true,
  pushNotificationsEnabled: true,
  downloadsPageEnabled: true,
  updatedAtMs: null,
  updatedByUid: null,
});

export interface FeatureFlagMeta {
  key: FeatureFlagKey;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  defaultValue: boolean;
}

export const FEATURE_FLAG_METADATA: ReadonlyArray<FeatureFlagMeta> = Object.freeze([
  {
    key: 'receiptScanEnabled',
    labelAr: 'مسح الفواتير بالذكاء الاصطناعي',
    labelEn: 'AI Receipt Scanning',
    descAr: 'إيقاف أو تشغيل تحليل الفواتير عبر الخادم.',
    descEn: 'Toggle server-side receipt scanning.',
    defaultValue: true,
  },
  {
    key: 'rewardedAdsEnabled',
    labelAr: 'إعلانات المكافآت',
    labelEn: 'Rewarded Ads',
    descAr: 'إيقاف أو تشغيل نافذة إعلان المكافأة مقابل النقاط.',
    descEn: 'Toggle the rewarded ad credits modal.',
    defaultValue: true,
  },
  {
    key: 'launchOfferEvalEnabled',
    labelAr: 'تقييم عرض الإطلاق',
    labelEn: 'Launch Offer Evaluation',
    descAr: 'مفتاح أمان فقط — لا يفعّل العرض وحده ما لم يكن مفعّلاً في إعدادات العرض.',
    descEn: 'Safety kill switch only — does not enable the offer unless offer config is enabled.',
    defaultValue: false,
  },
  {
    key: 'academyTemplateEnabled',
    labelAr: 'قالب الأكاديمية',
    labelEn: 'Academy Template',
    descAr: 'إيقاف أو تشغيل معاينة قالب الأكاديمية واستقبال مدفوعاته.',
    descEn: 'Toggle Academy template preview and payment webhook ingestion.',
    defaultValue: true,
  },
  {
    key: 'pushNotificationsEnabled',
    labelAr: 'إشعارات الدفع',
    labelEn: 'Push Notifications',
    descAr: 'إيقاف أو تشغيل طلبات الإشعارات الفورية على الأجهزة.',
    descEn: 'Toggle native push notification permission requests.',
    defaultValue: true,
  },
  {
    key: 'downloadsPageEnabled',
    labelAr: 'صفحة تحميل أندرويد',
    labelEn: 'Android Downloads Page',
    descAr: 'إيقاف أو تشغيل روابط تنزيل التطبيق في صفحة التحميل والقائمة.',
    descEn: 'Toggle public Android APK download links and CTA.',
    defaultValue: true,
  },
]);

export type ErrorLogSource = 'client' | 'server';

export interface AdminErrorLogEntry {
  id: string;
  timestampMs: number;
  source: ErrorLogSource;
  code: string;
  message: string;
  route: string;
  appVersion: string;
  /** Pseudonymous truncated hash of UID only — never email, name, or raw UID. */
  actorHash: string;
  count: number;
}

export interface SafeUserSummary {
  uid: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  disabled: boolean;
  disabledAt: number | null;
  disabledReason: string | null;
  isPro: boolean;
  planTier: string;
  billingCycle: string;
  startedAt: number | null;
  expiresAt: number | null;
  signupAt: number | null;
  accountAgeDays: number | null;
  lastLoginAt: number | null;
  lastSyncedAt: number | null;
  hasCompletedOnboarding: boolean;
  hasUsedBusinessTrial: boolean;
  orgCount: number | null;
  backupMeta: {
    hasBackup: boolean;
    totalTransactions: number | null;
    walletsCount: number | null;
    categoriesCount: number | null;
    budgetsCount: number | null;
    debtsCount: number | null;
    goalsCount: number | null;
    updatedAtMs: number | null;
  };
  impersonationSupported: false;
  impersonationNote: string;
}

/**
 * Safely normalizes numbers (ms or seconds), Firestore Timestamps, Date objects, or ISO strings.
 * Returns `null` when unknown — never fabricates a date.
 */
export function normalizeTimestampMs(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    // Heuristic: epoch seconds (< 1e11) vs epoch ms (>= 1e11)
    return raw < 100_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (raw instanceof Date) {
    const ms = raw.getTime();
    return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
  }
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw.trim());
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
  }
  if (typeof raw === 'object') {
    const obj = raw as {
      toMillis?: () => number;
      seconds?: unknown;
      _seconds?: unknown;
      nanoseconds?: unknown;
      _nanoseconds?: unknown;
    };
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = obj.toMillis();
        return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
      } catch {
        return null;
      }
    }
    const secs =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
          ? obj._seconds
          : null;
    if (secs !== null && Number.isFinite(secs) && secs >= 0) {
      const nanos =
        typeof obj.nanoseconds === 'number'
          ? obj.nanoseconds
          : typeof obj._nanoseconds === 'number'
            ? obj._nanoseconds
            : 0;
      const ms = Math.round(secs * 1000 + nanos / 1_000_000);
      return ms > 0 ? ms : null;
    }
  }
  return null;
}

export function resolveSignupTimestampMs(user: {
  registeredAt?: unknown;
  createdAt?: unknown;
}): number | null {
  return normalizeTimestampMs(user.registeredAt) ?? normalizeTimestampMs(user.createdAt);
}

export function computeAccountAgeDays(signupMs: unknown, nowMs: number = Date.now()): number | null {
  const normalized = normalizeTimestampMs(signupMs);
  if (normalized === null || !Number.isFinite(nowMs)) return null;
  const diff = nowMs - normalized;
  if (diff < 0) return 0;
  return Math.floor(diff / DAY_MS);
}

export function formatSignupDate(
  signupMs: unknown,
  locale: 'ar' | 'en' = 'ar'
): string {
  const normalized = normalizeTimestampMs(signupMs);
  if (normalized === null) return '—';
  try {
    return new Date(normalized).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(normalized).toISOString().slice(0, 10);
  }
}

export function formatLastLogin(
  lastLoginMs: unknown,
  locale: 'ar' | 'en' = 'ar',
  nowMs: number = Date.now()
): string {
  const normalized = normalizeTimestampMs(lastLoginMs);
  if (normalized === null) return '—';
  const diff = Math.max(0, nowMs - normalized);
  if (diff < 60_000) return locale === 'ar' ? 'الآن' : 'Just now';
  if (diff < 3_600_000) {
    const mins = Math.floor(diff / 60_000);
    return locale === 'ar' ? `منذ ${mins} د` : `${mins}m ago`;
  }
  if (diff < DAY_MS) {
    const hrs = Math.floor(diff / 3_600_000);
    return locale === 'ar' ? `منذ ${hrs} س` : `${hrs}h ago`;
  }
  const days = Math.floor(diff / DAY_MS);
  if (days <= 30) {
    return locale === 'ar' ? `منذ ${days} يوم` : `${days}d ago`;
  }
  return formatSignupDate(normalized, locale);
}

export function sanitizeAdminSearchQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, ADMIN_SEARCH_MAX_LENGTH).toLowerCase();
}

export function clampPageSize(
  raw: unknown,
  fallback: number = ADMIN_USERS_DEFAULT_PAGE_SIZE,
  max: number = ADMIN_USERS_MAX_PAGE_SIZE
): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(max, Math.max(1, Math.floor(num)));
}

export function clampPage(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.max(1, Math.floor(num));
}

export function computeActiveUserCounts(
  users: ReadonlyArray<AdminUserLike>,
  nowMs: number = Date.now()
): AdminActiveCounts {
  const cut7 = nowMs - 7 * DAY_MS;
  const cut30 = nowMs - 30 * DAY_MS;
  let active7d = 0;
  let active30d = 0;
  let disabledCount = 0;
  let proCount = 0;

  for (const u of users) {
    if (u.disabled) disabledCount += 1;
    if (u.isPro || u.proActive) proCount += 1;
    const seen = normalizeTimestampMs(u.lastLoginAt);
    if (seen !== null) {
      if (seen >= cut7) active7d += 1;
      if (seen >= cut30) active30d += 1;
    }
  }

  return {
    totalScanned: users.length,
    active7d,
    active30d,
    disabledCount,
    proCount,
  };
}

export function normalizeSortKey(raw: unknown): AdminUserSortKey {
  switch (String(raw || '').trim()) {
    case 'signup_asc':
      return 'signup_asc';
    case 'last_login_desc':
      return 'last_login_desc';
    case 'plan_desc':
      return 'plan_desc';
    case 'email_asc':
      return 'email_asc';
    case 'signup_desc':
    default:
      return 'signup_desc';
  }
}

export function normalizeStatusFilter(raw: unknown): AdminUserStatusFilter {
  switch (String(raw || '').trim()) {
    case 'active':
      return 'active';
    case 'disabled':
      return 'disabled';
    case 'pro':
      return 'pro';
    case 'free':
      return 'free';
    case 'all':
    default:
      return 'all';
  }
}

export function filterSortPaginateAdminUsers<T extends AdminUserLike>(
  allUsers: ReadonlyArray<T>,
  query: AdminUsersQuery = {},
  nowMs: number = Date.now()
): AdminUsersPageResult<T> {
  const search = sanitizeAdminSearchQuery(query.search);
  const sort = normalizeSortKey(query.sort);
  const status = normalizeStatusFilter(query.status);
  const pageSize = clampPageSize(query.pageSize);
  const signupFrom = normalizeTimestampMs(query.signupFromMs);
  const signupTo = normalizeTimestampMs(query.signupToMs);

  const stats = computeActiveUserCounts(allUsers, nowMs);

  const filtered = allUsers.filter((u) => {
    if (status === 'disabled' && !u.disabled) return false;
    if (status === 'active' && u.disabled) return false;
    if (status === 'pro' && !(u.isPro || u.proActive)) return false;
    if (status === 'free' && (u.isPro || u.proActive)) return false;

    const signupMs = resolveSignupTimestampMs(u);
    if (signupFrom !== null && (signupMs === null || signupMs < signupFrom)) return false;
    if (signupTo !== null && (signupMs === null || signupMs > signupTo)) return false;

    if (search) {
      const hayEmail = (u.email || '').toLowerCase();
      const hayName = (u.displayName || '').toLowerCase();
      const hayUid = (u.uid || '').toLowerCase();
      // Literal substring match only — never construct a RegExp from user input.
      if (!hayEmail.includes(search) && !hayName.includes(search) && !hayUid.includes(search)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'signup_asc') {
      const ta = resolveSignupTimestampMs(a);
      const tb = resolveSignupTimestampMs(b);
      if (ta === null && tb === null) return (a.email || '').localeCompare(b.email || '');
      if (ta === null) return 1;
      if (tb === null) return -1;
      return ta - tb;
    }
    if (sort === 'last_login_desc') {
      const ta = normalizeTimestampMs(a.lastLoginAt) ?? -1;
      const tb = normalizeTimestampMs(b.lastLoginAt) ?? -1;
      if (ta !== tb) return tb - ta;
      return (a.email || '').localeCompare(b.email || '');
    }
    if (sort === 'email_asc') {
      return (a.email || a.uid).localeCompare(b.email || b.uid);
    }
    if (sort === 'plan_desc') {
      const aPro = a.isPro || a.proActive ? 1 : 0;
      const bPro = b.isPro || b.proActive ? 1 : 0;
      if (aPro !== bPro) return bPro - aPro;
      const aBiz = a.planTier === 'business_pro' || a.planTier === 'business' ? 1 : 0;
      const bBiz = b.planTier === 'business_pro' || b.planTier === 'business' ? 1 : 0;
      if (aBiz !== bBiz) return bBiz - aBiz;
      const ta = resolveSignupTimestampMs(a) ?? 0;
      const tb = resolveSignupTimestampMs(b) ?? 0;
      return tb - ta;
    }
    // Default: signup_desc (unknowns last)
    const ta = resolveSignupTimestampMs(a);
    const tb = resolveSignupTimestampMs(b);
    if (ta === null && tb === null) {
      const sa = normalizeTimestampMs(a.lastSyncedAt) ?? 0;
      const sb = normalizeTimestampMs(b.lastSyncedAt) ?? 0;
      if (sa !== sb) return sb - sa;
      return (a.email || '').localeCompare(b.email || '');
    }
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = clampPage(query.page);
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;

  return {
    users: sorted.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    stats,
  };
}

export function shouldUpdateLastLogin(
  previousMs: unknown,
  nowMs: number = Date.now(),
  throttleMs: number = ADMIN_LAST_LOGIN_THROTTLE_MS
): boolean {
  const prev = normalizeTimestampMs(previousMs);
  if (prev === null) return true;
  if (!Number.isFinite(nowMs)) return false;
  return nowMs - prev >= throttleMs;
}

export function validateBanAction(input: {
  actorUid: string;
  targetUid: string;
  targetEmail?: string | null;
  primaryAdminEmail: string;
  disabled: boolean;
  reason: unknown;
}):
  | { ok: true; disabled: boolean; reason: string }
  | { ok: false; status: number; code: string; message: string } {
  const actorUid = String(input.actorUid || '').trim();
  const targetUid = String(input.targetUid || '').trim();
  const targetEmail = String(input.targetEmail || '').trim().toLowerCase();
  const primaryEmail = String(input.primaryAdminEmail || '').trim().toLowerCase();
  const reason = typeof input.reason === 'string'
    ? input.reason.replace(/[\u0000-\u001F\u007F]/g, ' ').trim()
    : '';

  if (!targetUid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UID',
      message: 'معرّف الحساب غير صالح.',
    };
  }
  if (input.disabled && actorUid && targetUid === actorUid) {
    return {
      ok: false,
      status: 400,
      code: 'CANNOT_DISABLE_SELF',
      message: 'لا يمكن تعطيل حسابك الإداري الحالي.',
    };
  }
  if (input.disabled && primaryEmail && targetEmail === primaryEmail) {
    return {
      ok: false,
      status: 400,
      code: 'CANNOT_DISABLE_PRIMARY_ADMIN',
      message: 'لا يمكن تعطيل حساب مالك النظام الأساسي.',
    };
  }
  if (reason.length < ADMIN_BAN_REASON_MIN_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: 'REASON_REQUIRED',
      message: 'يرجى إدخال سبب واضح لا يقل عن 3 أحرف.',
    };
  }
  if (reason.length > ADMIN_BAN_REASON_MAX_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: 'REASON_TOO_LONG',
      message: 'السبب أطول من الحد المسموح (240 حرفاً).',
    };
  }

  return { ok: true, disabled: Boolean(input.disabled), reason };
}

function cleanSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Builds a strictly whitelisted, secret-free admin audit entry.
 */
export function buildAdminAuditEntry(input: {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: AdminAuditAction;
  targetType: AdminAuditEntry['targetType'];
  targetUid: string;
  beforeSummary?: string;
  afterSummary?: string;
  reason?: string;
  timestampMs?: number;
}): AdminAuditEntry {
  return {
    id: cleanSingleLine(input.id, 128) || 'audit_unknown',
    actorUid: cleanSingleLine(input.actorUid, 128),
    actorEmail: cleanSingleLine(input.actorEmail, 254).toLowerCase(),
    action: input.action,
    targetType: input.targetType,
    targetUid: cleanSingleLine(input.targetUid, 128),
    beforeSummary: sanitizeErrorMessage(input.beforeSummary || '—', 200),
    afterSummary: sanitizeErrorMessage(input.afterSummary || '—', 200),
    reason: sanitizeErrorMessage(input.reason || '—', ADMIN_BAN_REASON_MAX_LENGTH),
    timestampMs: normalizeTimestampMs(input.timestampMs) ?? Date.now(),
  };
}

/**
 * Fail-safe normalizer for feature flags. Any missing or invalid value reverts
 * safely to `DEFAULT_FEATURE_FLAGS` so current behavior is preserved.
 */
export function normalizeFeatureFlags(raw: unknown): FeatureFlags {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    receiptScanEnabled:
      typeof obj.receiptScanEnabled === 'boolean'
        ? obj.receiptScanEnabled
        : DEFAULT_FEATURE_FLAGS.receiptScanEnabled,
    rewardedAdsEnabled:
      typeof obj.rewardedAdsEnabled === 'boolean'
        ? obj.rewardedAdsEnabled
        : DEFAULT_FEATURE_FLAGS.rewardedAdsEnabled,
    launchOfferEvalEnabled:
      typeof obj.launchOfferEvalEnabled === 'boolean'
        ? obj.launchOfferEvalEnabled
        : DEFAULT_FEATURE_FLAGS.launchOfferEvalEnabled,
    academyTemplateEnabled:
      typeof obj.academyTemplateEnabled === 'boolean'
        ? obj.academyTemplateEnabled
        : DEFAULT_FEATURE_FLAGS.academyTemplateEnabled,
    pushNotificationsEnabled:
      typeof obj.pushNotificationsEnabled === 'boolean'
        ? obj.pushNotificationsEnabled
        : DEFAULT_FEATURE_FLAGS.pushNotificationsEnabled,
    downloadsPageEnabled:
      typeof obj.downloadsPageEnabled === 'boolean'
        ? obj.downloadsPageEnabled
        : DEFAULT_FEATURE_FLAGS.downloadsPageEnabled,
    updatedAtMs: normalizeTimestampMs(obj.updatedAtMs),
    updatedByUid: typeof obj.updatedByUid === 'string' ? cleanSingleLine(obj.updatedByUid, 128) : null,
  };
}

export function diffFeatureFlags(before: FeatureFlags, after: FeatureFlags): string {
  const changes: string[] = [];
  for (const key of FEATURE_FLAG_KEYS) {
    if (before[key] !== after[key]) {
      changes.push(`${key}: ${before[key] ? 'on' : 'off'} -> ${after[key] ? 'on' : 'off'}`);
    }
  }
  return changes.length > 0 ? changes.join(', ') : 'no-change';
}

/**
 * Strips emails, tokens, API keys, currency/amounts, phone numbers, URL query
 * strings, and long numeric sequences so error logs never hold user/financial data.
 */
export function sanitizeErrorMessage(
  raw: unknown,
  maxLen: number = ADMIN_ERROR_MESSAGE_MAX_LENGTH
): string {
  const text = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : '';
  if (!text) return 'Unknown error';

  let out = text
    // Control chars / newlines -> single space
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, ' ')
    // Emails
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    // Bearer / JWT / Basic auth tokens
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [token]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*)?/g, '[jwt]')
    // URL query strings & hash fragments (strip potential tokens/IDs)
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1?[redacted]')
    // Long hex / secret / key-like tokens
    .replace(/\b(?:sk|pk|AIza|ghp|xox[a-z])[_-]?[A-Za-z0-9\-_]{10,}\b/gi, '[key]')
    .replace(/\b[a-f0-9]{24,}\b/gi, '[hex]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[token]')
    // Amounts with currency symbols or Arabic/English currency words
    .replace(
      /(?:[$€£]|EGP|USD|EUR|SAR|AED|ج\.?م\.?|جنيه|ريال|درهم|دولار)\s*[-+]?\d[\d,.\s]*/gi,
      '[amount]'
    )
    .replace(
      /[-+]?\d[\d,.]*\s*(?:[$€£]|EGP|USD|EUR|SAR|AED|ج\.?م\.?|جنيه|ريال|درهم|دولار)/gi,
      '[amount]'
    )
    // Phone numbers / long digit runs (cards, IDs, amounts)
    .replace(/\+?\d[\d\s\-()]{6,}\d/g, '[number]')
    // Collapse whitespace
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!out) return 'Unknown error';
  if (out.length > maxLen) out = `${out.slice(0, maxLen - 1)}…`;
  return out;
}

export function sanitizeErrorCode(raw: unknown): string {
  const cleaned = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  const safe = cleaned.replace(/[^A-Z0-9_.-]/g, '').slice(0, 64);
  return safe || 'UNKNOWN_ERROR';
}

export function sanitizeErrorRoute(raw: unknown): string {
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  if (!cleaned) return '/';
  const withoutQuery = cleaned.split('?')[0].split('#')[0];
  const safe = withoutQuery.replace(/[^A-Za-z0-9/_:.-]/g, '').slice(0, 96);
  return safe || '/';
}

/**
 * Pure deterministic non-cryptographic fallback hash for client/test contexts.
 * On the server, `server.ts` passes Node `crypto.createHash('sha256')` for strong hashing.
 */
export function buildPseudonymousActorTag(rawHexDigest: string): string {
  const hex = String(rawHexDigest || '').replace(/[^a-f0-9]/gi, '').toLowerCase();
  if (!hex) return 'anon';
  return `u_${hex.slice(0, 10)}`;
}

export function buildErrorLogEntry(input: {
  id: string;
  source: ErrorLogSource;
  code: unknown;
  message: unknown;
  route: unknown;
  appVersion: unknown;
  actorHash: string;
  timestampMs?: number;
  count?: number;
}): AdminErrorLogEntry {
  const appVersion = cleanSingleLine(input.appVersion, 32).replace(/[^A-Za-z0-9._-]/g, '') || 'unknown';
  return {
    id: cleanSingleLine(input.id, 128) || 'err_unknown',
    timestampMs: normalizeTimestampMs(input.timestampMs) ?? Date.now(),
    source: input.source === 'server' ? 'server' : 'client',
    code: sanitizeErrorCode(input.code),
    message: sanitizeErrorMessage(input.message),
    route: sanitizeErrorRoute(input.route),
    appVersion,
    actorHash: input.actorHash && input.actorHash !== 'anon'
      ? cleanSingleLine(input.actorHash, 24)
      : 'anon',
    count: typeof input.count === 'number' && Number.isFinite(input.count) && input.count >= 1
      ? Math.floor(input.count)
      : 1,
  };
}

/**
 * Strictly allowlisted read-only user summary (Item 8 safe alternative to impersonation).
 * Zero financial records, zero transaction contents, zero tokens/PINs/secrets.
 */
export function buildSafeUserSummary(input: {
  user: AdminUserLike;
  backupMeta?: Record<string, unknown> | null;
  orgCount?: number | null;
  nowMs?: number;
}): SafeUserSummary {
  const { user, backupMeta, orgCount = null, nowMs = Date.now() } = input;
  const signupAt = resolveSignupTimestampMs(user);
  const toSafeInt = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;
  const toSafeArrayLen = (v: unknown): number | null => (Array.isArray(v) ? v.length : null);

  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    isAdmin: Boolean(user.isAdmin),
    disabled: Boolean(user.disabled),
    disabledAt: normalizeTimestampMs(user.disabledAt),
    disabledReason: user.disabledReason ? sanitizeErrorMessage(user.disabledReason, 240) : null,
    isPro: Boolean(user.isPro || user.proActive),
    planTier: user.planTier || 'free',
    billingCycle: user.billingCycle || 'free',
    startedAt: normalizeTimestampMs(user.startedAt),
    expiresAt: normalizeTimestampMs(user.proExpiresAt ?? user.expiresAt),
    signupAt,
    accountAgeDays: computeAccountAgeDays(signupAt, nowMs),
    lastLoginAt: normalizeTimestampMs(user.lastLoginAt),
    lastSyncedAt: normalizeTimestampMs(user.lastSyncedAt),
    hasCompletedOnboarding: Boolean(user.hasCompletedOnboarding),
    hasUsedBusinessTrial: Boolean(user.hasUsedBusinessTrial),
    orgCount: typeof orgCount === 'number' && Number.isFinite(orgCount) && orgCount >= 0
      ? Math.floor(orgCount)
      : null,
    backupMeta: {
      hasBackup: Boolean(backupMeta),
      totalTransactions: backupMeta ? toSafeInt(backupMeta.totalTransactions) : null,
      walletsCount: backupMeta ? toSafeArrayLen(backupMeta.wallets) : null,
      categoriesCount: backupMeta ? toSafeArrayLen(backupMeta.categories) : null,
      budgetsCount: backupMeta ? toSafeArrayLen(backupMeta.budgets) : null,
      debtsCount: backupMeta ? toSafeArrayLen(backupMeta.debts) : null,
      goalsCount: backupMeta ? toSafeArrayLen(backupMeta.goals) : null,
      updatedAtMs: backupMeta ? normalizeTimestampMs(backupMeta.updatedAtMs) : null,
    },
    impersonationSupported: false,
    impersonationNote:
      'تم تعطيل الدخول بصفة المستخدم حفاظاً على أمان الحسابات وعزل البيانات؛ يعرض هذا الملخص الحالة والعدادات فقط دون أي بيانات مالية.',
  };
}
