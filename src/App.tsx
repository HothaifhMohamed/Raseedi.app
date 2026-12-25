/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { useOrg } from './context/OrgContext';
import { shouldShowAds } from './services/subscriptionHelpers';
import {
  shouldLoadMonetagZone,
  syncMonetagZoneScript,
  teardownMonetagZoneScript,
} from './services/monetag';
import { useModalBackHandler } from './hooks/useModalBackHandler';
import { resetScrollToTop } from './hooks/useScrollToTop';
import {
  clearScrollPositionInStorage,
  getBrowserSessionStorage,
  TRANSACTIONS_LIMIT_STORAGE_KEY,
  TRANSACTIONS_SCROLL_STORAGE_KEY,
} from './services/scrollRestoration';
import {
  safeReadFullLedgerPref,
  safeWriteFullLedgerPref,
} from './services/navigation';
import {
  getActiveAdSuppressingOverlaysCount,
  resolveScreenHasPublisherContent,
  shouldAllowActiveAdsOnCurrentScreen,
  subscribeAdSuppressingOverlays,
} from './services/adPlacement';
import { getAppUpdateState, subscribeAppUpdate } from './services/appUpdate';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { SplashScreen } from './components/SplashScreen';
import { HomeDashboard } from './components/home/HomeDashboard';
import { UndoSnackbar } from './components/common/UndoSnackbar';
import { ToastNotification } from './components/common/ToastNotification';
import { PinLockModal } from './components/common/PinLockModal';
import { PWAInstallPrompt, OfflineIndicator } from './components/common/PWAInstallPrompt';
import { NotificationPermissionPrompt } from './components/common/NotificationPermissionPrompt';
import { MobileAppDownloadNotice } from './components/common/MobileAppDownloadNotice';
import {
  armNativeSplashSafetyTimeout,
  hideNativeSplashSafely,
  installNativeExternalLinkInterceptor,
  registerAndroidBackButton,
  registerAndroidDeepLinkListener,
  subscribePlatformNetworkStatus,
} from './services/nativeShell';
import { BackgroundSyncBanner } from './components/common/BackgroundSyncBanner';
import { TruncatedCacheBanner } from './components/common/TruncatedCacheBanner';
import { AppUpdateBanner } from './components/common/AppUpdateBanner';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import {
  InlineSectionSkeleton,
  ModalOverlaySkeleton,
} from './components/common/SkeletonLoaders';
import {
  hasAdSenseConsent,
  subscribeAdConsentChanges,
} from './components/common/AdConsentBanner';
import { AuthGateScreen } from './components/auth/AuthGateScreen';
import { AccountDisabledScreen } from './components/common/AccountDisabledScreen';
import { subscribeAccountDisabled, type AccountDisabledState } from './services/firebase';
import { LogoutConfirmationModal } from './components/more/LogoutConfirmationModal';
import { TimedPeriodicAd } from './components/common/TimedPeriodicAd';

const loadTransactionsTab = () => import('./components/home/TransactionsTab');
const loadWalletsPage = () => import('./components/wallets/WalletsPage');
const loadWalletDetailPage = () => import('./components/wallets/WalletDetailPage');
const loadBudgetPage = () => import('./components/budget/BudgetPage');
const loadMoreMenu = () => import('./components/more/MoreMenu');
const loadStatisticsTab = () => import('./components/home/StatisticsTab');
const loadTemplatesTab = () => import('./components/home/TemplatesTab');
const loadRaseediCreditsModal = () => import('./components/rewards/RaseediCreditsModal');
const loadRewardedAdModal = () => import('./components/rewards/RewardedAdModal');
const loadTransactionModal = () => import('./components/TransactionModal');
const loadFilterModal = () => import('./components/home/FilterModal');
const loadCurrencyPickerModal = () => import('./components/common/CurrencyPickerModal');
const loadUpgradeModal = () => import('./components/common/UpgradeModal');
const loadSettingsModal = () => import('./components/more/SettingsModal');
const loadBackupModal = () => import('./components/more/BackupModal');
const loadAdminCodePanelModal = () => import('./components/more/AdminCodePanelModal');
const loadOrganizationHubModal = () => import('./components/organization/OrganizationHubModal');
const loadOrgMigrationWizardModal = () => import('./components/organization/OrgMigrationWizardModal');
const loadOnboardingModal = () => import('./components/OnboardingModal');

