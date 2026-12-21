import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getBrowserLocalStorageSafe,
  getNotificationPromptScopeId,
  NOTIFICATION_PROMPT_COPY,
  NotificationPermissionStatus,
  readNotificationPromptState,
  resolveOutcomeFromPermission,
  shouldKeepInAppRemindersEnabled,
  shouldShowNotificationPrimer,
  writeNotificationPromptState,
} from '../../services/notificationPrompt';
import {
  checkPlatformNotificationPermission,
  requestPlatformNotificationPermission,
} from '../../services/notifications';
import {
  AnimatedCheckBadge,
  SensitiveStatusBanner,
  usePrefersReducedMotion,
} from './SensitiveFeedback';
import { useAdSuppressingOverlay } from '../../hooks/useAdSuppressingOverlay';

interface NotificationPermissionPromptProps {
  isMainShellReady: boolean;
}

type PromptPhase = 'hidden' | 'prompt' | 'requesting' | 'granted' | 'info';

/**
 * Calm, non-blocking in-app notification pre-permission primer.
 *
 * - Never shown on cold start/landing/onboarding.
 * - Shown once per user/guest account only when triggered by:
 *   (a) the user's first saved expense, OR
 *   (b) opening the notifications/reminders center or debts due-dates screen.
 * - Never shown if OS/browser permission is already granted, denied, or unsupported.
 * - Primary button invokes the real platform permission prompt in the exact same tap.
 * - Denying, dismissing, or lacking support keeps all in-app reminders fully active.
 */
