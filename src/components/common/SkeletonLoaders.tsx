import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Calm, layout-stable loading skeletons matched to Raseedi's exact tokens.
 * Uses opacity-only pulse (.raseedi-skeleton-pulse) — NEVER infinite shimmer sweep.
 * Static under prefers-reduced-motion: reduce.
 */

function detectIsRTL(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit;
  if (typeof document !== 'undefined') {
    return document.documentElement.dir !== 'ltr';
  }
  return true;
}

export const TableRowsSkeleton: React.FC<{ rows?: number; isRTL?: boolean; label?: string }> = ({
  rows = 4,
  isRTL,
  label,
}) => {
  const rtl = detectIsRTL(isRTL);
  const text = label || (rtl ? 'جاري تحميل السجلات...' : 'Loading records...');
  return (
    <div
      data-testid="table-rows-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-2.5"
    >
      <span className="sr-only">{text}</span>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] flex items-center justify-between gap-3 raseedi-skeleton-pulse"
        >
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-3.5 w-2/5 rounded bg-[var(--color-line)]/80" />
            <div className="h-2.5 w-3/5 rounded bg-[var(--color-line)]/60" />
          </div>
          <div className="h-6 w-16 rounded-lg bg-[var(--color-line)]/75 shrink-0" />
        </div>
      ))}
    </div>
  );
};

export const DashboardSkeleton: React.FC<{ isRTL?: boolean }> = ({ isRTL }) => {
  const rtl = detectIsRTL(isRTL);
  return (
    <div
      data-testid="dashboard-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-28 space-y-4"
    >
      <span className="sr-only">
        {rtl ? 'جاري تحميل لوحة التحكم...' : 'Loading dashboard...'}
      </span>
      {/* Balance card placeholder matching real height to prevent layout shift */}
      <div
        aria-hidden="true"
        className="rounded-2xl p-5 raseedi-surface-rest space-y-3 min-h-[140px] raseedi-skeleton-pulse"
      >
        <div className="h-3 w-24 rounded bg-[var(--color-line)]/80" />
        <div className="h-7 w-44 rounded-lg bg-[var(--color-line)]" />
        <div className="flex gap-3 pt-2">
          <div className="h-8 flex-1 rounded-xl bg-[var(--color-line)]/65" />
          <div className="h-8 flex-1 rounded-xl bg-[var(--color-line)]/65" />
        </div>
      </div>

      {/* Recent rows placeholder */}
      <div className="rounded-2xl p-4 raseedi-surface-rest space-y-3">
        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--color-accent)] shrink-0" aria-hidden="true" />
          <span className="font-semibold">
            {rtl ? 'جاري تجهيز الأرصدة والتدفق المالي...' : 'Preparing balances and cashflow summary...'}
          </span>
        </div>
        <div aria-hidden="true" className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-3 py-2 border-t border-[var(--color-line)]/60 raseedi-skeleton-pulse"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg bg-[var(--color-line)]/75 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-1/3 rounded bg-[var(--color-line)]/80" />
                  <div className="h-2.5 w-1/2 rounded bg-[var(--color-line)]/55" />
                </div>
              </div>
              <div className="h-3.5 w-16 rounded bg-[var(--color-line)]/80 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TransactionsListSkeleton: React.FC<{ isRTL?: boolean }> = ({ isRTL }) => {
  const rtl = detectIsRTL(isRTL);
  return (
    <div
      data-testid="transactions-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-28 space-y-3"
    >
      <div className="w-full rounded-2xl p-4 raseedi-surface-rest space-y-3">
        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--color-accent)] shrink-0" aria-hidden="true" />
          <span className="font-semibold">
            {rtl ? 'جاري تحميل المعاملات...' : 'Loading transactions...'}
          </span>
        </div>
        <div aria-hidden="true" className="space-y-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-3 py-2 border-t border-[var(--color-line)]/60 raseedi-skeleton-pulse"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-[var(--color-line)]/75 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-2/5 rounded bg-[var(--color-line)]/80" />
                  <div className="h-2.5 w-1/4 rounded bg-[var(--color-line)]/55" />
                </div>
              </div>
              <div className="h-3.5 w-16 rounded bg-[var(--color-line)]/80 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ModalOverlaySkeleton: React.FC<{ isRTL?: boolean; label?: string }> = ({
  isRTL,
  label,
}) => {
  const rtl = detectIsRTL(isRTL);
  const title = label || (rtl ? 'جاري التحميل...' : 'Loading...');
  return (
    <div
      data-testid="modal-loading-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 raseedi-backdrop-fade"
    >
      <div className="w-full max-w-xs rounded-2xl raseedi-surface-overlay px-6 py-7 flex flex-col items-center justify-center gap-3 text-center raseedi-modal-enter">
        <div className="w-11 h-11 rounded-2xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] border border-[var(--color-accent)]/20 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold text-[var(--color-ink)]">{title}</p>
        <p className="text-xs text-[var(--color-muted)]">
          {rtl ? 'يرجى الانتظار لحظة' : 'Please wait a moment'}
        </p>
      </div>
    </div>
  );
};

export const InlineSectionSkeleton: React.FC<{ isRTL?: boolean; label?: string }> = ({
  isRTL,
  label,
}) => {
  const rtl = detectIsRTL(isRTL);
  const title = label || (rtl ? 'جاري التحميل...' : 'Loading...');
  return (
    <div
      data-testid="inline-loading-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="p-4 min-h-[220px]"
    >
      <div className="w-full rounded-2xl raseedi-surface-rest p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)] shrink-0" aria-hidden="true" />
          <span className="font-bold text-[var(--color-ink)]">{title}</span>
        </div>
        <div aria-hidden="true" className="space-y-2.5 raseedi-skeleton-pulse">
          <div className="h-3.5 w-3/4 rounded bg-[var(--color-line)]/80" />
          <div className="h-3.5 w-1/2 rounded bg-[var(--color-line)]/65" />
          <div className="h-10 w-full rounded-xl bg-[var(--color-line)]/55" />
        </div>
      </div>
    </div>
  );
};
