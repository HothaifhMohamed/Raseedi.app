import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Budget, Category, Transaction, Wallet } from '../types/index.js';
import { computeTransactionUpdate } from './transactionUpdate.js';
import {
  calculateBudgetProgress,
  calculateIncomeExpenseNet,
  calculateIncomeExpenseNetInRange,
  calculateMonthlySummary,
  getCustomMonthDateRange,
  getTransactionStatEntries,
  roundMoney,
} from './calculations.js';

function makeWallet(id: string, name: string, balance: number, currency = 'EGP', balanceMinor?: number): Wallet {
  return {
    id,
    name,
    currency,
    initialBalance: balance,
    balance,
    ...(balanceMinor !== undefined ? { balanceMinor } : {}),
    color: '#3A605B',
    icon: 'Wallet',
    isArchived: false,
  };
}

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx-1',
    type: 'expense',
    amount: 100,
    currency: 'EGP',
    date: '2026-11-10',
    time: '12:00',
    categoryId: 'cat-food',
    walletId: 'w-cash',
    notes: '',
    priority: 'normal',
    doesNotAffectBalance: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

const TEST_CATS: Category[] = [
  { id: 'cat-food', nameAr: 'طعام', nameEn: 'Food', icon: 'Utensils', color: '#B5523B', type: 'expense', order: 1 },
  { id: 'cat-salary', nameAr: 'راتب', nameEn: 'Salary', icon: 'Wallet', color: '#5E7F3A', type: 'income', order: 2 },
];

