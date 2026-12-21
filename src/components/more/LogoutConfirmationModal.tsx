import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CloudUpload, Loader2, LogOut, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SensitiveStatusBanner } from '../common/SensitiveFeedback';

export const LogoutConfirmationModal: React.FC = () => {
  const {
    isLogoutModalOpen,
    setIsLogoutModalOpen,
    user,
    hasUnsyncedLocalChanges,
    signOutAndResetDevice,
    isRTL,
  } = useApp();

  const [phase, setPhase] = useState<'idle' | 'backing_up' | 'signing_out' | 'success' | 'error'>('idle');
  const [backupError, setBackupError] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isLogoutModalOpen) {
      setPhase('idle');
      setBackupError(null);
    }
  }, [isLogoutModalOpen]);

  if (!isLogoutModalOpen) return null;

  const isGoogleUser = Boolean(user?.isLoggedIn);
  const isProcessing = phase === 'backing_up' || phase === 'signing_out';

  const handleClose = () => {
    if (isProcessing) return;
    setBackupError(null);
    setPhase('idle');
    setIsLogoutModalOpen(false);
  };

  const handleConfirmLogout = async (backupFirst: boolean) => {
    setBackupError(null);
    setPhase(backupFirst ? 'backing_up' : 'signing_out');
    const res = await signOutAndResetDevice({ backupFirst });
    if (!mountedRef.current) return;
    if (!res.ok) {
      setErrorSeq((n) => n + 1);
      setPhase('error');
      setBackupError(
        res.error ||
          (isRTL
            ? 'تعذر إتمام النسخ الاحتياطي السحابي قبل الخروج. يمكنك الخروج بدون نسخ احتياطي أو المحاولة مجدداً.'
            : 'Cloud backup failed before sign out. Retry or choose immediate sign out.')
      );
      return;
    }
    setPhase('success');
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
      data-testid="logout-confirmation-modal"
    >
      <div
        className={`w-full max-w-sm rounded-2xl bg-[var(--color-surface)] border p-5 text-[var(--color-ink)] shadow-2xl space-y-4 raseedi-modal-enter transition-colors ${
          phase === 'backing_up' || phase === 'signing_out'
            ? 'border-[var(--color-gold)]/60'
            : phase === 'success'
            ? 'border-[var(--color-income)]/60'
            : phase === 'error'
            ? 'border-[var(--color-expense)]/50'
            : 'border-[var(--color-line)]'
        }`}
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-expense)]/12 text-[var(--color-expense)] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-title text-sm font-bold text-[var(--color-ink)]">
                {isGoogleUser
                  ? isRTL
                    ? 'تأكيد تسجيل الخروج'
                    : 'Confirm Sign Out'
                  : isRTL
                  ? 'الخروج من وضع الزائر'
                  : 'Exit Guest Session'}
              </h3>
              {isGoogleUser && user?.email && (
                <p className="text-[11px] text-[var(--color-muted)] truncate max-w-[200px]" dir="ltr">
                  {user.email}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleClose}
            aria-label={isRTL ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] min-h-[36px] min-w-[36px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--color-ink)] leading-relaxed">
          {isGoogleUser
            ? isRTL
              ? 'هل تريد عمل نسخة احتياطية سحابية أخيرة قبل الخروج؟ سيتم مسح كافة البيانات المحلية من هذا الجهاز بعد الخروج للحفاظ على خصوصيتك.'
              : 'Do you want to create one last cloud backup before signing out? All local data on this device will be wiped after sign-out to protect your privacy.'
            : isRTL
            ? 'سيتم مسح كافة البيانات المحلية لوضع الزائر من هذا الجهاز والعودة إلى شاشة البداية للحفاظ على خصوصيتك.'
            : 'All local Guest Mode data on this device will be completely wiped and you will return to the welcome screen.'}
        </p>

        {hasUnsyncedLocalChanges && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {isGoogleUser
                ? isRTL
                  ? 'توجد تعديلات محلية حديثة لم تتم مزامنتها مع السحابة بعد.'
                  : 'You have recent local changes that have not been synced to cloud yet.'
                : isRTL
                ? 'بياناتك محفوظة محلياً فقط كزائر وستُحذف نهائياً عند الخروج.'
                : 'Your guest data is stored locally only and will be permanently removed on exit.'}
            </span>
          </div>
        )}

        {phase === 'backing_up' && (
          <SensitiveStatusBanner status="loading" testId="logout-backup-progress">
            {isRTL
              ? 'جاري حفظ النسخة الاحتياطية السحابية قبل الخروج...'
              : 'Saving cloud backup before sign out...'}
          </SensitiveStatusBanner>
        )}

        {phase === 'signing_out' && (
          <SensitiveStatusBanner status="loading" testId="logout-signing-out-progress">
            {isRTL ? 'جاري تسجيل الخروج...' : 'Signing out...'}
          </SensitiveStatusBanner>
        )}

        {phase === 'success' && (
          <SensitiveStatusBanner status="success" testId="logout-backup-success">
            {isRTL ? 'تم الحفظ وتسجيل الخروج بنجاح' : 'Backup completed & signed out'}
          </SensitiveStatusBanner>
        )}

        {phase === 'error' && backupError && (
          <SensitiveStatusBanner
            status="error"
            shakeKey={errorSeq}
            testId="logout-backup-error"
          >
            {backupError}
          </SensitiveStatusBanner>
        )}

        <div className="space-y-2 pt-1">
          {isGoogleUser && (
            <button
              type="button"
              data-testid="logout-backup-and-exit-btn"
              disabled={isProcessing || phase === 'success'}
              onClick={() => void handleConfirmLogout(true)}
              className="w-full py-2.5 px-3 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity min-h-[44px] disabled:opacity-60"
            >
              {phase === 'backing_up' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CloudUpload className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isRTL ? 'نسخ احتياطي سحابي ثم خروج' : 'Cloud Backup & Sign Out'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="logout-wipe-now-btn"
            disabled={isProcessing || phase === 'success'}
            onClick={() => void handleConfirmLogout(false)}
            className="w-full py-2.5 px-3 rounded-xl bg-[var(--color-expense)] text-white text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity min-h-[44px] disabled:opacity-60"
          >
            {phase === 'signing_out' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <LogOut className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isRTL
                ? 'خروج ومسح البيانات المحلية فوراً'
                : 'Sign Out & Wipe Device Now'}
            </span>
          </button>

          <button
            type="button"
            data-testid="logout-cancel-btn"
            disabled={isProcessing}
            onClick={handleClose}
            className="w-full py-2.5 px-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-ink)] text-xs font-semibold min-h-[42px]"
          >
            {isRTL ? 'إلغاء' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
};
