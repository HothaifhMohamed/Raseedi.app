import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  beginSaveSubmit,
  canSubmitSave,
  createSaveButtonState,
  DIRECT_DELETE_HOLD_MS,
  getDirectDeleteHoldAriaLabel,
  getDirectDeleteHoldHint,
  getSaveSuccessDelayMs,
  isImmediateKeyboardConfirmKey,
  resetSaveState,
  resolveSaveError,
  resolveSaveSuccess,
  SaveButtonPhase,
} from '../../services/microInteractions';
import {
  cancelLongPress,
  createInitialLongPressState,
  startLongPress,
  tickLongPress,
} from '../../services/sensitiveUiHelpers';
import { AnimatedCheckBadge, usePrefersReducedMotion } from './SensitiveFeedback';

/* -------------------------------------------------------------------------- */
/* 1. Save Button Hook + Shared Component                                     */
/* -------------------------------------------------------------------------- */

export interface UseSaveButtonStateResult {
  phase: SaveButtonPhase;
  isBusy: boolean;
  isSuccess: boolean;
  reducedMotion: boolean;
  /** Attempts to enter pending state; returns false if already pending/showing success. */
  begin: () => boolean;
  /**
   * Transitions pending -> success, shows the drawn check briefly,
   * then invokes `onAfterSuccess` (e.g., closing modal) and resets to idle if still mounted.
   */
  succeed: (onAfterSuccess?: () => void) => void;
  /** Transitions pending -> idle (never shows check) after an error or validation failure. */
  fail: (errorMessage?: string) => void;
  /** Immediately resets to idle (e.g., when modal opens/closes). */
  reset: () => void;
}

export function useSaveButtonState(): UseSaveButtonStateResult {
  const reducedMotion = usePrefersReducedMotion();
  const [state, setState] = useState(createSaveButtonState);
  const stateRef = useRef(state);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  const begin = useCallback(() => {
    if (!canSubmitSave(stateRef.current)) return false;
    clearTimer();
    const next = beginSaveSubmit(stateRef.current);
    stateRef.current = next;
    setState(next);
    return true;
  }, [clearTimer]);

  const succeed = useCallback(
    (onAfterSuccess?: () => void) => {
      if (stateRef.current.phase !== 'pending') {
        // Guard: never flash a check unless a real submit entered pending first
        return;
      }
      clearTimer();
      const next = resolveSaveSuccess(stateRef.current);
      stateRef.current = next;
      setState(next);

      const delayMs = getSaveSuccessDelayMs(reducedMotion);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!mountedRef.current) return;
        onAfterSuccess?.();
        const idle = resetSaveState(stateRef.current);
        stateRef.current = idle;
        if (mountedRef.current) {
          setState(idle);
        }
      }, delayMs);
    },
    [clearTimer, reducedMotion]
  );

  const fail = useCallback(
    (errorMessage?: string) => {
      clearTimer();
      const errored = resolveSaveError(stateRef.current, errorMessage);
      const idle = resetSaveState(errored);
      stateRef.current = idle;
      if (mountedRef.current) {
        setState(idle);
      }
    },
    [clearTimer]
  );

  const reset = useCallback(() => {
    clearTimer();
    const idle = resetSaveState(stateRef.current);
    stateRef.current = idle;
    if (mountedRef.current) {
      setState(idle);
    }
  }, [clearTimer]);

  return {
    phase: state.phase,
    isBusy: state.phase === 'pending' || state.phase === 'success',
    isSuccess: state.phase === 'success',
    reducedMotion,
    begin,
    succeed,
    fail,
    reset,
  };
}

export interface SaveActionButtonProps {
  phase: SaveButtonPhase;
  children: React.ReactNode;
  pendingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  type?: 'submit' | 'button';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  className?: string;
  testId?: string;
  ariaLabel?: string;
  style?: React.CSSProperties;
}

/**
 * Shared primary save action button:
 * - pending: subtle progress bar sweep + spinner + Arabic pending label, aria-busy & disabled
 * - success: brief drawn check mark (AnimatedCheckBadge, never emoji), stays disabled while settling
 * - error/idle: returns cleanly to idle with no check mark
 * - respects prefers-reduced-motion (no fill sweep animation)
 */
export const SaveActionButton: React.FC<SaveActionButtonProps> = ({
  phase,
  children,
  pendingLabel,
  successLabel,
  type = 'submit',
  onClick,
  disabled = false,
  className = '',
  testId,
  ariaLabel,
  style,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const isPending = phase === 'pending';
  const isSuccess = phase === 'success';
  const isLocked = disabled || isPending || isSuccess;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isLocked}
      aria-busy={isPending || undefined}
      aria-label={ariaLabel}
      data-testid={testId}
      data-save-phase={phase}
      style={style}
      className={`relative overflow-hidden raseedi-press ${
        isSuccess
          ? '!bg-[var(--color-income)] !text-white !opacity-100'
          : ''
      } ${className}`}
    >
      {/* Subtle GPU-composited progress sweep while saving (disabled under reduced motion) */}
      {isPending && !reducedMotion && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-white/15 raseedi-save-progress pointer-events-none"
        />
      )}

      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {isPending ? (
          <>
            <Loader2
              className={`w-4 h-4 shrink-0 ${reducedMotion ? '' : 'animate-spin'}`}
              aria-hidden="true"
            />
            <span>{pendingLabel ?? children}</span>
          </>
        ) : isSuccess ? (
          <>
            <AnimatedCheckBadge size="sm" className="text-white" />
            <span>{successLabel ?? children}</span>
          </>
        ) : (
          children
        )}
      </span>
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Direct Delete Long-Press Trigger Button                                 */
/* -------------------------------------------------------------------------- */

