import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Loader2, ShieldAlert } from 'lucide-react';
import {
  buildPinClearSchedule,
  cancelLongPress,
  computePinSlotStates,
  createInitialLongPressState,
  getPinScreenReaderAnnouncement,
  isLongPressActivationKey,
  LONG_PRESS_DURATION_MS,
  PIN_STATUS_TEXT,
  PinVisualStatus,
  sanitizePinDigits,
  startLongPress,
  tickLongPress,
} from '../../services/sensitiveUiHelpers';

/**
 * Tracks OS/browser prefers-reduced-motion safely (SSR/Node compatible) with proper listener cleanup.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mql.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return reduced;
}

export interface AnimatedCheckBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'success' | 'gold' | 'error';
  className?: string;
}

const CHECK_SIZE_MAP = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-12 h-12',
} as const;

const CHECK_TONE_MAP = {
  success: 'text-[var(--color-income)]',
  gold: 'text-[var(--color-gold-text)] dark:text-[var(--color-gold)]',
  error: 'text-[var(--color-expense)]',
} as const;

/**
 * Calm green ring with a stroke-animated check mark (static/instant under prefers-reduced-motion).
 */
export const AnimatedCheckBadge: React.FC<AnimatedCheckBadgeProps> = ({
  size = 'md',
  tone = 'success',
  className = '',
}) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${CHECK_SIZE_MAP[size]} ${CHECK_TONE_MAP[tone]} shrink-0 ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="10.5"
        stroke="currentColor"
        strokeWidth="2"
        className="raseedi-check-ring"
      />
      <path
        d="M7.5 12.3L10.6 15.4L16.8 9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="raseedi-check-mark"
      />
    </svg>
  );
};

export interface SensitiveStatusBannerProps {
  status: 'idle' | 'loading' | 'success' | 'error' | 'attention';
  children: React.ReactNode;
  className?: string;
  testId?: string;
  shakeKey?: number;
}

/**
 * Shared calm feedback banner with icon + text (never color alone) and aria-live="polite".
 */
