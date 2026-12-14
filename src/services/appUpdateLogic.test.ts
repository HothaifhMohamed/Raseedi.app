import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNoCacheUrl,
  clearSessionReloadFlag,
  decideAutoReloadAction,
  hasSessionReloadBeenPerformed,
  isChunkLoadError,
  isNewerBuildAvailable,
  isSlowOrSaveDataConnection,
  parseVersionManifest,
  recordSessionReloadPerformed,
  SESSION_RELOAD_FLAG_KEY,
  shouldAttemptAutoReload,
  shouldAttemptChunkRecoveryReload,
  STARTUP_AUTO_RELOAD_WINDOW_MS,
} from './appUpdateLogic.js';

describe('appUpdateLogic version & auto-reload helpers', () => {
  it('parses valid version.json manifests and rejects malformed payloads', () => {
    const valid = parseVersionManifest({
      version: '1.0.0',
      buildId: '1.0.0-m9x12ab',
      builtAt: '2026-11-16T16:50:00.000Z',
    });
    assert.deepEqual(valid, {
      version: '1.0.0',
      buildId: '1.0.0-m9x12ab',
      builtAt: '2026-11-16T16:50:00.000Z',
    });

    assert.equal(parseVersionManifest(null), null);
    assert.equal(parseVersionManifest({ version: '1.0.0' }), null);
    assert.equal(parseVersionManifest({ buildId: '   ' }), null);
  });

  it('detects newer remote builds only when both current and remote buildIds are valid and different', () => {
    const remote = { version: '1.0.0', buildId: 'build-new', builtAt: '' };
    assert.equal(isNewerBuildAvailable('build-old', remote), true);
    assert.equal(isNewerBuildAvailable('build-new', remote), false);
    assert.equal(isNewerBuildAvailable('', remote), false);
    assert.equal(isNewerBuildAvailable('build-old', null), false);
  });

  it('prevents duplicate or rapid infinite auto-reload loops via shouldAttemptAutoReload', () => {
    const now = 100_000;
    assert.equal(
      shouldAttemptAutoReload({
        targetKey: 'build-v2',
        lastReloadedKey: null,
        nowMs: now,
        lastReloadTimestampMs: null,
      }),
      true
    );

    // Same targetKey already reloaded in this session -> block
    assert.equal(
      shouldAttemptAutoReload({
        targetKey: 'build-v2',
        lastReloadedKey: 'build-v2',
        nowMs: now + 60_000,
        lastReloadTimestampMs: now,
      }),
      false
    );

    // Different targetKey but within 15s cooldown -> block
    assert.equal(
      shouldAttemptAutoReload({
        targetKey: 'build-v3',
        lastReloadedKey: 'build-v2',
        nowMs: now + 5_000,
        lastReloadTimestampMs: now,
      }),
      false
    );

    // Different targetKey after cooldown -> allow
    assert.equal(
      shouldAttemptAutoReload({
        targetKey: 'build-v3',
        lastReloadedKey: 'build-v2',
        nowMs: now + 20_000,
        lastReloadTimestampMs: now,
      }),
      true
    );
  });

  it('builds cache-busted URLs cleanly', () => {
    assert.equal(buildNoCacheUrl('/version.json', 12345), '/version.json?t=12345');
    assert.equal(buildNoCacheUrl('/version.json?v=1', 12345), '/version.json?v=1&t=12345');
  });

  it('recognizes Vite dynamic import & chunk load errors accurately', () => {
    assert.equal(
      isChunkLoadError(new Error('Failed to fetch dynamically imported module: https://app.example/assets/Home-abc123.js')),
      true
    );
    assert.equal(
      isChunkLoadError(new TypeError('error loading dynamically imported module: /assets/Stats-123.js')),
      true
    );
    assert.equal(isChunkLoadError('Importing a module script failed.'), true);
    assert.equal(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 12 failed.' }), true);
    assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/index.css')), true);

    assert.equal(isChunkLoadError(new Error('Cannot read properties of undefined')), false);
    assert.equal(isChunkLoadError(null), false);
  });

  it('guards chunk recovery reload when offline or within cooldown window', () => {
    const now = 200_000;
    assert.equal(
      shouldAttemptChunkRecoveryReload({
        nowMs: now,
        lastAttemptMs: null,
        isOnline: true,
      }),
      true
    );
    assert.equal(
      shouldAttemptChunkRecoveryReload({
        nowMs: now,
        lastAttemptMs: null,
        isOnline: false,
      }),
      false
    );
    assert.equal(
      shouldAttemptChunkRecoveryReload({
        nowMs: now,
        lastAttemptMs: now - 5_000,
        isOnline: true,
      }),
      false
    );
    assert.equal(
      shouldAttemptChunkRecoveryReload({
        nowMs: now,
        lastAttemptMs: now - 25_000,
        isOnline: true,
      }),
      true
    );
  });

  it('correctly decides reload vs banner based on interaction, startup window, session history, and network type', () => {
    // 1. Clean startup: no prior reload, no interaction, within startup window, normal net -> reload
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: false,
        hasUserInteracted: false,
        withinStartupWindow: true,
        isActivelyEditing: false,
        isSlowOrSaveData: false,
      }),
      'reload'
    );

    // 2. Already reloaded once in this session -> banner (strictly prevents reload sequence)
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: true,
        hasUserInteracted: false,
        withinStartupWindow: true,
        isActivelyEditing: false,
        isSlowOrSaveData: false,
      }),
      'banner'
    );

    // 3. User has interacted (tap/click/scroll/key) -> banner
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: false,
        hasUserInteracted: true,
        withinStartupWindow: true,
        isActivelyEditing: false,
        isSlowOrSaveData: false,
      }),
      'banner'
    );

    // 4. Outside startup window (e.g. > 6s elapsed) -> banner
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: false,
        hasUserInteracted: false,
        withinStartupWindow: false,
        isActivelyEditing: false,
        isSlowOrSaveData: false,
      }),
      'banner'
    );

    // 5. User actively editing in an input or modal open -> banner
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: false,
        hasUserInteracted: false,
        withinStartupWindow: true,
        isActivelyEditing: true,
        isSlowOrSaveData: false,
      }),
      'banner'
    );

    // 6. Save-data or 2G / slow-2g connection -> banner
    assert.equal(
      decideAutoReloadAction({
        alreadyReloadedInSession: false,
        hasUserInteracted: false,
        withinStartupWindow: true,
        isActivelyEditing: false,
        isSlowOrSaveData: true,
      }),
      'banner'
    );
  });

  it('accurately identifies slow or saveData connections', () => {
    assert.equal(isSlowOrSaveDataConnection(null), false);
    assert.equal(isSlowOrSaveDataConnection(undefined), false);
    assert.equal(isSlowOrSaveDataConnection({}), false);
    assert.equal(isSlowOrSaveDataConnection({ connection: {} }), false);

    // saveData active
    assert.equal(isSlowOrSaveDataConnection({ connection: { saveData: true } }), true);
    assert.equal(isSlowOrSaveDataConnection({ connection: { saveData: false } }), false);

    // 2g / slow-2g
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: '2g' } }), true);
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: 'slow-2g' } }), true);
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: '2G' } }), true);
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: 'Slow-2G' } }), true);

    // 3g / 4g
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: '3g' } }), false);
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: '4g' } }), false);
    assert.equal(isSlowOrSaveDataConnection({ connection: { effectiveType: 'wifi' } }), false);
  });

  it('records, checks, and clears session reload flags properly', () => {
    const mockStorage: Storage = (() => {
      const store = new Map<string, string>();
      return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        key: (_i: number) => null,
        length: 0,
      };
    })();

    assert.equal(hasSessionReloadBeenPerformed(mockStorage), false);
    recordSessionReloadPerformed(mockStorage);
    assert.equal(hasSessionReloadBeenPerformed(mockStorage), true);
    assert.equal(mockStorage.getItem(SESSION_RELOAD_FLAG_KEY), 'true');

    clearSessionReloadFlag(mockStorage);
    assert.equal(hasSessionReloadBeenPerformed(mockStorage), false);
  });
});
