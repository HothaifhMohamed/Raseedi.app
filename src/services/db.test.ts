import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Transaction, Wallet } from '../types';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  MAX_LS_CACHE_TRANSACTIONS,
  buildLightweightLegacyCache,
  isTruncatedLegacyCache,
  loadInitialDataWithStatus,
  persistData,
  requestPersistentStorageIfAvailable,
  resetDbMemoryCacheForTests,
  type AppDatabaseData,
} from './db';

function makeWallet(id = 'w1'): Wallet {
  return {
    id,
    name: 'Cash',
    currency: 'EGP',
    initialBalance: 1000,
    balance: 1000,
    color: '#3A605B',
    icon: 'Wallet',
    isArchived: false,
    order: 1,
  };
}

function makeTx(index: number, withAttachment = false): Transaction {
  const day = String((index % 28) + 1).padStart(2, '0');
  return {
    id: `tx-${index}`,
    workspaceId: 'personal',
    type: 'expense',
    amount: 50 + index,
    currency: 'EGP',
    walletId: 'w1',
    categoryId: 'cat-restaurants',
    date: `2026-01-${day}`,
    time: '12:00',
    priority: 'normal',
    doesNotAffectBalance: false,
    createdAt: 1700000000000 + index,
    updatedAt: 1700000000000 + index,
    ...(withAttachment ? { attachments: ['data:image/png;base64,AAAA'] } : {}),
  };
}

function makeDbData(txCount: number, withAttachment = false): AppDatabaseData {
  return {
    transactions: Array.from({ length: txCount }, (_, i) => makeTx(i + 1, withAttachment && i === 0)),
    wallets: [makeWallet()],
    categories: DEFAULT_CATEGORIES,
    budgets: [],
    debts: [],
    goals: [],
    templates: [],
    moneyCircles: [],
    settings: DEFAULT_SETTINGS,
    user: {
      id: 'user-1',
      name: 'Ahmed',
      email: 'ahmed@example.com',
      isLoggedIn: true,
    },
    hasCompletedOnboarding: true,
  };
}

interface FakeStorageEnvOptions {
  openMode?: 'ok' | 'open_error' | 'read_error' | 'write_error';
  initialIdbRecord?: { key: string; data: AppDatabaseData; updatedAt: number } | null;
  persistResult?: boolean | 'throw';
  persistedAlready?: boolean;
}

function withFakeBrowserStorage<T>(
  options: FakeStorageEnvOptions,
  fn: (ctx: {
    lsStore: Map<string, string>;
    idbStore: Map<string, { key: string; data: AppDatabaseData; updatedAt: number }>;
    setOpenMode: (mode: FakeStorageEnvOptions['openMode']) => void;
    getPersistCalls: () => number;
  }) => Promise<T>
): Promise<T> {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const prevIndexedDb = (globalThis as Record<string, unknown>).indexedDB;
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  const lsStore = new Map<string, string>();
  const idbStore = new Map<string, { key: string; data: AppDatabaseData; updatedAt: number }>();
  if (options.initialIdbRecord) {
    idbStore.set(options.initialIdbRecord.key, options.initialIdbRecord);
  }
  let openMode = options.openMode ?? 'ok';
  let persistCalls = 0;

  const fakeLocalStorage = {
    getItem: (k: string) => (lsStore.has(k) ? lsStore.get(k)! : null),
    setItem: (k: string, v: string) => {
      lsStore.set(k, v);
    },
    removeItem: (k: string) => {
      lsStore.delete(k);
    },
    clear: () => lsStore.clear(),
    key: (i: number) => Array.from(lsStore.keys())[i] ?? null,
    get length() {
      return lsStore.size;
    },
  };

  const fakeIndexedDb = {
    open: () => {
      const req: Record<string, unknown> = {
        result: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (openMode === 'open_error') {
          (req.onerror as ((ev: unknown) => void) | null)?.({});
          return;
        }
        const fakeDb = {
          objectStoreNames: { contains: () => true },
          transaction: (_storeName: string, mode: string) => {
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => ({
                get: (key: string) => {
                  const getReq: Record<string, unknown> = {
                    result: undefined,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => {
                    if (openMode === 'read_error') {
                      (getReq.onerror as ((ev: unknown) => void) | null)?.({});
                      return;
                    }
                    getReq.result = idbStore.get(key);
                    (getReq.onsuccess as ((ev: unknown) => void) | null)?.({});
                  });
                  return getReq;
                },
                put: (record: { key: string; data: AppDatabaseData; updatedAt: number }) => {
                  queueMicrotask(() => {
                    if (mode === 'readwrite' && openMode === 'write_error') {
                      tx.error = new Error('MOCK_IDB_WRITE_ERROR');
                      (tx.onerror as ((ev: unknown) => void) | null)?.({});
                      return;
                    }
                    idbStore.set(record.key, record);
                    (tx.oncomplete as ((ev: unknown) => void) | null)?.({});
                  });
                },
              }),
            };
            return tx;
          },
        };
        req.result = fakeDb;
        (req.onsuccess as ((ev: unknown) => void) | null)?.({});
      });
      return req;
    },
  };

  const fakeNavigator = {
    storage: {
      persisted: async () => Boolean(options.persistedAlready),
      persist: async () => {
        persistCalls += 1;
        if (options.persistResult === 'throw') {
          throw new Error('persist denied');
        }
        return options.persistResult ?? true;
      },
    },
  };

  (globalThis as Record<string, unknown>).localStorage = fakeLocalStorage;
  (globalThis as Record<string, unknown>).indexedDB = fakeIndexedDb;
  (globalThis as Record<string, unknown>).window = {
    indexedDB: fakeIndexedDb,
    localStorage: fakeLocalStorage,
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: fakeNavigator,
    configurable: true,
    writable: true,
  });

  resetDbMemoryCacheForTests();

  return fn({
    lsStore,
    idbStore,
    setOpenMode: (m) => {
      openMode = m ?? 'ok';
    },
    getPersistCalls: () => persistCalls,
  }).finally(() => {
    resetDbMemoryCacheForTests();
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
    if (prevLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
    }
    if (prevIndexedDb === undefined) {
      delete (globalThis as Record<string, unknown>).indexedDB;
    } else {
      (globalThis as Record<string, unknown>).indexedDB = prevIndexedDb;
    }
    if (prevNavigator) {
      Object.defineProperty(globalThis, 'navigator', prevNavigator);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }
  });
}