describe('computeTransactionUpdate delta accounting & monthly statistics parity', () => {
  const NOV_EDIT_MS = new Date(2026, 10, 16, 12, 0).getTime();

  it('expense increase deducts only the positive delta and updates that month stats & budget', () => {
    const cash = makeWallet('w-cash', 'Cash', 900); // started at 1000, spent 100
    const tx = makeTx({ id: 'tx-exp', type: 'expense', amount: 100, date: '2026-11-10', walletId: 'w-cash' });
    const budget: Budget = { id: 'b-nov', name: 'Nov Food', amount: 500, month: '2026-11', categoryId: 'cat-food', rollover: false };

    const res = computeTransactionUpdate(tx, { amount: 160 }, [cash], undefined, NOV_EDIT_MS);
    assert.equal(res.oldAmount, 100);
    assert.equal(res.newAmount, 160);
    assert.equal(res.amountDiff, 60);
    // 900 - 60 = 840
    assert.equal(res.updatedWallets[0].balance, 840);
    assert.equal(res.mergedTx.date, '2026-11-10');
    assert.equal(res.mergedTx.editedAt, '2026-11-16');

    const updatedTxs = [res.mergedTx];
    const novSummary = calculateMonthlySummary(updatedTxs, TEST_CATS, 'EGP', undefined, new Date(2026, 10, 16), 1);
    assert.equal(novSummary.thisMonthExpense, 160);

    const budgetProgress = calculateBudgetProgress(budget, updatedTxs, 'EGP');
    assert.equal(budgetProgress.spent, 160);
    assert.equal(budgetProgress.remaining, 340);
  });

  it('expense decrease refunds the negative delta back to wallet and reduces monthly expense', () => {
    const cash = makeWallet('w-cash', 'Cash', 700); // started at 1000, spent 300
    const tx = makeTx({ id: 'tx-exp', type: 'expense', amount: 300, date: '2026-11-05', walletId: 'w-cash' });

    const res = computeTransactionUpdate(tx, { amount: 180 }, [cash], undefined, NOV_EDIT_MS);
    assert.equal(res.amountDiff, -120);
    // 700 + 120 = 820
    assert.equal(res.updatedWallets[0].balance, 820);

    const novSummary = calculateMonthlySummary([res.mergedTx], TEST_CATS, 'EGP', undefined, new Date(2026, 10, 16), 1);
    assert.equal(novSummary.thisMonthExpense, 180);
  });

  it('income increase adds positive delta and income decrease deducts negative delta', () => {
    const bank = makeWallet('w-bank', 'Bank', 5000);
    const tx = makeTx({ id: 'tx-inc', type: 'income', amount: 1000, categoryId: 'cat-salary', date: '2026-11-01', walletId: 'w-bank' });

    const up = computeTransactionUpdate(tx, { amount: 1450 }, [bank], undefined, NOV_EDIT_MS);
    assert.equal(up.amountDiff, 450);
    assert.equal(up.updatedWallets[0].balance, 5450);

    const down = computeTransactionUpdate(up.mergedTx, { amount: 800 }, up.updatedWallets, undefined, NOV_EDIT_MS);
    assert.equal(down.amountDiff, -650);
    // 5450 - 650 = 4800
    assert.equal(down.updatedWallets[0].balance, 4800);

    const novSummary = calculateMonthlySummary([down.mergedTx], TEST_CATS, 'EGP', undefined, new Date(2026, 10, 16), 1);
    assert.equal(novSummary.thisMonthIncome, 800);
  });

  it('handles changing wallet on edit: refunds old wallet fully and charges/credits new wallet fully', () => {
    const walletA = makeWallet('w-a', 'Wallet A', 750);
    const walletB = makeWallet('w-b', 'Wallet B', 2000);
    const expTx = makeTx({ id: 'tx-move', type: 'expense', amount: 250, walletId: 'w-a', date: '2026-11-12' });

    const movedExp = computeTransactionUpdate(expTx, { walletId: 'w-b', amount: 320 }, [walletA, walletB], undefined, NOV_EDIT_MS);
    const nextA = movedExp.updatedWallets.find((w) => w.id === 'w-a')!;
    const nextB = movedExp.updatedWallets.find((w) => w.id === 'w-b')!;
    assert.equal(nextA.balance, 1000); // +250 refunded
    assert.equal(nextB.balance, 1680); // -320 deducted

    const incA = makeWallet('w-a', 'Wallet A', 1500);
    const incB = makeWallet('w-b', 'Wallet B', 1000);
    const incTx = makeTx({ id: 'tx-inc-move', type: 'income', amount: 500, walletId: 'w-a', categoryId: 'cat-salary', date: '2026-11-12' });
    const movedInc = computeTransactionUpdate(incTx, { walletId: 'w-b', amount: 650 }, [incA, incB], undefined, NOV_EDIT_MS);
    assert.equal(movedInc.updatedWallets.find((w) => w.id === 'w-a')!.balance, 1000);
    assert.equal(movedInc.updatedWallets.find((w) => w.id === 'w-b')!.balance, 1650);
  });

  it('preserves original value on original date and attributes ONLY financial delta to edit date without double counting', () => {
    const cash = makeWallet('w-cash', 'Cash', 2000);
    const septTx = makeTx({ id: 'tx-sep', type: 'expense', amount: 400, date: '2026-09-18', walletId: 'w-cash' });
    const novTx = makeTx({ id: 'tx-nov', type: 'expense', amount: 150, date: '2026-11-05', walletId: 'w-cash' });
    const septBudget: Budget = { id: 'b-sep', name: 'Sept Budget', amount: 1000, month: '2026-09', categoryId: 'cat-food', rollover: false };
    const novBudget: Budget = { id: 'b-nov', name: 'Nov Budget', amount: 1000, month: '2026-11', categoryId: 'cat-food', rollover: false };

    const res = computeTransactionUpdate(septTx, { amount: 550 }, [cash], undefined, NOV_EDIT_MS);
    assert.equal(res.updatedWallets[0].balance, 1850); // 2000 - 150
    // Wallet ledger keeps original date unchanged with updated amount
    assert.equal(res.mergedTx.date, '2026-09-18');
    assert.equal(res.mergedTx.amount, 550);
    assert.equal(res.mergedTx.editedAt, '2026-11-16');

    const allTxs = [res.mergedTx, novTx];
    // Original month (Sept 2026) retains original 400
    const septRange = getCustomMonthDateRange('2026-09', 1);
    const septStats = calculateIncomeExpenseNetInRange(
      allTxs,
      septRange.startDate,
      septRange.endDate,
      'EGP'
    );
    assert.equal(septStats.expense, 400);

    const septBudgetProgress = calculateBudgetProgress(septBudget, allTxs, 'EGP');
    assert.equal(septBudgetProgress.spent, 400);

    // Edit month (Nov 2026) counts novTx (150) + ONLY the +150 edit delta = 300
    const novBudgetProgress = calculateBudgetProgress(novBudget, allTxs, 'EGP');
    assert.equal(novBudgetProgress.spent, 300);

    const novSummary = calculateMonthlySummary(allTxs, TEST_CATS, 'EGP', undefined, new Date(2026, 10, 16), 1);
    assert.equal(novSummary.thisMonthExpense, 300);

    // Combined multi-month total matches exact total (400 + 150 delta + 150 novTx = 700)
    const combinedStats = calculateIncomeExpenseNetInRange(allTxs, '2026-09-01', '2026-11-30', 'EGP');
    assert.equal(combinedStats.expense, 700);
  });

  it('non-financial edit (notes, category, priority, contact, group) records ZERO delta on edit date', () => {
    const cash = makeWallet('w-cash', 'Cash', 1000);
    const septTx = makeTx({
      id: 'tx-nonfin',
      type: 'expense',
      amount: 250,
      date: '2026-09-10',
      categoryId: 'cat-food',
      notes: 'Old note',
      walletId: 'w-cash',
    });

    const res = computeTransactionUpdate(
      septTx,
      { notes: 'Updated note', categoryId: 'cat-other', priority: 'leisure', contact: 'Omar', group: 'Trip' },
      [cash],
      undefined,
      NOV_EDIT_MS
    );

    assert.equal(res.mergedTx.date, '2026-09-10');
    assert.equal(res.mergedTx.editedAt, undefined);
    assert.equal(res.mergedTx.statBaseline, undefined);
    assert.equal(res.mergedTx.statDeltas, undefined);

    // Edit month (Nov 2026) has ZERO stats impact from non-financial edit
    const novStats = calculateIncomeExpenseNetInRange([res.mergedTx], '2026-11-01', '2026-11-30', 'EGP');
    assert.equal(novStats.expense, 0);
    assert.equal(novStats.income, 0);

    // Original month (Sept 2026) keeps exact 250
    const septStats = calculateIncomeExpenseNetInRange([res.mergedTx], '2026-09-01', '2026-09-30', 'EGP');
    assert.equal(septStats.expense, 250);
  });

  it('handles sequential cross-day and same-day financial edits accurately without drift or inflation', () => {
    const cash = makeWallet('w-cash', 'Cash', 5000);
    const orig = makeTx({ id: 'tx-seq', type: 'expense', amount: 300, date: '2026-09-10', walletId: 'w-cash' });

    const octMs = new Date(2026, 9, 12, 10, 0).getTime(); // 2026-10-12
    const novMs1 = new Date(2026, 10, 16, 12, 0).getTime(); // 2026-11-16
    const novMs2 = new Date(2026, 10, 16, 15, 0).getTime(); // 2026-11-16 (same day)

    // Edit 1 in Oct: 300 -> 450 (+150)
    const e1 = computeTransactionUpdate(orig, { amount: 450 }, [cash], undefined, octMs);
    // Edit 2 in Nov: 450 -> 200 (-250)
    const e2 = computeTransactionUpdate(e1.mergedTx, { amount: 200 }, e1.updatedWallets, undefined, novMs1);
    // Edit 3 same day in Nov: 200 -> 260 (+60; net Nov delta = -190)
    const e3 = computeTransactionUpdate(e2.mergedTx, { amount: 260 }, e2.updatedWallets, undefined, novMs2);
    // Edit 4 non-financial edit on same tx -> must not alter deltas
    const e4 = computeTransactionUpdate(e3.mergedTx, { notes: 'Final receipt check' }, e3.updatedWallets, undefined, novMs2);

    const sept = calculateIncomeExpenseNetInRange([e4.mergedTx], '2026-09-01', '2026-09-30', 'EGP');
    const oct = calculateIncomeExpenseNetInRange([e4.mergedTx], '2026-10-01', '2026-10-31', 'EGP');
    const nov = calculateIncomeExpenseNetInRange([e4.mergedTx], '2026-11-01', '2026-11-30', 'EGP');
    const total = calculateIncomeExpenseNet([e4.mergedTx], 'EGP');

    assert.equal(sept.expense, 300);
    assert.equal(oct.expense, 150);
    assert.equal(nov.expense, -190);
    assert.equal(total.expense, 260); // 300 + 150 - 190 === 260
    assert.equal(e4.mergedTx.statDeltas?.length, 2); // consolidated per day
  });

  it('keeps amountMinor and balanceMinor synchronized when editing an integer-minor transaction', () => {
    const orgWallet = makeWallet('w-org', 'Org Treasury', 900, 'EGP', 90000);
    const orgTx = makeTx({
      id: 'tx-org',
      type: 'expense',
      amount: 100,
      amountMinor: 10000,
      currency: 'EGP',
      walletId: 'w-org',
    });

    const res = computeTransactionUpdate(orgTx, { amount: 175.5 }, [orgWallet], undefined, NOV_EDIT_MS);
    assert.equal(res.mergedTx.amount, 175.5);
    assert.equal(res.mergedTx.amountMinor, 17550);
    assert.equal(res.amountDiff, 75.5);
    assert.equal(res.updatedWallets[0].balance, 824.5);
    assert.equal(res.updatedWallets[0].balanceMinor, 82450);

    const stats = calculateIncomeExpenseNet([res.mergedTx], 'EGP');
    assert.equal(stats.expense, 175.5);
  });

  it('handles type switch (expense -> income) across months accurately for both period stats and cumulative totals', () => {
    const cash = makeWallet('w-cash', 'Cash', 800); // started 1000, spent 200
    const tx = makeTx({ id: 'tx-flip', type: 'expense', amount: 200, date: '2026-09-10', walletId: 'w-cash' });

    const res = computeTransactionUpdate(tx, { type: 'income', amount: 300 }, [cash], undefined, NOV_EDIT_MS);
    assert.equal(res.updatedWallets[0].balance, 1300);

    const entries = getTransactionStatEntries(res.mergedTx);
    assert.equal(entries.length, 3); // +200 exp on 09-10, -200 exp on 11-16, +300 inc on 11-16

    const sept = calculateIncomeExpenseNetInRange([res.mergedTx], '2026-09-01', '2026-09-30', 'EGP');
    assert.equal(sept.expense, 200);
    assert.equal(sept.income, 0);

    const nov = calculateIncomeExpenseNetInRange([res.mergedTx], '2026-11-01', '2026-11-30', 'EGP');
    assert.equal(nov.expense, -200);
    assert.equal(nov.income, 300);
    assert.equal(nov.net, 500);

    const overall = calculateIncomeExpenseNet([res.mergedTx], 'EGP');
    assert.equal(overall.expense, 0);
    assert.equal(overall.income, 300);
    assert.equal(overall.net, 300);
  });

  it('rounds transaction amounts and handles self-transfers cleanly via Map aggregation', () => {
    assert.equal(roundMoney(10.129, 'EGP'), 10.13);
    assert.equal(roundMoney(10.129, 'KWD'), 10.129);

    const cash = makeWallet('w-cash', 'Cash', 1000, 'EGP', 100000);
    const selfTransfer = makeTx({
      id: 'tx-self',
      type: 'transfer',
      amount: 100,
      convertedAmount: 100,
      transferFee: 5.556,
      walletId: 'w-cash',
      toWalletId: 'w-cash',
    });

    const res = computeTransactionUpdate(
      selfTransfer,
      { amount: 200.129, transferFee: 2.345 },
      [cash]
    );
    assert.equal(res.mergedTx.amount, 200.13);
    assert.equal(res.mergedTx.transferFee, 2.35);
    assert.equal(res.updatedWallets[0].balance, 1003.21);
    assert.equal(res.updatedWallets[0].balanceMinor, 100321);
  });
});
