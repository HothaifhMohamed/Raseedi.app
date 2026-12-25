import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RefreshCw,
  ScrollText,
  ShieldBan,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  X,
} from 'lucide-react';
import { TableRowsSkeleton } from '../common/SkeletonLoaders';
import {
  ADMIN_BAN_REASON_MAX_LENGTH,
  ADMIN_BAN_REASON_MIN_LENGTH,
  FEATURE_FLAG_METADATA,
  formatLastLogin,
  formatSignupDate,
  type AdminAuditEntry,
  type AdminErrorLogEntry,
  type FeatureFlagKey,
  type FeatureFlags,
  type SafeUserSummary,
} from '../../services/adminGaps';
import {
  adminUpdateFeatureFlags,
  fetchAdminAuditLogs,
  fetchAdminErrorLogs,
  fetchAdminFeatureFlags,
  type CloudUserProfile,
} from '../../services/firebase';

const AUDIT_ACTION_LABELS: Record<string, { ar: string; en: string }> = {
  all: { ar: 'كل الإجراءات', en: 'All Actions' },
  user_subscription_update: { ar: 'تعديل اشتراك مستخدم', en: 'User Plan Update' },
  user_disable: { ar: 'تعطيل حساب', en: 'Account Disabled' },
  user_enable: { ar: 'إعادة تفعيل حساب', en: 'Account Enabled' },
  org_subscription_update: { ar: 'تعديل اشتراك مؤسسة', en: 'Org Plan Update' },
  feature_flags_update: { ar: 'تغيير مفاتيح المزايا', en: 'Feature Flags Update' },
  launch_offer_update: { ar: 'تعديل عرض الإطلاق', en: 'Launch Offer Update' },
  admin_pin_change: { ar: 'تغيير رمز الإدارة', en: 'Admin PIN Change' },
};

