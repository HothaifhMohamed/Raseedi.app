import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastNotification: React.FC = () => {
  const { toastMessage, clearToast, isRTL } = useApp();
  const variant = toastMessage?.type || 'info';
  const isUrgent = variant === 'error' || variant === 'warning';

  useEffect(() => {
    if (!toastMessage) return;
    // Give users longer to read errors/warnings than routine confirmations
    const durationMs = isUrgent ? 7000 : 4500;
    const timer = setTimeout(() => {
      clearToast();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [toastMessage, clearToast, isUrgent]);

  if (!toastMessage) return null;

  const styles =
    variant === 'warning'
      ? 'bg-[var(--color-surface)] border-[var(--color-warning)]/65 text-[var(--color-ink)]'
      : variant === 'error'
      ? 'bg-[var(--color-surface)] border-[var(--color-expense)]/65 text-[var(--color-ink)]'
      : variant === 'success'
      ? 'bg-[var(--color-surface)] border-[var(--color-income)]/55 text-[var(--color-ink)]'
      : 'bg-[var(--color-surface)] border-[var(--color-accent)]/50 text-[var(--color-ink)]';

  // Distinct icon + color per toast variant (never relies on color alone)
  const Icon =
    variant === 'error'
      ? XCircle
      : variant === 'warning'
      ? AlertTriangle
      : variant === 'success'
      ? CheckCircle2
      : Info;

  const iconColor =
    variant === 'warning'
      ? 'text-[var(--color-warning-text)]'
      : variant === 'error'
      ? 'text-[var(--color-expense)]'
      : variant === 'success'
      ? 'text-[var(--color-income)]'
      : 'text-[var(--color-accent)]';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      aria-atomic="true"
      data-testid={`toast-${variant}`}
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`fixed top-16 inset-x-3 sm:inset-x-4 z-[80] mx-auto max-w-md flex items-center gap-2.5 p-3 sm:p-3.5 border rounded-xl shadow-xl raseedi-toast-enter ${styles}`}
    >
      <Icon className={`w-4.5 h-4.5 shrink-0 ${iconColor} ${variant === 'success' ? 'raseedi-copy-pulse' : ''}`} aria-hidden="true" />
      <p className="flex-1 text-xs font-medium leading-relaxed text-[var(--color-ink)] min-w-0">
        {toastMessage.text}
      </p>
      <button
        type="button"
        onClick={clearToast}
        aria-label={isRTL ? 'إغلاق التنبيه' : 'Dismiss notification'}
        className="p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-lg shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center raseedi-press"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
};
