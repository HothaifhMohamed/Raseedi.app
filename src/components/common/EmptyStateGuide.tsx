import React from 'react';
import { Lightbulb, CheckCircle2, Plus } from 'lucide-react';

export interface EmptyStateGuideProps {
  isRTL: boolean;
  /** Compact guidance mode props */
  tipTitleAr?: string;
  tipTitleEn?: string;
  tipsAr?: readonly string[];
  tipsEn?: readonly string[];
  /** Standalone full-card mode props */
  icon?: React.ReactNode;
  title?: string;
  description?: string;
  tips?: readonly string[];
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/**
 * Structured, genuinely helpful financial guidance block shown inside empty screens
 * so first-time users receive actionable onboarding value while keeping ads disabled.
 * Supports both compact tips-panel usage and full empty-state card usage.
 */
export const EmptyStateGuide: React.FC<EmptyStateGuideProps> = ({
  isRTL,
  tipTitleAr,
  tipTitleEn,
  tipsAr,
  tipsEn,
  icon,
  title,
  description,
  tips,
  actionLabel,
  onAction,
  className = '',
}) => {
  const resolvedTips = tips ?? (isRTL ? tipsAr : tipsEn) ?? [];
  const heading = isRTL ? tipTitleAr : tipTitleEn;

  if (title || description || icon || actionLabel) {
    return (
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className={`rounded-2xl raseedi-surface-rest p-6 text-center flex flex-col items-center space-y-4 ${className}`}
      >
        {icon && (
          <div className="w-12 h-12 rounded-2xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}

        {(title || description) && (
          <div className="space-y-1.5 max-w-sm">
            {title && (
              <h3 className="text-sm font-bold text-[var(--color-ink)]">{title}</h3>
            )}
            {description && (
              <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                {description}
              </p>
            )}
          </div>
        )}

        {resolvedTips.length > 0 && (
          <div className="w-full rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] p-3.5 text-start space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-ink)]">
              <span className="w-6 h-6 rounded-lg bg-[var(--color-gold-soft)] text-[var(--color-gold-text)] flex items-center justify-center shrink-0">
                <Lightbulb className="w-3.5 h-3.5" />
              </span>
              <span>
                {heading || (isRTL ? 'نصائح للبدء السريع' : 'Quick start tips')}
              </span>
            </div>
            <ul className="space-y-1.5">
              {resolvedTips.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-muted)]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 raseedi-gold-cta raseedi-press bg-[var(--color-accent)] hover:opacity-95 text-[var(--color-on-accent)] font-semibold rounded-xl text-xs transition-opacity min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{actionLabel}</span>
          </button>
        )}
      </div>
    );
  }

  if (resolvedTips.length === 0) return null;

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`rounded-2xl bg-[var(--color-bg)] border border-[var(--color-line)] shadow-[var(--highlight-inner-top)] p-3.5 text-start space-y-2.5 ${className}`}
    >
      <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-ink)]">
        <span className="w-6 h-6 rounded-lg bg-[var(--color-gold-soft)] text-[var(--color-gold-text)] flex items-center justify-center shrink-0">
          <Lightbulb className="w-3.5 h-3.5" />
        </span>
        <span>{heading}</span>
      </div>

      <ul className="space-y-1.5">
        {resolvedTips.map((tip, idx) => (
          <li
            key={idx}
            className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-muted)]"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
            <span>{tip}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
