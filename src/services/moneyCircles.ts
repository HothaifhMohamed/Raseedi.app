import { Category, MoneyCircle, Transaction, Wallet } from '../types';
import { doesTransactionAffectAccounting, formatLocalDate } from './calculations';
import { convertCurrency, roundCurrency, toMinor } from './currency';

export interface ToggleMoneyCircleMonthPaidParams {
  circleId: string;
  monthNumber: number;
  logWalletTx?: boolean;
  moneyCircles: MoneyCircle[];
  transactions: Transaction[];
  wallets: Wallet[];
  categories: Category[];
  customExchangeRates?: Record<string, number>;
  language?: 'ar' | 'en';
  nowMs?: number;
}

export interface ToggleMoneyCircleMonthPaidResult {
  found: boolean;
  moneyCircles: MoneyCircle[];
  transactions: Transaction[];
  wallets: Wallet[];
  createdTx: Transaction | null;
  deletedTxId: string | null;
}

function formatMoneyCircleInstallmentNotes(
  circleName: string,
  monthNumber: number,
  language: 'ar' | 'en'
): string {
  return language === 'en'
    ? `Money Circle installment #${monthNumber} — ${circleName}`
    : `قسط جمعية "${circleName}" (الشهر ${monthNumber})`;
}

function adjustWalletBalance(wallet: Wallet, signedDelta: number): Wallet {
  if (signedDelta === 0) return wallet;
  const nextBalance = roundCurrency(wallet.balance + signedDelta, wallet.currency);
  return {
    ...wallet,
    balance: nextBalance,
    ...(typeof wallet.balanceMinor === 'number'
      ? { balanceMinor: toMinor(nextBalance, wallet.currency) }
      : {}),
  };
}