export const SensitiveStatusBanner: React.FC<SensitiveStatusBannerProps> = ({
  status,
  children,
  className = '',
  testId,
  shakeKey,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  if (status === 'idle') return null;

  const toneClasses =
    status === 'success'
      ? 'bg-[var(--color-income)]/10 border-[var(--color-income)]/35 text-[var(--color-income)]'
      : status === 'loading'
      ? 'bg-[var(--color-gold)]/10 border-[var(--color-gold)]/40 text-[var(--color-ink)]'
      : status === 'attention'
      ? 'bg-[var(--color-warning)]/12 border-[var(--color-warning)]/40 text-[var(--color-warning-text)]'
      : 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/35 text-[var(--color-expense)]';

  const motionClass =
    reducedMotion
      ? ''
      : status === 'error'
      ? 'animate-shake'
      : status === 'attention'
      ? 'raseedi-soft-enter'
      : '';

  return (
    <div
      key={shakeKey !== undefined ? `${status}-${shakeKey}` : status}
      role="status"
      aria-live="polite"
      data-testid={testId}
      data-sensitive-status={status}
      className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${toneClasses} ${motionClass} ${className}`}
    >
      {status === 'success' ? (
        <AnimatedCheckBadge size="sm" />
      ) : status === 'loading' ? (
        <Loader2
          className={`w-4 h-4 text-[var(--color-gold)] shrink-0 ${reducedMotion ? '' : 'animate-spin'}`}
          aria-hidden="true"
        />
      ) : status === 'attention' ? (
        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};

export interface PinSlotsInputProps {
  value: string;
  onChange?: (nextDigits: string) => void;
  length?: number;
  status?: PinVisualStatus;
  isRTL?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  readOnlyDisplay?: boolean;
  inputId?: string;
  ariaLabel?: string;
  onSubmit?: () => void;
  errorSeq?: number;
  showStatusText?: boolean;
  testId?: string;
  className?: string;
}

/**
 * Single shared PIN slots component used across wallet unlock, app lock, and set/change PIN forms.
 * - Gold frame on the current/active box
 * - Subtle scale/fade fill per digit (no bounce/flash)
 * - Green ring + drawn check + "تم التحقق" on success
 * - Single gentle shake + red frame + "جرب تاني بهدوء" on error
 * - Screen reader announces only status/count, never actual PIN digits
 */
export const PinSlotsInput: React.FC<PinSlotsInputProps> = ({
  value,
  onChange,
  length = 4,
  status = 'idle',
  isRTL = true,
  disabled = false,
  autoFocus = false,
  readOnlyDisplay = false,
  inputId,
  ariaLabel,
  onSubmit,
  errorSeq = 0,
  showStatusText = true,
  testId = 'pin-slots',
  className = '',
}) => {
  const generatedId = useId();
  const resolvedInputId = inputId || generatedId;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(readOnlyDisplay || autoFocus);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (autoFocus && !readOnlyDisplay && !disabled) {
      inputRef.current?.focus();
    }
  }, [autoFocus, readOnlyDisplay, disabled]);

  useEffect(() => {
    if (status === 'error' && !readOnlyDisplay && !disabled && value.length === 0) {
      inputRef.current?.focus();
    }
  }, [status, value.length, readOnlyDisplay, disabled]);

  const slots = computePinSlotStates({
    length,
    valueLength: value.length,
    status,
    isFocused: readOnlyDisplay ? true : isFocused,
  });

  const srAnnouncement = getPinScreenReaderAnnouncement({
    status,
    valueLength: value.length,
    maxLength: length,
    isRTL,
  });

  const handleContainerClick = () => {
    if (!readOnlyDisplay && !disabled) {
      inputRef.current?.focus();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onChange || disabled) return;
    const sanitized = sanitizePinDigits(e.target.value, length);
    onChange(sanitized);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && onSubmit && value.length === length) {
      e.preventDefault();
      onSubmit();
    }
  };

  const rowKey = status === 'error' ? `err-${errorSeq}` : 'pin-row';

  return (
    <div className={`flex flex-col items-center gap-2.5 ${className}`} data-testid={testId}>
      <div
        key={rowKey}
        dir={isRTL ? 'rtl' : 'ltr'}
        onClick={handleContainerClick}
        className={`relative flex items-center justify-center gap-3 ${
          !readOnlyDisplay && !disabled ? 'cursor-text' : ''
        } ${status === 'error' && !reducedMotion ? 'animate-shake' : ''}`}
      >
        {!readOnlyDisplay && (
          <input
            ref={inputRef}
            id={resolvedInputId}
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            value={value}
            disabled={disabled || status === 'success' || status === 'locked'}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            aria-label={ariaLabel || (isRTL ? `رمز الحماية من ${length} أرقام` : `${length}-digit PIN`)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-text disabled:cursor-not-allowed z-10"
          />
        )}

        {slots.map((slot) => {
          const frameClass =
            slot.tone === 'success'
              ? 'border-[var(--color-income)] bg-[var(--color-income)]/10'
              : slot.tone === 'error'
              ? 'border-[var(--color-expense)] bg-[var(--color-expense)]/10'
              : slot.tone === 'gold'
              ? 'border-[var(--color-gold)] ring-2 ring-[var(--color-gold)]/30 bg-[var(--color-surface)]'
              : 'border-[var(--color-line)] bg-[var(--color-surface)]';

          const dotColor =
            slot.tone === 'success'
              ? 'bg-[var(--color-income)]'
              : slot.tone === 'error'
              ? 'bg-[var(--color-expense)]'
              : 'bg-[var(--color-ink)]';

          return (
            <div
              key={slot.index}
              aria-hidden="true"
              data-pin-slot-index={slot.index}
              data-pin-slot-filled={slot.filled ? 'true' : 'false'}
              data-pin-slot-active={slot.isActive ? 'true' : 'false'}
              data-pin-slot-tone={slot.tone}
              className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center transition-[border-color,background-color,box-shadow] duration-150 ${frameClass}`}
            >
              {slot.filled ? (
                <span
                  className={`w-3 h-3 rounded-full ${dotColor} ${
                    reducedMotion ? '' : 'raseedi-pin-fill'
                  }`}
                />
              ) : slot.isActive && !disabled && status === 'idle' ? (
                <span className="w-2 h-0.5 rounded-full bg-[var(--color-gold)]/70" />
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Screen-reader polite status (never exposes actual PIN digits) */}
      <span className="sr-only" role="status" aria-live="polite" data-testid={`${testId}-sr-status`}>
        {srAnnouncement}
      </span>

      {/* Visible calm status feedback */}
      {showStatusText && status === 'success' && (
        <div
          data-testid={`${testId}-success`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-income)]"
        >
          <AnimatedCheckBadge size="sm" />
          <span>{isRTL ? PIN_STATUS_TEXT.verifiedAr : PIN_STATUS_TEXT.verifiedEn}</span>
        </div>
      )}

      {showStatusText && status === 'error' && (
        <div
          data-testid={`${testId}-error`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-expense)]"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isRTL ? PIN_STATUS_TEXT.retryAr : PIN_STATUS_TEXT.retryEn}</span>
        </div>
      )}
    </div>
  );
};

/**
 * Helper hook that executes staggered clearing of PIN digits after an error shake,
 * with automatic cleanup on unmount or cancellation.
 */
