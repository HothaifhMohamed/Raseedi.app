import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  beginSaveSubmit,
  canSubmitSave,
  computeTabIndicatorEdges,
  createSaveButtonState,
  DIRECT_DELETE_HOLD_MS,
  getCombinedIndicatorTransition,
  getDirectDeleteHoldAriaLabel,
  getDirectDeleteHoldHint,
  getSaveSuccessDelayMs,
  isImmediateKeyboardConfirmKey,
  NAV_INDICATOR_LEADING_MS,
  NAV_INDICATOR_TRAILING_DELAY_MS,
  NAV_INDICATOR_TRAILING_MS,
  resetSaveState,
  resolveSaveError,
  resolveSaveSuccess,
  SAVE_SUCCESS_DISPLAY_MS,
  SAVE_SUCCESS_REDUCED_MS,
} from './microInteractions';
import {
  cancelLongPress,
  createInitialLongPressState,
  LONG_PRESS_DURATION_MS,
  startLongPress,
  tickLongPress,
} from './sensitiveUiHelpers';

const ROOT = path.resolve(process.cwd());

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Micro-interactions: 1) Save button state machine', () => {
  it('follows idle -> pending -> success -> idle and blocks double-submit during pending/success', () => {
    const idle = createSaveButtonState();
    assert.equal(idle.phase, 'idle');
    assert.equal(canSubmitSave(idle), true);

    const pending = beginSaveSubmit(idle);
    assert.equal(pending.phase, 'pending');
    assert.equal(pending.submissionCount, 1);
    assert.equal(canSubmitSave(pending), false);

    // Double submit while pending is ignored
    const doublePending = beginSaveSubmit(pending);
    assert.equal(doublePending.submissionCount, 1);
    assert.equal(doublePending.phase, 'pending');

    const success = resolveSaveSuccess(pending);
    assert.equal(success.phase, 'success');
    assert.equal(canSubmitSave(success), false);

    // Double submit while showing success check is ignored
    const doubleSuccess = beginSaveSubmit(success);
    assert.equal(doubleSuccess.submissionCount, 1);
    assert.equal(doubleSuccess.phase, 'success');

    const backToIdle = resetSaveState(success);
    assert.equal(backToIdle.phase, 'idle');
    assert.equal(canSubmitSave(backToIdle), true);
  });

  it('never enters success state on failure or from idle/error', () => {
    const idle = createSaveButtonState();
    assert.equal(resolveSaveSuccess(idle).phase, 'idle');

    const pending = beginSaveSubmit(idle);
    const failed = resolveSaveError(pending, 'Network failed');
    assert.equal(failed.phase, 'error');
    assert.equal(failed.lastError, 'Network failed');
    // Cannot jump from error to success
    assert.equal(resolveSaveSuccess(failed).phase, 'error');
    // User can retry cleanly
    assert.equal(canSubmitSave(failed), true);
    const retried = beginSaveSubmit(failed);
    assert.equal(retried.phase, 'pending');
    assert.equal(retried.submissionCount, 2);
  });

  it('uses a shorter settlement delay when prefers-reduced-motion is enabled', () => {
    assert.equal(getSaveSuccessDelayMs(false), SAVE_SUCCESS_DISPLAY_MS);
    assert.equal(getSaveSuccessDelayMs(true), SAVE_SUCCESS_REDUCED_MS);
    assert.ok(SAVE_SUCCESS_REDUCED_MS < SAVE_SUCCESS_DISPLAY_MS);
  });

  it('wires SaveActionButton onto primary save surfaces without emojis', () => {
    const files = [
      'src/components/wallets/AdjustBalanceModal.tsx',
      'src/components/TransactionModal.tsx',
      'src/components/budget/BudgetPage.tsx',
      'src/components/goals/GoalsPage.tsx',
      'src/components/wallets/WalletsPage.tsx',
      'src/components/more/SettingsModal.tsx',
    ];
    for (const rel of files) {
      const src = readWorkspaceFile(rel);
      assert.match(src, /SaveActionButton/, `${rel} should use SaveActionButton`);
      assert.match(src, /useSaveButtonState/, `${rel} should use useSaveButtonState`);
    }

    const componentSrc = readWorkspaceFile('src/components/common/MicroInteractions.tsx');
    assert.match(componentSrc, /AnimatedCheckBadge/, 'SaveActionButton must reuse AnimatedCheckBadge SVG');
    assert.match(componentSrc, /aria-busy=\{isPending \|\| undefined\}/, 'SaveActionButton must set aria-busy while pending');
    assert.match(componentSrc, /usePrefersReducedMotion/, 'SaveActionButton must respect reduced motion');
    assert.doesNotMatch(componentSrc, /[✅✓✔]/, 'Must use drawn SVG check, never emoji');
  });
});

