import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANDROID_APP_VERSION,
  ANDROID_RELEASE_TAG_DOWNLOAD_URL,
  ANDROID_SIGNING_SHA256,
} from './androidPlatform';

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('mobilePolish: micro-interactions & reduced-motion CSS contract', () => {
  it('defines GPU-only shared motion utilities and diacritic-safe helper in src/index.css', () => {
    const css = readRepoFile('src/index.css');
    for (const cls of [
      '.raseedi-press',
      '.raseedi-lift',
      '.raseedi-enter',
      '.raseedi-modal-enter',
      '.raseedi-toast-enter',
      '.raseedi-tab-panel',
      '.raseedi-progress-fill',
      '.raseedi-copy-pulse',
      '.raseedi-toggle-thumb',
      '.raseedi-diacritic-safe',
    ]) {
      assert.ok(css.includes(cls), `Missing CSS utility ${cls} in src/index.css`);
    }
    // Mobile iOS auto-zoom safeguard
    assert.ok(css.includes('@media (max-width: 640px)'));
    assert.ok(css.includes('font-size: 16px;'));
  });

  it('disables every animation and transition utility under prefers-reduced-motion: reduce', () => {
    const css = readRepoFile('src/index.css');
    const rmIndex = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(rmIndex >= 0, 'Missing prefers-reduced-motion block');
    const rmBlock = css.slice(rmIndex);
    for (const cls of [
      '.raseedi-toast-enter',
      '.raseedi-tab-panel',
      '.raseedi-copy-pulse',
      '.raseedi-progress-fill',
      '.raseedi-toggle-thumb',
      '.raseedi-press',
      '.raseedi-lift',
      '.raseedi-nav-indicator',
      '.raseedi-save-progress',
    ]) {
      assert.ok(rmBlock.includes(cls), `Class ${cls} missing from prefers-reduced-motion block`);
    }
  });

  it('uses GPU scaleX progress bar, toast slide-in, and reduced-motion-safe bottom nav press', () => {
    const budget = readRepoFile('src/components/budget/BudgetPage.tsx');
    assert.ok(budget.includes('raseedi-progress-fill'));
    assert.ok(budget.includes('scaleX('));

    const toast = readRepoFile('src/components/common/ToastNotification.tsx');
    assert.ok(toast.includes('raseedi-toast-enter'));
    assert.ok(toast.includes('min-h-[40px] min-w-[40px]'));

    const bottomNav = readRepoFile('src/components/BottomNav.tsx');
    assert.ok(bottomNav.includes('raseedi-press'));
    assert.ok(bottomNav.includes('leading-[1.4]'));
  });
});

describe('mobilePolish: 375px header, diacritics, CTAs, and touch targets', () => {
  it('protects Arabic diacritics with generous line-height on brand headings', () => {
    const auth = readRepoFile('src/components/auth/AuthGateScreen.tsx');
    const navbar = readRepoFile('src/components/Navbar.tsx');
    const downloads = readRepoFile('src/components/downloads/DownloadsCard.tsx');
    const notice = readRepoFile('src/components/common/MobileAppDownloadNotice.tsx');

    assert.ok(auth.includes('raseedi-diacritic-safe'));
    assert.ok(navbar.includes('raseedi-diacritic-safe'));
    assert.ok(downloads.includes('raseedi-diacritic-safe'));
    assert.ok(notice.includes('raseedi-diacritic-safe'));
  });

  it('keeps AuthGate hero CTAs wrappable with >=48px height and preserves verbatim PRO pricing', () => {
    const auth = readRepoFile('src/components/auth/AuthGateScreen.tsx');
    const googleBtnMatch = auth.match(/data-testid="auth-gate-google-btn"[\s\S]*?className="([^"]+)"/);
    assert.ok(googleBtnMatch, 'Google CTA not found');
    assert.ok(googleBtnMatch[1].includes('min-h-[48px]'));
    assert.ok(!googleBtnMatch[1].includes('whitespace-nowrap'));

    const guestBtnMatch = auth.match(/data-testid="auth-gate-guest-btn"[\s\S]*?className="([^"]+)"/);
    assert.ok(guestBtnMatch, 'Guest CTA not found');
    assert.ok(guestBtnMatch[1].includes('min-h-[48px]'));
    assert.ok(!guestBtnMatch[1].includes('whitespace-nowrap'));

    assert.ok(auth.includes('$2.99/month (99 EGP)'));
    assert.ok(auth.includes('auth-nav-about-link'));
    assert.ok(auth.includes('auth-nav-guide-link'));
    assert.ok(auth.includes('auth-nav-support-link'));
  });

  it('upgrades touch targets across AuthGate header, Admin tabs, and mobile download notice', () => {
    const auth = readRepoFile('src/components/auth/AuthGateScreen.tsx');
    assert.ok(!auth.includes('min-h-[40px] inline-flex items-center whitespace-nowrap shrink-0 raseedi-press'));

    const admin = readRepoFile('src/components/more/AdminCodePanelModal.tsx');
    for (const tab of ['users', 'orgs', 'audit', 'flags', 'errors', 'security']) {
      const m = admin.match(new RegExp(`data-testid="admin-tab-${tab}"[\\s\\S]{0,420}min-h-\\[44px\\]`));
      assert.ok(m, `Admin tab ${tab} should be min-h-[44px]`);
    }

    const notice = readRepoFile('src/components/common/MobileAppDownloadNotice.tsx');
    assert.ok(notice.includes('min-h-[44px] px-3.5'));
    assert.ok(notice.includes('min-h-[44px] min-w-[44px]'));
  });
});