export function toggleMoneyCircleMonthPaidState(
  params: ToggleMoneyCircleMonthPaidParams
): ToggleMoneyCircleMonthPaidResult {
  const {
    circleId,
    monthNumber,
    logWalletTx = true,
    moneyCircles,
    transactions,
    wallets,
    categories,
    customExchangeRates,
    language = 'ar',
    nowMs = Date.now(),
  } = params;

  const target = moneyCircles.find((c) => c.id === circleId);
  if (!target) {
    return {
      found: false,
      moneyCircles,
      transactions,
      wallets,
      createdTx: null,
      deletedTxId: null,
    };
  }

  const key = String(monthNumber);
  const alreadyPaid = target.paidMonths.includes(key);

  if (!alreadyPaid) {
    const nextPaidMonths = [...target.paidMonths, key];
    const linkedW = logWalletTx && target.walletId
      ? wallets.find((w) => w.id === target.walletId)
      : undefined;

    if (linkedW) {
      const existingStoredId = target.paidMonthTxIds?.[key];
      const existingActiveTx = existingStoredId
        ? transactions.find((t) => t.id === existingStoredId && !t.deletedAt)
        : undefined;

      if (existingActiveTx) {
        const nextCircles = moneyCircles.map((c) =>
          c.id === circleId ? { ...c, paidMonths: nextPaidMonths } : c
        );
        return {
          found: true,
          moneyCircles: nextCircles,
          transactions,
          wallets,
          createdTx: null,
          deletedTxId: null,
        };
      }

      const nowDate = new Date(nowMs);
      const pad = (n: number) => String(n).padStart(2, '0');
      const txAmountInWallet = convertCurrency(
        target.monthlyShare,
        target.currency,
        linkedW.currency,
        customExchangeRates
      );
      const txId = `tx-mc-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
      const newTx: Transaction = {
        id: txId,
        type: 'expense',
        amount: target.monthlyShare,
        currency: target.currency,
        date: formatLocalDate(nowDate),
        time: `${pad(nowDate.getHours())}:${pad(nowDate.getMinutes())}`,
        categoryId:
          categories.find((c) => c.type === 'expense' || c.type === 'both')?.id || 'cat-other',
        walletId: linkedW.id,
        workspaceId: 'personal',
        deletedAt: null,
        notes: formatMoneyCircleInstallmentNotes(target.name, monthNumber, language),
        priority: 'essential',
        doesNotAffectBalance: false,
        createdAt: nowMs,
        updatedAt: nowMs,
      };

      const nextPaidMonthTxIds = {
        ...(target.paidMonthTxIds || {}),
        [key]: txId,
      };
      const nextCircles = moneyCircles.map((c) =>
        c.id === circleId
          ? { ...c, paidMonths: nextPaidMonths, paidMonthTxIds: nextPaidMonthTxIds }
          : c
      );
      const nextTransactions = [newTx, ...transactions];
      const nextWallets = wallets.map((w) =>
        w.id === linkedW.id ? adjustWalletBalance(w, -txAmountInWallet) : w
      );

      return {
        found: true,
        moneyCircles: nextCircles,
        transactions: nextTransactions,
        wallets: nextWallets,
        createdTx: newTx,
        deletedTxId: null,
      };
    }

    const nextCircles = moneyCircles.map((c) =>
      c.id === circleId ? { ...c, paidMonths: nextPaidMonths } : c
    );
    return {
      found: true,
      moneyCircles: nextCircles,
      transactions,
      wallets,
      createdTx: null,
      deletedTxId: null,
    };
  }

  // Un-marking paid month -> clear paidMonths entry, clean paidMonthTxIds, and reverse wallet transaction
  const nextPaidMonths = target.paidMonths.filter((m) => m !== key);
  const storedTxId = target.paidMonthTxIds?.[key];
  let nextPaidMonthTxIds: Record<string, string> | undefined = target.paidMonthTxIds
    ? { ...target.paidMonthTxIds }
    : undefined;
  if (nextPaidMonthTxIds && Object.prototype.hasOwnProperty.call(nextPaidMonthTxIds, key)) {
    delete nextPaidMonthTxIds[key];
    if (Object.keys(nextPaidMonthTxIds).length === 0) {
      nextPaidMonthTxIds = undefined;
    }
  }

  let txToReverse: Transaction | undefined;
  if (storedTxId) {
    txToReverse = transactions.find((t) => t.id === storedTxId && !t.deletedAt);
  } else if (target.walletId) {
    // Legacy compatibility for circles paid prior to paidMonthTxIds tracking:
    // reliably match and reverse only when there is a single unambiguous candidate.
    const arNote = formatMoneyCircleInstallmentNotes(target.name, monthNumber, 'ar');
    const enNote = formatMoneyCircleInstallmentNotes(target.name, monthNumber, 'en');
    const legacyMatches = transactions.filter(
      (t) =>
        !t.deletedAt &&
        t.id.startsWith('tx-mc-') &&
        t.type === 'expense' &&
        t.walletId === target.walletId &&
        t.amount === target.monthlyShare &&
        t.currency === target.currency &&
        (t.notes === arNote || t.notes === enNote)
    );
    if (legacyMatches.length === 1) {
      txToReverse = legacyMatches[0];
    }
  }

  const nextCircles = moneyCircles.map((c) => {
    if (c.id !== circleId) return c;
    const updated: MoneyCircle = { ...c, paidMonths: nextPaidMonths };
    if (nextPaidMonthTxIds) {
      updated.paidMonthTxIds = nextPaidMonthTxIds;
    } else {
      delete updated.paidMonthTxIds;
    }
    return updated;
  });

  if (!txToReverse) {
    return {
      found: true,
      moneyCircles: nextCircles,
      transactions,
      wallets,
      createdTx: null,
      deletedTxId: null,
    };
  }

  const nextTransactions = transactions.filter((t) => t.id !== txToReverse!.id);
  let nextWallets = wallets;
  if (doesTransactionAffectAccounting(txToReverse) && txToReverse.walletId) {
    const srcWallet = wallets.find((w) => w.id === txToReverse!.walletId);
    if (srcWallet) {
      const reversalInWallet = convertCurrency(
        txToReverse.amount,
        txToReverse.currency,
        srcWallet.currency,
        customExchangeRates
      );
      nextWallets = wallets.map((w) =>
        w.id === srcWallet.id ? adjustWalletBalance(w, reversalInWallet) : w
      );
    }
  }

  return {
    found: true,
    moneyCircles: nextCircles,
    transactions: nextTransactions,
    wallets: nextWallets,
    createdTx: null,
    deletedTxId: txToReverse.id,
  };
}