test('buildLightweightLegacyCache caps at 200 txs, strips attachments, and sets truncation metadata', () => {
  const fullData = makeDbData(260, true);
  const cached = buildLightweightLegacyCache(fullData);

  assert.equal(cached.transactions.length, MAX_LS_CACHE_TRANSACTIONS);
  assert.equal(cached.__isLightweightCache, true);
  assert.equal(cached.__cacheTruncated, true);
  assert.equal(cached.__totalTransactionCount, 260);
  assert.equal(cached.__attachmentsStripped, false); // oldest tx #1 was outside top 200

  const withRecentAttachment = makeDbData(15, true);
  const cachedAttached = buildLightweightLegacyCache(withRecentAttachment);
  assert.equal(cachedAttached.transactions.length, 15);
  assert.equal(cachedAttached.__cacheTruncated, true);
  assert.equal(cachedAttached.__attachmentsStripped, true);
  assert.equal(cachedAttached.transactions[0].attachments, undefined);
  assert.equal(isTruncatedLegacyCache(cachedAttached), true);

  const smallUnmodified = makeDbData(12, false);
  const cachedSmall = buildLightweightLegacyCache(smallUnmodified);
  assert.equal(cachedSmall.__cacheTruncated, false);
  assert.equal(isTruncatedLegacyCache(cachedSmall), false);

  // Older 200-tx cache created before __cacheTruncated flag existed is still detected as truncated
  assert.equal(
    isTruncatedLegacyCache({
      transactions: Array.from({ length: 200 }, (_, i) => makeTx(i + 1)),
    }),
    true
  );
});

test('persistData writes IndexedDB FIRST and rejects without overwriting LEGACY_LS_KEY if IndexedDB fails', async () => {
  await withFakeBrowserStorage({ openMode: 'write_error' }, async ({ lsStore, idbStore }) => {
    const preExisting = JSON.stringify({ sentinel: true, transactions: [makeTx(1)] });
    lsStore.set('raseedi_data_v1', preExisting);

    await assert.rejects(() => persistData(makeDbData(250)), /MOCK_IDB_WRITE_ERROR/);
    assert.equal(idbStore.has('root_state'), false);
    assert.equal(lsStore.get('raseedi_data_v1'), preExisting);
  });

  await withFakeBrowserStorage({ openMode: 'open_error' }, async ({ lsStore }) => {
    await assert.rejects(() => persistData(makeDbData(10)), /INDEXEDDB_OPEN_FAILED/);
    assert.equal(lsStore.has('raseedi_data_v1'), false);
  });
});

