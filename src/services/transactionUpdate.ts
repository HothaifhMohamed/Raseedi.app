import { Transaction, TransactionStatImpact, Wallet } from '../types';
import {
  doesTransactionAffectAccounting,
  formatLocalDate,
  getEffectiveTransactionAmount,
  getTransactionWalletDeltas,
} from './calculations';
import { convertCurrency, fromMinor, roundCurrency, toMinor } from './currency';

export interface TransactionUpdateComputation {
  mergedTx: Transaction;
  oldAmount: number;
  newAmount: number;
  /**
   * Signed difference in transaction currency: newAmount - oldAmount
   */
  amountDiff: number;
  /**
   * Net balance delta per walletId (already converted into each wallet's currency)
   */
  walletDeltasInWalletCurrency: Map<string, number>;
  updatedWallets: Wallet[];
}

interface AccountingImpactSnapshot {
  affectsStats: boolean;
  type: 'expense' | 'income';
  amount: number;
  currency: string;
  exchangeRate?: number;
  taxAmount: number;
}

function getAccountingImpactSnapshot(tx: Transaction): AccountingImpactSnapshot {
  const affects =
    doesTransactionAffectAccounting(tx) && (tx.type === 'expense' || tx.type === 'income');
  const currency = tx.currency || 'EGP';
  const amount = affects ? getEffectiveTransactionAmount(tx) : 0;
  const rawTax =
    tx.vat && typeof tx.vat.amountMinor === 'number'
      ? fromMinor(tx.vat.amountMinor, currency)
      : tx.taxAmount || 0;
  const taxAmount = affects ? roundCurrency(rawTax, currency) : 0;

  return {
    affectsStats: affects,
    type: tx.type === 'income' ? 'income' : 'expense',
    amount,
    currency,
    exchangeRate: tx.exchangeRate,
    taxAmount,
  };
}

function addOrMergeStatDelta(
  deltas: TransactionStatImpact[],
  incoming: TransactionStatImpact
): void {
  if (incoming.amount === 0 && (incoming.taxAmount || 0) === 0) return;

  const idx = deltas.findIndex(
    (d) =>
      d.date === incoming.date &&
      d.type === incoming.type &&
      d.currency === incoming.currency &&
      d.exchangeRate === incoming.exchangeRate
  );

  if (idx === -1) {
    deltas.push(incoming);
    return;
  }

  const existing = deltas[idx];
  const mergedAmount = fromMinor(
    toMinor(existing.amount, incoming.currency) + toMinor(incoming.amount, incoming.currency),
    incoming.currency
  );
  const mergedTax = fromMinor(
    toMinor(existing.taxAmount || 0, incoming.currency) +
      toMinor(incoming.taxAmount || 0, incoming.currency),
    incoming.currency
  );

  if (mergedAmount === 0 && mergedTax === 0) {
    deltas.splice(idx, 1);
  } else {
    deltas[idx] = {
      ...existing,
      amount: mergedAmount,
      ...(mergedTax !== 0 ? { taxAmount: mergedTax } : { taxAmount: undefined }),
    };
  }
}

/**
 * Merges partial updates onto an existing transaction while keeping `amountMinor`,
 * transfer fields, currency-bound `exchangeRate`, and delta-based statistics consistent.
 *
 * - Non-financial edits (notes, category, priority, contact, group, attachments, etc.)
 *   never add or subtract anything on the edit date in statistics.
 * - Financial edits preserve original value on original `date` (`statBaseline`)
 *   and record only the signed net delta (`newImpact - oldImpact`) on the edit date
 *   inside `statDeltas`.
 */
