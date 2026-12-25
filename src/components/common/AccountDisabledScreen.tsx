import React from 'react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface AccountDisabledScreenProps {
  reason?: string | null;
  onSignOut: () => void;
  isRTL?: boolean;
}

/**
 * Calm Arabic-first blocked account screen shown when the server enforces
 * `disabled === true` for the authenticated user account.
 */
export const AccountDisabledScreen: React.FC<AccountDisabledScreenProps> = ({
  reason,
  onSignOut,
  isRTL = true,
}) => {
  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      data-testid="account-disabled-screen"
      className="min-h-dvh bg-[var(--color-bg)] text-[var(--color-ink)] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] raseedi-surface-raised p-6 sm:p-7 space-y-5 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-[var(--color-gold)]/35 bg-[var(--color-bg)]">
            <BrandLogo className="w-full h-full" title={isRTL ? 'رَصِيدِي' : 'Raseedi'} />
          </div>
          <div className="w-11 h-11 rounded-xl bg-[var(--color-expense)]/10 text-[var(--color-expense)] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-title text-lg font-bold text-[var(--color-ink)]">
            {isRTL ? 'تم إيقاف هذا الحساب مؤقتاً' : 'This account is currently disabled'}
          </h1>
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            {isRTL
              ? 'تم تعطيل الوصول لهذا الحساب من قِبل إدارة رصيدي. بياناتك لم تُحذف، وإذا كان هذا الإجراء بالخطأ يرجى التواصل مع الدعم الفني.'
              : 'Access to this account has been disabled by Raseedi administration. Please contact support if you believe this is a mistake.'}
          </p>
        </div>

        {reason && (
          <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-start space-y-1">
            <div className="text-[11px] font-semibold text-[var(--color-muted)]">
              {isRTL ? 'السبب المذكور' : 'Reason'}
            </div>
            <div className="text-[var(--color-ink)] leading-relaxed break-words">{reason}</div>
          </div>
        )}

        <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
          {isRTL
            ? 'تسجيل الدخول يتم عبر حساب Google، لذا لاستعادة كلمة مرور حساب Google يمكنك استخدام صفحة استرداد حساب Google الرسمية.'
            : 'Sign-in uses Google; use Google Account Recovery if you need to reset your Google password.'}
        </p>

        <button
          type="button"
          onClick={onSignOut}
          data-testid="account-disabled-signout-btn"
          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-[var(--color-on-accent)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>{isRTL ? 'تسجيل الخروج' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );
};
