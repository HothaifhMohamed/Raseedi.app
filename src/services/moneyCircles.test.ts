import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toggleMoneyCircleMonthPaidState } from './moneyCircles';
import { Category, MoneyCircle, Wallet } from '../types';

const TEST_CATEGORIES: Category[] = [
  {
    id: 'cat-bills',
    nameAr: 'فواتير',
    nameEn: 'Bills',
    icon: 'Receipt',
    color: '#0D9488',
    type: 'expense',
    order: 1,
  },
];

function makeWallet(overrides?: Partial<Wallet>): Wallet {
  return {
    id: 'w-main',
    name: 'Cash',
    currency: 'EGP',
    initialBalance: 5000,
    balance: 5000,
    balanceMinor: 500000,
    color: '#0D9488',
    icon: 'Wallet',
    isArchived: false,
    order: 1,
    workspaceId: 'personal',
    ...overrides,
  };
}

function makeCircle(overrides?: Partial<MoneyCircle>): MoneyCircle {
  return {
    id: 'mc-1',
    name: 'جمعية العائلة',
    monthlyShare: 1000,
    currency: 'EGP',
    totalMonths: 5,
    myTurnMonth: 3,
    paidMonths: [],
    hasReceivedPayout: false,
    walletId: 'w-main',
    createdAt: 1000,
    ...overrides,
  };
}

test('toggleMoneyCircleMonthPaidState stores tx id per month, reverses tx and restores balance on un-pay, and re-pays single charge', () => {
  const wallet = makeWallet();
  const circle = makeCircle();

  // 1. Mark month 1 paid -> deducts 1000 and records paidMonthTxIds['1']
  const paidRes = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: [circle],
    transactions: [],
    wallets: [wallet],
    categories: TEST_CATEGORIES,
    nowMs: 1700000001000,
  });

  assert.equal(paidRes.found, true);
  assert.ok(paidRes.createdTx);
  assert.equal(paidRes.deletedTxId, null);
  assert.deepEqual(paidRes.moneyCircles[0].paidMonths, ['1']);
  const firstTxId = paidRes.moneyCircles[0].paidMonthTxIds?.['1'];
  assert.ok(firstTxId);
  assert.equal(firstTxId, paidRes.createdTx?.id);
  assert.equal(paidRes.transactions.length, 1);
  assert.equal(paidRes.wallets[0].balance, 4000);
  assert.equal(paidRes.wallets[0].balanceMinor, 400000);

  // 2. Un-pay month 1 -> removes paidMonths entry, clears paidMonthTxIds['1'], deletes tx, and restores wallet balance to 5000
  const unpayRes = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: paidRes.moneyCircles,
    transactions: paidRes.transactions,
    wallets: paidRes.wallets,
    categories: TEST_CATEGORIES,
    nowMs: 1700000002000,
  });

  assert.equal(unpayRes.found, true);
  assert.equal(unpayRes.createdTx, null);
  assert.equal(unpayRes.deletedTxId, firstTxId);
  assert.deepEqual(unpayRes.moneyCircles[0].paidMonths, []);
  assert.equal(unpayRes.moneyCircles[0].paidMonthTxIds, undefined);
  assert.equal(unpayRes.transactions.length, 0);
  assert.equal(unpayRes.wallets[0].balance, 5000);
  assert.equal(unpayRes.wallets[0].balanceMinor, 500000);

  // 3. Re-pay month 1 -> single charge (4000), never double-charged (3000)
  const repayRes = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: unpayRes.moneyCircles,
    transactions: unpayRes.transactions,
    wallets: unpayRes.wallets,
    categories: TEST_CATEGORIES,
    nowMs: 1700000003000,
  });

  assert.equal(repayRes.found, true);
  assert.ok(repayRes.createdTx);
  assert.deepEqual(repayRes.moneyCircles[0].paidMonths, ['1']);
  assert.equal(repayRes.transactions.length, 1);
  assert.equal(repayRes.wallets[0].balance, 4000);
  assert.equal(repayRes.wallets[0].balanceMinor, 400000);
});

test('toggleMoneyCircleMonthPaidState reverses cross-currency installments and avoids double-credit if tx was already manually deleted', () => {
  const wallet = makeWallet({ currency: 'EGP', balance: 10000, balanceMinor: 1000000 });
  const circle = makeCircle({ currency: 'USD', monthlyShare: 100 });
  const customRates = { EGP: 50, USD: 1 };

  // Pay month 2: 100 USD -> 5000 EGP deducted
  const paidRes = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 2,
    logWalletTx: true,
    moneyCircles: [circle],
    transactions: [],
    wallets: [wallet],
    categories: TEST_CATEGORIES,
    customExchangeRates: customRates,
    language: 'en',
    nowMs: 1700000010000,
  });

  assert.equal(paidRes.wallets[0].balance, 5000);
  assert.equal(paidRes.transactions[0].amount, 100);
  assert.equal(paidRes.transactions[0].currency, 'USD');

  // Simulate user manually deleting the generated tx earlier, then un-marking month 2:
  // balance was already restored to 10000 manually -> must NOT double-credit to 15000
  const unpayAfterManualDelete = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 2,
    logWalletTx: true,
    moneyCircles: paidRes.moneyCircles,
    transactions: [],
    wallets: [makeWallet({ currency: 'EGP', balance: 10000, balanceMinor: 1000000 })],
    categories: TEST_CATEGORIES,
    customExchangeRates: customRates,
    language: 'en',
    nowMs: 1700000011000,
  });

  assert.deepEqual(unpayAfterManualDelete.moneyCircles[0].paidMonths, []);
  assert.equal(unpayAfterManualDelete.deletedTxId, null);
  assert.equal(unpayAfterManualDelete.wallets[0].balance, 10000);

  // Normal un-pay restores exact 5000 EGP back to 10000 EGP
  const normalUnpay = toggleMoneyCircleMonthPaidState({
    circleId: circle.id,
    monthNumber: 2,
    logWalletTx: true,
    moneyCircles: paidRes.moneyCircles,
    transactions: paidRes.transactions,
    wallets: paidRes.wallets,
    categories: TEST_CATEGORIES,
    customExchangeRates: customRates,
    language: 'en',
    nowMs: 1700000012000,
  });

  assert.equal(normalUnpay.deletedTxId, paidRes.createdTx?.id);
  assert.equal(normalUnpay.wallets[0].balance, 10000);
  assert.equal(normalUnpay.transactions.length, 0);
});

