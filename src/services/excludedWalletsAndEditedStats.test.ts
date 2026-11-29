import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Budget, Category, Transaction, Wallet } from '../types/index.js';
import {
  calculateBudgetProgress,
  calculateCostCenterReport,
  calculateEnterprisePnL,
  calculateIncomeExpenseNet,
  calculateMonthEndForecast,
  calculateMonthlySummary,
  calculateSafeToSpend,
  calculateWeeklyInsight,
  filterTransactionsExcludingExcludedWallets,
  filterWalletsIncludedInTotal,
  getActiveBudgetAlerts,
  getTransactionStatisticsDate,
  getTransactionsInDateRange,
  groupTransactionsByDay,
} from './calculations.js';
import { computeTransactionUpdate } from './transactionUpdate.js';
import { getRecentTransactions } from './dashboardStats.js';
import { buildNetWorthSeries, calculateWealthBreakdown } from './wealthAnalytics.js';
import { buildAppNotifications } from './notifications.js';
import { mergeSettingsWithDefaults } from './db.js';
import { buildWorkspaceTransactionRecord, extractTransactionFromWorkspaceDoc } from './workspaceSync.js';

const WALLETS: Wallet[] = [
  {
    id: 'w-main',
    name: 'الخزينة الرئيسية',
    currency: 'EGP',
    initialBalance: 10000,
    balance: 9000,
    color: '#0E5E58',
    icon: 'Wallet',
    isArchived: false,
    excludeFromTotal: false,
  },
  {
    id: 'w-excluded',
    name: 'محفظة مستثناة',
    currency: 'EGP',
    initialBalance: 50000,
    balance: 54000,
    color: '#C99A2E',
    icon: 'PiggyBank',
    isArchived: false,
    excludeFromTotal: true,
  },
  {
    id: 'w-archived',
    name: 'محفظة مؤرشفة',
    currency: 'EGP',
    initialBalance: 2000,
    balance: 2000,
    color: '#545E75',
    icon: 'Archive',
    isArchived: true,
    excludeFromTotal: false,
  },
];

