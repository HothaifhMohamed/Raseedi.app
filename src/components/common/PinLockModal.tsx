import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Delete, ShieldAlert, Fingerprint } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { resolveBiometricLockAction } from '../../services/androidPlatform';
import {
  checkNativeBiometricAvailable,
  isNativeAndroidOrCapacitor,
  verifyNativeBiometric,
} from '../../services/nativeShell';
import {
  verifyPin,
  getPinLockoutState,
  recordFailedPinAttempt,
  resetPinLockout,
  PinLockoutState,
} from '../../services/security';
import {
  getPinSuccessDisplayMs,
  PIN_STATUS_TEXT,
  PinVisualStatus,
  sanitizePinDigits,
} from '../../services/sensitiveUiHelpers';
import {
  PinSlotsInput,
  usePrefersReducedMotion,
  useStaggeredPinClear,
} from './SensitiveFeedback';

interface PinLockModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onCancel?: () => void;
  title?: string;
  lockoutKey?: string;
  expectedPin?: string;
  expectedPinHash?: string;
  expectedPinSalt?: string;
  onVerify?: (enteredPin: string) => Promise<boolean> | boolean;
  allowBiometric?: boolean;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  isOpen,
  onSuccess,
  onCancel,
  title,
  lockoutKey = 'app-pin',
  expectedPin,
  expectedPinHash,
  expectedPinSalt,
  onVerify,
  allowBiometric = false,
}) => {
  const [pin, setPin] = useState('');
  const [visualStatus, setVisualStatus] = useState<PinVisualStatus>('idle');
  const [errorSeq, setErrorSeq] = useState(0);
  const [lockout, setLockout] = useState<PinLockoutState>(() => getPinLockoutState(lockoutKey));
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricFallbackToPin, setBiometricFallbackToPin] = useState(false);
  const [biometricInProgress, setBiometricInProgress] = useState(false);
  const biometricAutoAttemptedRef = useRef(false);
  const { settings, t } = useApp();
  const isEnglish = settings.language === 'en';
  const isRTL = !isEnglish;
  const reducedMotion = usePrefersReducedMotion();

  const mountedRef = useRef(true);
  const successTimerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const clearSuccessTimer = useCallback(() => {
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  const handleSetClearedLength = useCallback((nextLen: number) => {
    setPin((prev) => prev.slice(0, nextLen));
  }, []);

  const handleClearComplete = useCallback(() => {
    if (!mountedRef.current) return;
    setVisualStatus((prev) => (prev === 'error' ? 'idle' : prev));
    dialogRef.current?.focus();
  }, []);

  const { runClear, cancel: cancelClear } = useStaggeredPinClear(
    handleSetClearedLength,
    handleClearComplete
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearSuccessTimer();
      cancelClear();
    };
  }, [clearSuccessTimer, cancelClear]);

  useEffect(() => {
    if (!isOpen) {
      clearSuccessTimer();
      cancelClear();
      return;
    }
    const current = getPinLockoutState(lockoutKey);
    setLockout(current);
    setPin('');
    setVisualStatus(current.isLocked ? 'locked' : 'idle');
    setErrorSeq(0);
    setBiometricFallbackToPin(false);
    setBiometricInProgress(false);
    biometricAutoAttemptedRef.current = false;

    if (allowBiometric && isNativeAndroidOrCapacitor() && settings.isAppLockEnabled && settings.isBiometricUnlockEnabled) {
      let cancelled = false;
      void checkNativeBiometricAvailable().then((avail) => {
        if (cancelled || !mountedRef.current) return;
        setBiometricAvailable(avail);
      });
      window.setTimeout(() => {
        if (mountedRef.current) {
          dialogRef.current?.focus();
        }
      }, 0);
      return () => {
        cancelled = true;
      };
    }

    setBiometricAvailable(false);
    window.setTimeout(() => {
      if (mountedRef.current) {
        dialogRef.current?.focus();
      }
    }, 0);
  }, [isOpen, lockoutKey, clearSuccessTimer, cancelClear, allowBiometric, settings.isAppLockEnabled, settings.isBiometricUnlockEnabled]);

  const handleTriggerBiometric = useCallback(async () => {
    if (biometricInProgress || lockout.isLocked || visualStatus === 'success') return;
    setBiometricInProgress(true);
    try {
      const result = await verifyNativeBiometric({
        title: isRTL ? 'فتح قفل رَصِيدِي' : 'Unlock Raseedi',
        reason: isRTL ? 'تحقق بهويتك لفتح التطبيق' : 'Verify your identity to unlock Raseedi',
        negativeButtonText: isRTL ? 'استخدام رمز PIN' : 'Use PIN',
      });
      if (!mountedRef.current) return;
      if (result.verified) {
        resetPinLockout(lockoutKey);
        setLockout(getPinLockoutState(lockoutKey));
        setVisualStatus('success');
        clearSuccessTimer();
        successTimerRef.current = window.setTimeout(() => {
          successTimerRef.current = null;
          if (!mountedRef.current) return;
          onSuccess();
          setPin('');
          setVisualStatus('idle');
        }, getPinSuccessDisplayMs(reducedMotion));
      } else {
        // Any cancel, error, or enrollment change silently falls back to PIN without counting against PIN lockout
        setBiometricFallbackToPin(true);
      }
    } finally {
      if (mountedRef.current) {
        setBiometricInProgress(false);
      }
    }
  }, [biometricInProgress, lockout.isLocked, visualStatus, isRTL, lockoutKey, clearSuccessTimer, onSuccess, reducedMotion]);

  const biometricAction = allowBiometric
    ? resolveBiometricLockAction({
        isNative: isNativeAndroidOrCapacitor(),
        isPinEnabled: Boolean(settings.isAppLockEnabled),
        isBiometricEnabled: Boolean(settings.isBiometricUnlockEnabled),
        isBiometricAvailable: biometricAvailable,
        biometricFailedOrUnavailable: biometricFallbackToPin,
        isPinLockedOut: lockout.isLocked,
      })
    : 'pin_only';

  useEffect(() => {
    if (!isOpen || biometricAction !== 'offer_biometric' || biometricAutoAttemptedRef.current) return;
    biometricAutoAttemptedRef.current = true;
    void handleTriggerBiometric();
  }, [isOpen, biometricAction, handleTriggerBiometric]);

  useEffect(() => {
    if (!isOpen || !lockout.isLocked) return;
    setVisualStatus('locked');
    const timer = window.setInterval(() => {
      const next = getPinLockoutState(lockoutKey);
      setLockout(next);
      if (!next.isLocked) {
        setVisualStatus('idle');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lockout.isLocked, lockoutKey]);

  const submitPin = useCallback(
    async (nextPin: string) => {
      setVisualStatus('verifying');
      let isValid = false;

      try {
        if (onVerify) {
          isValid = await onVerify(nextPin);
        } else if (expectedPinHash) {
          isValid = await verifyPin(nextPin, expectedPinHash, expectedPinSalt);
        } else if (expectedPin) {
          isValid = await verifyPin(nextPin, expectedPin, expectedPinSalt);
        } else if (settings.appPin) {
          isValid = await verifyPin(nextPin, settings.appPin, settings.appPinSalt);
        }
      } catch (err) {
        console.error('Error verifying PIN:', err);
        isValid = false;
      }

      if (!mountedRef.current) return;

      if (isValid) {
        resetPinLockout(lockoutKey);
        setLockout(getPinLockoutState(lockoutKey));
        setVisualStatus('success');
        clearSuccessTimer();
        successTimerRef.current = window.setTimeout(() => {
          successTimerRef.current = null;
          if (!mountedRef.current) return;
          onSuccess();
          setPin('');
          setVisualStatus('idle');
        }, getPinSuccessDisplayMs(reducedMotion));
      } else {
        const nextLock = recordFailedPinAttempt(lockoutKey);
        setLockout(nextLock);
        setErrorSeq((s) => s + 1);
        setVisualStatus(nextLock.isLocked ? 'locked' : 'error');
        runClear(nextPin.length, reducedMotion);
      }
    },
    [
      onVerify,
      expectedPinHash,
      expectedPin,
      expectedPinSalt,
      settings.appPin,
      settings.appPinSalt,
      lockoutKey,
      onSuccess,
      clearSuccessTimer,
      runClear,
      reducedMotion,
    ]
  );

  const handleDigit = useCallback(
    async (digit: string) => {
      const currentLock = getPinLockoutState(lockoutKey);
      if (currentLock.isLocked) {
        setLockout(currentLock);
        setVisualStatus('locked');
        return;
      }
      if (visualStatus === 'verifying' || visualStatus === 'success' || pin.length >= 4) return;

      if (visualStatus === 'error') {
        cancelClear();
        setVisualStatus('idle');
      }

      const nextPin = (visualStatus === 'error' ? '' : pin) + digit;
      setPin(nextPin);

      if (nextPin.length === 4) {
        await submitPin(nextPin);
      }
    },
    [lockoutKey, visualStatus, pin, cancelClear, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (visualStatus === 'verifying' || visualStatus === 'success' || lockout.isLocked) return;
    if (visualStatus === 'error') {
      cancelClear();
      setVisualStatus('idle');
    }
    setPin((prev) => prev.slice(0, -1));
  }, [visualStatus, lockout.isLocked, cancelClear]);

  // Physical keyboard + paste support alongside on-screen keypad
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCancel && visualStatus !== 'verifying') {
        e.preventDefault();
        onCancel();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const cleaned = sanitizePinDigits(e.key, 1);
      if (cleaned.length === 1) {
        e.preventDefault();
        void handleDigit(cleaned);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      if (visualStatus === 'verifying' || visualStatus === 'success' || lockout.isLocked) return;
      const raw = e.clipboardData?.getData('text') || '';
      const pasted = sanitizePinDigits(raw, 4);
      if (!pasted) return;
      e.preventDefault();
      cancelClear();
      setVisualStatus('idle');
      setPin(pasted);
      if (pasted.length === 4) {
        void submitPin(pasted);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [isOpen, onCancel, visualStatus, lockout.isLocked, handleBackspace, handleDigit, cancelClear, submitPin]);

  if (!isOpen) return null;

  const isKeypadDisabled =
    visualStatus === 'verifying' || visualStatus === 'success' || lockout.isLocked;
  const effectiveStatus: PinVisualStatus = lockout.isLocked ? 'locked' : visualStatus;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-bg)] p-4"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title || t('enterPin')}
        className="w-full max-w-xs flex flex-col items-center text-center focus:outline-none"
      >
        <div
          className={`w-16 h-16 rounded-2xl border flex items-center justify-center mb-4 transition-colors duration-200 ${
            lockout.isLocked || effectiveStatus === 'error'
              ? 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/35 text-[var(--color-expense)]'
              : effectiveStatus === 'success'
              ? 'bg-[var(--color-income)]/10 border-[var(--color-income)]/35 text-[var(--color-income)]'
              : 'bg-[var(--color-gold)]/10 border-[var(--color-gold)]/30 text-[var(--color-gold-text)] dark:text-[var(--color-gold)]'
          }`}
        >
          <Lock className="w-8 h-8" aria-hidden="true" />
        </div>

        <h2 className="text-lg font-bold text-[var(--color-ink)] mb-1">
          {title || t('enterPin')}
        </h2>
        <p className="text-xs text-[var(--color-muted)] mb-5">
          {lockout.isLocked
            ? isEnglish
              ? `Too many failed attempts. Try again in ${lockout.remainingLockSeconds}s`
              : `تم إيقاف المحاولة مؤقتاً لكثرة الأخطاء. انتظر ${lockout.remainingLockSeconds} ثانية`
            : isEnglish
            ? 'Enter your 4-digit security PIN'
            : 'أدخل رمز الحماية المكون من 4 أرقام'}
        </p>

        {allowBiometric && biometricAction === 'offer_biometric' && (
          <button
            type="button"
            data-testid="pin-lock-biometric-btn"
            disabled={biometricInProgress}
            onClick={() => void handleTriggerBiometric()}
            className="w-full min-h-[44px] mb-3 px-4 py-2 rounded-xl bg-[var(--color-accent)]/12 border border-[var(--color-accent)]/35 hover:border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Fingerprint className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isRTL ? 'فتح بالبصمة' : 'Unlock with Biometrics'}</span>
          </button>
        )}

        {/* Shared PIN Slots (dots fill sequentially, gold active frame, green check, gentle shake + red clear) */}
        <PinSlotsInput
          value={pin}
          length={4}
          status={effectiveStatus}
          isRTL={isRTL}
          readOnlyDisplay
          errorSeq={errorSeq}
          showStatusText={false}
          testId="pin-lock-slots"
          className="mb-4"
        />

        {/* Reserve steady height to prevent layout shift across idle / success / error */}
        <div className="min-h-[38px] mb-3 flex items-center justify-center">
          {lockout.isLocked ? (
            <div className="flex items-center gap-1.5 text-xs text-[var(--color-expense)] font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-expense)]/10 border border-[var(--color-expense)]/25">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isEnglish
                  ? `Locked for ${lockout.remainingLockSeconds} seconds`
                  : `مقفل لمدة ${lockout.remainingLockSeconds} ثانية`}
              </span>
            </div>
          ) : effectiveStatus === 'success' ? (
            <div
              data-testid="pin-lock-success-status"
              className="flex items-center gap-1.5 text-xs text-[var(--color-income)] font-bold px-3 py-1.5 rounded-lg bg-[var(--color-income)]/10 border border-[var(--color-income)]/30"
            >
              <span className="inline-flex w-4 h-4 items-center justify-center" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
                  <circle cx="12" cy="12" r="10.5" stroke="currentColor" strokeWidth="2" className="raseedi-check-ring" />
                  <path d="M7.5 12.3L10.6 15.4L16.8 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="raseedi-check-mark" />
                </svg>
              </span>
              <span>{isRTL ? PIN_STATUS_TEXT.verifiedAr : PIN_STATUS_TEXT.verifiedEn}</span>
            </div>
          ) : effectiveStatus === 'error' ? (
            <div
              data-testid="pin-lock-error-status"
              className="flex items-center gap-1.5 text-xs text-[var(--color-expense)] font-semibold"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isRTL ? PIN_STATUS_TEXT.retryAr : PIN_STATUS_TEXT.retryEn} —{' '}
                {isEnglish
                  ? `${lockout.attemptsRemaining} tries left`
                  : `متبقي ${lockout.attemptsRemaining} محاولات`}
              </span>
            </div>
          ) : null}
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full" dir="ltr">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => void handleDigit(digit)}
              disabled={isKeypadDisabled}
              className="h-14 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-xl font-bold text-[var(--color-ink)] hover:border-[var(--color-gold)]/60 hover:bg-[var(--color-bg)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {digit}
            </button>
          ))}
          <div className="flex items-center justify-center">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] py-3 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                {t('cancel')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleDigit('0')}
            disabled={isKeypadDisabled}
            className="h-14 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-xl font-bold text-[var(--color-ink)] hover:border-[var(--color-gold)]/60 hover:bg-[var(--color-bg)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            disabled={isKeypadDisabled}
            className="h-14 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-bg)] transition-colors flex items-center justify-center min-h-[44px] disabled:opacity-45 disabled:cursor-not-allowed"
            aria-label={isRTL ? 'مسح رقم' : 'Backspace'}
          >
            <Delete className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
