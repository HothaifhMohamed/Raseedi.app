import React from 'react';
import { Home, PieChart, Plus, Wallet, MoreHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface BottomNavProps {
  onHomeReset?: () => void;
}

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

  const canAddTransaction = !isOrgWorkspace || canOrgWrite;

  const handleOpenAdd = () => {
    if (!canAddTransaction) return;
    setEditingTransaction(null);
    setIsAddModalOpen(true);
  };

  const handleNavClick = (nav: 'home' | 'budget' | 'wallets' | 'more') => {
    setActiveWalletId(null);
    if (nav === 'home') {
      setHomeTab('transactions');
      onHomeReset?.();
    }
    setActiveNav(nav);
  };

  const navButtonClass = (isActive: boolean) =>
    `flex flex-col items-center justify-center py-1.5 px-2.5 rounded-2xl raseedi-press transition-colors duration-200 min-h-[46px] min-w-[56px] ${
      isActive
        ? 'bg-[var(--color-accent)]/12 text-[var(--color-accent)] font-bold'
        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-bg)]/60'
    }`;

  return (
    <div
      className="fixed bottom-3 inset-x-0 z-30 px-3 pointer-events-none flex justify-center no-print"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <nav
        aria-label={isRTL ? 'التنقل الرئيسي' : 'Main Navigation'}
        data-testid="floating-bottom-nav"
        className="pointer-events-auto w-full max-w-md rounded-2xl raseedi-surface-overlay px-2 py-2 flex items-center justify-between gap-1 transition-colors duration-200"
      >
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          data-testid="nav-home"
          aria-current={activeNav === 'home' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'home')}
        >
          <Home className="w-5 h-5 stroke-2" />
          <span className="text-[11px] mt-0.5 whitespace-nowrap">{t('navHome')}</span>
        </button>

        {/* 2. Budget */}
        <button
          type="button"
          onClick={() => handleNavClick('budget')}
          data-testid="nav-budget"
          aria-current={activeNav === 'budget' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'budget')}
        >
          <PieChart className="w-5 h-5 stroke-2" />
          <span className="text-[11px] mt-0.5 whitespace-nowrap">{t('navBudget')}</span>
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
          className={`w-12 h-11 rounded-xl flex items-center justify-center shrink-0 transition-opacity duration-200 min-h-[44px] min-w-[48px] ${
            canAddTransaction
              ? 'raseedi-gold-cta bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-95 active:scale-[0.98]'
              : 'bg-[var(--color-line)] text-[var(--color-muted)] cursor-not-allowed opacity-70'
          }`}
        >
          <Plus className="w-5 h-5 stroke-2" />
        </button>

        {/* 4. Wallets */}
        <button
          type="button"
          onClick={() => handleNavClick('wallets')}
          data-testid="nav-wallets"
          aria-current={activeNav === 'wallets' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'wallets')}
        >
          <Wallet className="w-5 h-5 stroke-2" />
          <span className="text-[11px] mt-0.5 whitespace-nowrap">{t('navWallets')}</span>
        </button>

        {/* 5. More */}
        <button
          type="button"
          onClick={() => handleNavClick('more')}
          data-testid="nav-more"
          aria-current={activeNav === 'more' ? 'page' : undefined}
          className={navButtonClass(activeNav === 'more')}
        >
          <MoreHorizontal className="w-5 h-5 stroke-2" />
          <span className="text-[11px] mt-0.5 whitespace-nowrap">{t('navMore')}</span>
        </button>
      </nav>
    </div>
  );
};