export const NotificationPermissionPrompt: React.FC<NotificationPermissionPromptProps> = ({
  isMainShellReady,
}) => {
  const {
    user,
    isAddModalOpen,
    undoAction,
    settings,
    updateSettings,
    notificationPromptTrigger,
    clearNotificationPromptTrigger,
    isRTL,
  } = useApp();

  const titleId = useId();
  const descId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const copy = isRTL ? NOTIFICATION_PROMPT_COPY.ar : NOTIFICATION_PROMPT_COPY.en;
  const scopeId = getNotificationPromptScopeId(user?.isLoggedIn ? user.id : null);

  const [phase, setPhase] = useState<PromptPhase>('hidden');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'success' | 'attention'>('attention');

  const cardRef = useRef<HTMLDivElement>(null);
  const autoCloseTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const prevScopeRef = useRef(scopeId);
  const activeTriggerRef = useRef<typeof notificationPromptTrigger>(null);

  const clearAutoCloseTimer = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAutoCloseTimer();
    };
  }, [clearAutoCloseTimer]);

  // Isolate state immediately on account switch or guest/signed-in transition
  useEffect(() => {
    if (prevScopeRef.current !== scopeId) {
      prevScopeRef.current = scopeId;
      clearAutoCloseTimer();
      setPhase('hidden');
      setStatusMessage('');
      activeTriggerRef.current = null;
      clearNotificationPromptTrigger();
    }
  }, [scopeId, clearAutoCloseTimer, clearNotificationPromptTrigger]);

  // Evaluate eligibility only after an explicit qualifying trigger occurs
  useEffect(() => {
    if (!notificationPromptTrigger || !isMainShellReady) return;
    // Wait until the transaction modal closes (and any undo bar clears) so we never cover confirmations
    if (isAddModalOpen || undoAction) return;
    if (phase !== 'hidden') return;

    let cancelled = false;
    const requestedTrigger = notificationPromptTrigger;

    const evaluate = async () => {
      const storage = getBrowserLocalStorageSafe();
      const record = readNotificationPromptState(storage, scopeId);
      const permissionStatus: NotificationPermissionStatus =
        await checkPlatformNotificationPermission();

      if (cancelled || !mountedRef.current) return;

      const eligible = shouldShowNotificationPrimer({
        record,
        permissionStatus,
        hasTriggerFired: Boolean(requestedTrigger),
        isMainShellReady,
      });

      if (!eligible) {
        // Respect existing OS/browser state silently — never re-prompt or overwrite user choice
        clearNotificationPromptTrigger();
        return;
      }

      // Persist "shown" immediately so the primer shows at most once for this user scope
      activeTriggerRef.current = requestedTrigger;
      writeNotificationPromptState(storage, scopeId, {
        shown: true,
        outcome: 'shown',
        trigger: requestedTrigger,
        updatedAt: Date.now(),
      });
      setStatusMessage('');
      setPhase('prompt');
    };

    void evaluate();

    return () => {
      cancelled = true;
    };
  }, [
    notificationPromptTrigger,
    isMainShellReady,
    isAddModalOpen,
    undoAction,
    phase,
    scopeId,
    clearNotificationPromptTrigger,
  ]);

  const isVisible = phase !== 'hidden';
  useAdSuppressingOverlay('notification-permission-prompt', isVisible);

  // Move focus gently onto the non-modal card for keyboard/screen-reader accessibility without trapping focus
  useEffect(() => {
    if (phase === 'prompt' && cardRef.current) {
      cardRef.current.focus({ preventScroll: true });
    }
  }, [phase]);

  const closePrompt = useCallback(() => {
    clearAutoCloseTimer();
    setPhase('hidden');
    setStatusMessage('');
    activeTriggerRef.current = null;
    clearNotificationPromptTrigger();
  }, [clearAutoCloseTimer, clearNotificationPromptTrigger]);

  const scheduleAutoClose = useCallback(
    (delayMs: number) => {
      clearAutoCloseTimer();
      autoCloseTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        closePrompt();
      }, delayMs);
    },
    [clearAutoCloseTimer, closePrompt]
  );

  const handleDismiss = useCallback(() => {
    const storage = getBrowserLocalStorageSafe();
    writeNotificationPromptState(storage, scopeId, {
      shown: true,
      outcome: 'dismissed',
      ...(activeTriggerRef.current ? { trigger: activeTriggerRef.current } : {}),
      updatedAt: Date.now(),
    });
    // Keep in-app reminders fully active
    if (shouldKeepInAppRemindersEnabled('default') && settings.notificationsEnabled === undefined) {
      updateSettings({ notificationsEnabled: true });
    }
    setStatusTone('attention');
    setStatusMessage(copy.dismissedNote);
    setPhase('info');
    scheduleAutoClose(reducedMotion ? 1600 : 2200);
  }, [
    scopeId,
    settings.notificationsEnabled,
    updateSettings,
    copy.dismissedNote,
    scheduleAutoClose,
    reducedMotion,
  ]);

  // Escape key dismisses cleanly when visible in prompt state
  useEffect(() => {
    if (phase !== 'prompt' && phase !== 'info') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (phase === 'prompt') {
          handleDismiss();
        } else {
          closePrompt();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleDismiss, closePrompt]);

  // One-tap permission request — directly calls the platform permission API in this click handler
  const handleEnableClick = useCallback(() => {
    if (phase !== 'prompt') return;
    const permissionPromise = requestPlatformNotificationPermission();
    setPhase('requesting');

    permissionPromise
      .then((result) => {
        if (!mountedRef.current) return;
        const storage = getBrowserLocalStorageSafe();
        const outcome = resolveOutcomeFromPermission(result);
        writeNotificationPromptState(storage, scopeId, {
          shown: true,
          outcome,
          ...(activeTriggerRef.current ? { trigger: activeTriggerRef.current } : {}),
          updatedAt: Date.now(),
        });

        if (result === 'granted') {
          if (!settings.notificationsEnabled) {
            updateSettings({ notificationsEnabled: true });
          }
          setStatusTone('success');
          setStatusMessage(copy.grantedStatus);
          setPhase('granted');
          scheduleAutoClose(reducedMotion ? 1400 : 1800);
          return;
        }

        // Denied, unsupported, or closed without deciding: keep in-app reminders working normally
        setStatusTone('attention');
        setStatusMessage(
          result === 'unsupported'
            ? copy.unsupportedNote
            : result === 'denied'
            ? copy.deniedNote
            : copy.dismissedNote
        );
        setPhase('info');
        scheduleAutoClose(reducedMotion ? 3200 : 4200);
      })
      .catch(() => {
        if (!mountedRef.current) return;
        const storage = getBrowserLocalStorageSafe();
        writeNotificationPromptState(storage, scopeId, {
          shown: true,
          outcome: 'denied',
          ...(activeTriggerRef.current ? { trigger: activeTriggerRef.current } : {}),
          updatedAt: Date.now(),
        });
        setStatusTone('attention');
        setStatusMessage(copy.deniedNote);
        setPhase('info');
        scheduleAutoClose(reducedMotion ? 3200 : 4200);
      });
  }, [
    phase,
    scopeId,
    settings.notificationsEnabled,
    updateSettings,
    copy.grantedStatus,
    copy.unsupportedNote,
    copy.deniedNote,
    copy.dismissedNote,
    scheduleAutoClose,
    reducedMotion,
  ]);

  if (!isVisible) return null;

  return (
    <div
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] inset-x-3 sm:inset-x-4 z-[55] flex justify-center pointer-events-none"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        role={phase === 'prompt' || phase === 'requesting' ? 'dialog' : 'status'}
        aria-modal="false"
        aria-labelledby={phase === 'prompt' || phase === 'requesting' ? titleId : undefined}
        aria-describedby={phase === 'prompt' || phase === 'requesting' ? descId : undefined}
        aria-live="polite"
        data-testid="notification-permission-prompt"
        className={`pointer-events-auto w-full max-w-md rounded-2xl raseedi-surface-overlay border-[var(--color-gold)]/45 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)] ${
          reducedMotion ? '' : 'raseedi-soft-enter'
        }`}
      >
        {(phase === 'prompt' || phase === 'requesting') && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--color-gold)]/15 border border-[var(--color-gold)]/30 text-[var(--color-gold-text)] flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3
                    id={titleId}
                    className="font-title text-sm font-bold text-[var(--color-ink)] leading-snug"
                  >
                    {copy.title}
                  </h3>
                  <p
                    id={descId}
                    className="text-xs text-[var(--color-muted)] leading-relaxed"
                  >
                    {copy.body}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                disabled={phase === 'requesting'}
                aria-label={copy.closeLabel}
                className="p-1.5 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] disabled:opacity-40 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                data-testid="notification-prompt-enable-btn"
                onClick={handleEnableClick}
                disabled={phase === 'requesting'}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl raseedi-gold-cta raseedi-press bg-[var(--color-accent)] hover:opacity-95 disabled:opacity-65 text-[var(--color-on-accent)] text-xs font-bold transition-opacity flex items-center justify-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {phase === 'requesting' ? copy.enablingAction : copy.primaryAction}
                </span>
              </button>
              <button
                type="button"
                data-testid="notification-prompt-dismiss-btn"
                onClick={handleDismiss}
                disabled={phase === 'requesting'}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] hover:border-[var(--color-gold)]/50 text-[var(--color-muted)] hover:text-[var(--color-ink)] disabled:opacity-40 text-xs font-semibold raseedi-press transition-colors whitespace-nowrap"
              >
                {copy.dismissAction}
              </button>
            </div>
          </div>
        )}

        {phase === 'granted' && (
          <div className="flex items-center gap-2.5 text-xs font-bold text-[var(--color-income)]">
            <AnimatedCheckBadge size="md" />
            <span>{statusMessage}</span>
          </div>
        )}

        {phase === 'info' && (
          <div className="flex items-start gap-2">
            <SensitiveStatusBanner
              status={statusTone}
              className="flex-1 border-0 bg-transparent p-0"
              testId="notification-prompt-info-banner"
            >
              <span className="leading-relaxed">{statusMessage}</span>
            </SensitiveStatusBanner>
            <button
              type="button"
              onClick={closePrompt}
              aria-label={copy.closeLabel}
              className="p-1 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] min-h-[32px] min-w-[32px] flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
