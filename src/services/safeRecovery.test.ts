import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirestoreErrorForDisplay,
  mergeCloudAndLocalState,
  reconcileWalletsState,
  shouldRestoreCloudOnStartup,
} from './safeRecovery';
import { applyWalletUpdates } from './calculations';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './db';
import { Transaction } from '../types';

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-1',
  type: 'expense',
  amount: 100,
  currency: 'EGP',
  date: '2026-11-17',
  time: '12:00',
  categoryId: 'cat-restaurants',
  walletId: 'w-1',
  priority: 'normal',
  doesNotAffectBalance: false,
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

test('shouldRestoreCloudOnStartup triggers when localStorage transactions are empty or cloud is newer', () => {
  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 0,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 5000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    true
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 3,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 9000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    true
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 3,
      hasCloudBackup: true,
      cloudUpdatedAtMs: 5000,
      localLastKnownCloudUpdatedAtMs: 5000,
    }),
    false
  );

  assert.equal(
    shouldRestoreCloudOnStartup({
      localTransactionsCount: 0,
      hasCloudBackup: false,
      cloudUpdatedAtMs: 0,
    }),
    false
  );
});

test('mergeCloudAndLocalState recovers all cloud transactions, merges local ones without loss, and sorts descending', () => {
  const merged = mergeCloudAndLocalState({
    localData: {
      transactions: [
        makeTx({ id: 'tx-local-only', date: '2026-11-18', time: '09:00', amount: 75 }),
      ],
      wallets: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: DEFAULT_SETTINGS,
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [
        makeTx({ id: 'tx-cloud-1', date: '2026-11-10', time: '10:00', amount: 300 }),
        makeTx({ id: 'tx-cloud-2', date: '2026-11-15', time: '14:00', amount: 500 }),
      ],
      wallets: [
        {
          id: 'w-1',
          name: 'Main Wallet',
          currency: 'EGP',
          initialBalance: 1000,
          balance: 1000,
          color: '#0E5A43',
          icon: 'Wallet',
          isArchived: false,
          order: 1,
        },
      ],
    },
  });

  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ['tx-local-only', 'tx-cloud-2', 'tx-cloud-1']
  );
  assert.equal(merged.wallets.length, 1);
  assert.equal(merged.wallets[0].id, 'w-1');
});

test('formatFirestoreErrorForDisplay produces clear diagnostic messages for index, permission, and offline errors', () => {
  const idxMsg = formatFirestoreErrorForDisplay(
    { code: 'failed-precondition', message: 'The query requires an index.' },
    true
  );
  assert.match(idxMsg, /failed-precondition/);
  assert.match(idxMsg, /requires an index/);

  const permAr = formatFirestoreErrorForDisplay(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    true
  );
  assert.match(permAr, /صلاحية/);
  assert.doesNotMatch(permAr, /Missing or insufficient permissions/);

  const permEn = formatFirestoreErrorForDisplay(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    false
  );
  assert.match(permEn, /Permission denied/i);

  const offlineMsg = formatFirestoreErrorForDisplay(
    { code: 'unavailable', message: 'client is offline' },
    false
  );
  assert.match(offlineMsg, /unavailable/);
});

test('mergeCloudAndLocalState never lets stale cloud light theme overwrite newer local dark mode', () => {
  const merged = mergeCloudAndLocalState({
    preferCloud: true,
    localData: {
      transactions: [],
      wallets: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: {
        ...DEFAULT_SETTINGS,
        theme: 'dark',
        themeUpdatedAt: 1_760_000_050_000,
      },
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [],
      settings: {
        ...DEFAULT_SETTINGS,
        theme: 'light',
        themeUpdatedAt: 1_760_000_010_000,
        mainCurrency: 'USD',
      },
    },
  });

  assert.equal(merged.settings.mainCurrency, 'USD');
  assert.equal(merged.settings.theme, 'dark');
  assert.equal(merged.settings.themeUpdatedAt, 1_760_000_050_000);
});

