import React from 'react';
import { AlertTriangle, CloudDownload, LogIn, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const TruncatedCacheBanner: React.FC = () => {
  const {
    truncatedCachePrompt,
    restoreFromTruncatedCacheViaCloud,
    dismissTruncatedCachePrompt,
    signInWithGoogleAccount,
    user,
    isRTL,
  } = useApp();

  if (!truncatedCachePrompt?.active) {
    return null;
  }

  const { isTruncated, idbReadFailed, cachedCount, totalCount, isRestoring, error } =
    truncatedCachePrompt;
  const isSignedIn = Boolean(user?.isLoggedIn);
  const formattedCached = cachedCount.toLocaleString('en-US');
  const formattedTotal =
    typeof totalCount === 'number' && totalCount > cachedCount
      ? totalCount.toLocaleString('en-US')
      : null;

  const titleText = isTruncated
    ? isRTL
      ? 'تم تحميل نسخة احتياطية مختصرة من الذاكرة المؤقتة'
      : 'Loaded a truncated temporary cache'
    : isRTL
    ? 'تعذر الوصول إلى قاعدة البيانات المحلية الكاملة'
    : 'Full local database is temporarily unavailable';

  const bodyText = isTruncated
    ? formattedTotal
      ? isRTL
        ? `تظهر حالياً أحدث ${formattedCached} معاملة من أصل ${formattedTotal}. استعد نسختك السحابية لحماية سجلّك الكامل دون فقدان المعاملات الأقدم.`
        : `Showing only the latest ${formattedCached} of ${formattedTotal} transactions. Restore from Cloud to recover your full ledger without overwriting older history.`
      : isRTL
      ? `تظهر حالياً نسخة مختصرة (${formattedCached} معاملة). استعد نسختك السحابية لاسترجاع سجلّك الكامل بأمان.`
      : `Only a partial local cache (${formattedCached} transactions) is available. Restore from Cloud to recover your complete ledger safely.`
    : idbReadFailed
    ? isRTL
      ? 'لم تستجب قاعدة البيانات المحلية عند البدء. استعد نسختك من السحابة لتأمين بياناتك.'
      : 'Local storage failed to open cleanly on startup. Restore from Cloud to protect your records.'
    : isRTL
    ? 'استعد نسختك السحابية لضمان اكتمال سجلّك.'
    : 'Restore from Cloud to ensure your full ledger is intact.';

  const handlePrimaryAction = async () => {
    if (isSignedIn) {
      await restoreFromTruncatedCacheViaCloud();
      return;
    }
    const res = await signInWithGoogleAccount();
    if (res) {
      await restoreFromTruncatedCacheViaCloud();
    }
  };

  return (
    <div
      data-testid="truncated-cache-restore-banner"
      role="alert"
      className="px-3.5 py-2.5 border-b text-xs shrink-0 bg-[var(--color-warning)]/12 border-[var(--color-warning)]/35 text-[var(--color-ink)]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <AlertTriangle className="w-4 h-4 text-[var(--color-warning)] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="font-bold leading-snug">{titleText}</div>
            <div className="text-xs text-[var(--color-muted)] leading-relaxed">{bodyText}</div>
            {error && (
              <div className="text-xs font-semibold text-[var(--color-expense)] pt-0.5">
                {error}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="truncated-cache-restore-btn"
            disabled={isRestoring}
            onClick={() => void handlePrimaryAction()}
            className="px-2.5 py-1.5 rounded-md bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold whitespace-nowrap flex items-center gap-1 min-h-[30px] disabled:opacity-60"
          >
            {isRestoring ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : isSignedIn ? (
              <CloudDownload className="w-3 h-3" />
            ) : (
              <LogIn className="w-3 h-3" />
            )}
            <span>
              {isRestoring
                ? isRTL
                  ? 'جاري الاستعادة...'
                  : 'Restoring...'
                : isSignedIn
                ? isRTL
                  ? 'استعادة من السحابة'
                  : 'Restore from Cloud'
                : isRTL
                ? 'تسجيل الدخول للاستعادة'
                : 'Sign in to Restore'}
            </span>
          </button>

          <button
            type="button"
            data-testid="truncated-cache-dismiss-btn"
            onClick={dismissTruncatedCachePrompt}
            aria-label={isRTL ? 'إغلاق' : 'Dismiss'}
            className="p-1 rounded-md hover:bg-black/5 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
