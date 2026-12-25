import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Check,
  Copy,
  Info,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import {
  ANDROID_APP_VERSION,
  ANDROID_RELEASE_TAG_DOWNLOAD_URL,
  ANDROID_SIGNING_SHA256,
} from '../../services/androidPlatform';
import { useFeatureFlags } from '../../services/featureFlagsClient';

interface DownloadsCardProps {
  onBackHome?: () => void;
  isRTL?: boolean;
}

/**
 * Public /downloads card using Raseedi's warm ivory / petrol / gold identity.
 * - Fixed GitHub release tag URL: releases/download/android-latest/raseedi.apk
 * - Shows real release version (1.0.1) and signing SHA-256 fingerprint for verification
 * - Download button: idle -> preparing -> started states (with reset timer)
 * - Copy fingerprint success state persists 3.2s
 * - Play Protect guidance accordion: closed by default on mobile (<640px), open on desktop
 * - Never instructs disabling Play Protect; respects downloadsPageEnabled kill switch
 */
export const DownloadsCard: React.FC<DownloadsCardProps> = ({
  onBackHome,
  isRTL = true,
}) => {
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const featureFlags = useFeatureFlags();
  const downloadsEnabled = featureFlags.downloadsPageEnabled;
  const [downloadPhase, setDownloadPhase] = useState<'idle' | 'loading' | 'started'>('idle');
  const [fingerprintCopied, setFingerprintCopied] = useState(false);
  const [isPlayProtectOpen, setIsPlayProtectOpen] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.innerWidth === 'number') {
      return window.innerWidth >= 640;
    }
    return false;
  });

  const downloadLoadingRef = useRef<number | null>(null);
  const downloadResetRef = useRef<number | null>(null);
  const copyResetRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (downloadLoadingRef.current !== null) window.clearTimeout(downloadLoadingRef.current);
      if (downloadResetRef.current !== null) window.clearTimeout(downloadResetRef.current);
      if (copyResetRef.current !== null) window.clearTimeout(copyResetRef.current);
    };
  }, []);

  const handleDownloadClick = () => {
    setDownloadPhase('loading');
    if (downloadLoadingRef.current !== null) window.clearTimeout(downloadLoadingRef.current);
    if (downloadResetRef.current !== null) window.clearTimeout(downloadResetRef.current);

    downloadLoadingRef.current = window.setTimeout(() => {
      setDownloadPhase('started');
      downloadResetRef.current = window.setTimeout(() => {
        setDownloadPhase('idle');
      }, 3600);
    }, 320);
  };

  const handleCopyFingerprint = async () => {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(ANDROID_SIGNING_SHA256);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = ANDROID_SIGNING_SHA256;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setFingerprintCopied(true);
      if (copyResetRef.current !== null) window.clearTimeout(copyResetRef.current);
      copyResetRef.current = window.setTimeout(() => {
        setFingerprintCopied(false);
      }, 3200);
    }
  };

  return (
    <section
      data-testid="downloads-page"
      dir={isRTL ? 'rtl' : 'ltr'}
      aria-labelledby="downloads-heading"
      className="w-full max-w-xl mx-auto px-1 sm:px-0 py-4 sm:py-8"
    >
      <article className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] raseedi-surface-raised raseedi-enter p-5 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[var(--color-gold)]/35 shadow-sm bg-[var(--color-bg)]">
            <BrandLogo className="w-full h-full" title={isRTL ? 'رَصِيدِي' : 'Raseedi'} />
          </div>

          <div className="space-y-2 max-w-md min-w-0">
            <div className="text-xs font-semibold text-[var(--color-gold-text)]">
              {isRTL ? 'تطبيق أندرويد الرسمي' : 'Official Android App'}
            </div>
            <h1
              id="downloads-heading"
              className="font-title text-2xl sm:text-3xl font-bold text-[var(--color-ink)] raseedi-diacritic-safe leading-[1.55]"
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

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--color-muted)]">
          <span className="font-semibold text-[var(--color-ink)] num-tabular">
            {isRTL ? 'الإصدار ' : 'Version '}
            <bdi dir="ltr">{ANDROID_APP_VERSION}</bdi>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <bdi dir="ltr">Android 8.0+</bdi>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <bdi dir="ltr">APK</bdi>
          </span>
        </div>

        <div className="space-y-3">
          {downloadsEnabled ? (
            <>
              <a
                href={ANDROID_RELEASE_TAG_DOWNLOAD_URL}
                download="raseedi.apk"
                rel="noopener noreferrer"
                onClick={handleDownloadClick}
                data-testid="downloads-primary-apk-btn"
                data-download-phase={downloadPhase}
                aria-label={isRTL ? 'تحميل تطبيق رصيدي بصيغة APK للأندرويد' : 'Download Raseedi Android APK'}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl raseedi-gold-cta raseedi-press bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-[var(--color-on-accent)] text-sm font-bold inline-flex items-center justify-center gap-2 text-center leading-snug transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]"
              >
                {downloadPhase === 'loading' ? (
                  <>
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>{isRTL ? 'جاري تجهيز التحميل...' : 'Preparing download...'}</span>
                  </>
                ) : downloadPhase === 'started' ? (
                  <>
                    <Check className="w-4 h-4 shrink-0 raseedi-copy-pulse" aria-hidden="true" />
                    <span>{isRTL ? 'بدأ تحميل ملف raseedi.apk' : 'Download started: raseedi.apk'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isRTL ? 'تحميل للأندرويد (APK)' : 'Download for Android (APK)'}</span>
                  </>
                )}
              </a>
              <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
                {isRTL
                  ? 'رابط مباشر وثابت يُحدَّث تلقائياً بأحدث نسخة رسمية موقَّعة — يظهر حجم الملف الدقيق أثناء التحميل.'
                  : 'Fixed official link updated automatically with the latest signed release — exact file size is shown by your browser during download.'}
              </p>
            </>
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

          {/* Honest Play Protect & Direct-Install Guidance Accordion (default closed on mobile) */}
          <div
            data-testid="downloads-play-protect-guidance"
            className="text-xs text-[var(--color-muted)] leading-relaxed text-start bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl overflow-hidden"
          >
            <button
              type="button"
              aria-expanded={isPlayProtectOpen}
              aria-controls="downloads-play-protect-body"
              data-testid="downloads-play-protect-toggle"
              onClick={() => setIsPlayProtectOpen((prev) => !prev)}
              className="w-full px-4 py-3 min-h-[44px] flex items-center justify-between gap-2 text-start text-[var(--color-ink)] font-semibold hover:bg-[var(--color-surface-subtle)]/40 transition-colors raseedi-press"
            >
              <span className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                <span className="leading-snug">
                  {isRTL
                    ? 'ملاحظة حول تنبيه Google Play Protect عند التثبيت'
                    : 'About the Google Play Protect notice during install'}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--color-muted)] shrink-0 transition-transform duration-150 ${
                  isPlayProtectOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <div
              id="downloads-play-protect-body"
              aria-hidden={!isPlayProtectOpen}
              className={
                isPlayProtectOpen
                  ? 'px-4 pb-4 pt-2 border-t border-[var(--color-line)]/70 space-y-2.5 raseedi-soft-enter'
                  : 'hidden'
              }
            >
              <p>
                {isRTL
                  ? 'ملف APK الرسمي لتطبيق رَصِيدِي موقَّع بشهادة المطوِّر الخاصة بالتطبيق. لأن التثبيت يتم مباشرةً من خارج متجر Google Play، يعرض نظام أندرويد رسالة تحقق تلقائية قبل التثبيت.'
                  : 'The official Raseedi APK is digitally signed with our developer certificate. Because it is installed directly outside Google Play, Android shows a standard notice before installing.'}
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[var(--color-ink)]/90">
                <li>
                  {isRTL
                    ? 'بعد انتهاء التحميل افتح ملف raseedi.apk.'
                    : 'After downloading, open raseedi.apk.'}
                </li>
                <li>
                  {isRTL
                    ? 'إذا طلب أندرويد إذن التثبيت من المتصفح، اسمح لهذا المصدر فقط لإكمال التثبيت.'
                    : 'If Android asks to allow installing from your browser, allow it for this source.'}
                </li>
                <li>
                  {isRTL
                    ? 'إذا ظهر تنبيه Play Protect، اضغط «مزيد من التفاصيل» ثم «التثبيت على أي حال» (مع إبقاء الحماية مفعَّلة).'
                    : 'If Play Protect shows a notice, tap "More details" then "Install anyway" (keep Play Protect enabled).'}
                </li>
              </ol>
            </div>
          </div>

          {/* Signing Certificate SHA-256 Fingerprint Verification */}
          <div
            data-testid="downloads-fingerprint-box"
            className="text-xs text-start bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <Info className="w-4 h-4 text-[var(--color-gold-text)] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-ink)]">
                    {isRTL ? 'بصمة شهادة التوقيع (SHA-256)' : 'Signing Certificate Fingerprint (SHA-256)'}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)] leading-snug">
                    {isRTL
                      ? 'للتحقق من أن ملف APK صادر من رَصِيدِي الرسمي ولم يتم تعديله.'
                      : 'Verify that this APK is signed by official Raseedi and unmodified.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyFingerprint()}
                data-testid="downloads-copy-fingerprint-btn"
                aria-label={isRTL ? 'نسخ بصمة شهادة التوقيع' : 'Copy signing certificate fingerprint'}
                className="shrink-0 min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] hover:border-[var(--color-accent)] text-[var(--color-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 raseedi-press focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
              >
                {fingerprintCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--color-income)] raseedi-copy-pulse" aria-hidden="true" />
                    <span className="hidden sm:inline text-[var(--color-income)]">
                      {isRTL ? 'تم النسخ' : 'Copied'}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                    <span className="hidden sm:inline">{isRTL ? 'نسخ' : 'Copy'}</span>
                  </>
                )}
              </button>
            </div>
            <div
              dir="ltr"
              data-testid="downloads-fingerprint-value"
              className="font-mono text-[11px] leading-relaxed text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-line)] rounded-lg px-3 py-2 break-all select-all"
            >
              {ANDROID_SIGNING_SHA256}
            </div>
            {fingerprintCopied && (
              <div
                role="status"
                aria-live="polite"
                className="text-[11px] font-semibold text-[var(--color-income)]"
              >
                {isRTL ? 'تم نسخ بصمة الشهادة بنجاح' : 'Certificate fingerprint copied'}
              </div>
            )}
          </div>
        </div>

        {onBackHome && (
          <div className="pt-2 border-t border-[var(--color-line)]">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--color-ink)] hover:text-[var(--color-accent)] inline-flex items-center gap-1.5 transition-colors raseedi-press focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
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
