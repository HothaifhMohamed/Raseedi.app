import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPinClearSchedule,
  cancelLongPress,
  computeHoldProgress,
  computePinSlotStates,
  createInitialLongPressState,
  getPinScreenReaderAnnouncement,
  getPinSuccessDisplayMs,
  isLongPressActivationKey,
  LONG_PRESS_DURATION_MS,
  PIN_ERROR_SHAKE_MS,
  PIN_STATUS_TEXT,
  sanitizePinDigits,
  startLongPress,
  tickLongPress,
} from './sensitiveUiHelpers';

describe('PIN visual state helpers', () => {
  test('fills slots sequentially and puts gold frame on current/active slot', () => {
    const empty = computePinSlotStates({ length: 4, valueLength: 0, status: 'idle', isFocused: true });
    assert.deepEqual(
      empty.map((s) => ({ filled: s.filled, isActive: s.isActive, tone: s.tone })),
      [
        { filled: false, isActive: true, tone: 'gold' },
        { filled: false, isActive: false, tone: 'idle' },
        { filled: false, isActive: false, tone: 'idle' },
        { filled: false, isActive: false, tone: 'idle' },
      ]
    );

    const two = computePinSlotStates({ length: 4, valueLength: 2, status: 'idle', isFocused: true });
    assert.equal(two[0].filled, true);
    assert.equal(two[1].filled, true);
    assert.equal(two[2].filled, false);
    assert.equal(two[2].isActive, true);
    assert.equal(two[2].tone, 'gold');
    assert.equal(two[3].tone, 'idle');

    const full = computePinSlotStates({ length: 4, valueLength: 4, status: 'idle', isFocused: true });
    assert.equal(full.every((s) => s.filled), true);
    assert.equal(full[3].isActive, true);
    assert.equal(full[3].tone, 'gold');
  });

  test('success sets all slots to green and error/locked sets all slots to red', () => {
    const success = computePinSlotStates({ length: 4, valueLength: 4, status: 'success' });
    assert.equal(success.every((s) => s.tone === 'success' && !s.isActive), true);

    const error = computePinSlotStates({ length: 4, valueLength: 4, status: 'error' });
    assert.equal(error.every((s) => s.tone === 'error' && !s.isActive), true);

    const locked = computePinSlotStates({ length: 4, valueLength: 0, status: 'locked' });
    assert.equal(locked.every((s) => s.tone === 'error' && !s.isActive), true);
  });

  test('error clear schedule staggers digit removal after shake and clears immediately under reduced motion', () => {
    const staggered = buildPinClearSchedule(4, false);
    assert.equal(staggered.length, 4);
    assert.deepEqual(
      staggered.map((s) => s.remainingLength),
      [3, 2, 1, 0]
    );
    assert.ok(staggered[0].delayMs >= PIN_ERROR_SHAKE_MS);
    for (let i = 1; i < staggered.length; i++) {
      assert.ok(staggered[i].delayMs > staggered[i - 1].delayMs);
    }

    const reduced = buildPinClearSchedule(4, true);
    assert.deepEqual(reduced, [{ remainingLength: 0, delayMs: 0 }]);
    assert.ok(getPinSuccessDisplayMs(true) < getPinSuccessDisplayMs(false));
  });

  test('sanitizes Arabic-Indic/Persian numerals and never exposes actual digits in aria-live announcements', () => {
    assert.equal(sanitizePinDigits('١٢۳a4-5', 4), '1234');
    assert.equal(getPinScreenReaderAnnouncement({ status: 'success', valueLength: 4, maxLength: 4, isRTL: true }), 'تم التحقق');
    assert.equal(getPinScreenReaderAnnouncement({ status: 'error', valueLength: 4, maxLength: 4, isRTL: true }), 'جرب تاني بهدوء');
    assert.equal(PIN_STATUS_TEXT.verifiedAr, 'تم التحقق');
    assert.equal(PIN_STATUS_TEXT.retryAr, 'جرب تاني بهدوء');

    const idleMsg = getPinScreenReaderAnnouncement({ status: 'idle', valueLength: 2, maxLength: 4, isRTL: true });
    assert.equal(idleMsg, 'تم إدخال 2 من 4 أرقام');
  });
});