describe('mobilePolish: /downloads page, Play Protect guidance & signing fingerprint', () => {
  it('matches assetlinks.json SHA-256 fingerprint and android/app/build.gradle version', () => {
    const assetlinks = JSON.parse(readRepoFile('public/.well-known/assetlinks.json'));
    const fingerprints: string[] = assetlinks[0]?.target?.sha256_cert_fingerprints || [];
    assert.ok(
      fingerprints.includes(ANDROID_SIGNING_SHA256),
      'ANDROID_SIGNING_SHA256 must match public/.well-known/assetlinks.json'
    );

    const gradle = readRepoFile('android/app/build.gradle');
    assert.ok(gradle.includes(`versionName "${ANDROID_APP_VERSION}"`));
    assert.equal(ANDROID_APP_VERSION, '1.0.1');
    assert.equal(
      ANDROID_RELEASE_TAG_DOWNLOAD_URL,
      'https://github.com/HothaifhMohamed/Raseedi.app/releases/download/android-latest/raseedi.apk'
    );
  });

  it('shows honest Play Protect steps without advising disabling Play Protect and respects kill switch', () => {
    const downloads = readRepoFile('src/components/downloads/DownloadsCard.tsx');
    assert.ok(downloads.includes('ANDROID_RELEASE_TAG_DOWNLOAD_URL'));
    assert.ok(downloads.includes('ANDROID_APP_VERSION'));
    assert.ok(downloads.includes('ANDROID_SIGNING_SHA256'));
    assert.ok(downloads.includes('featureFlags.downloadsPageEnabled'));
    assert.ok(downloads.includes('downloads-play-protect-guidance'));
    assert.ok(downloads.includes('مزيد من التفاصيل'));
    assert.ok(downloads.includes('التثبيت على أي حال'));
    assert.ok(downloads.includes('More details'));
    assert.ok(downloads.includes('Install anyway'));
    assert.ok(downloads.includes('downloads-copy-fingerprint-btn'));

    // Never instruct users to disable Play Protect or device security
    const lowered = downloads.toLowerCase();
    assert.ok(!lowered.includes('disable play protect'));
    assert.ok(!lowered.includes('turn off play protect'));
    assert.ok(!downloads.includes('إيقاف Play Protect'));
    assert.ok(!downloads.includes('تعطيل Play Protect'));
    assert.ok(!downloads.includes('تعطيل الحماية'));
  });
});