const TransactionsTab = React.lazy(() =>
  loadTransactionsTab().then((m) => ({ default: m.TransactionsTab }))
);
const WalletsPage = React.lazy(() =>
  loadWalletsPage().then((m) => ({ default: m.WalletsPage }))
);
const WalletDetailPage = React.lazy(() =>
  loadWalletDetailPage().then((m) => ({ default: m.WalletDetailPage }))
);
const BudgetPage = React.lazy(() =>
  loadBudgetPage().then((m) => ({ default: m.BudgetPage }))
);
const MoreMenu = React.lazy(() =>
  loadMoreMenu().then((m) => ({ default: m.MoreMenu }))
);
const StatisticsTab = React.lazy(() =>
  loadStatisticsTab().then((m) => ({ default: m.StatisticsTab }))
);
const TemplatesTab = React.lazy(() =>
  loadTemplatesTab().then((m) => ({ default: m.TemplatesTab }))
);
const RaseediCreditsModal = React.lazy(() =>
  loadRaseediCreditsModal().then((m) => ({
    default: m.RaseediCreditsModal,
  }))
);
const RewardedAdModal = React.lazy(() =>
  loadRewardedAdModal().then((m) => ({
    default: m.RewardedAdModal,
  }))
);
const TransactionModal = React.lazy(() =>
  loadTransactionModal().then((m) => ({ default: m.TransactionModal }))
);
const FilterModal = React.lazy(() =>
  loadFilterModal().then((m) => ({ default: m.FilterModal }))
);
const CurrencyPickerModal = React.lazy(() =>
  loadCurrencyPickerModal().then((m) => ({
    default: m.CurrencyPickerModal,
  }))
);
const UpgradeModal = React.lazy(() =>
  loadUpgradeModal().then((m) => ({ default: m.UpgradeModal }))
);
const SettingsModal = React.lazy(() =>
  loadSettingsModal().then((m) => ({ default: m.SettingsModal }))
);
const BackupModal = React.lazy(() =>
  loadBackupModal().then((m) => ({ default: m.BackupModal }))
);
const AdminCodePanelModal = React.lazy(() =>
  loadAdminCodePanelModal().then((m) => ({
    default: m.AdminCodePanelModal,
  }))
);
const OrganizationHubModal = React.lazy(() =>
  loadOrganizationHubModal().then((m) => ({
    default: m.OrganizationHubModal,
  }))
);
const OrgMigrationWizardModal = React.lazy(() =>
  loadOrgMigrationWizardModal().then((m) => ({
    default: m.OrgMigrationWizardModal,
  }))
);
const OnboardingModal = React.lazy(() =>
  loadOnboardingModal().then((m) => ({
    default: m.OnboardingModal,
  }))
);

