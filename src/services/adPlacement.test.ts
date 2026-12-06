import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearAllAdSuppressingOverlaysForTest,
  getActiveAdSuppressingOverlaysCount,
  NEVER_AD_SURFACES,
  resolveScreenHasPublisherContent,
  setAdSuppressingOverlay,
  shouldAllowActiveAdsOnCurrentScreen,
  subscribeAdSuppressingOverlays,
  type AdPlacementGuardInput,
  type ScreenContentEligibilityInput,
} from './adPlacement';
import { shouldLoadMonetagZone } from './monetag';
import { computeUserSubscriptionSummary, shouldShowAds } from './subscriptionHelpers';
import type { Budget, Template, Transaction, Wallet } from '../types';

const activeWallet: Wallet = {
  id: 'w-cash',
  name: 'محفظة نقدية',
  walletType: 'standard',
  currency: 'EGP',
  balance: 1500,
  initialBalance: 1500,
  color: '#0E5E58',
  icon: 'Wallet',
  excludeFromTotal: false,
  isArchived: false,
};

const zeroBalanceWallet: Wallet = {
  ...activeWallet,
  id: 'w-zero',
  name: 'نقدي مبدئي',
  balance: 0,
  initialBalance: 0,
};

const excludedWallet: Wallet = {
  ...activeWallet,
  id: 'w-excluded',
  name: 'عهدة مستثناة',
  excludeFromTotal: true,
};

const archivedWallet: Wallet = {
  ...activeWallet,
  id: 'w-archived',
  name: 'محفظة مؤرشفة',
  isArchived: true,
};

const sampleTx: Transaction = {
  id: 'tx-1',
  type: 'expense',
  amount: 200,
  currency: 'EGP',
  walletId: 'w-cash',
  categoryId: 'cat-food',
  date: '2026-12-01',
  time: '14:30',
  createdAt: 1700000001000,
  updatedAt: 1700000001000,
  notes: 'غداء عمل',
  priority: 'normal',
  doesNotAffectBalance: false,
};

const excludedTx: Transaction = {
  ...sampleTx,
  id: 'tx-excluded',
  walletId: 'w-excluded',
};

const sampleBudget: Budget = {
  id: 'b-1',
  name: 'ميزانية ديسمبر',
  amount: 5000,
  month: '2026-12',
  rollover: false,
};

const sampleTemplate: Template = {
  id: 'tmpl-1',
  name: 'اشتراك إنترنت',
  type: 'expense',
  amount: 400,
  currency: 'EGP',
  walletId: 'w-cash',
  categoryId: 'cat-bills',
  priority: 'essential',
  doesNotAffectBalance: false,
};

function makeBaseContentInput(
  overrides: Partial<ScreenContentEligibilityInput> = {}
): ScreenContentEligibilityInput {
  return {
    activeNav: 'home',
    homeTab: 'transactions',
    showFullLedger: false,
    activeWalletId: null,
    activeWalletIsLocked: false,
    wallets: [],
    transactions: [],
    budgets: [],
    templates: [],
    ...overrides,
  };
}

test('resolveScreenHasPublisherContent returns false on all empty screens, zero-balance onboarding wallets, and navigation-only menu', () => {
  // Empty HomeDashboard
  assert.equal(resolveScreenHasPublisherContent(makeBaseContentInput()), false);

  // Onboarding creates a single default 0.00 wallet -> still empty on Home AND Wallets!
  assert.equal(
    resolveScreenHasPublisherContent(makeBaseContentInput({ wallets: [zeroBalanceWallet] })),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ activeNav: 'wallets', wallets: [zeroBalanceWallet] })
    ),
    false
  );

  // Soft-deleted transactions do not count as active content
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        transactions: [{ ...sampleTx, deletedAt: 1700000500000 }],
      })
    ),
    false
  );

  // Empty Full Ledger & Statistics (or containing only excluded-wallet transactions)
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        showFullLedger: true,
        wallets: [excludedWallet],
        transactions: [excludedTx],
      })
    ),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        homeTab: 'statistics',
        wallets: [excludedWallet],
        transactions: [excludedTx],
      })
    ),
    false
  );

  // Empty Templates / Budgets / Wallets / Archived-only Wallets
  assert.equal(
    resolveScreenHasPublisherContent(makeBaseContentInput({ homeTab: 'templates' })),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(makeBaseContentInput({ activeNav: 'budget' })),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(makeBaseContentInput({ activeNav: 'wallets' })),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ activeNav: 'wallets', wallets: [archivedWallet] })
    ),
    false
  );

  // WalletDetailPage locked or empty
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        activeNav: 'wallets',
        activeWalletId: 'w-cash',
        activeWalletIsLocked: true,
        wallets: [activeWallet],
        transactions: [sampleTx],
      })
    ),
    false
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        activeNav: 'wallets',
        activeWalletId: 'w-cash',
        activeWalletIsLocked: false,
        wallets: [activeWallet],
        transactions: [],
      })
    ),
    false
  );

  // MoreMenu navigation hub is always false even when user has data
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        activeNav: 'more',
        wallets: [activeWallet],
        transactions: [sampleTx],
        budgets: [sampleBudget],
        templates: [sampleTemplate],
      })
    ),
    false
  );
});