const CATEGORIES: Category[] = [
  { id: 'cat-food', nameAr: 'طعام', nameEn: 'Food', icon: 'Utensils', color: '#B5523B', type: 'expense', order: 1 },
  { id: 'cat-salary', nameAr: 'راتب', nameEn: 'Salary', icon: 'Wallet', color: '#5E7F3A', type: 'income', order: 2 },
];

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx-1',
    type: 'expense',
    amount: 500,
    currency: 'EGP',
    date: '2026-11-10',
    time: '12:00',
    categoryId: 'cat-food',
    walletId: 'w-main',
    priority: 'normal',
    doesNotAffectBalance: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('excluded wallets (`excludeFromTotal`) filtering & detail isolation', () => {
  it('excludes income, expense, and transfers touching excluded wallets from global ledger, home, stats, budgets, and net worth trend', () => {
    const txs: Transaction[] = [
      makeTx({ id: 'tx-main-inc', type: 'income', amount: 8000, categoryId: 'cat-salary', walletId: 'w-main', date: '2026-11-01' }),
      makeTx({ id: 'tx-main-exp', type: 'expense', amount: 1000, walletId: 'w-main', date: '2026-11-10' }),
      makeTx({ id: 'tx-arch-exp', type: 'expense', amount: 200, walletId: 'w-archived', date: '2026-11-11' }),
      makeTx({ id: 'tx-excl-inc', type: 'income', amount: 9000, categoryId: 'cat-salary', walletId: 'w-excluded', date: '2026-11-12' }),
      makeTx({ id: 'tx-excl-exp', type: 'expense', amount: 5000, walletId: 'w-excluded', date: '2026-11-13' }),
      makeTx({ id: 'tx-excl-transfer-out', type: 'transfer', amount: 1500, walletId: 'w-excluded', toWalletId: 'w-main', date: '2026-11-14' }),
      makeTx({ id: 'tx-excl-transfer-in', type: 'transfer', amount: 750, walletId: 'w-main', toWalletId: 'w-excluded', date: '2026-11-15' }),
    ];

    const includedTxs = filterTransactionsExcludingExcludedWallets(txs, WALLETS);
    assert.deepEqual(
      includedTxs.map((t) => t.id),
      ['tx-main-inc', 'tx-main-exp', 'tx-arch-exp']
    );

    const includedWallets = filterWalletsIncludedInTotal(WALLETS);
    assert.deepEqual(
      includedWallets.map((w) => w.id),
      ['w-main', 'w-archived']
    );

    // Recent transactions & Global day groups omit excluded wallet entries
    const recent = getRecentTransactions(includedTxs, 6);
    assert.equal(recent.some((t) => t.walletId === 'w-excluded' || t.toWalletId === 'w-excluded'), false);

    const globalGroups = groupTransactionsByDay(includedTxs, 'EGP');
    assert.equal(globalGroups.length, 3);

    // Statistics, Summary, Weekly Insight, Month-End Forecast exclude w-excluded
    const stats = calculateIncomeExpenseNet(includedTxs, 'EGP');
    assert.equal(stats.income, 8000);
    assert.equal(stats.expense, 1200);
    assert.equal(stats.net, 6800);

    const refNow = new Date(2026, 10, 16, 12, 0);
    const summary = calculateMonthlySummary(includedTxs, CATEGORIES, 'EGP', undefined, refNow, 1);
    assert.equal(summary.thisMonthIncome, 8000);
    assert.equal(summary.thisMonthExpense, 1200);

    const forecast = calculateMonthEndForecast(includedTxs, 'EGP', undefined, refNow, 1);
    assert.equal(forecast.spentSoFar, 1200);

    const weekly = calculateWeeklyInsight(includedTxs, CATEGORIES, 'EGP', undefined, refNow);
    assert.equal(weekly.thisWeekTotal, 1200);

    // Budgets & Notifications exclude w-excluded expenses
    const overallBudget: Budget = { id: 'b-nov', name: 'Nov', amount: 2000, month: '2026-11', rollover: false };
    const progress = calculateBudgetProgress(overallBudget, txs, 'EGP', undefined, { wallets: WALLETS });
    assert.equal(progress.spent, 1200);
    assert.equal(progress.isExceeded, false);

    const alerts = getActiveBudgetAlerts([overallBudget], includedTxs, 'EGP', undefined, refNow, 1);
    assert.equal(alerts.length, 0);

    const notifs = buildAppNotifications({
      budgets: [overallBudget],
      transactions: txs,
      wallets: WALLETS,
      debts: [],
      settings: mergeSettingsWithDefaults({ mainCurrency: 'EGP', budgetAlertsEnabled: true }),
      now: refNow,
    });
    assert.equal(notifs.some((n) => n.type === 'budget_exceeded' || n.type === 'budget_warning'), false);

    // Net worth breakdown & historical series exclude w-excluded
    const breakdown = calculateWealthBreakdown({ wallets: WALLETS, debts: [], mainCurrency: 'EGP' });
    assert.equal(breakdown.netWorth, 9000);
    const series = buildNetWorthSeries({
      timeframe: '1M',
      currentNetWorth: breakdown.netWorth,
      transactions: txs,
      wallets: WALLETS,
      mainCurrency: 'EGP',
      now: refNow,
    });
    assert.equal(series.endValue, 9000);
    assert.equal(series.delta, 6800);

    // Meanwhile, inside WalletDetailPage for w-excluded itself, ALL its transactions remain intact
    const excludedWalletDetailTxs = txs.filter(
      (tx) => tx.walletId === 'w-excluded' || tx.toWalletId === 'w-excluded'
    );
    assert.equal(excludedWalletDetailTxs.length, 4);
  });

  it('keeps archived wallets transactions in statistics unless excludeFromTotal is also true', () => {
    const txs: Transaction[] = [
      makeTx({ id: 'tx-arch', type: 'expense', amount: 300, walletId: 'w-archived', date: '2026-11-08' }),
    ];
    const included = filterTransactionsExcludingExcludedWallets(txs, WALLETS);
    assert.equal(included.length, 1);
  });
});