describe('Micro-interactions: 2) Sliding BottomNav tab indicator', () => {
  const navRect = { left: 100, right: 500, width: 400 };
  const tabLeft = { left: 110, right: 190, width: 80 };
  const tabRight = { left: 410, right: 490, width: 80 };

  it('arrives leading-edge first when moving visually right (e.g. LTR Home -> More)', () => {
    const placement = computeTabIndicatorEdges({
      fromRect: tabLeft,
      toRect: tabRight,
      navRect,
      reducedMotion: false,
    });
    assert.equal(placement.direction, 'right');
    assert.equal(placement.left, 310);
    assert.equal(placement.right, 10);
    assert.match(placement.rightTransition, new RegExp(`^right ${NAV_INDICATOR_LEADING_MS}ms`));
    assert.match(
      placement.leftTransition,
      new RegExp(`^left ${NAV_INDICATOR_TRAILING_MS}ms.*${NAV_INDICATOR_TRAILING_DELAY_MS}ms$`)
    );
  });

  it('arrives leading-edge first when moving visually left (e.g. RTL Home -> More)', () => {
    const placement = computeTabIndicatorEdges({
      fromRect: tabRight,
      toRect: tabLeft,
      navRect,
      reducedMotion: false,
    });
    assert.equal(placement.direction, 'left');
    assert.equal(placement.left, 10);
    assert.equal(placement.right, 310);
    assert.match(placement.leftTransition, new RegExp(`^left ${NAV_INDICATOR_LEADING_MS}ms`));
    assert.match(
      placement.rightTransition,
      new RegExp(`^right ${NAV_INDICATOR_TRAILING_MS}ms.*${NAV_INDICATOR_TRAILING_DELAY_MS}ms$`)
    );
  });

  it('moves instantaneously with no transition under prefers-reduced-motion or initial mount', () => {
    const reduced = computeTabIndicatorEdges({
      fromRect: tabLeft,
      toRect: tabRight,
      navRect,
      reducedMotion: true,
    });
    assert.equal(getCombinedIndicatorTransition(reduced), 'none');

    const initial = computeTabIndicatorEdges({
      fromRect: null,
      toRect: tabRight,
      navRect,
      reducedMotion: false,
    });
    assert.equal(initial.direction, 'none');
    assert.equal(getCombinedIndicatorTransition(initial), 'none');
  });

  it('preserves aria-current, resize/orientation observers, and single indicator in BottomNav', () => {
    const bottomNavSrc = readWorkspaceFile('src/components/BottomNav.tsx');
    assert.match(bottomNavSrc, /data-testid="bottom-nav-indicator"/);
    assert.match(bottomNavSrc, /aria-current=\{activeNav === 'home' \? 'page' : undefined\}/);
    assert.match(bottomNavSrc, /aria-current=\{activeNav === 'budget' \? 'page' : undefined\}/);
    assert.match(bottomNavSrc, /aria-current=\{activeNav === 'wallets' \? 'page' : undefined\}/);
    assert.match(bottomNavSrc, /aria-current=\{activeNav === 'more' \? 'page' : undefined\}/);
    assert.match(bottomNavSrc, /ResizeObserver/);
    assert.match(bottomNavSrc, /orientationchange/);
    assert.match(bottomNavSrc, /resize/);
  });
});