export function useStaggeredPinClear(onSetValue: (nextLen: number) => void, onDone: () => void) {
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const cancel = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const runClear = useCallback(
    (filledCount: number, reducedMotion: boolean) => {
      cancel();
      const schedule = buildPinClearSchedule(filledCount, reducedMotion);
      if (schedule.length === 0) {
        onDone();
        return;
      }
      schedule.forEach((step, idx) => {
        const isLast = idx === schedule.length - 1;
        const timerId = window.setTimeout(() => {
          if (!mountedRef.current) return;
          onSetValue(step.remainingLength);
          if (isLast) {
            timersRef.current = [];
            onDone();
          }
        }, step.delayMs);
        timersRef.current.push(timerId);
      });
    },
    [cancel, onSetValue, onDone]
  );

  return { runClear, cancel };
}

export interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  label: string;
  holdingLabel?: string;
  completedLabel?: string;
  hint?: string;
  durationMs?: number;
  isRTL?: boolean;
  disabled?: boolean;
  testId?: string;
  className?: string;
}

/**
 * Accessible long-press confirmation button for irreversible delete actions.
 * - Pointer hold OR keyboard Enter/Space hold
 * - Early release cancels safely and resets progress to 0
 * - Visible GPU-friendly progress fill + ring (static instant step under reduced motion)
 */
export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  label,
  holdingLabel,
  completedLabel,
  hint,
  durationMs = LONG_PRESS_DURATION_MS,
  isRTL = true,
  disabled = false,
  testId = 'hold-to-confirm-btn',
  className = '',
}) => {
  const [holdState, setHoldState] = useState(createInitialLongPressState);
  const stateRef = useRef(holdState);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const hintId = useId();
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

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
        onConfirm();
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [disabled, durationMs, onConfirm, stopLoop]);

  const abortHold = useCallback(() => {
    if (stateRef.current.phase !== 'holding') return;
    stopLoop();
    const reset = cancelLongPress(stateRef.current);
    stateRef.current = reset;
    if (mountedRef.current) {
      setHoldState(reset);
    }
  }, [stopLoop]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isLongPressActivationKey(e.key)) {
      e.preventDefault();
      if (!e.repeat) {
        beginHold();
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isLongPressActivationKey(e.key)) {
      e.preventDefault();
      abortHold();
    }
  };

  const isHolding = holdState.phase === 'holding';
  const isCompleted = holdState.phase === 'completed';
  const ringCircumference = 50.27;
  const ringOffset = ringCircumference * (1 - holdState.progress);

  const activeText = isCompleted
    ? completedLabel || (isRTL ? PIN_STATUS_TEXT.verifiedAr : PIN_STATUS_TEXT.verifiedEn)
    : isHolding
    ? holdingLabel || (isRTL ? 'استمر بالضغط للتأكيد...' : 'Keep holding to confirm...')
    : label;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <button
        type="button"
        data-testid={testId}
        data-hold-phase={holdState.phase}
        disabled={disabled}
        aria-describedby={hintId}
        aria-pressed={isHolding}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          beginHold();
        }}
        onPointerUp={abortHold}
        onPointerCancel={abortHold}
        onPointerLeave={abortHold}
        onBlur={abortHold}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative w-full overflow-hidden py-2.5 px-3 rounded-lg text-xs font-semibold min-h-[44px] flex items-center justify-center gap-2 select-none touch-none border transition-colors ${
          isCompleted
            ? 'bg-[var(--color-income)] border-[var(--color-income)] text-white'
            : 'bg-[var(--color-expense)]/12 border-[var(--color-expense)]/50 text-[var(--color-expense)] hover:bg-[var(--color-expense)]/18'
        } disabled:opacity-50`}
      >
        {/* GPU-friendly progress bar fill (respects RTL direction) */}
        {!isCompleted && (
          <span
            aria-hidden="true"
            className={`absolute inset-0 bg-[var(--color-expense)] ${
              isRTL ? 'origin-right' : 'origin-left'
            } ${reducedMotion ? 'opacity-20' : 'opacity-25'}`}
            style={{
              transform: `scaleX(${holdState.progress})`,
            }}
          />
        )}

        <span className="relative z-10 inline-flex items-center justify-center gap-2">
          {isCompleted ? (
            <AnimatedCheckBadge size="sm" className="text-white" />
          ) : (
            <svg
              viewBox="0 0 20 20"
              className="w-4 h-4 shrink-0 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.28"
                strokeWidth="2.2"
              />
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
          )}
          <span>{activeText}</span>
        </span>
      </button>

      <p
        id={hintId}
        className="text-[11px] text-[var(--color-muted)] text-center leading-snug"
      >
        {hint ||
          (isRTL
            ? 'اضغط مع الاستمرار للتأكيد (أو اضغط مطولاً على Enter أو Space)'
            : 'Press and hold to confirm (or hold Enter / Space)')}
      </p>

      <span className="sr-only" role="status" aria-live="polite">
        {isCompleted
          ? isRTL
            ? 'تم تأكيد الحذف'
            : 'Deletion confirmed'
          : isHolding
          ? isRTL
            ? 'جاري التأكيد، استمر بالضغط'
            : 'Confirming, keep holding'
          : ''}
      </span>
    </div>
  );
};