describe('edited transaction attribution to edit date (`editedAt`) in statistics while preserving ledger `date`', () => {
  it('attributes edited prior-month transaction to edit date across stats, reports, budgets, forecasts, PnL, cost centers, and net worth series without double counting', () => {
    const cash: Wallet = { ...WALLETS[0], balance: 5000 };
    const oldTx = makeTx({
      id: 'tx-old',
      type: 'expense',
      amount: 400,
      date: '2026-09-12',
      walletId: 'w-main',
      costCenterId: 'cc-1',
    });

    const editNow = new Date(2026, 10, 20, 14, 30); // 2026-11-20
    const res = computeTransactionUpdate(oldTx, { amount: 650 }, [cash], undefined, editNow.getTime());
    const editedTx = res.mergedTx;

    // 1. Original date preserved in ledger
    assert.equal(editedTx.date, '2026-09-12');
    assert.equal(editedTx.editedAt, '2026-11-20');
    assert.equal(getTransactionStatisticsDate(editedTx), '2026-11-20');

    // Wallet ledger day groups still group it under original date '2026-09-12'
    const dayGroups = groupTransactionsByDay([editedTx], 'EGP');
    assert.equal(dayGroups.length, 1);
    assert.equal(dayGroups[0].date, '2026-09-12');

    // 2. Old period (Sept) has 0 expense (no double counting!)
    const septRangeTxs = getTransactionsInDateRange([editedTx], '2026-09-01', '2026-09-30');
    assert.equal(septRangeTxs.length, 0);

    // 3. Edit period (Nov) includes editedTx with updated amount 650
    const novRangeTxs = getTransactionsInDateRange([editedTx], '2026-11-01', '2026-11-30');
    assert.equal(novRangeTxs.length, 1);
    assert.equal(calculateIncomeExpenseNet(novRangeTxs, 'EGP').expense, 650);

    // 4. Summary, Weekly Insight, Month-End Forecast, Safe-to-Spend, Budgets all reflect Nov (edit date)
    const novSummary = calculateMonthlySummary([editedTx], CATEGORIES, 'EGP', undefined, editNow, 1);
    assert.equal(novSummary.thisMonthExpense, 650);

    const weekly = calculateWeeklyInsight([editedTx], CATEGORIES, 'EGP', undefined, editNow);
    assert.equal(weekly.thisWeekTotal, 650);

    const forecast = calculateMonthEndForecast([editedTx], 'EGP', undefined, editNow, 1);
    assert.equal(forecast.spentSoFar, 650);

    const novBudget: Budget = { id: 'b-nov', name: 'Nov', amount: 1000, month: '2026-11', rollover: false };
    const septBudget: Budget = { id: 'b-sep', name: 'Sept', amount: 1000, month: '2026-09', rollover: false };
    assert.equal(calculateBudgetProgress(septBudget, [editedTx], 'EGP').spent, 0);
    assert.equal(calculateBudgetProgress(novBudget, [editedTx], 'EGP').spent, 650);

    const safe = calculateSafeToSpend([novBudget], [editedTx], 'EGP', undefined, editNow, 1);
    assert.equal(safe.remaining, 350);

    // 5. Enterprise PnL & Cost Centers
    const pnlSept = calculateEnterprisePnL([editedTx], CATEGORIES, 'EGP', undefined, '2026-09-01', '2026-09-30');
    const pnlNov = calculateEnterprisePnL([editedTx], CATEGORIES, 'EGP', undefined, '2026-11-01', '2026-11-30');
    assert.equal(pnlSept.totalExpensesGross, 0);
    assert.equal(pnlNov.totalExpensesGross, 650);

    const ccSept = calculateCostCenterReport(
      [{ id: 'cc-1', orgId: 'o1', code: 'CC1', nameAr: 'أ', nameEn: 'A', budgetAllocated: 2000, isActive: true, createdAt: 1 }],
      [editedTx],
      'EGP',
      undefined,
      '2026-09-01',
      '2026-09-30'
    );
    const ccNov = calculateCostCenterReport(
      [{ id: 'cc-1', orgId: 'o1', code: 'CC1', nameAr: 'أ', nameEn: 'A', budgetAllocated: 2000, isActive: true, createdAt: 1 }],
      [editedTx],
      'EGP',
      undefined,
      '2026-11-01',
      '2026-11-30'
    );
    assert.equal(ccSept[0].spent, 0);
    assert.equal(ccNov[0].spent, 650);

    // 6. Net worth 1M series ending on editNow picks up the Nov edit cashflow (-650) instead of ignoring it in Sept
    const series1M = buildNetWorthSeries({
      timeframe: '1M',
      currentNetWorth: 4750,
      transactions: [editedTx],
      wallets: [cash],
      mainCurrency: 'EGP',
      now: editNow,
    });
    assert.equal(series1M.delta, -650);
    assert.equal(series1M.startValue, 5400);

    // 7. Workspace cloud serialization preserves editedAt + original date cleanly
    const { record } = buildWorkspaceTransactionRecord('user-1', 'personal', editedTx);
    const restored = extractTransactionFromWorkspaceDoc(record as unknown as Record<string, unknown>);
    assert.equal(restored?.date, '2026-09-12');
    assert.equal(restored?.editedAt, '2026-11-20');
  });

  it('editing a transaction in an excluded wallet still keeps it excluded from global statistics', () => {
    const excludedWallet = WALLETS[1];
    const oldExclTx = makeTx({
      id: 'tx-excl-old',
      type: 'expense',
      amount: 300,
      date: '2026-09-10',
      walletId: excludedWallet.id,
    });
    const editNow = new Date(2026, 10, 20, 14, 30);
    const res = computeTransactionUpdate(oldExclTx, { amount: 700 }, [excludedWallet], undefined, editNow.getTime());

    assert.equal(res.mergedTx.date, '2026-09-10');
    assert.equal(res.mergedTx.editedAt, '2026-11-20');

    const included = filterTransactionsExcludingExcludedWallets([res.mergedTx], WALLETS);
    assert.equal(included.length, 0);
    assert.equal(calculateIncomeExpenseNet(included, 'EGP').expense, 0);
  });
});