describe('Micro-interactions: 3) Delete long-press trigger (keeps ALL protections)', () => {
  it('uses 600-800ms for direct delete trigger while keeping ConfirmationModal at 1400ms', () => {
    assert.ok(DIRECT_DELETE_HOLD_MS >= 600 && DIRECT_DELETE_HOLD_MS <= 800);
    assert.equal(LONG_PRESS_DURATION_MS, 1400);
  });

  it('resets safely on early release and only completes after full hold duration', () => {
    const idle = createInitialLongPressState();
    const holding = startLongPress(idle, 1000);

    // Released halfway (350ms < 700ms)
    const halfway = tickLongPress(holding, 1350, DIRECT_DELETE_HOLD_MS);
    assert.equal(halfway.justCompleted, false);
    assert.equal(halfway.state.phase, 'holding');
    assert.equal(halfway.state.progress, 0.5);

    const cancelled = cancelLongPress(halfway.state);
    assert.equal(cancelled.phase, 'idle');
    assert.equal(cancelled.progress, 0);

    // Completed after full 700ms hold
    const done = tickLongPress(startLongPress(cancelled, 2000), 2700, DIRECT_DELETE_HOLD_MS);
    assert.equal(done.justCompleted, true);
    assert.equal(done.state.phase, 'completed');
    assert.equal(done.state.progress, 1);
  });

  it('supports keyboard Enter/Space to open existing confirmation and exposes Arabic hold hint', () => {
    assert.equal(isImmediateKeyboardConfirmKey('Enter'), true);
    assert.equal(isImmediateKeyboardConfirmKey(' '), true);
    assert.equal(isImmediateKeyboardConfirmKey('Spacebar'), true);
    assert.equal(isImmediateKeyboardConfirmKey('Escape'), false);

    assert.match(getDirectDeleteHoldHint(true), /اضغط مطولاً/);
    assert.match(getDirectDeleteHoldAriaLabel('حذف المحفظة', true), /اضغط مطولاً/);
  });

  it('keeps ConfirmationModal, requireLongPress, and dependency protections intact', () => {
    const componentSrc = readWorkspaceFile('src/components/common/MicroInteractions.tsx');
    assert.match(componentSrc, /select-none touch-none/);
    assert.match(componentSrc, /onContextMenu=\{\(e\) => e\.preventDefault\(\)\}/);
    assert.match(componentSrc, /e\.detail === 0/);

    const settingsSrc = readWorkspaceFile('src/components/more/SettingsModal.tsx');
    const longPressMatches = settingsSrc.match(/requireLongPress/g) || [];
    assert.ok(longPressMatches.length >= 2, 'SettingsModal must keep requireLongPress on destructive confirmations');

    const walletsSrc = readWorkspaceFile('src/components/wallets/WalletsPage.tsx');
    assert.match(walletsSrc, /onTrigger=\{\(\) => handleRequestDeleteWallet\(editingWallet\)\}/);
    assert.match(walletsSrc, /getWalletDependencies/);
    assert.match(walletsSrc, /<ConfirmationModal/);

    const catsSrc = readWorkspaceFile('src/components/more/CategoriesManagerModal.tsx');
    assert.match(catsSrc, /getCategoryDependencies/);
    assert.match(catsSrc, /<ConfirmationModal/);

    const confirmSrc = readWorkspaceFile('src/components/common/ConfirmationModal.tsx');
    assert.match(confirmSrc, /<HoldToConfirmButton/);
  });
});

describe('Micro-interactions: 4) Amount bubble tilt N/A verification', () => {
  it('confirms no range slider or draggable amount bubble UI was invented', () => {
    const checkedFiles = [
      'src/components/TransactionModal.tsx',
      'src/components/wallets/AdjustBalanceModal.tsx',
      'src/components/budget/BudgetPage.tsx',
      'src/components/goals/GoalsPage.tsx',
      'src/components/wallets/WalletsPage.tsx',
      'src/components/wallets/WalletCard.tsx',
    ];
    for (const rel of checkedFiles) {
      const src = readWorkspaceFile(rel);
      assert.doesNotMatch(src, /type=["']range["']/, `${rel} must not invent a range slider`);
      assert.doesNotMatch(src, /amountBubble|amount-bubble/i, `${rel} must not invent an amount bubble`);
    }
  });
});
