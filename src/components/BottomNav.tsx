import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Home, PieChart, Plus, Wallet, MoreHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  computeTabIndicatorEdges,
  getCombinedIndicatorTransition,
  IndicatorPlacement,
  TabRectLike,
} from '../services/microInteractions';
import { usePrefersReducedMotion } from './common/SensitiveFeedback';

type PrimaryNavTab = 'home' | 'budget' | 'wallets' | 'more';

interface BottomNavProps {
  onHomeReset?: () => void;
}

const useSafeLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export const BottomNav: React.FC<BottomNavProps> = ({ onHomeReset }) => {
  const {
    isOrgWorkspace,
    canOrgWrite,
    activeNav,
    setActiveNav,
    setHomeTab,
    setActiveWalletId,
    setIsAddModalOpen,
    setEditingTransaction,
    t,
    isRTL,
  } = useApp();

  const reducedMotion = usePrefersReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Partial<Record<PrimaryNavTab, HTMLButtonElement | null>>>({});
  const lastTabRectRef = useRef<TabRectLike | null>(null);
  const [indicator, setIndicator] = useState<IndicatorPlacement | null>(null);

  const canAddTransaction = !isOrgWorkspace || canOrgWrite;
  const isPrimaryTab =
    activeNav === 'home' ||
    activeNav === 'budget' ||
    activeNav === 'wallets' ||
    activeNav === 'more';

  const measureIndicator = useCallback(
    (animateFromPrevious: boolean) => {
      if (!isPrimaryTab) {
        setIndicator(null);
        return;
      }
      const navEl = navRef.current;
      const tabEl = tabRefs.current[activeNav as PrimaryNavTab];
      if (!navEl || !tabEl) return;

      const navRect = navEl.getBoundingClientRect();
      const tabRect = tabEl.getBoundingClientRect();
      const toRect: TabRectLike = {
        left: tabRect.left,
        right: tabRect.right,
        width: tabRect.width,
      };
      const placement = computeTabIndicatorEdges({
        fromRect: animateFromPrevious ? lastTabRectRef.current : null,
        toRect,
        navRect: { left: navRect.left, right: navRect.right, width: navRect.width },
        reducedMotion,
      });

      lastTabRectRef.current = toRect;
      setIndicator(placement);
    },
    [activeNav, isPrimaryTab, reducedMotion]
  );

  useSafeLayoutEffect(() => {
    measureIndicator(true);
  }, [activeNav, isRTL, reducedMotion, measureIndicator]);

  useEffect(() => {
    const handleReflow = () => measureIndicator(false);
    window.addEventListener('resize', handleReflow);
    window.addEventListener('orientationchange', handleReflow);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && navRef.current) {
      observer = new ResizeObserver(handleReflow);
      observer.observe(navRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleReflow);
      window.removeEventListener('orientationchange', handleReflow);
      observer?.disconnect();
    };
  }, [measureIndicator]);

  const handleOpenAdd = () => {
    if (!canAddTransaction) return;
    setEditingTransaction(null);
    setIsAddModalOpen(true);
  };

  const handleNavClick = (nav: PrimaryNavTab) => {
    setActiveWalletId(null);
    if (nav === 'home') {
      setHomeTab('transactions');
      onHomeReset?.();
    }
    setActiveNav(nav);
  };

  const navButtonClass = (isActive: boolean) =>
    `relative z-10 flex flex-col items-center justify-center py-1.5 px-2.5 rounded-2xl raseedi-press transition-colors duration-200 min-h-[46px] min-w-[56px] ${
      isActive
        ? 'text-[var(--color-accent)] font-bold'
        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-bg)]/50'
    }`;

  return (
    <div
      className="fixed bottom-3 inset-x-0 z-30 px-3 pointer-events-none flex justify-center no-print"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <nav
        ref={navRef}
        aria-label={isRTL ? 'التنقل الرئيسي' : 'Main Navigation'}
        data-testid="floating-bottom-nav"
        className="relative pointer-events-auto w-full max-w-md rounded-2xl raseedi-surface-overlay px-2 py-2 flex items-center justify-between gap-1 transition-colors duration-200"
      >
        {/* Single sliding indicator: leading edge arrives first, trailing edge follows */}
        {indicator && (
          <span
            aria-hidden="true"
            data-testid="bottom-nav-indicator"
            data-indicator-direction={indicator.direction}
            className="raseedi-nav-indicator pointer-events-none absolute top-2 bottom-2 rounded-2xl bg-[var(--color-accent)]/12 border border-[var(--color-gold)]/25 flex items-end justify-center"
            style={{
              left: `${indicator.left}px`,
              right: `${indicator.right}px`,
              transition: getCombinedIndicatorTransition(indicator),
            }}
          >
            <span className="h-[3px] w-6 rounded-full bg-[var(--color-gold)] mb-0.5" />
          </span>
        )}

        {/* 1. Home */}
        <button
          ref={(el) => {
            tabRefs.current.home = el;
          }}
          type="button"
          onClick={() => handleNavClick('home')}
          data-testid="nav-home"
          aria-current={activeNav === 'home' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'home')}
        >
          <Home className="w-5 h-5 stroke-2" />
          <span className="text-[11px] leading-[1.4] mt-0.5 whitespace-nowrap">{t('navHome')}</span>
        </button>

        {/* 2. Budget */}
        <button
          ref={(el) => {
            tabRefs.current.budget = el;
          }}
          type="button"
          onClick={() => handleNavClick('budget')}
          data-testid="nav-budget"
          aria-current={activeNav === 'budget' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'budget')}
        >
          <PieChart className="w-5 h-5 stroke-2" />
          <span className="text-[11px] leading-[1.4] mt-0.5 whitespace-nowrap">{t('navBudget')}</span>
        </button>

        {/* 3. Integrated Rounded-Square "+" Action Button */}
        <button
          type="button"
          onClick={handleOpenAdd}
          disabled={!canAddTransaction}
          data-testid="nav-add-transaction"
          title={
            !canAddTransaction
              ? isRTL
                ? 'صلاحية مشاهد فقط — لا يمكنك الإضافة'
                : 'Viewer role — read-only access'
              : t('navAdd')
          }
          aria-label={t('navAdd')}
          className={`relative z-10 w-12 h-11 rounded-xl flex items-center justify-center shrink-0 transition-opacity duration-200 min-h-[44px] min-w-[48px] raseedi-press ${
            canAddTransaction
              ? 'raseedi-gold-cta bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-95 active:scale-[0.98]'
              : 'bg-[var(--color-line)] text-[var(--color-muted)] cursor-not-allowed opacity-70'
          }`}
        >
          <Plus className="w-5 h-5 stroke-2" />
        </button>

        {/* 4. Wallets */}
        <button
          ref={(el) => {
            tabRefs.current.wallets = el;
          }}
          type="button"
          onClick={() => handleNavClick('wallets')}
          data-testid="nav-wallets"
          aria-current={activeNav === 'wallets' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'wallets')}
        >
          <Wallet className="w-5 h-5 stroke-2" />
          <span className="text-[11px] leading-[1.4] mt-0.5 whitespace-nowrap">{t('navWallets')}</span>
        </button>

        {/* 5. More */}
        <button
          ref={(el) => {
            tabRefs.current.more = el;
          }}
          type="button"
          onClick={() => handleNavClick('more')}
          data-testid="nav-more"
          aria-current={activeNav === 'more' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'more')}
        >
          <MoreHorizontal className="w-5 h-5 stroke-2" />
          <span className="text-[11px] leading-[1.4] mt-0.5 whitespace-nowrap">{t('navMore')}</span>
        </button>
      </nav>
    </div>
  );
};
