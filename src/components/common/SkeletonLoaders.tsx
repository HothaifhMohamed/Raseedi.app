import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Lightweight, cohesive Loading States matched to Raseedi's exact design tokens
 * (--color-surface, --color-bg, --color-line, --color-accent) with explicit spinner
 * and bilingual loading feedback to eliminate blank gray rectangle flashes during
 * workspace switches and lazy-loaded modals/views.
 */

function detectIsRTL(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit;
  if (typeof document !== 'undefined') {
    return document.documentElement.dir !== 'ltr';
  }
  return true;
}

export const DashboardSkeleton: React.FC<{ isRTL?: boolean }> = ({ isRTL }) => {
  const rtl = detectIsRTL(isRTL);
  return (
    <div
      data-testid="dashboard-skeleton"
      dir={rtl ? 'rtl' : 'ltr'}
      aria-busy="true"
      className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-28 space-y-4"
    >
      <div className="rounded-2xl p-6 bg-[var(--color-surface)] border border-[var(--color-line)] flex flex-col items-center justify-center gap-3 text-center shadow-xs">
        <div className="w-10 h-10 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--color-ink)]">
            {rtl ? 'جاري تحميل لوحة التحكم...' : 'Loading dashboard...'}
          </p>
          <p className="text-[11px] text-[var(--color-muted)]">
            {rtl ? 'يتم تجهيز الأرصدة والتدفق المالي بدقة' : 'Preparing balances and cashflow summary'}
          </p>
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
      aria-busy="true"
      className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-28 flex items-start justify-center"
    >
      <div className="w-full rounded-2xl p-6 bg-[var(--color-surface)] border border-[var(--color-line)] flex flex-col items-center justify-center gap-3 text-center shadow-xs">
        <div className="w-10 h-10 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--color-ink)]">
            {rtl ? 'جاري تحميل المعاملات...' : 'Loading transactions...'}
          </p>
          <p className="text-[11px] text-[var(--color-muted)]">
            {rtl ? 'يتم فرز السجل المالي حسب التاريخ' : 'Organizing your financial ledger by date'}
          </p>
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
      aria-busy="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-xs rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] px-6 py-7 shadow-xl flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-11 h-11 rounded-2xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] border border-[var(--color-accent)]/20 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <p className="text-xs font-bold text-[var(--color-ink)]">{title}</p>
        <p className="text-[11px] text-[var(--color-muted)]">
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
      aria-busy="true"
      className="p-4 flex items-center justify-center min-h-[220px]"
    >
      <div className="w-full rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] px-5 py-7 flex flex-col items-center justify-center gap-2.5 text-center shadow-xs">
        <div className="w-10 h-10 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <p className="text-xs font-bold text-[var(--color-ink)]">{title}</p>
      </div>
    </div>
  );
};