test('loadInitialDataWithStatus never migrates a truncated cache back over evicted IndexedDB and prompts cloud restore', async () => {
  const fullData = makeDbData(320);

  await withFakeBrowserStorage({ openMode: 'ok' }, async ({ lsStore, idbStore }) => {
    // 1. Healthy persist populates full 320 txs in IndexedDB and truncated 200-tx cache in localStorage
    await persistData(fullData);
    assert.equal(idbStore.get('root_state')?.data.transactions.length, 320);
    const cachedRaw = JSON.parse(lsStore.get('raseedi_data_v1') || '{}');
    assert.equal(cachedRaw.transactions.length, 200);
    assert.equal(cachedRaw.__cacheTruncated, true);
    assert.equal(cachedRaw.__totalTransactionCount, 320);

    // 2. Simulate IndexedDB eviction while localStorage still holds the truncated 200-tx cache
    idbStore.clear();
    resetDbMemoryCacheForTests();

    const res = await loadInitialDataWithStatus();
    assert.equal(res.source, 'truncated_cache');
    assert.equal(res.isTruncatedCacheFallback, true);
    assert.equal(res.needsCloudRestore, true);
    assert.equal(res.cachedTransactionCount, 200);
    assert.equal(res.totalTransactionCount, 320);
    assert.equal(res.data.transactions.length, 200);

    // Critical invariant: IndexedDB must stay un-migrated (must NOT cement 200-tx cache into IDB)
    assert.equal(idbStore.has('root_state'), false);

    // 3. If IndexedDB was only transiently inaccessible and recovers on next read, memoryCache was not poisoned
    idbStore.set('root_state', { key: 'root_state', data: fullData, updatedAt: Date.now() });
    const recovered = await loadInitialDataWithStatus();
    assert.equal(recovered.source, 'indexeddb');
    assert.equal(recovered.isTruncatedCacheFallback, false);
    assert.equal(recovered.needsCloudRestore, false);
    assert.equal(recovered.data.transactions.length, 320);
  });
});

test('loadInitialDataWithStatus refuses to migrate even a small localStorage cache during transient IDB failure', async () => {
  const onboardedSmall = makeDbData(8);

  await withFakeBrowserStorage({ openMode: 'read_error' }, async ({ lsStore, idbStore }) => {
    lsStore.set('raseedi_data_v1', JSON.stringify(buildLightweightLegacyCache(onboardedSmall)));

    const res = await loadInitialDataWithStatus();
    assert.equal(res.source, 'truncated_cache');
    assert.equal(res.idbReadFailed, true);
    assert.equal(res.needsCloudRestore, true);
    assert.equal(idbStore.has('root_state'), false);
  });
});

test('requestPersistentStorageIfAvailable calls navigator.storage.persist() and handles already-persisted/errors safely', async () => {
  await withFakeBrowserStorage({ persistedAlready: false, persistResult: true }, async ({ getPersistCalls }) => {
    const ok = await requestPersistentStorageIfAvailable();
    assert.equal(ok, true);
    assert.equal(getPersistCalls(), 1);
  });

  await withFakeBrowserStorage({ persistedAlready: true, persistResult: true }, async ({ getPersistCalls }) => {
    const ok = await requestPersistentStorageIfAvailable();
    assert.equal(ok, true);
    assert.equal(getPersistCalls(), 0);
  });

  await withFakeBrowserStorage({ persistedAlready: false, persistResult: 'throw' }, async () => {
    const ok = await requestPersistentStorageIfAvailable();
    assert.equal(ok, false);
  });
});

test('AppContext and App wire truncated-cache prompt, cloud restore path, auto-backup guard, and onboarding storage.persist()', () => {
  const appContextSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const bannerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/TruncatedCacheBanner.tsx'),
    'utf8'
  );

  assert.ok(appContextSrc.includes('loadInitialDataWithStatus()'));
  assert.ok(appContextSrc.includes('isTruncatedCacheActive: isTruncatedCacheActiveRef.current'));
  assert.ok(appContextSrc.includes('restoreFromTruncatedCacheViaCloud'));
  assert.ok(appContextSrc.includes('requestPersistentStorageIfAvailable()'));
  assert.ok(appSrc.includes('<TruncatedCacheBanner />'));
  assert.ok(bannerSrc.includes('data-testid="truncated-cache-restore-banner"'));
  assert.ok(bannerSrc.includes('restoreFromTruncatedCacheViaCloud'));
});