export interface HoldToTriggerButtonProps {
  onTrigger: () => void;
  children: React.ReactNode;
  ariaLabel: string;
  isRTL?: boolean;
  durationMs?: number;
  disabled?: boolean;
  className?: string;
  fillClassName?: string;
  title?: string;
  testId?: string;
  stopPropagation?: boolean;
}

/**
 * Press-and-hold delete trigger button (~700ms) that fills progressively and ONLY THEN
 * calls `onTrigger` to open the EXISTING confirmation/dependency/PIN protection flow.
 *
 * - Never deletes directly or bypasses ConfirmationModal / dependency checks / PIN.
 * - Releasing early / pointercancel / pointerleave / blur resets fill to 0 with no-op.
 * - Keyboard Enter / Space opens the exact same existing confirmation immediately.
 * - Touch-safe: select-none, touch-none, context-menu prevented.
 * - Reduced motion: still enforces full hold duration with instant opacity indicator (no sweep).
 */
export const HoldToTriggerButton: React.FC<HoldToTriggerButtonProps> = ({
  onTrigger,
  children,
  ariaLabel,
  isRTL = true,
  durationMs = DIRECT_DELETE_HOLD_MS,
  disabled = false,
  className = '',
  fillClassName = 'bg-[var(--color-expense)]/25',
  title,
  testId,
  stopPropagation = false,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [holdState, setHoldState] = useState(createInitialLongPressState);
  const stateRef = useRef(holdState);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopLoop();
    };
  }, [stopLoop]);

  const resetToIdle = useCallback(() => {
    stopLoop();
    const idle = createInitialLongPressState();
    stateRef.current = idle;
    if (mountedRef.current) {
      setHoldState(idle);
    }
  }, [stopLoop]);

  const beginHold = useCallback(() => {
    if (disabled || stateRef.current.phase !== 'idle') return;
    const started = startLongPress(stateRef.current, performance.now());
    stateRef.current = started;
    setHoldState(started);

    const step = () => {
      if (!mountedRef.current || stateRef.current.phase !== 'holding') return;
      const { state: next, justCompleted } = tickLongPress(
        stateRef.current,
        performance.now(),
        durationMs
      );
      stateRef.current = next;
      setHoldState(next);
      if (justCompleted) {
        stopLoop();
        onTrigger();
        // Reset cleanly so if the user cancels the confirmation modal, the button is ready again.
        resetToIdle();
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [disabled, durationMs, onTrigger, resetToIdle, stopLoop]);

  const abortHold = useCallback(() => {
    if (stateRef.current.phase !== 'holding') return;
    stopLoop();
    const cancelled = cancelLongPress(stateRef.current);
    stateRef.current = cancelled;
    if (mountedRef.current) {
      setHoldState(cancelled);
    }
  }, [stopLoop]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (stopPropagation) e.stopPropagation();
    if (disabled) return;
    if (isImmediateKeyboardConfirmKey(e.key)) {
      e.preventDefault();
      if (!e.repeat) {
        onTrigger();
      }
    }
  };

  const isHolding = holdState.phase === 'holding';
  const resolvedHint = getDirectDeleteHoldHint(isRTL);
  const resolvedAriaLabel = getDirectDeleteHoldAriaLabel(ariaLabel, isRTL);

  return (
    <button
      type="button"
      disabled={disabled}
      data-testid={testId}
      data-hold-trigger-phase={holdState.phase}
      aria-label={resolvedAriaLabel}
      aria-pressed={isHolding}
      title={title ? `${title} (${resolvedHint})` : resolvedHint}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        // Pointer hold handles mouse/touch; allow assistive/virtual-cursor click (detail === 0) to open the existing confirmation.
        if (e.detail === 0 && !disabled) {
          onTrigger();
          return;
        }
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        if (stopPropagation) e.stopPropagation();
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        beginHold();
      }}
      onPointerUp={(e) => {
        if (stopPropagation) e.stopPropagation();
        abortHold();
      }}
      onPointerCancel={(e) => {
        if (stopPropagation) e.stopPropagation();
        abortHold();
      }}
      onPointerLeave={(e) => {
        if (stopPropagation) e.stopPropagation();
        abortHold();
      }}
      onBlur={abortHold}
      onKeyDown={handleKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative overflow-hidden select-none touch-none ${className}`}
    >
      {/* Progress fill: GPU scaleX sweep normally; instant subtle opacity step under reduced motion */}
      {isHolding && (
        <span
          aria-hidden="true"
          data-testid={testId ? `${testId}-fill` : undefined}
          className={`absolute inset-0 pointer-events-none ${fillClassName} ${
            reducedMotion
              ? 'opacity-100'
              : isRTL
              ? 'origin-right'
              : 'origin-left'
          }`}
          style={
            reducedMotion
              ? undefined
              : { transform: `scaleX(${holdState.progress})` }
          }
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 w-full h-full">
        {children}
      </span>
    </button>
  );
};