describe('mobilePolish batch 2: skeletons, toasts, a11y, inputs, scroll & offline', () => {
  it('covers every second-batch motion utility and smooth-scroll under prefers-reduced-motion', () => {
    const css = readRepoFile('src/index.css');
    assert.ok(css.includes('@media (prefers-reduced-motion: no-preference)'));
    assert.ok(css.includes('scroll-behavior: smooth;'));
    assert.ok(css.includes('scroll-margin-top:'));

    const rmIndex = css.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(rmIndex >= 0);
    const rmBlock = css.slice(rmIndex);
    for (const token of [
      '.raseedi-skeleton-pulse',
      '.raseedi-backdrop-fade',
      '.raseedi-sheet-enter',
      '.raseedi-skip-link',
      'scroll-behavior: auto !important;',
    ]) {
      assert.ok(rmBlock.includes(token), `Missing ${token} in prefers-reduced-motion block`);
    }
    assert.ok(css.includes('.raseedi-sheet-handle'));
    assert.ok(css.includes('.raseedi-header-scrolled'));
  });

  it('provides opacity-only skeletons with aria-busy/role=status/aria-hidden and TableRowsSkeleton', () => {
    const skeletons = readRepoFile('src/components/common/SkeletonLoaders.tsx');
    assert.ok(skeletons.includes('export const TableRowsSkeleton'));
    assert.ok(skeletons.includes('raseedi-skeleton-pulse'));
    assert.ok(skeletons.includes('aria-busy="true"'));
    assert.ok(skeletons.includes('aria-hidden="true"'));
    assert.ok(skeletons.includes('role="status"'));
    // Calm opacity-only pulse, no infinite shimmer sweep in markup/classes
    const codeOnly = skeletons.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.ok(!codeOnly.includes('shimmer'));
    assert.ok(!codeOnly.includes('raseedi-scan-sweep'));
  });

  it('differentiates toast variants by icon + color with sane timings and ARIA live regions', () => {
    const toast = readRepoFile('src/components/common/ToastNotification.tsx');
    assert.ok(toast.includes('CheckCircle2'));
    assert.ok(toast.includes('XCircle'));
    assert.ok(toast.includes('AlertTriangle'));
    assert.ok(toast.includes('Info'));
    assert.ok(toast.includes('7000'));
    assert.ok(toast.includes('4500'));
    assert.ok(toast.includes("role={isUrgent ? 'alert' : 'status'}"));
    assert.ok(toast.includes("aria-live={isUrgent ? 'assertive' : 'polite'}"));
    assert.ok(toast.includes('aria-atomic="true"'));
  });

  it('adds skip-to-content links, #main-content landmarks, scroll shadow, and back-to-top button', () => {
    const app = readRepoFile('src/App.tsx');
    const auth = readRepoFile('src/components/auth/AuthGateScreen.tsx');
    assert.ok(app.includes('skip-to-content-link'));
    assert.ok(app.includes('id="main-content"'));
    assert.ok(auth.includes('skip-to-content-link'));
    assert.ok(auth.includes('id="main-content"'));
    assert.ok(auth.includes('raseedi-header-scrolled'));
    assert.ok(auth.includes('back-to-top-btn'));
    assert.ok(auth.includes('{ passive: true }'));
    assert.ok(auth.includes('(prefers-reduced-motion: reduce)'));
  });

  it('adds 44px search clear buttons, PIN show/hide toggle, empty-state CTAs, and tabular-nums', () => {
    const tx = readRepoFile('src/components/home/TransactionsTab.tsx');
    assert.ok(tx.includes('transactions-search-clear-btn'));
    assert.ok(tx.includes('min-h-[44px] min-w-[44px]'));

    const admin = readRepoFile('src/components/more/AdminCodePanelModal.tsx');
    assert.ok(admin.includes('admin-passcode-visibility-btn'));
    assert.ok(admin.includes('admin-users-search-clear-btn'));
    assert.ok(admin.includes('TableRowsSkeleton'));
    assert.ok(admin.includes('searchQuery.length >= 50'));
    assert.ok(admin.includes('num-tabular'));

    const adminTabs = readRepoFile('src/components/more/AdminGapsTabs.tsx');
    assert.ok(adminTabs.includes('admin-audit-clear-filter-btn'));
    assert.ok(adminTabs.includes('admin-errors-clear-filter-btn'));
    assert.ok(adminTabs.includes('TableRowsSkeleton'));
    assert.ok(adminTabs.includes('×{err.count}'));
    assert.ok(adminTabs.includes('num-tabular'));
  });

  it('upgrades offline/back-online notice, background sync live region, gold contrast, and downloads accordion', () => {
    const pwa = readRepoFile('src/components/common/PWAInstallPrompt.tsx');
    assert.ok(pwa.includes('back-online-banner'));
    assert.ok(pwa.includes('offline-banner-retry'));
    assert.ok(pwa.includes('min-h-[44px]'));

    const sync = readRepoFile('src/components/common/BackgroundSyncBanner.tsx');
    assert.ok(sync.includes('aria-live='));
    assert.ok(sync.includes('raseedi-progress-fill'));
    assert.ok(sync.includes('scaleX('));

    const backup = readRepoFile('src/components/more/BackupModal.tsx');
    assert.ok(backup.includes('text-[var(--color-gold-text)] dark:text-[var(--color-gold)]'));

    const downloads = readRepoFile('src/components/downloads/DownloadsCard.tsx');
    assert.ok(downloads.includes('downloads-play-protect-toggle'));
    assert.ok(downloads.includes("downloadPhase === 'loading'"));
    assert.ok(downloads.includes("downloadPhase === 'started'"));
    assert.ok(downloads.includes('window.innerWidth >= 640'));
    assert.ok(downloads.includes('3200'));
    assert.ok(downloads.includes('aria-live="polite"'));
  });
});