test('toggleMoneyCircleMonthPaidState handles legacy paid months without paidMonthTxIds gracefully (no phantom reversal, unambiguous match only)', () => {
  // Case A: Legacy paid month with no paidMonthTxIds and no matching tx (e.g., paid without wallet sync)
  const walletA = makeWallet({ balance: 5000, balanceMinor: 500000 });
  const legacyNoTxCircle = makeCircle({ paidMonths: ['1'] }); // no paidMonthTxIds
  const noTxUnpay = toggleMoneyCircleMonthPaidState({
    circleId: legacyNoTxCircle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: [legacyNoTxCircle],
    transactions: [],
    wallets: [walletA],
    categories: TEST_CATEGORIES,
    nowMs: 1700000020000,
  });

  assert.equal(noTxUnpay.found, true);
  assert.deepEqual(noTxUnpay.moneyCircles[0].paidMonths, []);
  assert.equal(noTxUnpay.deletedTxId, null);
  assert.equal(noTxUnpay.wallets[0].balance, 5000);
  assert.equal(noTxUnpay.transactions.length, 0);

  // Case B: Legacy paid month with no paidMonthTxIds and ONE unambiguous legacy tx -> reverses tx, restores balance, re-pay charges once
  const legacyTxId = 'tx-mc-legacy-1';
  const legacyTx = {
    id: legacyTxId,
    type: 'expense' as const,
    amount: 1000,
    currency: 'EGP',
    date: '2026-11-01',
    time: '12:00',
    categoryId: 'cat-bills',
    walletId: 'w-main',
    workspaceId: 'personal',
    deletedAt: null,
    notes: 'قسط جمعية "جمعية العائلة" (الشهر 1)',
    priority: 'essential' as const,
    doesNotAffectBalance: false,
    createdAt: 1690000000000,
    updatedAt: 1690000000000,
  };
  const walletB = makeWallet({ balance: 4000, balanceMinor: 400000 });
  const legacySingleMatchUnpay = toggleMoneyCircleMonthPaidState({
    circleId: legacyNoTxCircle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: [legacyNoTxCircle],
    transactions: [legacyTx],
    wallets: [walletB],
    categories: TEST_CATEGORIES,
    nowMs: 1700000021000,
  });

  assert.equal(legacySingleMatchUnpay.deletedTxId, legacyTxId);
  assert.deepEqual(legacySingleMatchUnpay.moneyCircles[0].paidMonths, []);
  assert.equal(legacySingleMatchUnpay.transactions.length, 0);
  assert.equal(legacySingleMatchUnpay.wallets[0].balance, 5000);

  const repayAfterLegacy = toggleMoneyCircleMonthPaidState({
    circleId: legacyNoTxCircle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: legacySingleMatchUnpay.moneyCircles,
    transactions: legacySingleMatchUnpay.transactions,
    wallets: legacySingleMatchUnpay.wallets,
    categories: TEST_CATEGORIES,
    nowMs: 1700000022000,
  });

  assert.ok(repayAfterLegacy.createdTx);
  assert.equal(repayAfterLegacy.wallets[0].balance, 4000);
  assert.ok(repayAfterLegacy.moneyCircles[0].paidMonthTxIds?.['1']);

  // Case C: Legacy paid month with ambiguous duplicate matches -> does not guess or delete either tx
  const legacyDupTx = { ...legacyTx, id: 'tx-mc-legacy-2' };
  const ambiguousUnpay = toggleMoneyCircleMonthPaidState({
    circleId: legacyNoTxCircle.id,
    monthNumber: 1,
    logWalletTx: true,
    moneyCircles: [legacyNoTxCircle],
    transactions: [legacyTx, legacyDupTx],
    wallets: [makeWallet({ balance: 3000, balanceMinor: 300000 })],
    categories: TEST_CATEGORIES,
    nowMs: 1700000023000,
  });

  assert.deepEqual(ambiguousUnpay.moneyCircles[0].paidMonths, []);
  assert.equal(ambiguousUnpay.deletedTxId, null);
  assert.equal(ambiguousUnpay.transactions.length, 2);
  assert.equal(ambiguousUnpay.wallets[0].balance, 3000);
});

test('AppContext toggleMoneyCircleMonthPaid delegates to toggleMoneyCircleMonthPaidState and syncs deletes', () => {
  const appCtx = readFileSync('src/context/AppContext.tsx', 'utf8');
  assert.ok(appCtx.includes('toggleMoneyCircleMonthPaidState'));
  assert.ok(appCtx.includes("syncWorkspaceTxDeleteImmediately('personal', [res.deletedTxId])"));
});
