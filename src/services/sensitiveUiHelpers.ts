import { normalizeArabicPersianNumerals } from './numbers';

export type PinVisualStatus = 'idle' | 'verifying' | 'success' | 'error' | 'locked';

export interface PinSlotState {
  index: number;
  filled: boolean;
  isActive: boolean;
  tone: 'idle' | 'gold' | 'success' | 'error';
}

export const PIN_STATUS_TEXT = {
  verifiedAr: 'تم التحقق',
  verifiedEn: 'Verified',
  retryAr: 'جرب تاني بهدوء',
  retryEn: 'Try again calmly',
} as const;

export const PIN_ERROR_SHAKE_MS = 320;
export const PIN_ERROR_CLEAR_STEP_MS = 65;
export const PIN_SUCCESS_BRIEF_MS = 420;
export const LONG_PRESS_DURATION_MS = 1400;

/**
 * Normalizes Arabic-Indic/Persian numerals and strips non-digits for fixed-length PIN entry.
 * Never logs or persists input.
 */
export function sanitizePinDigits(raw: string, maxLength = 4): string {
  return normalizeArabicPersianNumerals(raw).replace(/\D/g, '').slice(0, maxLength);
}

/**
 * Computes visual slot states for a PIN row.
 * Active slot receives the gold frame during idle entry; success turns green; error/locked turn red.
 */
export function computePinSlotStates(params: {
  length: number;
  valueLength: number;
  status: PinVisualStatus;
  isFocused?: boolean;
}): PinSlotState[] {
  const { length, valueLength, status, isFocused = true } = params;
  const clampedLength = Math.max(1, length);
  const clampedFilled = Math.max(0, Math.min(clampedLength, valueLength));
  const activeIndex = Math.min(clampedFilled, clampedLength - 1);

  return Array.from({ length: clampedLength }, (_, index) => {
    const filled = index < clampedFilled;
    const isActive =
      isFocused &&
      (status === 'idle' || status === 'verifying') &&
      index === activeIndex;

    let tone: PinSlotState['tone'] = 'idle';
    if (status === 'success') {
      tone = 'success';
    } else if (status === 'error' || status === 'locked') {
      tone = 'error';
    } else if (isActive || status === 'verifying') {
      tone = 'gold';
    }

    return { index, filled, isActive, tone };
  });
}

/**
 * Returns the staggered clear sequence delays (from last entered slot back to 0)
 * after a gentle error shake. Under reduced motion, returns a single immediate clear at 0ms.
 */
export function buildPinClearSchedule(
  filledCount: number,
  reducedMotion: boolean
): Array<{ remainingLength: number; delayMs: number }> {
  const count = Math.max(0, filledCount);
  if (count === 0) return [];
  if (reducedMotion) {
    return [{ remainingLength: 0, delayMs: 0 }];
  }

  const schedule: Array<{ remainingLength: number; delayMs: number }> = [];
  for (let step = 1; step <= count; step++) {
    schedule.push({
      remainingLength: count - step,
      delayMs: PIN_ERROR_SHAKE_MS + (step - 1) * PIN_ERROR_CLEAR_STEP_MS,
    });
  }
  return schedule;
}

export function getPinSuccessDisplayMs(reducedMotion: boolean): number {
  return reducedMotion ? 160 : PIN_SUCCESS_BRIEF_MS;
}

/**
 * Builds an accessible aria-live status message that NEVER exposes entered PIN digits.
 */
export function getPinScreenReaderAnnouncement(params: {
  status: PinVisualStatus;
  valueLength: number;
  maxLength: number;
  isRTL: boolean;
}): string {
  const { status, valueLength, maxLength, isRTL } = params;
  if (status === 'success') {
    return isRTL ? PIN_STATUS_TEXT.verifiedAr : PIN_STATUS_TEXT.verifiedEn;
  }
  if (status === 'error') {
    return isRTL ? PIN_STATUS_TEXT.retryAr : PIN_STATUS_TEXT.retryEn;
  }
  if (status === 'verifying') {
    return isRTL ? 'جاري التحقق من الرمز' : 'Verifying PIN';
  }
  if (status === 'locked') {
    return isRTL ? 'تم إيقاف المحاولة مؤقتاً' : 'PIN entry temporarily locked';
  }
  return isRTL
    ? `تم إدخال ${valueLength} من ${maxLength} أرقام`
    : `${valueLength} of ${maxLength} digits entered`;
}

export type LongPressPhase = 'idle' | 'holding' | 'completed';

export interface LongPressState {
  phase: LongPressPhase;
  progress: number;
  startedAtMs: number | null;
}

export function createInitialLongPressState(): LongPressState {
  return { phase: 'idle', progress: 0, startedAtMs: null };
}

export function computeHoldProgress(elapsedMs: number, durationMs = LONG_PRESS_DURATION_MS): number {
  if (durationMs <= 0) return 1;
  return Math.max(0, Math.min(1, elapsedMs / durationMs));
}

export function startLongPress(state: LongPressState, nowMs: number): LongPressState {
  if (state.phase === 'holding' || state.phase === 'completed') return state;
  return { phase: 'holding', progress: 0, startedAtMs: nowMs };
}

export function tickLongPress(
  state: LongPressState,
  nowMs: number,
  durationMs = LONG_PRESS_DURATION_MS
): { state: LongPressState; justCompleted: boolean } {
  if (state.phase !== 'holding' || state.startedAtMs === null) {
    return { state, justCompleted: false };
  }
  const progress = computeHoldProgress(nowMs - state.startedAtMs, durationMs);
  if (progress >= 1) {
    return {
      state: { phase: 'completed', progress: 1, startedAtMs: state.startedAtMs },
      justCompleted: true,
    };
  }
  return {
    state: { ...state, progress },
    justCompleted: false,
  };
}

export function cancelLongPress(state: LongPressState): LongPressState {
  if (state.phase === 'completed') return state;
  return createInitialLongPressState();
}

export function isLongPressActivationKey(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Spacebar';
}
