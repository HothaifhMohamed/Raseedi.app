import React from 'react';
import { Download, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { ANDROID_DOWNLOAD_URL } from '../../services/androidPlatform';
import { useFeatureFlags } from '../../services/featureFlagsClient';

interface DownloadsCardProps {
  onBackHome?: () => void;
  isRTL?: boolean;
}

/**
 * Elegant public /downloads card using Raseedi's warm ivory / petrol / gold identity.
 * Uses the FIXED stable GitHub Releases latest download URL for raseedi.apk.
 * Zero emoji, zero fabricated version/size metadata, reduced-motion safe.
 */
export const DownloadsCard: React.FC<DownloadsCardProps> = ({
  onBackHome,
  isRTL = true,
}) => {
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const featureFlags = useFeatureFlags();
  const downloadsEnabled = featureFlags.downloadsPageEnabled;

  return (
    <section
      data-testid="downloads-page"
      dir={isRTL ? 'rtl' : 'ltr'}
      aria-labelledby="downloads-heading"
      className="w-full max-w-xl mx-auto py-4 sm:py-8"
    >
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] raseedi-surface-raised p-6 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[var(--color-gold)]/35 shadow-sm bg-[var(--color-bg)]">
            <BrandLogo className="w-full h-full" title={isRTL ? 'رَصِيدِي' : 'Raseedi'} />
          </div>

          <div className="space-y-2 max-w-md">
            <div className="text-xs font-semibold text-[var(--color-gold-text)]">
              {isRTL ? 'تطبيق أندرويد الرسمي' : 'Official Android App'}
            </div>
            <h1
              id="downloads-heading"
              className="font-title text-2xl sm:text-3xl font-bold text-[var(--color-ink)] leading-snug"
            >
              {isRTL ? 'رَصِيدِي للأندرويد' : 'Raseedi for Android'}
            </h1>
            <p className="text-sm text-[var(--color-muted)] leading-relaxed">
              {isRTL
                ? 'تابع مصاريفك ومحافظك وميزانيتك الشهرية بسهولة من تطبيق أندرويد مباشر ومتجدد تلقائياً.'
                : 'Track expenses, wallets, and monthly budgets in the official Raseedi Android app.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-[var(--color-muted)]">
          <span>Android 8.0+</span>
          <span aria-hidden="true">·</span>
          <span>
            <bdi dir="ltr">APK</bdi>
          </span>
        </div>

        <div className="space-y-3">
          {downloadsEnabled ? (
            <a
              href={ANDROID_DOWNLOAD_URL}
              download="raseedi.apk"
              rel="noopener noreferrer"
              data-testid="downloads-primary-apk-btn"
              aria-label={isRTL ? 'تحميل تطبيق رصيدي بصيغة APK للأندرويد' : 'Download Raseedi Android APK'}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl raseedi-gold-cta bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-[var(--color-on-accent)] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isRTL ? 'تحميل للأندرويد (APK)' : 'Download for Android (APK)'}</span>
            </a>
          ) : (
            <div
              data-testid="downloads-paused-notice"
              className="w-full px-4 py-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-muted)] leading-relaxed"
            >
              {isRTL
                ? 'تم إيقاف تحميل ملف APK مؤقتاً للصيانة. يمكنك استخدام رصيدي مباشرة من المتصفح الآن.'
                : 'APK downloads are temporarily paused for maintenance. You can continue using Raseedi in your browser.'}
            </div>
          )}

          <p className="text-xs text-[var(--color-muted)] leading-relaxed flex items-start justify-center gap-2 text-start bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl p-3.5">
            <ShieldCheck className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {isRTL
                ? 'بعد انتهاء التحميل، افتح ملف raseedi.apk. إذا طلب منك أندرويد السماح بالتثبيت من المتصفح، اختر الإعدادات ثم فعّل السماح لهذا المصدر لإكمال التثبيت.'
                : 'After downloading, open raseedi.apk. If Android asks to allow installation from your browser, enable it for this source to finish installing.'}
            </span>
          </p>
        </div>

        {onBackHome && (
          <div className="pt-2 border-t border-[var(--color-line)]">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--color-ink)] hover:text-[var(--color-accent)] inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
            >
              <BackIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isRTL ? 'العودة إلى الرئيسية' : 'Back to Home'}</span>
            </button>
          </div>
        )}
      </article>
    </section>
  );
};
