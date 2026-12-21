import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { HoldToConfirmButton } from './SensitiveFeedback';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  /** When true, requires deliberate pointer or keyboard (Enter/Space) long-press to confirm. */
  requireLongPress?: boolean;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isDestructive = true,
  requireLongPress = false,
}) => {
  const { t, isRTL } = useApp();

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  return (
    <div
      data-testid="confirmation-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
    >
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl raseedi-surface-overlay p-5 text-[var(--color-ink)] raseedi-modal-enter"
      >
        <div className="flex items-center gap-3 mb-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-[var(--color-expense)]/10 text-[var(--color-expense)]'
                : 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-[var(--color-ink)] leading-snug">{title}</h3>
        </div>

        <p className="text-xs text-[var(--color-muted)] leading-relaxed whitespace-pre-line mb-5">
          {message}
        </p>

        {requireLongPress ? (
          <div className="space-y-2.5">
            <HoldToConfirmButton
              onConfirm={handleConfirm}
              label={confirmLabel || t('confirmDelete')}
              isRTL={isRTL}
              testId="confirmation-modal-confirm"
            />
            <button
              type="button"
              data-testid="confirmation-modal-cancel"
              onClick={onClose}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold raseedi-press bg-[var(--color-bg)] hover:bg-[var(--color-surface-subtle)] border border-[var(--color-line)] text-[var(--color-ink)] transition-colors min-h-[44px]"
            >
              {cancelLabel || t('cancel')}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="confirmation-modal-confirm"
              onClick={handleConfirm}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold raseedi-press transition-opacity min-h-[44px] ${
                isDestructive
                  ? 'bg-[var(--color-expense)] text-white hover:opacity-95'
                  : 'bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-95'
              }`}
            >
              {confirmLabel || t('confirmDelete')}
            </button>
            <button
              type="button"
              data-testid="confirmation-modal-cancel"
              onClick={onClose}
              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold raseedi-press bg-[var(--color-bg)] hover:bg-[var(--color-surface-subtle)] border border-[var(--color-line)] text-[var(--color-ink)] transition-colors min-h-[44px]"
            >
              {cancelLabel || t('cancel')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