test('resolveScreenHasPublisherContent returns true when each screen has active financial data', () => {
  // Home allows active transaction OR real non-zero wallet balance
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ wallets: [activeWallet], transactions: [] })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ wallets: [activeWallet], transactions: [sampleTx] })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        showFullLedger: true,
        wallets: [activeWallet],
        transactions: [sampleTx],
      })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        homeTab: 'statistics',
        wallets: [activeWallet],
        transactions: [sampleTx],
      })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ homeTab: 'templates', templates: [sampleTemplate] })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ activeNav: 'budget', budgets: [sampleBudget] })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({ activeNav: 'wallets', wallets: [activeWallet] })
    ),
    true
  );
  assert.equal(
    resolveScreenHasPublisherContent(
      makeBaseContentInput({
        activeNav: 'wallets',
        activeWalletId: 'w-cash',
        wallets: [activeWallet],
        transactions: [sampleTx],
      })
    ),
    true
  );
});

test('shouldAllowActiveAdsOnCurrentScreen, shouldShowAds, and shouldLoadMonetagZone suppress ads on login, empty, modal, alert/nav-banner, offline, and paid states', () => {
  const baseGuard: AdPlacementGuardInput = {
    isMainShellReady: true,
    isEntitlementResolved: true,
    allowAdsForUser: true,
    hasConsentForAds: true,
    isBrowserOnline: true,
    screenHasPublisherContent: true,
    hasBlockingModalOpen: false,
    hasActiveAlertOrNavMessage: false,
  };

  assert.equal(shouldAllowActiveAdsOnCurrentScreen(baseGuard), true);

  // Login / Splash / PIN Lock / Onboarding
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, isMainShellReady: false }),
    false
  );
  // Entitlement still resolving
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, isEntitlementResolved: false }),
    false
  );
  // PRO / Business / Admin / Active Org / 24h Ad-Free
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, allowAdsForUser: false }),
    false
  );
  // No consent / offline
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, hasConsentForAds: false }),
    false
  );
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, isBrowserOnline: false }),
    false
  );
  // Empty screen or More navigation hub
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, screenHasPublisherContent: false }),
    false
  );
  // Open modal / popover / dialog
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, hasBlockingModalOpen: true }),
    false
  );
  // Active toast / undo snackbar / credits toast / sync banner / app update / org error banner
  assert.equal(
    shouldAllowActiveAdsOnCurrentScreen({ ...baseGuard, hasActiveAlertOrNavMessage: true }),
    false
  );

  // Central shouldShowAds enforces screen content, blocking overlays, and blocked surfaces
  const freeSummary = computeUserSubscriptionSummary({ verifiedPro: null, isAdminUser: false });
  assert.equal(shouldShowAds(freeSummary), true);
  assert.equal(shouldShowAds(freeSummary, { screenHasPublisherContent: false }), false);
  assert.equal(shouldShowAds(freeSummary, { hasBlockingOverlay: true }), false);
  assert.equal(shouldShowAds(freeSummary, { isBlockedScreen: true }), false);
  assert.ok(NEVER_AD_SURFACES.includes('notifications'));
  assert.ok(NEVER_AD_SURFACES.includes('transaction_modal'));

  // Monetag zone eligibility respects empty screen, blocking modal, and alert flags
  const monetagBase = {
    subscriptionSummary: freeSummary,
    isProFlag: false,
    creditsAdFreeActive: false,
    activeOrgSubscriptionState: null,
    hasConsent: true,
    isOnline: true,
    isMainShellReady: true,
    isEntitlementResolved: true,
    screenHasPublisherContent: true,
  };
  assert.equal(shouldLoadMonetagZone(monetagBase), true);
  assert.equal(
    shouldLoadMonetagZone({ ...monetagBase, screenHasPublisherContent: false }),
    false
  );
  assert.equal(
    shouldLoadMonetagZone({ ...monetagBase, hasBlockingModalOpen: true }),
    false
  );
  assert.equal(
    shouldLoadMonetagZone({ ...monetagBase, hasActiveAlertOrNavMessage: true }),
    false
  );
});