export function buildUpdatedTransaction(
  oldTx: Transaction,
  updates: Partial<Transaction>,
  wallets: Wallet[],
  customRates?: Record<string, number>,
  nowMs: number = Date.now()
): Transaction {
  const nextType = updates.type ?? oldTx.type;
  const nextCurrency = updates.currency ?? oldTx.currency;
  const nextAmount = roundCurrency(
    updates.amount !== undefined
      ? updates.amount
      : getEffectiveTransactionAmount(oldTx),
    nextCurrency
  );

  const currencyChanged = Boolean(updates.currency && updates.currency !== oldTx.currency);

  const hasExplicitNewMinor =
    updates.amountMinor !== undefined &&
    !(updates.amount !== undefined && updates.amountMinor === oldTx.amountMinor);

  const shouldSyncMinor =
    hasExplicitNewMinor ||
    oldTx.amountMinor !== undefined ||
    updates.amountMinor !== undefined;

  const nextAmountMinor = hasExplicitNewMinor
    ? updates.amountMinor
    : shouldSyncMinor
    ? toMinor(nextAmount, nextCurrency)
    : undefined;

  const nextWalletId = updates.walletId ?? oldTx.walletId;
  const nextToWalletId =
    nextType === 'transfer' ? updates.toWalletId ?? oldTx.toWalletId : undefined;

  const destWallet = nextToWalletId ? wallets.find((w) => w.id === nextToWalletId) : undefined;
  const destCurrency = destWallet?.currency || nextCurrency;

  let nextConvertedAmount =
    nextType === 'transfer'
      ? updates.convertedAmount !== undefined
        ? roundCurrency(updates.convertedAmount, destCurrency)
        : oldTx.convertedAmount !== undefined
        ? roundCurrency(oldTx.convertedAmount, destCurrency)
        : undefined
      : undefined;

  if (
    nextType === 'transfer' &&
    nextToWalletId &&
    updates.convertedAmount === undefined &&
    (updates.amount !== undefined ||
      currencyChanged ||
      updates.toWalletId !== undefined ||
      updates.type !== undefined)
  ) {
    nextConvertedAmount = destWallet
      ? convertCurrency(nextAmount, nextCurrency, destWallet.currency, customRates)
      : nextAmount;
  }

  const nextDate = updates.date ?? oldTx.date;

  const draftMerged: Transaction = {
    ...oldTx,
    ...updates,
    type: nextType,
    amount: nextAmount,
    currency: nextCurrency,
    walletId: nextWalletId,
    toWalletId: nextToWalletId,
    convertedAmount: nextConvertedAmount,
    transferFee:
      nextType === 'transfer'
        ? updates.transferFee !== undefined
          ? roundCurrency(updates.transferFee, nextCurrency)
          : oldTx.transferFee !== undefined
          ? roundCurrency(oldTx.transferFee, nextCurrency)
          : undefined
        : undefined,
    exchangeRate:
      currencyChanged && updates.exchangeRate === undefined
        ? undefined
        : updates.exchangeRate ?? oldTx.exchangeRate,
    date: nextDate,
    ...(nextAmountMinor !== undefined ? { amountMinor: nextAmountMinor } : {}),
    updatedAt: nowMs,
  };

  const oldImpact = getAccountingImpactSnapshot(oldTx);
  const newImpact = getAccountingImpactSnapshot(draftMerged);

  const financialChanged =
    oldImpact.affectsStats !== newImpact.affectsStats ||
    (newImpact.affectsStats &&
      (oldImpact.type !== newImpact.type ||
        oldImpact.currency !== newImpact.currency ||
        oldImpact.amount !== newImpact.amount ||
        oldImpact.exchangeRate !== newImpact.exchangeRate ||
        oldImpact.taxAmount !== newImpact.taxAmount));

  const editDateRaw = updates.editedAt ?? formatLocalDate(new Date(nowMs));
  const editDateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(String(editDateRaw).trim());
  const editDate = editDateMatch ? editDateMatch[1] : formatLocalDate(new Date(nowMs));

  let nextStatBaseline = oldTx.statBaseline
    ? {
        ...oldTx.statBaseline,
        ...(updates.date !== undefined && updates.date !== oldTx.date ? { date: nextDate } : {}),
      }
    : undefined;
  let nextStatDeltas = oldTx.statDeltas ? oldTx.statDeltas.map((d) => ({ ...d })) : undefined;
  let nextEditedAt = updates.editedAt ?? oldTx.editedAt;

  if (financialChanged) {
    nextEditedAt = editDate;
    const hadPriorDeltas = Boolean(nextStatDeltas && nextStatDeltas.length > 0);

    if (!hadPriorDeltas && editDate === nextDate) {
      // Edit occurred on the transaction's own date with no cross-date delta history:
      // consolidated directly on `tx.date`.
      nextStatBaseline = undefined;
      nextStatDeltas = undefined;
    } else {
      const baseline: TransactionStatImpact = nextStatBaseline ?? {
        date: oldTx.date,
        type: oldImpact.affectsStats ? oldImpact.type : newImpact.type,
        amount: oldImpact.affectsStats ? oldImpact.amount : 0,
        currency: oldImpact.currency,
        ...(oldImpact.exchangeRate !== undefined ? { exchangeRate: oldImpact.exchangeRate } : {}),
        ...(oldImpact.taxAmount !== 0 ? { taxAmount: oldImpact.taxAmount } : {}),
      };

      const workingDeltas: TransactionStatImpact[] = nextStatDeltas ? [...nextStatDeltas] : [];

      const sameImpactBucket =
        oldImpact.affectsStats &&
        newImpact.affectsStats &&
        oldImpact.type === newImpact.type &&
        oldImpact.currency === newImpact.currency &&
        oldImpact.exchangeRate === newImpact.exchangeRate;

      if (sameImpactBucket) {
        const deltaAmount = fromMinor(
          toMinor(newImpact.amount, newImpact.currency) -
            toMinor(oldImpact.amount, oldImpact.currency),
          newImpact.currency
        );
        const deltaTax = fromMinor(
          toMinor(newImpact.taxAmount, newImpact.currency) -
            toMinor(oldImpact.taxAmount, oldImpact.currency),
          newImpact.currency
        );
        addOrMergeStatDelta(workingDeltas, {
          date: editDate,
          type: newImpact.type,
          amount: deltaAmount,
          currency: newImpact.currency,
          ...(newImpact.exchangeRate !== undefined ? { exchangeRate: newImpact.exchangeRate } : {}),
          ...(deltaTax !== 0 ? { taxAmount: deltaTax } : {}),
        });
      } else {
        if (oldImpact.affectsStats && (oldImpact.amount !== 0 || oldImpact.taxAmount !== 0)) {
          addOrMergeStatDelta(workingDeltas, {
            date: editDate,
            type: oldImpact.type,
            amount: fromMinor(-toMinor(oldImpact.amount, oldImpact.currency), oldImpact.currency),
            currency: oldImpact.currency,
            ...(oldImpact.exchangeRate !== undefined ? { exchangeRate: oldImpact.exchangeRate } : {}),
            ...(oldImpact.taxAmount !== 0
              ? {
                  taxAmount: fromMinor(
                    -toMinor(oldImpact.taxAmount, oldImpact.currency),
                    oldImpact.currency
                  ),
                }
              : {}),
          });
        }
        if (newImpact.affectsStats && (newImpact.amount !== 0 || newImpact.taxAmount !== 0)) {
          addOrMergeStatDelta(workingDeltas, {
            date: editDate,
            type: newImpact.type,
            amount: newImpact.amount,
            currency: newImpact.currency,
            ...(newImpact.exchangeRate !== undefined ? { exchangeRate: newImpact.exchangeRate } : {}),
            ...(newImpact.taxAmount !== 0 ? { taxAmount: newImpact.taxAmount } : {}),
          });
        }
      }

      if (workingDeltas.length === 0) {
        nextStatBaseline = undefined;
        nextStatDeltas = undefined;
      } else {
        nextStatBaseline = baseline;
        nextStatDeltas = workingDeltas;
      }
    }
  }

  return {
    ...draftMerged,
    editedAt: nextEditedAt,
    statBaseline: nextStatBaseline,
    statDeltas: nextStatDeltas,
  };
}