test('formatFirestoreErrorForDisplay formats BACKUP_TOO_LARGE and BACKUP_META_TOO_LARGE clearly in Arabic and English', () => {
  const tooLargeAr = formatFirestoreErrorForDisplay(new Error('BACKUP_TOO_LARGE'), true);
  assert.match(tooLargeAr, /حجم النسخة الاحتياطية|تصدير/);

  const tooLargeEn = formatFirestoreErrorForDisplay(new Error('BACKUP_TOO_LARGE'), false);
  assert.match(tooLargeEn, /backup size exceeds|export/i);

  const metaTooLargeAr = formatFirestoreErrorForDisplay(new Error('BACKUP_META_TOO_LARGE'), true);
  assert.match(metaTooLargeAr, /حجم بيانات النسخة الاحتياطية|الحد الأقصى المسموح/);

  const metaTooLargeEn = formatFirestoreErrorForDisplay(new Error('BACKUP_META_TOO_LARGE'), false);
  assert.match(metaTooLargeEn, /metadata exceeds|limit/i);

  const recalcAr = formatFirestoreErrorForDisplay(new Error('BALANCE_RECALC_FAILED: timeout'), true);
  assert.match(recalcAr, /BALANCE_RECALC_FAILED/);
  assert.match(recalcAr, /إعادة احتساب الأرصدة/);

  const recalcEn = formatFirestoreErrorForDisplay(new Error('BALANCE_RECALC_FAILED: timeout'), false);
  assert.match(recalcEn, /BALANCE_RECALC_FAILED/);
  assert.match(recalcEn, /Recalculate Balances/i);

  const adminGuardAr = formatFirestoreErrorForDisplay(new Error('ONLY_OWNER_CAN_MANAGE_ADMIN'), true);
  assert.match(adminGuardAr, /مالك المؤسسة/);

  const ownerLeaveEn = formatFirestoreErrorForDisplay(new Error('OWNER_CANNOT_LEAVE_ORG'), false);
  assert.match(ownerLeaveEn, /owner cannot leave/i);
});

test('reconcileWalletsState and mergeCloudAndLocalState preserve newly added real-estate / excludeFromTotal wallets and newer edits over stale cloud snapshots', () => {
  const cloudWalletOld = {
    id: 'w-1',
    name: 'Main Cash',
    currency: 'EGP',
    initialBalance: 1000,
    balance: 1000,
    color: '#0E5E58',
    icon: 'Wallet',
    isArchived: false,
    order: 0,
    updatedAt: 1000,
  };

  const cloudWalletDeletedLocally = {
    id: 'w-deleted',
    name: 'Old Card',
    currency: 'EGP',
    initialBalance: 0,
    balance: 0,
    color: '#1E3A4C',
    icon: 'CreditCard',
    isArchived: false,
    order: 1,
    updatedAt: 1000,
  };

  const editedLocalWallet = applyWalletUpdates(cloudWalletOld, {
    name: 'Main Cash Updated',
    initialBalance: 2500,
    updatedAt: 5000,
  });

  const newRealEstateExcludedWallet = {
    id: 'w-asset-re',
    name: 'شقة التجمع',
    currency: 'EGP',
    initialBalance: 3500000,
    balance: 3500000,
    color: '#7A5B2B',
    icon: 'Landmark',
    isArchived: false,
    order: 2,
    assetClass: 'asset' as const,
    assetSubtype: 'real_estate' as const,
    excludeFromTotal: true,
    updatedAt: 6000,
  };

  const reconciled = reconcileWalletsState({
    cloudWallets: [cloudWalletOld, cloudWalletDeletedLocally],
    localWallets: [editedLocalWallet, newRealEstateExcludedWallet],
    pendingMutatedIds: ['w-1', 'w-asset-re'],
    pendingDeletedIds: ['w-deleted'],
    cloudUpdatedAtMs: 4000,
    preferCloud: true,
  });

  assert.deepEqual(
    reconciled.map((w) => w.id),
    ['w-1', 'w-asset-re']
  );
  assert.equal(reconciled[0].name, 'Main Cash Updated');
  assert.equal(reconciled[0].balance, 2500);
  assert.equal(reconciled[1].assetSubtype, 'real_estate');
  assert.equal(reconciled[1].excludeFromTotal, true);

  const mergedState = mergeCloudAndLocalState({
    preferCloud: true,
    cloudUpdatedAtMs: 4000,
    pendingMutatedWalletIds: ['w-1', 'w-asset-re'],
    pendingDeletedWalletIds: ['w-deleted'],
    localData: {
      transactions: [],
      wallets: [editedLocalWallet, newRealEstateExcludedWallet],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      debts: [],
      goals: [],
      templates: [],
      moneyCircles: [],
      settings: DEFAULT_SETTINGS,
      hasCompletedOnboarding: true,
    },
    cloudData: {
      transactions: [],
      wallets: [cloudWalletOld, cloudWalletDeletedLocally],
    },
  });

  assert.equal(mergedState.wallets.length, 2);
  assert.ok(mergedState.wallets.some((w) => w.id === 'w-asset-re' && w.excludeFromTotal === true));
  assert.ok(!mergedState.wallets.some((w) => w.id === 'w-deleted'));
});




