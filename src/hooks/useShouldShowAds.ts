import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useOrg } from '../context/OrgContext';
import { hasAdSenseConsent, subscribeAdConsentChanges } from '../components/common/AdConsentBanner';
import { getAppUpdateState, subscribeAppUpdate } from '../services/appUpdate';
import {
  getActiveAdSuppressingOverlaysCount,
  isAdSuppressingOverlayActive,
  resolveScreenHasPublisherContent,
  shouldAllowActiveAdsOnCurrentScreen,
  subscribeAdSuppressingOverlays,
} from '../services/adPlacement';
import { shouldShowAds } from '../services/subscriptionHelpers';

export interface UseShouldShowAdsOptions {
  /** View-level override (`false` immediately blocks banner ads, e.g. empty lists or MoreMenu). */
  hasContent?: boolean;
  /** Override when the caller knows Full Ledger subview is active inside Home. */
  showFullLedger?: boolean;
}

export interface AdVisibilitySnapshot {
  allowAds: boolean;
  allowAdsForUser: boolean;
  isMainShellReady: boolean;
  isEntitlementResolved: boolean;
  screenHasPublisherContent: boolean;
  hasBlockingUiOverlay: boolean;
  hasActiveAlertOrNavMessage: boolean;
  hasConsentForAds: boolean;
  isBrowserOnline: boolean;
}

/**
 * Centralized hook that verifies BOTH user entitlement (Free only; PRO/Business/Admin/Active Org/AdFree Pass blocked)
 * AND screen-level publisher content + overlay/modal suppression (never shows ads on empty screens,
 * Notifications, Add/Edit TransactionModal, MoreMenu, AuthGate, Onboarding, or while any modal/toast is active).
 */
export function useAdVisibilitySnapshot(
  options?: UseShouldShowAdsOptions
): AdVisibilitySnapshot {
  const {
    isLoading,
    isAppLocked,
    user,
    isGuestMode,
    hasCompletedOnboarding,
    isCloudLoaded,
    activeNav,
    activeWalletId,
    wallets,
    transactions,
    budgets,
    templates,
    lockedWalletIds,
    homeTab,
    isAddModalOpen,
    currencyPickerOpen,
    onCurrencySelectCallback,
    isFilterOpen,
    isSettingsOpen,
    isBackupOpen,
    isUpgradeModalOpen,
    isLogoutModalOpen,
    isAdminCodeModalOpen,
    isOrgHubOpen,
    isOrgMigrationModalOpen,
    legacyLocalOrgs,
    isWorkspaceModalOpen,
    isCreditsModalOpen,
    isRewardedAdModalOpen,
    creditsToast,
    toastMessage,
    undoAction,
    backgroundImportSync,
    orgActionError,
    orgMigrationSuccessMessage,
    isPro,
    subscriptionSummary,
    hasActiveAdFreePass,
  } = useApp();
  const { activeOrgSubscriptionState } = useOrg();

  const [hasConsentForAds, setHasConsentForAds] = useState<boolean>(() => hasAdSenseConsent());
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [activeLocalOverlaysCount, setActiveLocalOverlaysCount] = useState<number>(() =>
    getActiveAdSuppressingOverlaysCount()
  );
  const [isNotifOverlayActive, setIsNotifOverlayActive] = useState<boolean>(() =>
    isAdSuppressingOverlayActive('navbar-notifications')
  );
  const [isAppUpdateBannerVisible, setIsAppUpdateBannerVisible] = useState<boolean>(() => {
    const st = getAppUpdateState();
    return Boolean(st.updateAvailable && !st.dismissed);
  });

  useEffect(() => {
    return subscribeAdConsentChanges(() => {
      setHasConsentForAds(hasAdSenseConsent());
    });
  }, []);

  useEffect(() => {
    return subscribeAdSuppressingOverlays(() => {
      setActiveLocalOverlaysCount(getActiveAdSuppressingOverlaysCount());
      setIsNotifOverlayActive(isAdSuppressingOverlayActive('navbar-notifications'));
    });
  }, []);

  useEffect(() => {
    return subscribeAppUpdate((st) => {
      setIsAppUpdateBannerVisible(Boolean(st.updateAvailable && !st.dismissed));
    });
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const activeWalletIsLocked = Boolean(
    activeWalletId &&
      wallets.some((w) => w.id === activeWalletId && w.isLocked && w.pin && lockedWalletIds.includes(w.id))
  );

  const isMainShellReady =
    !isLoading && !isAppLocked && (Boolean(user?.isLoggedIn) || isGuestMode) && hasCompletedOnboarding;

  const isEntitlementResolved = !user?.isLoggedIn || isCloudLoaded;

  const resolvedShowFullLedger = useMemo(() => {
    if (typeof options?.showFullLedger === 'boolean') return options.showFullLedger;
    if (activeNav !== 'home' || homeTab !== 'transactions') return false;
    try {
      return typeof window !== 'undefined' && window.sessionStorage?.getItem('raseedi_home_full_ledger_v1') === '1';
    } catch {
      return false;
    }
  }, [options?.showFullLedger, activeNav, homeTab]);

  const screenHasPublisherContent = useMemo(() => {
    if (options?.hasContent === false) return false;
    const baseEligible = resolveScreenHasPublisherContent({
      activeNav,
      homeTab,
      showFullLedger: resolvedShowFullLedger,
      activeWalletId,
      activeWalletIsLocked,
      wallets,
      transactions,
      budgets,
      templates,
    });
    return options?.hasContent === undefined ? baseEligible : baseEligible && options.hasContent;
  }, [
    options?.hasContent,
    activeNav,
    homeTab,
    resolvedShowFullLedger,
    activeWalletId,
    activeWalletIsLocked,
    wallets,
    transactions,
    budgets,
    templates,
  ]);

  const hasActiveAlertOrNavMessage = Boolean(
    toastMessage ||
      undoAction ||
      creditsToast ||
      backgroundImportSync.status !== 'idle' ||
      isAppUpdateBannerVisible ||
      orgActionError ||
      orgMigrationSuccessMessage
  );

  const hasBlockingUiOverlay = Boolean(
    isAddModalOpen ||
      isNotifOverlayActive ||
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

  const isBlockedScreen =
    activeNav === 'more' || isAddModalOpen || isNotifOverlayActive;

  const allowAdsForUser = shouldShowAds(subscriptionSummary, {
    isProFlag: isPro,
    creditsAdFreeActive: hasActiveAdFreePass,
    activeOrgSubscriptionState,
    screenHasPublisherContent,
    hasBlockingOverlay: hasBlockingUiOverlay,
    isBlockedScreen,
  });

  const allowAds = shouldAllowActiveAdsOnCurrentScreen({
    isMainShellReady,
    isEntitlementResolved,
    allowAdsForUser,
    hasConsentForAds,
    isBrowserOnline,
    screenHasPublisherContent,
    hasBlockingModalOpen: hasBlockingUiOverlay,
    hasActiveAlertOrNavMessage,
  });

  return {
    allowAds,
    allowAdsForUser,
    isMainShellReady,
    isEntitlementResolved,
    screenHasPublisherContent,
    hasBlockingUiOverlay,
    hasActiveAlertOrNavMessage,
    hasConsentForAds,
    isBrowserOnline,
  };
}

export function useShouldShowAds(options?: UseShouldShowAdsOptions): boolean {
  return useAdVisibilitySnapshot(options).allowAds;
}