/**
 * Computes exact accounting wallet deltas for editing an existing transaction:
 * - Same wallet, same type (`expense` | `income`), same currency, both affecting accounting:
 *   uses explicit `diff = newAmount - oldAmount` (`-diff` for expense, `+diff` for income).
 * - Wallet change (`oldTx.walletId !== newTx.walletId`), type change, currency change,
 *   transfer edits, or accounting-flag change:
 *   reverses the full old impact from the old wallet(s) and applies the full new impact
 *   to the new wallet(s).
 */
export function computeTransactionUpdate(
  oldTx: Transaction,
  updates: Partial<Transaction>,
  wallets: Wallet[],
  customRates?: Record<string, number>,
  nowMs: number = Date.now()
): TransactionUpdateComputation {
  const mergedTx = buildUpdatedTransaction(oldTx, updates, wallets, customRates, nowMs);

  const oldAmount = getEffectiveTransactionAmount(oldTx);
  const newAmount = getEffectiveTransactionAmount(mergedTx);
  const amountDiff = newAmount - oldAmount;

  const walletDeltasInWalletCurrency = new Map<string, number>();
  const addWalletDelta = (walletId: string | undefined, deltaInWalletCurrency: number) => {
    if (!walletId || deltaInWalletCurrency === 0) return;
    walletDeltasInWalletCurrency.set(
      walletId,
      (walletDeltasInWalletCurrency.get(walletId) || 0) + deltaInWalletCurrency
    );
  };

  const oldAffects = doesTransactionAffectAccounting(oldTx);
  const newAffects = doesTransactionAffectAccounting(mergedTx);

  const isSimpleSameWalletAmountEdit =
    oldAffects &&
    newAffects &&
    oldTx.walletId === mergedTx.walletId &&
    oldTx.type === mergedTx.type &&
    oldTx.currency === mergedTx.currency &&
    (oldTx.type === 'expense' || oldTx.type === 'income');

  if (isSimpleSameWalletAmountEdit) {
    // Expense: +diff means more spent -> deduct diff (-diff); -diff means less spent -> refund |diff| (-diff)
    // Income: +diff means more earned -> add diff (+diff); -diff means less earned -> deduct |diff| (+diff)
    const txDelta = mergedTx.type === 'expense' ? -amountDiff : amountDiff;
    if (txDelta !== 0) {
      const targetWallet = wallets.find((w) => w.id === mergedTx.walletId);
      if (targetWallet) {
        const deltaInWallet = convertCurrency(
          txDelta,
          mergedTx.currency,
          targetWallet.currency,
          customRates
        );
        addWalletDelta(targetWallet.id, deltaInWallet);
      }
    }
  } else {
    // General path: reverse old transaction impact on old wallet(s), apply new impact on new wallet(s)
    const { sourceDelta: oldSrcDelta, destDelta: oldDestDelta } =
      getTransactionWalletDeltas(oldTx);
    if (oldSrcDelta !== 0) {
      const oldWallet = wallets.find((w) => w.id === oldTx.walletId);
      if (oldWallet) {
        const reverseInOldWallet = convertCurrency(
          -oldSrcDelta,
          oldTx.currency,
          oldWallet.currency,
          customRates
        );
        addWalletDelta(oldWallet.id, reverseInOldWallet);
      }
    }
    if (oldTx.toWalletId && oldDestDelta !== 0) {
      addWalletDelta(oldTx.toWalletId, -oldDestDelta);
    }

    const { sourceDelta: newSrcDelta, destDelta: newDestDelta } =
      getTransactionWalletDeltas(mergedTx);
    if (newSrcDelta !== 0) {
      const newWallet = wallets.find((w) => w.id === mergedTx.walletId);
      if (newWallet) {
        const applyInNewWallet = convertCurrency(
          newSrcDelta,
          mergedTx.currency,
          newWallet.currency,
          customRates
        );
        addWalletDelta(newWallet.id, applyInNewWallet);
      }
    }
    if (mergedTx.toWalletId && newDestDelta !== 0) {
      addWalletDelta(mergedTx.toWalletId, newDestDelta);
    }
  }

  const updatedWallets = wallets.map((w) => {
    const delta = walletDeltasInWalletCurrency.get(w.id);
    if (!delta) return w;
    const nextBalance = roundCurrency(w.balance + delta, w.currency);
    return {
      ...w,
      balance: nextBalance,
      ...(typeof w.balanceMinor === 'number'
        ? { balanceMinor: toMinor(nextBalance, w.currency) }
        : {}),
    };
  });

  return {
    mergedTx,
    oldAmount,
    newAmount,
    amountDiff,
    walletDeltasInWalletCurrency,
    updatedWallets,
  };
}
