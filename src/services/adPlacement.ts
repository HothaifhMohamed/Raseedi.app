import type { AppNavView, HomeSubTab } from './navigation';
import type { Budget, Template, Transaction, Wallet } from '../types';
import { filterTransactionsExcludingExcludedWallets } from './calculations';

export interface ScreenContentEligibilityInput {
  activeNav: AppNavView;
  homeTab: HomeSubTab;
  showFullLedger: boolean;
  activeWalletId: string | null;
  activeWalletIsLocked: boolean;
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  templates: Template[];
}

export interface AdPlacementGuardInput {
  isMainShellReady: boolean;
  isEntitlementResolved: boolean;
  allowAdsForUser: boolean;
  hasConsentForAds: boolean;
  isBrowserOnline: boolean;
  screenHasPublisherContent: boolean;
  hasBlockingModalOpen: boolean;
  hasActiveAlertOrNavMessage: boolean;
}

/**
 * Screens and surfaces where banner / periodic ads are strictly forbidden
 * regardless of user plan or data state.
 */
export const NEVER_AD_SURFACES = [
  'notifications',
  'transaction_modal',
  'more_menu',
  'auth_gate',
  'onboarding',
  'pin_lock',
  'splash',
] as const;

export function hasNonZeroActiveWalletBalance(wallets: readonly Wallet[]): boolean {
  return wallets.some((w) => !w.isArchived && Number.isFinite(Number(w.balance)) && Number(w.balance) !== 0);
}

/**
 * Evaluates whether the currently visible in-app screen contains real user-populated
 * financial content (and is NOT an empty state or navigation-only hub menu).
 *
 * Returns `false` on:
 * - Empty HomeDashboard (0 active transactions AND 0 non-zero active wallets)
 * - Empty Full Ledger / Statistics (0 included active transactions)
 * - Empty Templates / Budgets
 * - Empty or zero-balance Wallets list (must have at least 1 non-archived wallet with balance !== 0)
 * - Empty or locked WalletDetailPage (0 transactions for that wallet or locked)
 * - Navigation/Menu hub (`more`)
 */
export function resolveScreenHasPublisherContent(
  input: ScreenContentEligibilityInput
): boolean {
  const activeTransactions = input.transactions.filter((tx) => !tx.deletedAt);

  switch (input.activeNav) {
    case 'home': {
      if (input.homeTab === 'templates') {
        return input.templates.length > 0;
      }
      if (input.homeTab === 'statistics') {
        return (
          filterTransactionsExcludingExcludedWallets(activeTransactions, input.wallets).length > 0
        );
      }
      // homeTab === 'transactions'
      if (input.showFullLedger) {
        return (
          filterTransactionsExcludingExcludedWallets(activeTransactions, input.wallets).length > 0
        );
      }
      // Home dashboard requires at least 1 active transaction OR a real non-zero wallet balance
      return activeTransactions.length > 0 || hasNonZeroActiveWalletBalance(input.wallets);
    }
    case 'budget':
      return input.budgets.length > 0;
    case 'wallets': {
      if (input.activeWalletId) {
        if (input.activeWalletIsLocked) return false;
        const walletExists = input.wallets.some((w) => w.id === input.activeWalletId);
        if (!walletExists) return false;
        return activeTransactions.some(
          (tx) => tx.walletId === input.activeWalletId || tx.toWalletId === input.activeWalletId
        );
      }
      // Wallets list requires at least 1 non-archived wallet with a real non-zero balance
      return hasNonZeroActiveWalletBalance(input.wallets);
    }
    case 'more':
    default:
      // MoreMenu is a navigation & settings hub screen (never displays auto/banner ads;
      // user-initiated Monetag Rewarded Direct Link in Raseedi Credits remains unaffected).
      return false;
  }
}

/**
 * Determines whether active AdSense ad requests may run on the current screen.
 * Suppresses ads across login/auth screens, public info routes, Splash/PIN/Onboarding,
 * paid/admin/active-org accounts, empty screens, open modals/popovers (including
 * Notifications and Add/Edit Transaction modal), and active alerts or navigation banners.
 */
export function shouldAllowActiveAdsOnCurrentScreen(
  input: AdPlacementGuardInput
): boolean {
  if (!input.isMainShellReady) return false;
  if (!input.isEntitlementResolved) return false;
  if (!input.allowAdsForUser) return false;
  if (!input.hasConsentForAds) return false;
  if (!input.isBrowserOnline) return false;
  if (!input.screenHasPublisherContent) return false;
  if (input.hasBlockingModalOpen) return false;
  if (input.hasActiveAlertOrNavMessage) return false;
  return true;
}

const activeAdSuppressingOverlays = new Set<string>();
const overlayListeners = new Set<() => void>();

function notifyOverlayListeners(): void {
  overlayListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Non-fatal
    }
  });
}

export function setAdSuppressingOverlay(key: string, active: boolean): void {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) return;
  const hadKey = activeAdSuppressingOverlays.has(normalizedKey);
  if (active && !hadKey) {
    activeAdSuppressingOverlays.add(normalizedKey);
    notifyOverlayListeners();
  } else if (!active && hadKey) {
    activeAdSuppressingOverlays.delete(normalizedKey);
    notifyOverlayListeners();
  }
}

export function isAdSuppressingOverlayActive(key: string): boolean {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) return false;
  return activeAdSuppressingOverlays.has(normalizedKey);
}

export function getActiveAdSuppressingOverlaysCount(): number {
  return activeAdSuppressingOverlays.size;
}

export function clearAllAdSuppressingOverlaysForTest(): void {
  if (activeAdSuppressingOverlays.size === 0) return;
  activeAdSuppressingOverlays.clear();
  notifyOverlayListeners();
}

export function subscribeAdSuppressingOverlays(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

/**
 * Returns true ONLY for the known third-party Google AdSense Auto Ads `Error: no_div`
 * emitted asynchronously by `pagead2.googlesyndication.com` / `doubleclick.net`
 * when a SPA transitions routes or runs inside a constrained preview frame.
 * Never matches application errors.
 */
export function isBenignAdSenseNoDivError(input: {
  message?: unknown;
  filename?: unknown;
  stack?: unknown;
}): boolean {
  const message = typeof input.message === 'string' ? input.message : '';
  const filename = typeof input.filename === 'string' ? input.filename : '';
  const stack = typeof input.stack === 'string' ? input.stack : '';

  const isNoDiv = /\bno_div\b/i.test(message) || /\bno_div\b/i.test(stack);
  if (!isNoDiv) return false;

  const isAdSenseOrigin =
    /googlesyndication\.com|doubleclick\.net|adsbygoogle\.js|show_ads_impl/i.test(filename) ||
    /googlesyndication\.com|doubleclick\.net|adsbygoogle\.js|show_ads_impl/i.test(stack);

  return isAdSenseOrigin;
}
