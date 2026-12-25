import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DOWNLOADS_PAGE_PATH,
  isMobileWebUserAgent,
  MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY,
  shouldShowMobileDownloadNotice,
} from '../../services/androidPlatform';
import { isNativeAndroidOrCapacitor } from '../../services/nativeShell';
import { usePrefersReducedMotion } from './SensitiveFeedback';

interface MobileAppDownloadNoticeProps {
  isNotificationPrimerVisible: boolean;
  isOverlayOpen: boolean;
}

function readNoticeSeen(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

function markNoticeSeen(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors silently
  }
}

/**
 * One-time, dismissible bottom notice inviting mobile-web visitors to download
 * the official Android app from /downloads.
 * - Never shown inside native Capacitor shell or on desktop.
 * - Never shown on /downloads itself.
 * - Never stacks on top of the notification primer or open modal overlays.
 */
export const MobileAppDownloadNotice: React.FC<MobileAppDownloadNoticeProps> = ({
  isNotificationPrimerVisible,
  isOverlayOpen,
}) => {
  const { isRTL } = useApp();
  const reducedMotion = usePrefersReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isNative = isNativeAndroidOrCapacitor();
    const isMobileUA = isMobileWebUserAgent(window.navigator?.userAgent || '');
    const isMobileWidth = window.innerWidth <= 768;
    const isDownloadsPage = window.location.pathname.replace(/\/+$/, '') === DOWNLOADS_PAGE_PATH;

    // Slight dwell delay so we never fire abruptly or race the notification primer
    const timer = window.setTimeout(() => {
      const eligible = shouldShowMobileDownloadNotice({
        isNative,
        isMobileViewportOrUA: isMobileUA && isMobileWidth,
        isDownloadsPage,
        alreadyShownOrDismissed: readNoticeSeen(),
        isNotificationPrimerVisible,
        isOverlayOpen,
      });
      if (eligible) {
        markNoticeSeen();
        setVisible(true);
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [isNotificationPrimerVisible, isOverlayOpen]);

  // Hide immediately if the notification primer opens after us
  useEffect(() => {
    if (visible && (isNotificationPrimerVisible || isOverlayOpen)) {
      setVisible(false);
    }
  }, [visible, isNotificationPrimerVisible, isOverlayOpen]);

  if (!visible) return null;

  const dismiss = () => {
    markNoticeSeen();
    setVisible(false);
  };

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-[45] flex justify-center pointer-events-none"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <div
        role="region"
        aria-label={isRTL ? 'دعوة لتحميل تطبيق رصيدي للأندرويد' : 'Download Raseedi Android app'}
        data-testid="mobile-download-notice"
        className={`pointer-events-auto w-full max-w-md rounded-2xl bg-[var(--color-surface)] border border-[var(--color-gold)]/45 raseedi-surface-overlay px-4 py-3 flex items-center justify-between gap-3 ${
          reducedMotion ? '' : 'raseedi-soft-enter'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--color-ink)] raseedi-diacritic-safe leading-[1.55] truncate">
              {isRTL ? 'تطبيق رَصِيدِي للأندرويد متاح الآن' : 'Raseedi Android app available'}
            </div>
            <div className="text-[11px] text-[var(--color-muted)] leading-snug truncate">
              {isRTL ? 'تجربة أسرع مع البصمة والتنبيهات' : 'Faster experience with biometrics & alerts'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={DOWNLOADS_PAGE_PATH}
            onClick={dismiss}
            data-testid="mobile-download-notice-cta"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-[var(--color-on-accent)] text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition-colors raseedi-press focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
          >
            {isRTL ? 'تحميل' : 'Download'}
          </a>
          <button
            type="button"
            onClick={dismiss}
            data-testid="mobile-download-notice-dismiss"
            aria-label={isRTL ? 'إغلاق إشعار تحميل التطبيق' : 'Dismiss app download notice'}
            className="min-h-[44px] min-w-[44px] rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] flex items-center justify-center transition-colors raseedi-press focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