test('ad-suppressing overlay registry tracks active overlays and notifies subscribers cleanly', () => {
  clearAllAdSuppressingOverlaysForTest();
  assert.equal(getActiveAdSuppressingOverlaysCount(), 0);

  let notifications = 0;
  const unsubscribe = subscribeAdSuppressingOverlays(() => {
    notifications += 1;
  });

  setAdSuppressingOverlay('navbar-popovers-or-org-modals', true);
  assert.equal(getActiveAdSuppressingOverlaysCount(), 1);
  assert.equal(notifications, 1);

  // Idempotent duplicate set does not fire extra notifications
  setAdSuppressingOverlay('navbar-popovers-or-org-modals', true);
  assert.equal(notifications, 1);

  setAdSuppressingOverlay('budget-modals', true);
  assert.equal(getActiveAdSuppressingOverlaysCount(), 2);

  setAdSuppressingOverlay('navbar-popovers-or-org-modals', false);
  assert.equal(getActiveAdSuppressingOverlaysCount(), 1);

  clearAllAdSuppressingOverlaysForTest();
  assert.equal(getActiveAdSuppressingOverlaysCount(), 0);
  unsubscribe();
});

test('App.tsx, AdBanner.tsx, TimedPeriodicAd.tsx, and interactive views wire content and overlay ad suppression', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  const appSrc = read('src/App.tsx');
  assert.ok(appSrc.includes('resolveScreenHasPublisherContent'));
  assert.ok(appSrc.includes('shouldAllowActiveAdsOnCurrentScreen'));
  assert.ok(appSrc.includes('hasActiveAlertOrNavMessage'));
  assert.ok(appSrc.includes('subscribeAdSuppressingOverlays'));
  assert.ok(appSrc.includes('screenHasPublisherContent'));
  assert.ok(appSrc.includes('hasBlockingModalOpen: hasBlockingUiOverlay'));

  const timedSrc = read('src/components/common/TimedPeriodicAd.tsx');
  assert.ok(timedSrc.includes('screenHasPublisherContent'));

  const bannerSrc = read('src/components/common/AdBanner.tsx');
  assert.ok(bannerSrc.includes('hasContent = true'));
  assert.ok(bannerSrc.includes('subscribeAdSuppressingOverlays'));
  assert.ok(bannerSrc.includes('useShouldShowAds'));

  const navbarSrc = read('src/components/Navbar.tsx');
  assert.ok(navbarSrc.includes("useAdSuppressingOverlay(\n    'navbar-popovers-or-org-modals'"));
  assert.ok(navbarSrc.includes("useAdSuppressingOverlay('navbar-notifications'"));

  const moreSrc = read('src/components/more/MoreMenu.tsx');
  assert.ok(moreSrc.includes("useAdSuppressingOverlay(\n    'more-submodals'"));
  assert.ok(moreSrc.includes('<AdBanner variant="banner" hasContent={false} />'));

  for (const [rel, key] of [
    ['src/components/home/HomeDashboard.tsx', 'home-arrange-modal'],
    ['src/components/budget/BudgetPage.tsx', 'budget-modals'],
    ['src/components/wallets/WalletsPage.tsx', 'wallets-modals'],
    ['src/components/home/TransactionsTab.tsx', 'transactions-modals'],
    ['src/components/home/TemplatesTab.tsx', 'templates-modals'],
    ['src/components/wallets/WalletDetailPage.tsx', 'wallet-detail-modals'],
  ] as const) {
    const src = read(rel);
    assert.ok(src.includes(key), `${rel} must register ${key} overlay suppression`);
  }
});

test('AdBanner is placed strictly below main content on all 6 hosting screens without flex reversal', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  const expectations: Array<{ file: string; afterMarker: string }> = [
    {
      file: 'src/components/home/HomeDashboard.tsx',
      afterMarker: 'sectionOrder.map((sectionId) => renderSection(sectionId))',
    },
    {
      file: 'src/components/home/TransactionsTab.tsx',
      afterMarker: 'Load older transactions from Cloud',
    },
    {
      file: 'src/components/home/StatisticsTab.tsx',
      afterMarker: 'Wallets Comparison',
    },
    {
      file: 'src/components/budget/BudgetPage.tsx',
      afterMarker: 'budgetStatuses.map(',
    },
    {
      file: 'src/components/wallets/WalletsPage.tsx',
      afterMarker: 'displayedWallets.map(',
    },
    {
      file: 'src/components/more/MoreMenu.tsx',
      afterMarker: 'Quick Footer & About App Card',
    },
  ];

  for (const { file, afterMarker } of expectations) {
    const src = read(file);
    const markerIdx = src.indexOf(afterMarker);
    const bannerIdx = src.indexOf('<AdBanner');
    assert.ok(markerIdx >= 0, `${file} missing expected content marker: ${afterMarker}`);
    assert.ok(bannerIdx > markerIdx, `${file} must render <AdBanner> strictly below main content (${afterMarker})`);
    assert.equal(src.includes('flex-col-reverse'), false, `${file} must not reverse flex column order`);
  }

  // On MoreMenu, AdBanner must also come after the Privacy Policy link inside the footer card
  const moreSrc = read('src/components/more/MoreMenu.tsx');
  assert.ok(
    moreSrc.indexOf('<AdBanner') > moreSrc.indexOf('Privacy Policy & Terms of Use'),
    'MoreMenu.tsx must place <AdBanner> after Quick Footer & About App Card'
  );
});