describe('Long-press delete confirmation state machine', () => {
  test('early release cancels safely and resets progress to 0', () => {
    let state = createInitialLongPressState();
    state = startLongPress(state, 1000);
    assert.equal(state.phase, 'holding');

    const mid = tickLongPress(state, 1000 + LONG_PRESS_DURATION_MS / 2);
    assert.equal(mid.justCompleted, false);
    assert.equal(mid.state.phase, 'holding');
    assert.equal(mid.state.progress, 0.5);

    const aborted = cancelLongPress(mid.state);
    assert.deepEqual(aborted, { phase: 'idle', progress: 0, startedAtMs: null });
  });

  test('full hold completes exactly once and supports Enter/Space keyboard activation', () => {
    let state = startLongPress(createInitialLongPressState(), 500);
    const done = tickLongPress(state, 500 + LONG_PRESS_DURATION_MS);
    assert.equal(done.justCompleted, true);
    assert.equal(done.state.phase, 'completed');
    assert.equal(done.state.progress, 1);

    // Further ticks / cancels after completion cannot double-fire or revert
    const again = tickLongPress(done.state, 500 + LONG_PRESS_DURATION_MS + 500);
    assert.equal(again.justCompleted, false);
    assert.equal(cancelLongPress(done.state).phase, 'completed');
    assert.equal(computeHoldProgress(99999, LONG_PRESS_DURATION_MS), 1);

    assert.equal(isLongPressActivationKey('Enter'), true);
    assert.equal(isLongPressActivationKey(' '), true);
    assert.equal(isLongPressActivationKey('Escape'), false);
  });
});

describe('Shared sensitive UI integration & accessibility contracts', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  test('shared PinSlotsInput is reused across PinLockModal, SettingsModal, and WalletsPage', () => {
    assert.ok(read('src/components/common/PinLockModal.tsx').includes('<PinSlotsInput'));
    assert.ok(read('src/components/more/SettingsModal.tsx').includes('<PinSlotsInput'));
    assert.ok(read('src/components/wallets/WalletsPage.tsx').includes('<PinSlotsInput'));
    assert.ok(read('src/components/more/AdminCodePanelModal.tsx').includes('PIN_STATUS_TEXT.retryAr'));
  });

  test('all existing sensitive moments wire shared feedback, aria-live, and reduced-motion styles', () => {
    const css = read('src/index.css');
    assert.ok(css.includes('@keyframes raseedi-pin-fill'));
    assert.ok(css.includes('@keyframes raseedi-check-ring'));
    assert.ok(css.includes('@keyframes raseedi-check-mark'));
    assert.ok(css.includes('@keyframes raseedi-scan-sweep'));
    assert.ok(css.includes('@keyframes raseedi-soft-enter'));
    assert.ok(css.includes('prefers-reduced-motion: reduce'));
    assert.ok(css.includes('stroke-dashoffset: 0 !important'));

    const settings = read('src/components/more/SettingsModal.tsx');
    assert.ok((settings.match(/requireLongPress/g) || []).length >= 2);
    assert.ok(read('src/components/common/ConfirmationModal.tsx').includes('<HoldToConfirmButton'));

    const logout = read('src/components/more/LogoutConfirmationModal.tsx');
    assert.ok(logout.includes('logout-backup-progress'));
    assert.ok(logout.includes('logout-backup-success'));
    assert.ok(logout.includes('logout-backup-error'));

    const backup = read('src/components/more/BackupModal.tsx');
    assert.ok(backup.includes('<AnimatedCheckBadge'));
    assert.ok(backup.includes('<SensitiveStatusBanner'));
    assert.ok(backup.includes('retry-cloud-sync-import'));

    const upgrade = read('src/components/common/UpgradeModal.tsx');
    assert.ok(upgrade.includes('upgrade-restore-loading'));
    assert.ok(upgrade.includes('upgrade-trial-status'));

    const tx = read('src/components/TransactionModal.tsx');
    assert.ok(tx.includes('raseedi-scan-sweep'));
    assert.ok(tx.includes('receipt-scan-success'));

    const home = read('src/components/home/HomeDashboard.tsx');
    assert.ok(home.includes('raseedi-soft-enter'));
    assert.ok(home.includes('aria-live="polite"'));
    assert.ok(read('src/components/budget/BudgetPage.tsx').includes('raseedi-soft-enter'));
  });
});
