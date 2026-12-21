import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Zap,
  CalendarClock,
  AlertTriangle,
  BellRing,
  Save,
  X,
  Building2,
  ClipboardCheck,
  Wallet as WalletIcon,
  Plus,
  LayoutGrid,
  PieChart,
  PiggyBank,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAdSuppressingOverlay } from '../../hooks/useAdSuppressingOverlay';
import {
  calculateTotalBalance,
  calculateIncomeExpenseNetInRange,
  filterTransactionsExcludingExcludedWallets,
  calculateSafeToSpend,
  getActiveBudgetAlerts,
  getUpcomingDebtReminders,
  getActiveFiscalMonthStr,
  getCustomMonthDateRange,
} from '../../services/calculations';
import {
  computeMonthlyCashflowProgress,
  getRecentTransactions,
} from '../../services/dashboardStats';
import { calculateSavingsAndCashflow } from '../../services/wealthAnalytics';
import {
  evaluateGetStartedCards,
  GetStartedTaskId,
  loadDismissedGetStartedSync,
  loadHomeSectionOrderSync,
  saveDismissedGetStartedSync,
  saveHomeSectionOrderSync,
} from '../../services/homeSections';
import { formatDisplayNumber } from '../../services/calculations';
import { HomeSectionId } from '../../types';
import { MoneyText } from '../common/MoneyText';
import { HairlineEmptyState } from '../common/HairlineVisuals';
import { EmptyStateGuide } from '../common/EmptyStateGuide';
import { DashboardSkeleton } from '../common/SkeletonLoaders';
import { indexById } from '../../services/lookupCache';
import { NetWorthCard } from './NetWorthCard';
import { GetStartedCards } from './GetStartedCards';
import { ArrangeSectionsModal } from './ArrangeSectionsModal';

