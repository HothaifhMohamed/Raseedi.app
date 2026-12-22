import { LONG_PRESS_DURATION_MS } from './sensitiveUiHelpers';

/* -------------------------------------------------------------------------- */
/* 1. Save Button State Machine (idle -> pending -> success -> idle / error)  */
/* -------------------------------------------------------------------------- */

export type SaveButtonPhase = 'idle' | 'pending' | 'success' | 'error';

export interface SaveButtonState {
  phase: SaveButtonPhase;
  submissionCount: number;
  lastError: string | null;
}

export const SAVE_SUCCESS_DISPLAY_MS = 480;
export const SAVE_SUCCESS_REDUCED_MS = 180;

export function createSaveButtonState(): SaveButtonState {
  return {
    phase: 'idle',
    submissionCount: 0,
    lastError: null,
  };
}

/**
 * Prevents double-submit while a save is in flight or briefly showing the success check.
 */
export function canSubmitSave(state: SaveButtonState): boolean {
  return state.phase !== 'pending' && state.phase !== 'success';
}

export function beginSaveSubmit(state: SaveButtonState): SaveButtonState {
  if (!canSubmitSave(state)) return state;
  return {
    phase: 'pending',
    submissionCount: state.submissionCount + 1,
    lastError: null,
  };
}

/**
 * Transitions strictly from pending -> success so a failed/idle state can never flash a check.
 */
export function resolveSaveSuccess(state: SaveButtonState): SaveButtonState {
  if (state.phase !== 'pending') return state;
  return {
    ...state,
    phase: 'success',
    lastError: null,
  };
}

/**
 * Transitions from pending -> error (never success). Error feedback stays honest.
 */
export function resolveSaveError(state: SaveButtonState, errorMessage = ''): SaveButtonState {
  if (state.phase === 'success') return state;
  return {
    ...state,
    phase: 'error',
    lastError: errorMessage || null,
  };
}

export function resetSaveState(state: SaveButtonState): SaveButtonState {
  return {
    ...state,
    phase: 'idle',
    lastError: null,
  };
}

export function getSaveSuccessDelayMs(reducedMotion: boolean): number {
  return reducedMotion ? SAVE_SUCCESS_REDUCED_MS : SAVE_SUCCESS_DISPLAY_MS;
}

/* -------------------------------------------------------------------------- */
/* 2. Sliding BottomNav Tab Indicator (Leading Edge First / Trailing Follows) */
/* -------------------------------------------------------------------------- */

export interface TabRectLike {
  left: number;
  right: number;
  width: number;
}

export type IndicatorMoveDirection = 'left' | 'right' | 'none';

export interface IndicatorPlacement {
  /** Distance from the nav container's left edge in px. */
  left: number;
  /** Distance from the nav container's right edge in px. */
  right: number;
  /** Width of the active tab slot in px. */
  width: number;
  /** Visual movement direction in screen coordinates. */
  direction: IndicatorMoveDirection;
  /** Transition CSS value for `left` edge (leading edge arrives first). */
  leftTransition: string;
  /** Transition CSS value for `right` edge (trailing edge follows with delay). */
  rightTransition: string;
}

export const NAV_INDICATOR_LEADING_MS = 160;
export const NAV_INDICATOR_TRAILING_MS = 280;
export const NAV_INDICATOR_TRAILING_DELAY_MS = 45;
export const NAV_INDICATOR_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Computes screen-coordinate left/right insets and asymmetric leading/trailing edge timings
 * for a single sliding indicator inside `<nav>`.
 *
 * Works identically in RTL and LTR because movement is computed from measured screen rects:
 * - Moving visually right (e.g. LTR Home -> Budget, or RTL Wallets -> Budget):
 *   right edge leads (160ms), left edge trails (280ms after 45ms delay).
 * - Moving visually left (e.g. RTL Home -> Budget, or LTR Wallets -> Budget):
 *   left edge leads (160ms), right edge trails (280ms after 45ms delay).
 */
export function computeTabIndicatorEdges(params: {
  fromRect: TabRectLike | null;
  toRect: TabRectLike;
  navRect: TabRectLike;
  reducedMotion?: boolean;
}): IndicatorPlacement {
  const { fromRect, toRect, navRect, reducedMotion = false } = params;

  const left = Math.max(0, Math.round((toRect.left - navRect.left) * 10) / 10);
  const right = Math.max(0, Math.round((navRect.right - toRect.right) * 10) / 10);
  const width = Math.max(0, Math.round(toRect.width * 10) / 10);

  let direction: IndicatorMoveDirection = 'none';
  if (fromRect) {
    const delta = toRect.left - fromRect.left;
    if (delta > 1) direction = 'right';
    else if (delta < -1) direction = 'left';
  }

  if (reducedMotion || direction === 'none') {
    return {
      left,
      right,
      width,
      direction,
      leftTransition: 'none',
      rightTransition: 'none',
    };
  }

  const leading = `${NAV_INDICATOR_LEADING_MS}ms ${NAV_INDICATOR_EASE} 0ms`;
  const trailing = `${NAV_INDICATOR_TRAILING_MS}ms ${NAV_INDICATOR_EASE} ${NAV_INDICATOR_TRAILING_DELAY_MS}ms`;

  return {
    left,
    right,
    width,
    direction,
    leftTransition: direction === 'left' ? `left ${leading}` : `left ${trailing}`,
    rightTransition: direction === 'right' ? `right ${leading}` : `right ${trailing}`,
  };
}

export function getCombinedIndicatorTransition(placement: IndicatorPlacement): string {
  if (placement.leftTransition === 'none' && placement.rightTransition === 'none') {
    return 'none';
  }
  return `${placement.leftTransition}, ${placement.rightTransition}`;
}

/* -------------------------------------------------------------------------- */
/* 3. Direct Delete Long-Press Trigger (opens existing protections only)      */
/* -------------------------------------------------------------------------- */

/**
 * Hold duration for direct delete trigger buttons (600-800ms window).
 * Keeps ConfirmationModal's irreversible destructive hold at LONG_PRESS_DURATION_MS (1400ms).
 */
export const DIRECT_DELETE_HOLD_MS = 700;
export { LONG_PRESS_DURATION_MS };

/**
 * Keyboard/assistive users open the exact same existing confirmation modal with Enter/Space.
 */
export function isImmediateKeyboardConfirmKey(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Spacebar';
}

export function getDirectDeleteHoldHint(isRTL: boolean): string {
  return isRTL
    ? 'اضغط مطولاً لفتح تأكيد الحذف (أو Enter / Space بلوحة المفاتيح)'
    : 'Hold to open delete confirmation (or press Enter / Space)';
}

export function getDirectDeleteHoldAriaLabel(actionLabel: string, isRTL: boolean): string {
  const hint = isRTL ? 'اضغط مطولاً لفتح تأكيد الحذف' : 'hold to open delete confirmation';
  return `${actionLabel} — ${hint}`;
}