function formatAuditTime(ms: number, isRTL: boolean): string {
  try {
    return new Date(ms).toLocaleString(isRTL ? 'ar-EG' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const AdminAuditLogTab: React.FC<{
  adminSessionToken: string;
  isRTL: boolean;
  onSessionExpired: (err: unknown) => boolean;
}> = ({ adminSessionToken, isRTL, onSessionExpired }) => {
  const [logs, setLogs] = useState<AdminAuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('all');
  const [targetFilter, setTargetFilter] = useState('');
  const [persistence, setPersistence] = useState<string>('firestore');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (nextPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminAuditLogs({
        adminSessionToken,
        page: nextPage,
        pageSize: 15,
        action: actionFilter,
        targetUid: targetFilter.trim() || undefined,
      });
      setLogs(res.logs);
      setPage(res.page);
      setTotalPages(res.totalPages);
      setTotal(res.total);
      setPersistence(res.persistence);
    } catch (err) {
      if (onSessionExpired(err)) return;
      setError(
        isRTL
          ? 'تعذر تحميل سجل التغييرات من الخادم.'
          : 'Failed to load audit logs from server.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(1);
  }, [adminSessionToken, actionFilter]);

  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-3" data-testid="admin-audit-panel">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          data-testid="admin-audit-action-filter"
          className="px-2.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[40px]"
        >
          {Object.entries(AUDIT_ACTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {isRTL ? v.ar : v.en}
            </option>
          ))}
        </select>
        <div className="relative flex-1 min-w-[140px]">
          <input
            type="text"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void load(1);
            }}
            placeholder={isRTL ? 'فلتر بالمعرّف أو بريد المدير...' : 'Filter by target UID or actor...'}
            className="w-full ps-3 pe-11 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[44px]"
          />
          {targetFilter && (
            <button
              type="button"
              aria-label={isRTL ? 'مسح الفلتر' : 'Clear filter'}
              data-testid="admin-audit-clear-filter-btn"
              onClick={() => {
                setTargetFilter('');
                void load(1);
              }}
              className="absolute top-1/2 -translate-y-1/2 end-0.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] raseedi-press"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load(1)}
          disabled={loading}
          className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs font-semibold text-[var(--color-accent)] flex items-center gap-1.5 min-h-[44px] raseedi-press"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isRTL ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      <div className="text-[11px] text-[var(--color-muted)] flex items-center justify-between gap-2">
        <span className="num-tabular">
          {isRTL
            ? `سجل غير قابل للتعديل من التطبيق (${total} عملية)`
            : `Immutable server audit trail (${total} entries)`}
        </span>
        {persistence === 'memory_fallback' && (
          <span className="text-amber-700 dark:text-amber-400 font-semibold">
            {isRTL ? 'ذاكرة مؤقتة' : 'Memory fallback'}
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--color-expense)]/10 border border-[var(--color-expense)]/30 text-xs text-[var(--color-expense)]">
          {error}
        </div>
      )}

      {loading && logs.length === 0 ? (
        <TableRowsSkeleton
          rows={3}
          isRTL={isRTL}
          label={isRTL ? 'جاري تحميل سجل التدقيق...' : 'Loading audit trail...'}
        />
      ) : logs.length === 0 ? (
        <div className="p-6 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-center text-xs text-[var(--color-muted)] space-y-3">
          <ScrollText className="w-5 h-5 mx-auto opacity-60" aria-hidden="true" />
          <p>
            {isRTL ? 'لا توجد عمليات مسجّلة مطابقة حالياً.' : 'No matching audit entries yet.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (targetFilter || actionFilter !== 'all') {
                setTargetFilter('');
                setActionFilter('all');
              } else {
                void load(1);
              }
            }}
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-[var(--color-ink)] font-semibold min-h-[44px] raseedi-press"
          >
            {targetFilter || actionFilter !== 'all'
              ? isRTL ? 'مسح الفلاتر' : 'Clear filters'
              : isRTL ? 'تحديث السجل' : 'Refresh log'}
          </button>
        </div>
      ) : (
        <div className="space-y-2 max-h-[44vh] overflow-y-auto pe-1">
          {logs.map((entry) => {
            const label = AUDIT_ACTION_LABELS[entry.action];
            return (
              <div
                key={entry.id}
                data-testid={`admin-audit-row-${entry.id}`}
                className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-1 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-[var(--color-ink)]">
                    {label ? (isRTL ? label.ar : label.en) : entry.action}
                  </span>
                  <span className="text-[var(--color-muted)] num-tabular">
                    {formatAuditTime(entry.timestampMs, isRTL)}
                  </span>
                </div>
                <div className="text-[var(--color-muted)] break-all" dir="ltr">
                  {entry.targetType}: {entry.targetUid} · by {entry.actorEmail || entry.actorUid}
                </div>
                <div className="text-[var(--color-ink)]/90 break-words">
                  {entry.beforeSummary} → {entry.afterSummary}
                </div>
                {entry.reason && entry.reason !== '—' && (
                  <div className="text-[var(--color-muted)] break-words">
                    {isRTL ? 'السبب: ' : 'Reason: '}
                    {entry.reason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => void load(page - 1)}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] disabled:opacity-40 flex items-center gap-1 min-h-[36px]"
          >
            <PrevIcon className="w-3.5 h-3.5" />
            <span>{isRTL ? 'السابق' : 'Prev'}</span>
          </button>
          <span className="text-[var(--color-muted)] num-tabular">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => void load(page + 1)}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] disabled:opacity-40 flex items-center gap-1 min-h-[36px]"
          >
            <span>{isRTL ? 'التالي' : 'Next'}</span>
            <NextIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export const AdminFeatureFlagsTab: React.FC<{
  adminSessionToken: string;
  isRTL: boolean;
  onSessionExpired: (err: unknown) => boolean;
}> = ({ adminSessionToken, isRTL, onSessionExpired }) => {
  const [flags, setFlags] = useState<FeatureFlags | null>(null);
  const [persistence, setPersistence] = useState('firestore');
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<FeatureFlagKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingToggle, setPendingToggle] = useState<{ key: FeatureFlagKey; nextValue: boolean } | null>(null);
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetchAdminFeatureFlags(adminSessionToken);
      setFlags(res.flags);
      setPersistence(res.persistence);
    } catch (err) {
      if (onSessionExpired(err)) return;
      setFeedback({
        type: 'err',
        text: isRTL
          ? 'تعذر قراءة مفاتيح المزايا من الخادم.'
          : 'Failed to load feature flags from server.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [adminSessionToken]);

  const confirmToggle = async () => {
    if (!pendingToggle || !flags) return;
    const cleanReason = reason.trim();
    if (cleanReason.length < ADMIN_BAN_REASON_MIN_LENGTH) {
      setFeedback({
        type: 'err',
        text: isRTL
          ? 'يرجى إدخال سبب مختصر (3 أحرف على الأقل).'
          : 'Please enter a short reason (at least 3 characters).',
      });
      return;
    }
    setSavingKey(pendingToggle.key);
    setFeedback(null);
    try {
      const res = await adminUpdateFeatureFlags({
        adminSessionToken,
        flags: { [pendingToggle.key]: pendingToggle.nextValue },
        reason: cleanReason,
      });
      setFlags(res.flags);
      setPersistence(res.persistence);
      setPendingToggle(null);
      setReason('');
      setFeedback({
        type: 'ok',
        text: isRTL ? 'تم حفظ التعديل وتسجيله في السجل.' : 'Saved and recorded in audit log.',
      });
    } catch (err) {
      if (onSessionExpired(err)) return;
      setFeedback({
        type: 'err',
        text: isRTL ? 'فشل تحديث المفتاح على الخادم.' : 'Failed to update flag on server.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-3" data-testid="admin-flags-panel">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-muted)]">
        <span>
          {isRTL
            ? 'إيقاف أو تشغيل المزايا فوراً على الخادم والتطبيق دون تغيير الأسعار.'
            : 'Toggle optional features server-side without changing PRO pricing.'}
        </span>
        {persistence === 'memory_fallback' && (
          <span className="text-amber-700 dark:text-amber-400 font-semibold shrink-0">
            {isRTL ? 'ذاكرة مؤقتة' : 'Memory'}
          </span>
        )}
      </div>

      {feedback && (
        <div
          className={`p-2.5 rounded-xl text-xs border ${
            feedback.type === 'ok'
              ? 'bg-[var(--color-income)]/10 border-[var(--color-income)]/30 text-[var(--color-income)]'
              : 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/30 text-[var(--color-expense)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading && !flags ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--color-accent)]" />
        </div>
      ) : (
        <div className="space-y-2 max-h-[44vh] overflow-y-auto pe-1">
          {FEATURE_FLAG_METADATA.map((meta) => {
            const value = flags ? flags[meta.key] : meta.defaultValue;
            const isConfirming = pendingToggle?.key === meta.key;
            return (
              <div
                key={meta.key}
                data-testid={`admin-flag-row-${meta.key}`}
                className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--color-ink)]">
                      {isRTL ? meta.labelAr : meta.labelEn}
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)] leading-relaxed">
                      {isRTL ? meta.descAr : meta.descEn}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!flags || savingKey !== null}
                    data-testid={`admin-flag-toggle-${meta.key}`}
                    onClick={() => {
                      setPendingToggle({ key: meta.key, nextValue: !value });
                      setReason('');
                      setFeedback(null);
                    }}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 min-h-[38px] border transition-colors ${
                      value
                        ? 'bg-[var(--color-income)]/12 border-[var(--color-income)]/35 text-[var(--color-income)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-line)] text-[var(--color-muted)]'
                    }`}
                  >
                    {value ? (
                      <ToggleRight className="w-4 h-4" />
                    ) : (
                      <ToggleLeft className="w-4 h-4" />
                    )}
                    <span>{value ? (isRTL ? 'مفعّل' : 'ON') : isRTL ? 'متوقف' : 'OFF'}</span>
                  </button>
                </div>

                {isConfirming && pendingToggle && (
                  <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-gold)]/40 space-y-2">
                    <div className="text-[11px] font-semibold text-[var(--color-ink)]">
                      {isRTL
                        ? `تأكيد ${pendingToggle.nextValue ? 'تفعيل' : 'إيقاف'} الميزة؟`
                        : `Confirm turning this flag ${pendingToggle.nextValue ? 'ON' : 'OFF'}?`}
                    </div>
                    <input
                      type="text"
                      value={reason}
                      maxLength={ADMIN_BAN_REASON_MAX_LENGTH}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={isRTL ? 'سبب التغيير (مطلوب)...' : 'Reason for change (required)...'}
                      className="w-full px-2.5 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[38px]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingKey === meta.key}
                        onClick={() => void confirmToggle()}
                        data-testid={`admin-flag-confirm-${meta.key}`}
                        className="px-3 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] text-[11px] font-bold flex items-center gap-1 min-h-[36px]"
                      >
                        {savingKey === meta.key && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>{isRTL ? 'تأكيد وحفظ' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingToggle(null)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-[11px] text-[var(--color-muted)] min-h-[36px]"
                      >
                        {isRTL ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const AdminErrorLogTab: React.FC<{
  adminSessionToken: string;
  isRTL: boolean;
  onSessionExpired: (err: unknown) => boolean;
}> = ({ adminSessionToken, isRTL, onSessionExpired }) => {
  const [errors, setErrors] = useState<AdminErrorLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [codeFilter, setCodeFilter] = useState('');
  const [persistence, setPersistence] = useState('firestore');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async (nextPage = page) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminErrorLogs({
        adminSessionToken,
        page: nextPage,
        pageSize: 15,
        source: sourceFilter,
        code: codeFilter.trim() || undefined,
      });
      setErrors(res.errors);
      setPage(res.page);
      setTotalPages(res.totalPages);
      setTotal(res.total);
      setPersistence(res.persistence);
    } catch (err) {
      if (onSessionExpired(err)) return;
      setLoadError(
        isRTL
          ? 'تعذر تحميل سجل الأخطاء من الخادم.'
          : 'Failed to load error logs from server.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(1);
  }, [adminSessionToken, sourceFilter]);

  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-3" data-testid="admin-errors-panel">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[40px]"
        >
          <option value="all">{isRTL ? 'كل المصادر' : 'All Sources'}</option>
          <option value="client">{isRTL ? 'التطبيق (Client)' : 'Client'}</option>
          <option value="server">{isRTL ? 'الخادم (Server)' : 'Server'}</option>
        </select>
        <div className="relative flex-1 min-w-[140px]">
          <input
            type="text"
            value={codeFilter}
            onChange={(e) => setCodeFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void load(1);
            }}
            placeholder={isRTL ? 'كود الخطأ أو المسار...' : 'Code, route, or actor tag...'}
            className="w-full ps-3 pe-11 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[44px]"
          />
          {codeFilter && (
            <button
              type="button"
              aria-label={isRTL ? 'مسح الفلتر' : 'Clear filter'}
              data-testid="admin-errors-clear-filter-btn"
              onClick={() => {
                setCodeFilter('');
                void load(1);
              }}
              className="absolute top-1/2 -translate-y-1/2 end-0.5 min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] raseedi-press"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load(1)}
          disabled={loading}
          className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs font-semibold text-[var(--color-accent)] flex items-center gap-1.5 min-h-[44px] raseedi-press"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isRTL ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      <div className="text-[11px] text-[var(--color-muted)] flex items-center justify-between gap-2">
        <span className="num-tabular">
          {isRTL
            ? `منقّح بدون بريد أو أسماء أو مبالغ — معرّف مُعمّى فقط (${total})`
            : `Privacy-safe: no emails, amounts, or raw UIDs (${total})`}
        </span>
        {persistence === 'memory_fallback' && (
          <span className="text-amber-700 dark:text-amber-400 font-semibold">
            {isRTL ? 'ذاكرة مؤقتة' : 'Memory'}
          </span>
        )}
      </div>

      {loadError && (
        <div className="p-3 rounded-xl bg-[var(--color-expense)]/10 border border-[var(--color-expense)]/30 text-xs text-[var(--color-expense)]">
          {loadError}
        </div>
      )}

      {loading && errors.length === 0 ? (
        <TableRowsSkeleton
          rows={3}
          isRTL={isRTL}
          label={isRTL ? 'جاري تحميل سجل الأخطاء...' : 'Loading error logs...'}
        />
      ) : errors.length === 0 ? (
        <div className="p-6 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-center text-xs text-[var(--color-muted)] space-y-3">
          <AlertTriangle className="w-5 h-5 mx-auto opacity-60" aria-hidden="true" />
          <p>{isRTL ? 'لا توجد أخطاء مسجّلة حالياً.' : 'No errors recorded.'}</p>
          <button
            type="button"
            onClick={() => {
              if (codeFilter || sourceFilter !== 'all') {
                setCodeFilter('');
                setSourceFilter('all');
              } else {
                void load(1);
              }
            }}
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-[var(--color-ink)] font-semibold min-h-[44px] raseedi-press"
          >
            {codeFilter || sourceFilter !== 'all'
              ? isRTL ? 'مسح الفلاتر' : 'Clear filters'
              : isRTL ? 'تحديث السجل' : 'Refresh log'}
          </button>
        </div>
      ) : (
        <div className="space-y-2 max-h-[44vh] overflow-y-auto pe-1">
          {errors.map((err) => (
            <div
              key={err.id}
              data-testid={`admin-error-row-${err.id}`}
              className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] space-y-1 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-line)] font-mono text-[10px]">
                    {err.source}
                  </span>
                  <span className="font-bold text-[var(--color-expense)] font-mono">
                    {err.code}
                  </span>
                  {err.count > 1 && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--color-gold-soft)] text-[var(--color-gold-text)] font-bold text-[10px] num-tabular">
                      ×{err.count}
                    </span>
                  )}
                </div>
                <span className="text-[var(--color-muted)] num-tabular">
                  {formatAuditTime(err.timestampMs, isRTL)}
                </span>
              </div>
              <div className="text-[var(--color-ink)] break-words" dir="ltr">
                {err.message}
              </div>
              <div className="text-[var(--color-muted)] font-mono text-[10px]" dir="ltr">
                route: {err.route} · who: {err.actorHash} · v{err.appVersion}
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => void load(page - 1)}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] disabled:opacity-40 flex items-center gap-1 min-h-[36px]"
          >
            <PrevIcon className="w-3.5 h-3.5" />
            <span>{isRTL ? 'السابق' : 'Prev'}</span>
          </button>
          <span className="text-[var(--color-muted)] num-tabular">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => void load(page + 1)}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] disabled:opacity-40 flex items-center gap-1 min-h-[36px]"
          >
            <span>{isRTL ? 'التالي' : 'Next'}</span>
            <NextIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export const AdminUserSummaryCard: React.FC<{
  summary: SafeUserSummary | null;
  loading: boolean;
  error: string | null;
  isRTL: boolean;
  onClose: () => void;
}> = ({ summary, loading, error, isRTL, onClose }) => {
  return (
    <div
      data-testid="admin-user-summary-card"
      className="p-3.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-gold)]/45 space-y-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-[var(--color-ink)]">
          <Eye className="w-4 h-4 text-[var(--color-accent)]" />
          <span>{isRTL ? 'ملخص آمن للحساب (قراءة فقط)' : 'Safe User Summary (Read-only)'}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-[var(--color-bg)] text-[var(--color-muted)]"
          aria-label={isRTL ? 'إغلاق الملخص' : 'Close summary'}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="py-4 flex justify-center">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)]" />
        </div>
      ) : error ? (
        <div className="text-[var(--color-expense)] text-[11px]">{error}</div>
      ) : summary ? (
        <div className="space-y-2 text-[11px]">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'الباقة' : 'Plan'}</div>
              <div className="font-bold text-[var(--color-ink)]">{summary.planTier}</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'الحالة' : 'Status'}</div>
              <div className={`font-bold ${summary.disabled ? 'text-[var(--color-expense)]' : 'text-[var(--color-income)]'}`}>
                {summary.disabled ? (isRTL ? 'معطّل' : 'Disabled') : isRTL ? 'نشط' : 'Active'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'التسجيل' : 'Signup'}</div>
              <div className="font-bold text-[var(--color-ink)]">
                {formatSignupDate(summary.signupAt, isRTL ? 'ar' : 'en')}
                {summary.accountAgeDays !== null ? ` (${summary.accountAgeDays}${isRTL ? ' ي' : 'd'})` : ''}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'آخر دخول' : 'Last login'}</div>
              <div className="font-bold text-[var(--color-ink)]">
                {formatLastLogin(summary.lastLoginAt, isRTL ? 'ar' : 'en')}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'المعاملات' : 'Transactions'}</div>
              <div className="font-bold text-[var(--color-ink)] num-tabular">
                {summary.backupMeta.totalTransactions ?? '—'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)]">
              <div className="text-[var(--color-muted)]">{isRTL ? 'المحافظ / المؤسسات' : 'Wallets / Orgs'}</div>
              <div className="font-bold text-[var(--color-ink)] num-tabular">
                {summary.backupMeta.walletsCount ?? '—'} / {summary.orgCount ?? '—'}
              </div>
            </div>
          </div>
          <p className="text-[10px] text-[var(--color-muted)] leading-relaxed">
            {summary.impersonationNote}
          </p>
        </div>
      ) : null}
    </div>
  );
};

export const AdminBanInlineForm: React.FC<{
  account: CloudUserProfile;
  isRTL: boolean;
  busy: boolean;
  onSubmit: (disabled: boolean, reason: string) => Promise<void>;
  onCancel: () => void;
}> = ({ account, isRTL, busy, onSubmit, onCancel }) => {
  const nextDisabled = !account.disabled;
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleConfirm = async () => {
    const clean = reason.trim();
    if (clean.length < ADMIN_BAN_REASON_MIN_LENGTH) {
      setLocalError(
        isRTL
          ? 'يرجى كتابة سبب لا يقل عن 3 أحرف.'
          : 'Please enter a reason (min 3 characters).'
      );
      return;
    }
    setLocalError(null);
    await onSubmit(nextDisabled, clean);
  };

  return (
    <div
      data-testid={`admin-ban-form-${account.uid}`}
      className="p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-expense)]/40 space-y-2"
    >
      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]">
        {nextDisabled ? (
          <ShieldBan className="w-4 h-4 text-[var(--color-expense)]" />
        ) : (
          <ShieldCheck className="w-4 h-4 text-[var(--color-income)]" />
        )}
        <span>
          {nextDisabled
            ? isRTL
              ? 'تعطيل الحساب وإيقاف وصوله؟'
              : 'Disable this account?'
            : isRTL
            ? 'إعادة تفعيل الحساب؟'
            : 'Re-enable this account?'}
        </span>
      </div>
      <input
        type="text"
        value={reason}
        maxLength={ADMIN_BAN_REASON_MAX_LENGTH}
        onChange={(e) => setReason(e.target.value)}
        placeholder={isRTL ? 'سبب الإجراء (إلزامي للتدقيق)...' : 'Required reason for audit log...'}
        className="w-full px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[38px]"
      />
      {localError && <div className="text-[11px] text-[var(--color-expense)]">{localError}</div>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConfirm()}
          data-testid={`admin-ban-confirm-${account.uid}`}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 min-h-[36px] text-white ${
            nextDisabled ? 'bg-[var(--color-expense)]' : 'bg-[var(--color-income)]'
          }`}
        >
          {busy && <Loader2 className="w-3 h-3 animate-spin" />}
          <span>
            {nextDisabled
              ? isRTL
                ? 'تأكيد التعطيل'
                : 'Confirm Disable'
              : isRTL
              ? 'تأكيد التفعيل'
              : 'Confirm Enable'}
          </span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-[11px] text-[var(--color-muted)] min-h-[36px]"
        >
          {isRTL ? 'إلغاء' : 'Cancel'}
        </button>
      </div>
    </div>
  );
};