const MainLayout: React.FC = () => {
  const {
    isLoading,
    isCloudLoaded,
    hasCompletedOnboarding,
    user,
    isGuestMode,
    isAppLocked,
    unlockApp,
    activeNav,
    activeWalletId,
    wallets,
    transactions,
    budgets,
    templates,
    lockedWalletIds,
    homeTab,
    setHomeTab,
    isAddModalOpen,
    setIsAddModalOpen,
    editingTransaction,
    transactionDraft,
    currencyPickerOpen,
    currencyPickerSelectedCode,
    closeCurrencyPicker,
    onCurrencySelectCallback,
    isFilterOpen,
    setIsFilterOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isBackupOpen,
    setIsBackupOpen,
    isUpgradeModalOpen,
    setIsUpgradeModalOpen,
    isLogoutModalOpen,
    setIsLogoutModalOpen,
    isAdminCodeModalOpen,
    setIsAdminCodeModalOpen,
    isOrgHubOpen,
    setIsOrgHubOpen,
    isOrgMigrationModalOpen,
    legacyLocalOrgs,
    isWorkspaceModalOpen,
    isCreditsModalOpen,
    isRewardedAdModalOpen,
    creditsToast,
    dismissCreditsToast,
    toastMessage,
    undoAction,
    backgroundImportSync,
    truncatedCachePrompt,
    orgActionError,
    orgMigrationSuccessMessage,
    notificationPromptTrigger,
    setActiveNav,
    isPro,
    subscriptionSummary,
    hasActiveAdFreePass,
    isAdminUser,
    signOutGoogleAccount,
    t,
    isRTL,
  } = useApp();
  const { activeOrgSubscriptionState } = useOrg();

  const [accountDisabledState, setAccountDisabledState] = React.useState<AccountDisabledState>({
    disabled: false,
    reason: null,
  });
  React.useEffect(() => subscribeAccountDisabled(setAccountDisabledState), []);

  const allowAdsForUser = shouldShowAds(subscriptionSummary, {
    isProFlag: isPro,
    creditsAdFreeActive: hasActiveAdFreePass,
    activeOrgSubscriptionState,
  });

  const [hasConsentForAds, setHasConsentForAds] = React.useState<boolean>(() => hasAdSenseConsent());
  const [isBrowserOnline, setIsBrowserOnline] = React.useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [activeLocalOverlaysCount, setActiveLocalOverlaysCount] = React.useState<number>(() =>
    getActiveAdSuppressingOverlaysCount()
  );
  const [isAppUpdateBannerVisible, setIsAppUpdateBannerVisible] = React.useState<boolean>(() => {
    const st = getAppUpdateState();
    return Boolean(st.updateAvailable && !st.dismissed);
  });
  const [showFullLedger, setShowFullLedgerState] = React.useState<boolean>(() =>
    activeNav === 'home' && homeTab === 'transactions' ? safeReadFullLedgerPref() : false
  );

  const setShowFullLedger = React.useCallback((next: boolean) => {
    setShowFullLedgerState(next);
    safeWriteFullLedgerPref(next);
  }, []);

  React.useEffect(() => {
    if (activeNav !== 'home' || homeTab !== 'transactions') {
      if (showFullLedger) {
        setShowFullLedgerState(false);
        safeWriteFullLedgerPref(false);
      }
    }
  }, [activeNav, homeTab, showFullLedger]);

  const prevRouteKeyRef = React.useRef<string>(
    `${activeNav}|${homeTab}|${showFullLedger ? '1' : '0'}|${activeWalletId || ''}`
  );
  React.useLayoutEffect(() => {
    const nextKey = `${activeNav}|${homeTab}|${showFullLedger ? '1' : '0'}|${activeWalletId || ''}`;
    if (prevRouteKeyRef.current === nextKey) return;
    prevRouteKeyRef.current = nextKey;
    resetScrollToTop();
  }, [activeNav, homeTab, showFullLedger, activeWalletId]);

  React.useEffect(() => {
    return subscribeAdConsentChanges(() => {
      setHasConsentForAds(hasAdSenseConsent());
    });
  }, []);

  React.useEffect(() => {
    return subscribeAdSuppressingOverlays(() => {
      setActiveLocalOverlaysCount(getActiveAdSuppressingOverlaysCount());
    });
  }, []);

  React.useEffect(() => {
    return subscribeAppUpdate((st) => {
      setIsAppUpdateBannerVisible(Boolean(st.updateAvailable && !st.dismissed));
    });
  }, []);

  React.useEffect(() => {
    return subscribePlatformNetworkStatus((connected) => {
      setIsBrowserOnline(connected);
    });
  }, []);

  // Native splash safety timeout on mount + hide once app loading completes
  React.useEffect(() => {
    return armNativeSplashSafetyTimeout(6000);
  }, []);

  React.useEffect(() => {
    if (!isLoading) {
      hideNativeSplashSafely(400);
    }
  }, [isLoading]);

  // Native external link interceptor (WhatsApp, social, ads, non-live origins leave WebView)
  React.useEffect(() => {
    return installNativeExternalLinkInterceptor();
  }, []);

  // Native deep link handler (https://raseedi-app-steel.vercel.app/* and raseedi://*)
  React.useEffect(() => {
    return registerAndroidDeepLinkListener((result) => {
      if (result.publicSection) {
        if (typeof window !== 'undefined') {
          window.history.pushState(null, '', result.targetPath);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        return;
      }
      if (result.targetPath === '/budget') setActiveNav('budget');
      else if (result.targetPath === '/wallets') setActiveNav('wallets');
      else if (result.targetPath === '/more') setActiveNav('more');
      else setActiveNav('home');
    });
  }, [setActiveNav]);

  // Native Android hardware back button: register ONCE via refs (no duplicate listeners on state updates).
  // Precedence: ignore during startup -> modal/sheet first -> history back -> root exit.
  const backButtonCallbacksRef = React.useRef<{
    hasOpenModal: () => boolean;
    closeTopModal: () => boolean;
    canGoBackInHistory: () => boolean;
    goBackInHistory: () => void;
    isAtRoot: () => boolean;
    isStartupReady: () => boolean;
  }>({
    hasOpenModal: () => false,
    closeTopModal: () => false,
    canGoBackInHistory: () => false,
    goBackInHistory: () => {},
    isAtRoot: () => true,
    isStartupReady: () => false,
  });

  backButtonCallbacksRef.current = {
    isStartupReady: () => !isLoading,
    hasOpenModal: () => Boolean(
      isAddModalOpen ||
        isFilterOpen ||
        isSettingsOpen ||
        isBackupOpen ||
        isUpgradeModalOpen ||
        isLogoutModalOpen ||
        isAdminCodeModalOpen ||
        isOrgHubOpen ||
        isCreditsModalOpen ||
        isRewardedAdModalOpen ||
        isWorkspaceModalOpen ||
        (currencyPickerOpen && Boolean(onCurrencySelectCallback)) ||
        getActiveAdSuppressingOverlaysCount() > 0
    ),
    closeTopModal: () => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
        return true;
      }
      if (isAddModalOpen) { setIsAddModalOpen(false); return true; }
      if (isFilterOpen) { setIsFilterOpen(false); return true; }
      if (isSettingsOpen) { setIsSettingsOpen(false); return true; }
      if (isBackupOpen) { setIsBackupOpen(false); return true; }
      if (isUpgradeModalOpen) { setIsUpgradeModalOpen(false); return true; }
      if (isLogoutModalOpen) { setIsLogoutModalOpen(false); return true; }
      if (isAdminCodeModalOpen) { setIsAdminCodeModalOpen(false); return true; }
      if (isOrgHubOpen) { setIsOrgHubOpen(false); return true; }
      if (currencyPickerOpen && onCurrencySelectCallback) { closeCurrencyPicker(); return true; }
      return false;
    },
    canGoBackInHistory: () =>
      typeof window !== 'undefined' && window.history.length > 1,
    goBackInHistory: () => {
      if (showFullLedger) {
        setShowFullLedger(false);
        return;
      }
      if (homeTab !== 'transactions') {
        setHomeTab('transactions');
        return;
      }
      if (activeNav !== 'home') {
        setActiveNav('home');
        return;
      }
      if (typeof window !== 'undefined') window.history.back();
    },
    isAtRoot: () => activeNav === 'home' && homeTab === 'transactions' && !showFullLedger,
  };

  React.useEffect(() => {
    return registerAndroidBackButton({
      isStartupReady: () => backButtonCallbacksRef.current.isStartupReady(),
      hasOpenModal: () => backButtonCallbacksRef.current.hasOpenModal(),
      closeTopModal: () => backButtonCallbacksRef.current.closeTopModal(),
      canGoBackInHistory: () => backButtonCallbacksRef.current.canGoBackInHistory(),
      goBackInHistory: () => backButtonCallbacksRef.current.goBackInHistory(),
      isAtRoot: () => backButtonCallbacksRef.current.isAtRoot(),
    });
  }, []);

  const activeWalletIsLocked = Boolean(
    activeWalletId &&
      wallets.some((w) => w.id === activeWalletId && w.isLocked && w.pin && lockedWalletIds.includes(w.id))
  );

  const isMainShellReady =
    !isLoading && !isAppLocked && (Boolean(user?.isLoggedIn) || isGuestMode) && hasCompletedOnboarding;

  const isEntitlementResolved = !user?.isLoggedIn || isCloudLoaded;

  const screenHasPublisherContent = React.useMemo(
    () =>
      resolveScreenHasPublisherContent({
        activeNav,
        homeTab,
        showFullLedger,
        activeWalletId,
        activeWalletIsLocked,
        wallets,
        transactions,
        budgets,
        templates,
      }),
    [
      activeNav,
      homeTab,
      showFullLedger,
      activeWalletId,
      activeWalletIsLocked,
      wallets,
      transactions,
      budgets,
      templates,
    ]
  );

  const hasActiveAlertOrNavMessage = Boolean(
    toastMessage ||
      undoAction ||
      creditsToast ||
      backgroundImportSync.status !== 'idle' ||
      truncatedCachePrompt?.active ||
      isAppUpdateBannerVisible ||
      orgActionError ||
      orgMigrationSuccessMessage
  );

  const hasBlockingUiOverlay = Boolean(
    isAddModalOpen ||
      isFilterOpen ||
      isSettingsOpen ||
      isBackupOpen ||
      isUpgradeModalOpen ||
      isLogoutModalOpen ||
      isAdminCodeModalOpen ||
      isOrgHubOpen ||
      (isOrgMigrationModalOpen && legacyLocalOrgs.length > 0) ||
      isCreditsModalOpen ||
      isRewardedAdModalOpen ||
      isWorkspaceModalOpen ||
      (currencyPickerOpen && Boolean(onCurrencySelectCallback)) ||
      activeLocalOverlaysCount > 0
  );

  const allowScreenAds = shouldShowAds(subscriptionSummary, {
    isProFlag: isPro,
    creditsAdFreeActive: hasActiveAdFreePass,
    activeOrgSubscriptionState,
    screenHasPublisherContent,
    hasBlockingOverlay: hasBlockingUiOverlay,
    isBlockedScreen: activeNav === 'more' || isAddModalOpen,
  });

  const allowAdSenseRequests =
    allowScreenAds &&
    shouldAllowActiveAdsOnCurrentScreen({
      isMainShellReady,
      isEntitlementResolved,
      allowAdsForUser,
      hasConsentForAds,
      isBrowserOnline,
      screenHasPublisherContent,
      hasBlockingModalOpen: hasBlockingUiOverlay,
      hasActiveAlertOrNavMessage,
    });

  React.useEffect(() => {
    if (!isMainShellReady) return;
    const warmChunks = () => {
      void Promise.allSettled([
        loadTransactionModal(),
        loadBudgetPage(),
        loadWalletsPage(),
        loadMoreMenu(),
        loadTransactionsTab(),
        loadStatisticsTab(),
        loadSettingsModal(),
        loadBackupModal(),
        loadFilterModal(),
      ]);
    };
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(warmChunks, { timeout: 2200 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timerId = window.setTimeout(warmChunks, 900);
    return () => window.clearTimeout(timerId);
  }, [isMainShellReady]);

  React.useEffect(() => {
    const adSenseClient =
      import.meta.env.VITE_ADSENSE_CLIENT_ID?.trim() || 'ca-pub-7802456607447662';
    const scriptId = 'raseedi-adsense-script';
    const adSenseScripts = Array.from(
      document.querySelectorAll<HTMLScriptElement>(
        `script#${scriptId}, script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]`
      )
    );
    const win = window as unknown as {
      adsbygoogle?: Array<unknown> & { pauseAdRequests?: number };
    };

    if (!allowAdSenseRequests) {
      document.documentElement.classList.add('raseedi-ads-suppressed');
      try {
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.pauseAdRequests = 1;
      } catch {
        // Non-fatal
      }
      return;
    }

    document.documentElement.classList.remove('raseedi-ads-suppressed');
    try {
      win.adsbygoogle = win.adsbygoogle || [];
      if (win.adsbygoogle.pauseAdRequests === 1) {
        win.adsbygoogle.pauseAdRequests = 0;
      }
    } catch {
      // Non-fatal
    }

    // Never duplicate the AdSense script if already present in <head>
    if (!adSenseClient || adSenseScripts.length > 0) return;

    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adSenseClient)}`;
    document.head.appendChild(script);
  }, [allowAdSenseRequests]);

  const allowMonetagZone = shouldLoadMonetagZone({
    subscriptionSummary,
    isProFlag: isPro,
    creditsAdFreeActive: hasActiveAdFreePass,
    activeOrgSubscriptionState,
    hasConsent: hasConsentForAds,
    isOnline: isBrowserOnline,
    isMainShellReady,
    isEntitlementResolved,
    screenHasPublisherContent,
    hasBlockingModalOpen: hasBlockingUiOverlay,
    hasActiveAlertOrNavMessage,
  });

  React.useEffect(() => {
    syncMonetagZoneScript(allowMonetagZone);
  }, [allowMonetagZone]);

  React.useEffect(() => {
    return () => {
      teardownMonetagZoneScript();
    };
  }, []);
  useModalBackHandler(isMainShellReady && isAddModalOpen, () => setIsAddModalOpen(false), 'add-tx');
  useModalBackHandler(isMainShellReady && isFilterOpen, () => setIsFilterOpen(false), 'filters');
  useModalBackHandler(isMainShellReady && isSettingsOpen, () => setIsSettingsOpen(false), 'settings');
  useModalBackHandler(isMainShellReady && isBackupOpen, () => setIsBackupOpen(false), 'backup');
  useModalBackHandler(isMainShellReady && isUpgradeModalOpen, () => setIsUpgradeModalOpen(false), 'upgrade');
  useModalBackHandler(isMainShellReady && isLogoutModalOpen, () => setIsLogoutModalOpen(false), 'logout');
  useModalBackHandler(
    isMainShellReady && isAdminCodeModalOpen,
    () => setIsAdminCodeModalOpen(false),
    'admin-code'
  );
  useModalBackHandler(isMainShellReady && isOrgHubOpen, () => setIsOrgHubOpen(false), 'org-hub');
  useModalBackHandler(
    isMainShellReady && currencyPickerOpen && Boolean(onCurrencySelectCallback),
    closeCurrencyPicker,
    'currency-picker'
  );

  // Show splash screen while loading
  if (isLoading) {
    return <SplashScreen />;
  }

  // App Lock PIN screen
  if (isAppLocked) {
    return (
      <PinLockModal
        isOpen={true}
        lockoutKey="app"
        onVerify={unlockApp}
        onSuccess={() => {}}
        title={isRTL ? 'تطبيق رَصِيدِي مقفل' : 'Raseedi is Locked'}
        onCancel={undefined}
        allowBiometric={true}
      />
    );
  }

  // Server-enforced disabled account screen (never locks out primary system admin)
  if (user?.isLoggedIn && !isAdminUser && accountDisabledState.disabled) {
    return (
      <AccountDisabledScreen
        reason={accountDisabledState.reason}
        onSignOut={() => {
          void signOutGoogleAccount();
        }}
        isRTL={isRTL}
      />
    );
  }

  // Mandatory Auth Gate before Onboarding when neither Google signed-in nor Guest Mode is active
  if (!user?.isLoggedIn && !isGuestMode) {
    return <AuthGateScreen />;
  }

  // First-run onboarding wizard
  if (!hasCompletedOnboarding) {
    return (
      <React.Suspense fallback={<SplashScreen />}>
        <OnboardingModal />
      </React.Suspense>
    );
  }

  const BackArrow = isRTL ? ArrowRight : ArrowLeft;

  return (
    <div
      className="h-dvh overflow-hidden bg-[var(--color-bg)] text-[var(--color-ink)] flex flex-col font-sans transition-colors duration-300"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {/* Skip-to-Content Keyboard Accessibility Link */}
      <a href="#main-content" className="raseedi-skip-link" data-testid="skip-to-content-link">
        {isRTL ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Responsive container: mobile-first 375-430px, scales smoothly on tablet & desktop */}
      <div className="w-full max-w-lg md:max-w-2xl lg:max-w-4xl mx-auto h-full min-h-0 flex flex-col bg-[var(--color-bg)] md:border-x md:border-[var(--color-line)]/70 shadow-xs relative min-w-0 overflow-hidden">
        {/* Offline indicator banner */}
        <OfflineIndicator />

        {/* Top Navbar */}
        <Navbar />

        {/* Non-blocking background cloud sync progress banner for large imports */}
        <BackgroundSyncBanner />

        {/* Cloud restore warning banner when running on a truncated localStorage fallback */}
        <TruncatedCacheBanner />

        {/* In-app PWA install prompt button/banner */}
        <PWAInstallPrompt />

        {/* Dynamic View Router */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 flex flex-col min-w-0 overflow-hidden outline-none">
          {/* HOME VIEW: Smart Dashboard by default, or clean sub-views without legacy tabs */}
          {activeNav === 'home' && (
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {homeTab === 'transactions' && !showFullLedger ? (
                <HomeDashboard
                  onOpenFullLedger={() => {
                    const storage = getBrowserSessionStorage();
                    clearScrollPositionInStorage(storage, TRANSACTIONS_SCROLL_STORAGE_KEY);
                    clearScrollPositionInStorage(storage, TRANSACTIONS_LIMIT_STORAGE_KEY);
                    setShowFullLedger(true);
                  }}
                  onOpenStatistics={() => setHomeTab('statistics')}
                  onOpenTemplates={() => setHomeTab('templates')}
                />
              ) : (
                <>
                  <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="home-subview-back-btn"
                      onClick={() => {
                        const storage = getBrowserSessionStorage();
                        clearScrollPositionInStorage(storage, TRANSACTIONS_SCROLL_STORAGE_KEY);
                        clearScrollPositionInStorage(storage, TRANSACTIONS_LIMIT_STORAGE_KEY);
                        setShowFullLedger(false);
                        setHomeTab('transactions');
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-xs font-bold text-[var(--color-ink)] transition-colors duration-200 min-h-[42px]"
                    >
                      <BackArrow className="w-4 h-4 text-[var(--color-accent)]" />
                      <span>{isRTL ? 'العودة للوحة الرئيسية' : 'Back to Dashboard'}</span>
                    </button>

                    <span className="text-xs font-bold text-[var(--color-muted)]">
                      {homeTab === 'statistics'
                        ? t('tabStatistics')
                        : homeTab === 'templates'
                        ? t('tabTemplates')
                        : isRTL
                        ? 'سجل المعاملات الكامل'
                        : 'Full Ledger'}
                    </span>
                  </div>

                  {homeTab === 'transactions' && (
                    <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
                      <TransactionsTab />
                    </React.Suspense>
                  )}
                  {homeTab === 'statistics' && (
                    <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
                      <StatisticsTab />
                    </React.Suspense>
                  )}
                  {homeTab === 'templates' && (
                    <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
                      <TemplatesTab />
                    </React.Suspense>
                  )}
                </>
              )}
            </div>
          )}

          {/* BUDGET VIEW */}
          {activeNav === 'budget' && (
            <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
              <BudgetPage />
            </React.Suspense>
          )}

          {/* WALLETS VIEW (If a wallet is selected and unlocked, render WalletDetailPage full page) */}
          {activeNav === 'wallets' && (
            <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
              {activeWalletId && !activeWalletIsLocked ? (
                <WalletDetailPage walletId={activeWalletId} />
              ) : (
                <WalletsPage />
              )}
            </React.Suspense>
          )}

          {/* MORE VIEW */}
          {activeNav === 'more' && (
            <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
              <MoreMenu />
            </React.Suspense>
          )}
        </main>

        {/* Global Floating Glassmorphic Bottom Navigation */}
        <BottomNav
          onHomeReset={() => {
            const storage = getBrowserSessionStorage();
            clearScrollPositionInStorage(storage, TRANSACTIONS_SCROLL_STORAGE_KEY);
            clearScrollPositionInStorage(storage, TRANSACTIONS_LIMIT_STORAGE_KEY);
            setShowFullLedger(false);
          }}
        />

        {/* Disciplined Timed / Periodic Ad (Free users ONLY, 90s grace, 4.5m interval, max 3/session, suppressed during modals, empty screens & alerts) */}
        <TimedPeriodicAd
          hasBlockingModalOpen={Boolean(
            isAddModalOpen ||
              isFilterOpen ||
              isSettingsOpen ||
              isBackupOpen ||
              isUpgradeModalOpen ||
              isLogoutModalOpen ||
              isAdminCodeModalOpen ||
              isOrgHubOpen ||
              (isOrgMigrationModalOpen && legacyLocalOrgs.length > 0) ||
              isCreditsModalOpen ||
              isRewardedAdModalOpen ||
              hasBlockingUiOverlay ||
              hasActiveAlertOrNavMessage ||
              !screenHasPublisherContent
          )}
          isBrowserOnline={isBrowserOnline}
          hasConsentForAds={hasConsentForAds}
          isMainShellReady={isMainShellReady}
          isEntitlementResolved={isEntitlementResolved}
          screenHasPublisherContent={screenHasPublisherContent}
        />

        {/* Add/Edit Transaction Modal (lazy-loaded on demand) */}
        {isAddModalOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <TransactionModal
              isOpen={isAddModalOpen}
              onClose={() => setIsAddModalOpen(false)}
              editTransaction={editingTransaction}
              presetDraft={transactionDraft}
            />
          </React.Suspense>
        )}

        {/* Multidimensional Filter Modal */}
        {isFilterOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <FilterModal />
          </React.Suspense>
        )}

        {/* Undo Floating Snackbar & Alert Toast */}
        <UndoSnackbar />
        <ToastNotification />
        <NotificationPermissionPrompt isMainShellReady={isMainShellReady} />
        <MobileAppDownloadNotice
          isNotificationPrimerVisible={Boolean(notificationPromptTrigger)}
          isOverlayOpen={hasBlockingUiOverlay}
        />

        {/* Raseedi Credits Floating Toast (top-positioned so it never covers BottomNav or modal actions) */}
        {creditsToast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="raseedi-credits-toast"
            className="fixed top-4 inset-x-0 z-[80] px-4 pointer-events-none flex justify-center"
            dir={isRTL ? 'rtl' : 'ltr'}
          >
            <button
              type="button"
              onClick={dismissCreditsToast}
              className="pointer-events-auto max-w-md px-4 py-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-gold)]/55 shadow-xl text-xs font-bold text-[var(--color-ink)] flex items-center gap-2 text-start"
            >
              <span>{creditsToast.text}</span>
            </button>
          </div>
        )}

        {/* Global Upgrade to PRO Modal */}
        {isUpgradeModalOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <UpgradeModal />
          </React.Suspense>
        )}

        {/* Global Raseedi Credits Store & Rewarded Ad Modals */}
        {isCreditsModalOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <RaseediCreditsModal />
          </React.Suspense>
        )}
        {isRewardedAdModalOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <RewardedAdModal />
          </React.Suspense>
        )}

        {/* Global Settings & Backup Modals (accessible from Header overflow menu & More tab) */}
        {isSettingsOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <SettingsModal
              isOpen={isSettingsOpen}
              onClose={() => setIsSettingsOpen(false)}
            />
          </React.Suspense>
        )}
        {isBackupOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <BackupModal isOpen={isBackupOpen} onClose={() => setIsBackupOpen(false)} />
          </React.Suspense>
        )}

        {/* Strict Logout Confirmation & Passcode-Protected Admin Panel */}
        <LogoutConfirmationModal />
        {isAdminCodeModalOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <AdminCodePanelModal />
          </React.Suspense>
        )}

        {/* Unified Enterprise Workspace Hub Modal */}
        {isOrgHubOpen && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <OrganizationHubModal />
          </React.Suspense>
        )}

        {/* Legacy Local-to-Cloud Org Migration Wizard */}
        {isOrgMigrationModalOpen && legacyLocalOrgs.length > 0 && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <OrgMigrationWizardModal />
          </React.Suspense>
        )}

        {/* Global Currency Picker Modal */}
        {currencyPickerOpen && onCurrencySelectCallback && (
          <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
            <CurrencyPickerModal
              isOpen={currencyPickerOpen}
              onClose={closeCurrencyPicker}
              selectedCode={currencyPickerSelectedCode}
              onSelect={onCurrencySelectCallback}
            />
          </React.Suspense>
        )}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppUpdateBanner />
        <MainLayout />
      </AppProvider>
    </ErrorBoundary>
  );
}