interface HomeDashboardProps {
  onOpenFullLedger: () => void;
  onOpenStatistics: () => void;
  onOpenTemplates: () => void;
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onOpenFullLedger,
  onOpenStatistics,
  onOpenTemplates,
}) => {
  const {
    isOrgWorkspace,
    isOrgLoading,
    activeOrganization,
    activeOrgRole,
    canOrgWrite,
    isOrgReadOnly,
    pendingApprovalsCount,
    openOrgHub,
    wallets,
    transactions,
    categories,
    debts,
    budgets,
    goals,
    settings,
    updateSettings,
    activeWorkspace,
    setActiveNav,
    setIsBackupOpen,
    setEditingTransaction,
    setIsAddModalOpen,
    openTransactionWithPreset,
    t,
    isRTL,
  } = useApp();

  const workspaceKey =
    isOrgWorkspace && activeOrganization
      ? activeOrganization.id
      : activeWorkspace || 'personal';

  const [hideBalance, setHideBalance] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState(false);
  const [isArrangeOpen, setIsArrangeOpen] = useState(false);
  useAdSuppressingOverlay('home-arrange-modal', isArrangeOpen);
  const [sectionOrder, setSectionOrder] = useState<HomeSectionId[]>(() =>
    loadHomeSectionOrderSync(
      workspaceKey,
      settings.homeSectionOrders?.[workspaceKey],
      isOrgWorkspace
    )
  );
  const [dismissedGetStartedIds, setDismissedGetStartedIds] = useState<string[]>(() =>
    loadDismissedGetStartedSync(settings.dismissedGetStartedIds)
  );

  // Sync section order cleanly whenever user switches workspaces or cloud settings update
  useEffect(() => {
    setSectionOrder(
      loadHomeSectionOrderSync(
        workspaceKey,
        settings.homeSectionOrders?.[workspaceKey],
        isOrgWorkspace
      )
    );
  }, [workspaceKey, isOrgWorkspace, settings.homeSectionOrders]);

  useEffect(() => {
    setDismissedGetStartedIds(loadDismissedGetStartedSync(settings.dismissedGetStartedIds));
  }, [settings.dismissedGetStartedIds]);

  const ArrowEnd = isRTL ? ChevronLeft : ChevronRight;

  // Total available balance across active non-excluded wallets
  const totalBalance = useMemo(() => {
    return calculateTotalBalance(wallets, settings.mainCurrency, settings.customExchangeRates, {
      excludeDebts: settings.excludeDebtsFromBalance,
      debts,
    });
  }, [
    wallets,
    settings.mainCurrency,
    settings.customExchangeRates,
    settings.ratesUpdatedAtMs,
    settings.excludeDebtsFromBalance,
    debts,
  ]);

  const includedTransactions = useMemo(
    () => filterTransactionsExcludingExcludedWallets(transactions, wallets),
    [transactions, wallets]
  );

  // Current fiscal month Income vs Expense metrics + progress bar data
  const currentMonthCashflow = useMemo(() => {
    const now = new Date();
    const activeMonthStr = getActiveFiscalMonthStr(now, settings.firstDayOfMonth || 1);
    const fiscalRange = getCustomMonthDateRange(activeMonthStr, settings.firstDayOfMonth || 1);
    const stats = calculateIncomeExpenseNetInRange(
      includedTransactions,
      fiscalRange.startDate,
      fiscalRange.endDate,
      settings.mainCurrency,
      settings.customExchangeRates,
      settings.useRateAtTransactionTime
    );
    return computeMonthlyCashflowProgress(stats.income, stats.expense);
  }, [
    includedTransactions,
    settings.firstDayOfMonth,
    settings.mainCurrency,
    settings.customExchangeRates,
    settings.ratesUpdatedAtMs,
    settings.useRateAtTransactionTime,
  ]);

  // Safe-to-spend daily allowance
  const safeToSpend = useMemo(() => {
    return calculateSafeToSpend(
      budgets,
      includedTransactions,
      settings.mainCurrency,
      settings.customExchangeRates,
      new Date(),
      settings.firstDayOfMonth || 1
    );
  }, [
    budgets,
    includedTransactions,
    settings.mainCurrency,
    settings.customExchangeRates,
    settings.ratesUpdatedAtMs,
    settings.firstDayOfMonth,
  ]);

  // Smart Alerts (Budget thresholds + Upcoming debts)
  const activeBudgetAlerts = useMemo(() => {
    if (!settings.notificationsEnabled || !(settings.budgetAlertsEnabled ?? true)) return [];
    return getActiveBudgetAlerts(
      budgets,
      includedTransactions,
      settings.mainCurrency,
      settings.customExchangeRates,
      new Date(),
      settings.firstDayOfMonth || 1
    );
  }, [
    settings.notificationsEnabled,
    settings.budgetAlertsEnabled,
    budgets,
    includedTransactions,
    settings.mainCurrency,
    settings.customExchangeRates,
    settings.ratesUpdatedAtMs,
    settings.firstDayOfMonth,
  ]);

  const upcomingDebtReminders = useMemo(() => {
    if (!settings.notificationsEnabled || !(settings.debtRemindersEnabled ?? true)) return [];
    return getUpcomingDebtReminders(debts, new Date());
  }, [settings.notificationsEnabled, settings.debtRemindersEnabled, debts]);

  // Backup nudge check
  const lastBackupActivityAt = Math.max(settings.lastBackupAt || 0, settings.lastCloudSyncAt || 0);
  const showBackupNudge = useMemo(() => {
    if (transactions.length === 0) return false;
    const now = Date.now();
    if (
      settings.backupReminderDismissedAt &&
      now - settings.backupReminderDismissedAt < FOURTEEN_DAYS_MS
    ) {
      return false;
    }
    if (!lastBackupActivityAt) return true;
    return now - lastBackupActivityAt > FOURTEEN_DAYS_MS;
  }, [transactions.length, lastBackupActivityAt, settings.backupReminderDismissedAt]);

  // Recent 6 transactions for bottom section (excluding excluded wallets)
  const recentTransactions = useMemo(
    () => getRecentTransactions(includedTransactions, 6),
    [includedTransactions]
  );

  const activeWalletsCount = useMemo(
    () => wallets.filter((w) => !w.isArchived).length,
    [wallets]
  );

  const categoriesById = useMemo(() => indexById(categories), [categories]);
  const walletsById = useMemo(() => indexById(wallets), [wallets]);

  const savingsAndCashflow = useMemo(
    () =>
      calculateSavingsAndCashflow(
        currentMonthCashflow.income,
        currentMonthCashflow.expense,
        settings.mainCurrency
      ),
    [currentMonthCashflow.income, currentMonthCashflow.expense, settings.mainCurrency]
  );

  const getStartedCards = useMemo(() => {
    if (isOrgWorkspace) return [];
    return evaluateGetStartedCards({
      wallets,
      transactions,
      budgets,
      goals,
      dismissedIds: dismissedGetStartedIds,
    });
  }, [isOrgWorkspace, wallets, transactions, budgets, goals, dismissedGetStartedIds]);

  const handleSaveSectionOrder = (nextOrder: HomeSectionId[]) => {
    setSectionOrder(nextOrder);
    saveHomeSectionOrderSync(workspaceKey, nextOrder);
    updateSettings({
      homeSectionOrders: {
        ...(settings.homeSectionOrders || {}),
        [workspaceKey]: nextOrder,
      },
    });
  };

  const handleDismissGetStarted = (id: GetStartedTaskId) => {
    const next = Array.from(new Set([...dismissedGetStartedIds, id]));
    setDismissedGetStartedIds(next);
    saveDismissedGetStartedSync(next);
    updateSettings({ dismissedGetStartedIds: next });
  };

  const handleGetStartedAction = (id: GetStartedTaskId) => {
    if (id === 'add_wallet_or_asset') {
      setActiveNav('wallets');
    } else if (id === 'record_first_income') {
      setEditingTransaction(null);
      openTransactionWithPreset({ type: 'income' });
    } else if (id === 'set_monthly_budget') {
      setActiveNav('budget');
    } else if (id === 'add_savings_goal') {
      setActiveNav('more');
    }
  };

  const canWriteTx = !isOrgWorkspace || (!isOrgReadOnly && canOrgWrite);

  if (isOrgWorkspace && isOrgLoading && transactions.length === 0 && wallets.length === 0) {
    return <DashboardSkeleton isRTL={isRTL} />;
  }

  const renderSection = (sectionId: HomeSectionId): React.ReactNode => {
    if (sectionId === 'hero') {
      if (!settings.showCurrentBalance) return null;
      return (
        <section
          key="hero"
          data-testid="smart-dashboard-hero"
          className="relative overflow-hidden rounded-3xl bg-[var(--color-hero-bg)] text-white p-5 sm:p-6 shadow-sm border border-white/10 transition-colors duration-200"
        >
          <div className="relative space-y-5">
            {/* Hero Header Row */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="text-xs font-medium text-white/80 block">
                  {isOrgWorkspace && activeOrganization
                    ? `${isRTL ? 'إجمالي الرصيد المتاح' : 'Total Available Balance'} · ${activeOrganization.name}`
                    : isRTL
                    ? 'إجمالي الرصيد المتاح'
                    : 'Total Available Balance'}
                </span>

                <div className="flex items-baseline gap-2 pt-0.5">
                  {hideBalance ? (
                    <span className="text-3xl sm:text-4xl font-bold text-white num-tabular">
                      ••••••••
                    </span>
                  ) : (
                    <MoneyText
                      amount={totalBalance}
                      currency={settings.mainCurrency}
                      className="text-3xl sm:text-4xl font-bold text-white"
                    />
                  )}
                </div>
                <div className="h-px w-8 bg-[var(--color-gold)]/60 mt-1.5" aria-hidden="true" />

                <div className="flex items-center gap-2 text-xs text-white/75 pt-0.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <WalletIcon className="w-3.5 h-3.5 text-[var(--color-gold)]" />
                    <span>
                      {activeWalletsCount} {t('navWallets')}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveNav('wallets')}
                    className="text-[var(--color-gold)] hover:underline font-semibold inline-flex items-center gap-1 min-h-[28px]"
                  >
                    <span>{isRTL ? 'إدارة المحافظ' : 'Manage Wallets'}</span>
                    <ArrowEnd className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHideBalance((prev) => !prev)}
                className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center transition-colors duration-200 shrink-0"
                aria-label={hideBalance ? t('showBalances') : t('hideBalances')}
                title={hideBalance ? t('showBalances') : t('hideBalances')}
              >
                {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Current Month Cashflow Progress Bar (Income vs Expenses) */}
            <div className="rounded-2xl bg-white/8 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white/90">
                  {isRTL ? 'تدفق الشهر الحالي (الدخل مقابل المصروفات)' : 'This Month (Income vs Expenses)'}
                </span>
                <span className="font-semibold num-tabular text-[var(--color-gold)]">
                  {currentMonthCashflow.status === 'empty'
                    ? isRTL
                      ? 'لا توجد حركة'
                      : 'No activity'
                    : isRTL ? (
                      <>
                        نسبة الصرف{' '}
                        <bdi dir="ltr">{currentMonthCashflow.expenseToIncomeRatioPct}%</bdi>
                      </>
                    ) : (
                      <bdi dir="ltr">{currentMonthCashflow.expenseToIncomeRatioPct}% spent</bdi>
                    )}
                </span>
              </div>

              {/* Dual-segment visual progress bar */}
              <div
                data-testid="monthly-cashflow-progress-bar"
                className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={currentMonthCashflow.incomeSharePct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {currentMonthCashflow.status === 'empty' ? (
                  <div className="w-full h-full bg-white/10" />
                ) : (
                  <>
                    <div
                      className="h-full bg-[var(--color-income)] transition-opacity duration-200"
                      style={{ width: `${currentMonthCashflow.incomeSharePct}%` }}
                    />
                    <div
                      className="h-full bg-[var(--color-expense)] transition-opacity duration-200"
                      style={{ width: `${currentMonthCashflow.expenseSharePct}%` }}
                    />
                  </>
                )}
              </div>

              {/* Income & Expense Numbers */}
              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-white/10 text-[var(--color-hero-income)] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs text-white/75">{t('income')}</span>
                    {hideBalance ? (
                      <span className="text-xs font-bold text-white num-tabular">••••</span>
                    ) : (
                      <MoneyText
                        amount={currentMonthCashflow.income}
                        currency={settings.mainCurrency}
                        className="text-xs sm:text-sm font-semibold text-[var(--color-hero-income)] block truncate"
                      />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0 justify-end">
                  <div className="min-w-0 text-end">
                    <span className="block text-xs text-white/75">{t('expense')}</span>
                    {hideBalance ? (
                      <span className="text-xs font-bold text-white num-tabular">••••</span>
                    ) : (
                      <MoneyText
                        amount={currentMonthCashflow.expense}
                        currency={settings.mainCurrency}
                        className="text-xs sm:text-sm font-semibold text-[var(--color-hero-expense)] block truncate"
                      />
                    )}
                  </div>
                  <span className="w-7 h-7 rounded-full bg-white/10 text-[var(--color-hero-expense)] flex items-center justify-center shrink-0">
                    <TrendingDown className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === 'quick_actions') {
      return (
        <section
          key="quick_actions"
          data-testid="home-quick-actions"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {canWriteTx && (
            <button
              type="button"
              data-testid="quick-action-add-tx"
              onClick={() => {
                setEditingTransaction(null);
                openTransactionWithPreset(undefined);
              }}
              className="min-h-[48px] px-3 py-2 rounded-2xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold flex items-center justify-center gap-2 shadow-xs hover:opacity-95 active:scale-[0.98] transition-opacity"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">{isRTL ? 'إضافة عملية' : 'Add Entry'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveNav('wallets')}
            className="min-h-[48px] px-3 py-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)]/50 text-xs font-bold text-[var(--color-ink)] flex items-center justify-center gap-2 transition-colors"
          >
            <WalletIcon className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <span className="truncate">{isRTL ? 'المحافظ والأصول' : 'Wallets & Assets'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('budget')}
            className="min-h-[48px] px-3 py-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-gold)]/60 text-xs font-bold text-[var(--color-ink)] flex items-center justify-center gap-2 transition-colors"
          >
            <PieChart className="w-4 h-4 text-[var(--color-gold-text)] shrink-0" />
            <span className="truncate">{isRTL ? 'الميزانية والفواتير' : 'Budgets & Bills'}</span>
          </button>
          <button
            type="button"
            data-testid="open-arrange-sections-btn"
            onClick={() => setIsArrangeOpen(true)}
            className="min-h-[48px] px-3 py-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)]/50 text-xs font-bold text-[var(--color-ink)] flex items-center justify-center gap-2 transition-colors"
          >
            <LayoutGrid className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
            <span className="truncate">{isRTL ? 'ترتيب الأقسام' : 'Arrange Home'}</span>
          </button>
        </section>
      );
    }

    if (sectionId === 'get_started') {
      if (isOrgWorkspace || getStartedCards.length === 0) return null;
      return (
        <GetStartedCards
          key="get_started"
          cards={getStartedCards}
          isRTL={isRTL}
          onDismiss={handleDismissGetStarted}
          onAction={handleGetStartedAction}
        />
      );
    }

    if (sectionId === 'net_worth') {
      if (isOrgWorkspace) return null;
      return (
        <NetWorthCard
          key="net_worth"
          onOpenWallets={() => setActiveNav('wallets')}
          onOpenDebts={() => setActiveNav('more')}
        />
      );
    }

    if (sectionId === 'cashflow_metrics') {
      const isPos = savingsAndCashflow.cashflowStatus === 'positive';
      const isNeg = savingsAndCashflow.cashflowStatus === 'negative';
      const statusLabel = isPos
        ? isRTL
          ? 'تدفق إيجابي'
          : 'Positive'
        : isNeg
        ? isRTL
          ? 'تدفق سلبي'
          : 'Negative'
        : isRTL
        ? 'متوازن'
        : 'Balanced';

      return (
        <section
          key="cashflow_metrics"
          data-testid="cashflow-savings-section"
          className={`grid gap-4 ${isOrgWorkspace ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-12'}`}
        >
          {/* Net Cashflow Card (Shared — Prominent in Org & Personal) */}
          <div
            data-testid="net-cashflow-card"
            className={`p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] flex items-center justify-between gap-3 ${
              isOrgWorkspace ? '' : 'sm:col-span-7'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
                {isNeg ? (
                  <TrendingDown className="w-4 h-4 text-[var(--color-expense)] shrink-0" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-[var(--color-income)] shrink-0" />
                )}
                <span>{isRTL ? 'صافي التدفق النقدي (هذا الشهر)' : 'Net Cashflow (This Month)'}</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                {hideBalance ? (
                  <span className="text-xl font-bold text-[var(--color-ink)] num-tabular">
                    ••••
                  </span>
                ) : (
                  <MoneyText
                    amount={savingsAndCashflow.netCashflow}
                    currency={settings.mainCurrency}
                    showSign={true}
                    colorByType={true}
                    type={isNeg ? 'expense' : 'income'}
                    className="text-xl font-bold"
                  />
                )}
                <span
                  data-testid="net-cashflow-status"
                  className={`text-xs font-semibold ${
                    isPos
                      ? 'text-[var(--color-income)]'
                      : isNeg
                      ? 'text-[var(--color-expense)]'
                      : 'text-[var(--color-muted)]'
                  }`}
                >
                  · {statusLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStatistics}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-xs font-bold text-[var(--color-accent)] shrink-0 transition-colors"
            >
              {isRTL ? 'التفاصيل' : 'Details'}
            </button>
          </div>

          {/* Savings Rate Card (Personal Account) */}
          {!isOrgWorkspace && (
            <div
              data-testid="savings-rate-card"
              className="sm:col-span-5 p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
                  <PiggyBank className="w-4 h-4 text-[var(--color-gold-text)] shrink-0" />
                  <span>{isRTL ? 'معدل الادخار (هذا الشهر)' : 'Savings Rate (This Month)'}</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                  <span
                    data-testid="savings-rate-value"
                    className={`text-xl font-bold num-tabular ${
                      savingsAndCashflow.savingsRatePct === null
                        ? 'text-[var(--color-muted)]'
                        : savingsAndCashflow.savingsRatePct >= 0
                        ? 'text-[var(--color-income)]'
                        : 'text-[var(--color-expense)]'
                    }`}
                  >
                    {hideBalance
                      ? '••%'
                      : savingsAndCashflow.savingsRatePct === null
                      ? '—'
                      : (
                        <bdi dir="ltr">
                          {`${savingsAndCashflow.savingsRatePct > 0 ? '+' : ''}${formatDisplayNumber(
                            savingsAndCashflow.savingsRatePct,
                            1,
                            settings.digitFormat
                          )}%`}
                        </bdi>
                      )}
                  </span>
                  <span className="text-xs text-[var(--color-muted)] font-medium">
                    {savingsAndCashflow.savingsRatePct === null
                      ? isRTL
                        ? 'سجّل دخلاً لحساب النسبة'
                        : 'Record income to calculate'
                      : savingsAndCashflow.savingsRatePct >= 20
                      ? isRTL
                        ? '20% أو أكثر من دخلك'
                        : '20% or more of income'
                      : savingsAndCashflow.savingsRatePct >= 0
                      ? isRTL
                        ? 'متبقي من دخلك'
                        : 'Of income saved'
                      : isRTL
                      ? 'المصروف يتجاوز الدخل'
                      : 'Spending exceeds income'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      );
    }

    if (sectionId === 'insights') {
      return (
        <div key="insights" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Daily Safe-to-Spend Compact Card */}
          <button
            type="button"
            onClick={() => setActiveNav('budget')}
            className={`w-full p-4 rounded-2xl border text-start flex items-center justify-between gap-3 transition-colors duration-200 min-h-[72px] ${
              safeToSpend.hasBudget && safeToSpend.isNegative
                ? 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/30'
                : 'bg-[var(--color-surface)] border-[var(--color-line)] hover:border-[var(--color-accent)]/45'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  safeToSpend.hasBudget && safeToSpend.isNegative
                    ? 'bg-[var(--color-expense)]/15 text-[var(--color-expense)]'
                    : 'bg-[var(--color-accent)]/12 text-[var(--color-accent)]'
                }`}
              >
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--color-muted)]">
                  {isRTL ? 'المتاح للصرف يومياً' : 'Daily Safe-to-Spend'}
                </div>
                {safeToSpend.hasBudget ? (
                  <div className="flex items-baseline gap-1.5 flex-wrap mt-0.5">
                    {hideBalance ? (
                      <span className="text-base font-bold text-[var(--color-ink)] num-tabular">••••</span>
                    ) : (
                      <MoneyText
                        amount={safeToSpend.dailySafeAmount}
                        currency={settings.mainCurrency}
                        className={`text-base font-bold ${
                          safeToSpend.isNegative
                            ? 'text-[var(--color-expense)]'
                            : 'text-[var(--color-ink)]'
                        }`}
                      />
                    )}
                    <span className="text-xs text-[var(--color-muted)]">
                      · {isRTL ? `${safeToSpend.daysLeftInMonth} يوم متبقي` : `${safeToSpend.daysLeftInMonth}d left`}
                    </span>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-[var(--color-accent)] mt-0.5">
                    {isRTL ? 'حدد ميزانية شهرية لتتبع الصرف اليومي' : 'Set a monthly budget'}
                  </div>
                )}
              </div>
            </div>
            <ArrowEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
          </button>

          {/* Quick Tools: Statistics & Quick Templates */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenStatistics}
              data-testid="dashboard-open-stats-btn"
              className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)]/50 flex flex-col justify-between gap-2 text-start transition-colors duration-200 min-h-[72px]"
            >
              <span className="w-8 h-8 rounded-full bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-[var(--color-ink)] truncate">
                {t('tabStatistics')}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTemplates}
              data-testid="dashboard-open-templates-btn"
              className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-gold)]/60 flex flex-col justify-between gap-2 text-start transition-colors duration-200 min-h-[72px]"
            >
              <span className="w-8 h-8 rounded-full bg-[var(--color-gold)]/18 text-[var(--color-gold-text)] flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-[var(--color-ink)] truncate">
                {t('tabTemplates')}
              </span>
            </button>
          </div>
        </div>
      );
    }

    if (sectionId === 'alerts') {
      if (dismissedAlerts || (activeBudgetAlerts.length === 0 && upcomingDebtReminders.length === 0)) {
        return null;
      }
      const hasExceededAlert = activeBudgetAlerts.some((a) => a.level === 'exceeded');
      return (
        <div
          key="alerts"
          role="region"
          aria-live="polite"
          aria-label={isRTL ? 'تنبيهات الميزانية' : 'Budget Alerts'}
          className={`p-4 rounded-2xl bg-[var(--color-surface)] border space-y-2 text-xs transition-colors duration-200 raseedi-soft-enter ${
            hasExceededAlert
              ? 'border-[var(--color-expense)]/45'
              : 'border-[var(--color-gold)]/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div
              className={`flex items-center gap-1.5 font-bold ${
                hasExceededAlert ? 'text-[var(--color-expense)]' : 'text-[var(--color-gold-text)]'
              }`}
            >
              <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isRTL ? 'تنبيهات الميزانية' : 'Budget Alerts'}</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedAlerts(true)}
              aria-label={isRTL ? 'إخفاء التنبيهات' : 'Dismiss alerts'}
              className="p-2 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-xl min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            {activeBudgetAlerts.slice(0, 2).map((alert) => (
              <button
                key={alert.budgetId}
                type="button"
                onClick={() => setActiveNav('budget')}
                className={`w-full px-3 py-2 rounded-xl border text-start flex items-center justify-between gap-2 transition-colors duration-200 min-h-[44px] ${
                  alert.level === 'exceeded'
                    ? 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/30 text-[var(--color-expense)]'
                    : 'bg-[var(--color-gold-soft)] border-[var(--color-gold)]/35 text-[var(--color-gold-text)]'
                }`}
              >
                <span className="flex items-center gap-2 truncate font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {alert.level === 'exceeded'
                      ? isRTL
                        ? `تجاوزت ميزانية "${alert.budgetName}"`
                        : `Budget "${alert.budgetName}" exceeded`
                      : isRTL
                      ? `اقتربت من حد ميزانية "${alert.budgetName}"`
                      : `Approaching "${alert.budgetName}" limit`}
                  </span>
                </span>
                <bdi dir="ltr" className="font-bold num-tabular shrink-0">{alert.percentage}%</bdi>
              </button>
            ))}

            {upcomingDebtReminders.slice(0, 2).map((debt) => (
              <button
                key={debt.debtId}
                type="button"
                onClick={() => setActiveNav('more')}
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-start flex items-center justify-between gap-2 text-[var(--color-ink)] hover:border-[var(--color-accent)] transition-colors duration-200 min-h-[44px]"
              >
                <span className="truncate font-medium">
                  {debt.isOverdue
                    ? isRTL
                      ? `دين متأخر: ${debt.personName} (${debt.dueDate})`
                      : `Overdue debt: ${debt.personName} (${debt.dueDate})`
                    : debt.daysUntilDue === 0
                    ? isRTL
                      ? `موعد استحقاق اليوم: ${debt.personName}`
                      : `Due today: ${debt.personName}`
                    : isRTL
                    ? `دين مستحق خلال ${debt.daysUntilDue} يوم: ${debt.personName}`
                    : `Due in ${debt.daysUntilDue}d: ${debt.personName}`}
                </span>
                <MoneyText
                  amount={debt.remainingAmount}
                  currency={debt.currency}
                  className="font-bold text-[var(--color-accent)] shrink-0"
                />
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (sectionId === 'recent_transactions') {
      return (
        <section key="recent_transactions" className="space-y-2" data-testid="recent-transactions-section">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="font-title text-base font-bold text-[var(--color-ink)]">
              {isRTL ? 'أحدث المعاملات' : 'Recent Transactions'}
            </h2>
            <button
              type="button"
              onClick={onOpenFullLedger}
              data-testid="view-full-ledger-btn"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 transition-colors duration-200 min-h-[40px]"
            >
              <span>{isRTL ? 'عرض السجل بالكامل' : 'View Full Ledger'}</span>
              <ArrowEnd className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl overflow-hidden divide-y divide-[var(--color-line)] shadow-xs">
            {recentTransactions.length === 0 ? (
              <div className="p-3 sm:p-4 space-y-3">
                <HairlineEmptyState
                  figure="drawer"
                  surface="surface"
                  title={isRTL ? 'لا توجد معاملات مسجلة بعد' : 'No transactions recorded yet'}
                  description={
                    isRTL
                      ? 'ابدأ بتسجيل أول دخل أو مصروف ليظهر هنا بشكل فوري ومرتب.'
                      : 'Record your first income or expense to see your cashflow here.'
                  }
                  action={
                    canWriteTx ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTransaction(null);
                          setIsAddModalOpen(true);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-semibold hover:opacity-95 transition-opacity duration-200 min-h-[44px]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{isRTL ? 'إضافة معاملة' : 'Add Transaction'}</span>
                      </button>
                    ) : undefined
                  }
                />
                <EmptyStateGuide
                  isRTL={isRTL}
                  tipTitleAr="دليل سريع لبداية منظمة"
                  tipTitleEn="Quick-start financial checklist"
                  tipsAr={[
                    'أضف رصيدك الحالي في «المحافظ والأصول» لتحديد نقطة البداية بدقة.',
                    'سجّل الدخل والمصروفات اليومية وصنّفها (ضروري، عادي، رفاهية) لاكتشاف فرص التوفير.',
                    'حدّد ميزانية شهرية توافق يوم نزول الراتب لمتابعة حد الصرف اليومي الآمن.',
                  ]}
                  tipsEn={[
                    'Add your real starting balance in Wallets & Assets for accurate tracking.',
                    'Log daily income and expenses by priority (Essential, Normal, Leisure) to spot savings.',
                    'Set a monthly budget aligned with payday to calculate your daily Safe-to-Spend limit.',
                  ]}
                />
              </div>
            ) : (
              recentTransactions.map((tx) => {
                const cat = categoriesById.get(tx.categoryId);
                const wallet = walletsById.get(tx.walletId);
                const toWallet = tx.toWalletId ? walletsById.get(tx.toWalletId) : undefined;
                const catName = isRTL ? cat?.nameAr || 'عام' : cat?.nameEn || 'General';
                const isApprovedEmployeeLocked =
                  isOrgWorkspace &&
                  activeOrgRole === 'employee' &&
                  (tx.approvalStatus === 'approved' || tx.approvalStatus === 'paid');
                const canEdit = canWriteTx && !isApprovedEmployeeLocked;

                const iconConfig =
                  tx.type === 'income'
                    ? {
                        bg: 'bg-[var(--color-income)]/14 text-[var(--color-income)]',
                        Icon: ArrowDownLeft,
                      }
                    : tx.type === 'transfer'
                    ? {
                        bg: 'bg-[var(--color-gold)]/18 text-[var(--color-gold-text)]',
                        Icon: ArrowLeftRight,
                      }
                    : {
                        bg: 'bg-[var(--color-expense)]/14 text-[var(--color-expense)]',
                        Icon: ArrowUpRight,
                      };

                const TypeIcon = iconConfig.Icon;

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      if (canEdit) {
                        setEditingTransaction(tx);
                        setIsAddModalOpen(true);
                      }
                    }}
                    className={`w-full p-4 flex items-center justify-between gap-3 text-start transition-colors duration-200 min-h-[72px] ${
                      canEdit
                        ? 'hover:bg-[var(--color-surface-subtle)]/70 cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconConfig.bg}`}
                        aria-hidden="true"
                      >
                        <TypeIcon className="w-4 h-4" />
                      </span>

                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[13px] font-bold text-[var(--color-ink)] truncate">
                          {tx.type === 'transfer'
                            ? `${wallet?.name || ''} ${isRTL ? '←' : '→'} ${toWallet?.name || ''}`
                            : catName}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)] truncate">
                          {tx.type !== 'transfer' && wallet?.name && (
                            <>
                              <span className="truncate">{wallet.name}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="num-tabular shrink-0">{tx.date}</span>
                          {tx.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[120px]">{tx.notes}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <MoneyText
                        amount={tx.amount}
                        currency={tx.currency}
                        type={tx.type}
                        showSign={true}
                        colorByType={true}
                        className="text-sm font-bold"
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {includedTransactions.length > 0 && (
            <button
              type="button"
              onClick={onOpenFullLedger}
              className="w-full py-3 px-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)] text-xs font-bold text-[var(--color-accent)] flex items-center justify-center gap-2 transition-colors duration-200 min-h-[48px]"
            >
              <span>
                {isRTL
                  ? `عرض السجل بالكامل (${includedTransactions.length})`
                  : `View Full Ledger (${includedTransactions.length})`}
              </span>
              <ArrowEnd className="w-4 h-4" />
            </button>
          )}
        </section>
      );
    }

    return null;
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-28 space-y-6" dir={isRTL ? 'rtl' : 'ltr'} data-testid="home-smart-dashboard">
      {/* Contextual Backup Nudge */}
      {showBackupNudge && (
        <div className="p-4 rounded-2xl bg-[var(--color-gold-soft)] border border-[var(--color-gold)]/35 flex items-center justify-between gap-2 text-xs transition-colors duration-200">
          <div className="flex items-center gap-2 min-w-0">
            <Save className="w-4 h-4 text-[var(--color-gold-text)] shrink-0" />
            <span className="text-[var(--color-ink)] truncate font-medium">
              {lastBackupActivityAt
                ? isRTL
                  ? 'مر أكثر من 14 يوماً على آخر نسخة احتياطية'
                  : 'Over 14 days since your last backup'
                : isRTL
                ? 'احفظ نسخة احتياطية لبياناتك بأمان'
                : 'Back up your financial records safely'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsBackupOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold text-xs min-h-[36px] transition-opacity duration-200 hover:opacity-95"
            >
              {isRTL ? 'نسخ الآن' : 'Backup'}
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ backupReminderDismissedAt: Date.now() })}
              className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-xl min-h-[36px] min-w-[36px] flex items-center justify-center"
              aria-label={isRTL ? 'إخفاء التذكير' : 'Dismiss reminder'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Enterprise Workspace Quick Hub Shortcut */}
      {isOrgWorkspace && activeOrganization && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => openOrgHub(pendingApprovalsCount > 0 ? 'approvals' : 'reports')}
            data-testid="home-open-org-hub-btn"
            className="w-full p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-accent)]/35 flex items-center justify-between gap-2 text-xs hover:border-[var(--color-accent)] transition-colors duration-200 min-h-[48px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
              <span className="font-semibold text-[var(--color-ink)] truncate">
                {t('orgHubTitle')} — {activeOrganization.name}
              </span>
            </div>
            <span className="text-xs font-bold text-[var(--color-accent)] shrink-0 flex items-center gap-0.5">
              <span>{isRTL ? 'فتح المركز' : 'Open Hub'}</span>
              <ArrowEnd className="w-3.5 h-3.5" />
            </span>
          </button>

          {pendingApprovalsCount > 0 && (
            <button
              type="button"
              onClick={() => openOrgHub('approvals')}
              className="w-full p-4 rounded-2xl bg-[var(--color-gold-soft)] border border-[var(--color-gold)]/35 flex items-center justify-between gap-2 text-xs hover:opacity-95 transition-opacity duration-200 min-h-[48px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardCheck className="w-4 h-4 text-[var(--color-gold-text)] shrink-0" />
                <span className="font-semibold text-[var(--color-ink)] truncate">
                  {isRTL
                    ? pendingApprovalsCount === 1
                      ? 'معاملة واحدة بانتظار المراجعة والاعتماد'
                      : `${pendingApprovalsCount} معاملات بانتظار المراجعة والاعتماد`
                    : pendingApprovalsCount === 1
                    ? '1 transaction awaiting approval'
                    : `${pendingApprovalsCount} transactions awaiting approval`}
                </span>
              </div>
              <span className="text-xs font-bold text-[var(--color-gold-text)] shrink-0">
                {isRTL ? 'مراجعة' : 'Review'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Reorderable Workspace Home Sections */}
      {sectionOrder.map((sectionId) => renderSection(sectionId))}

      <ArrangeSectionsModal
        isOpen={isArrangeOpen}
        onClose={() => setIsArrangeOpen(false)}
        currentOrder={sectionOrder}
        isOrgWorkspace={isOrgWorkspace}
        workspaceLabel={
          isOrgWorkspace && activeOrganization
            ? activeOrganization.name
            : isRTL
            ? 'الحساب الشخصي'
            : 'Personal Account'
        }
        isRTL={isRTL}
        onSaveOrder={handleSaveSectionOrder}
      />
    </div>
  );
};
