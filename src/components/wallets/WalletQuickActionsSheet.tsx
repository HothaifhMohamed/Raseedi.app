import React, { useEffect } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  EyeOff,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { Wallet } from '../../types';
import { HoldToTriggerButton } from '../common/MicroInteractions';
import { IconRenderer } from '../common/IconRenderer';
import { MoneyText } from '../common/MoneyText';
import { canTransferFromWallet } from '../../services/walletQuickActions';
import { getAssetSubtypeMeta, getWalletAssetClass } from '../../services/wealthAnalytics';

interface WalletQuickActionsSheetProps {
  wallet: Wallet | null;
  allWallets: Wallet[];
  isBalanceHidden?: boolean;
  isRTL: boolean;
  onClose: () => void;
  onDeposit: (wallet: Wallet) => void;
  onWithdraw: (wallet: Wallet) => void;
  onTransfer: (wallet: Wallet) => void;
  onAdjustBalance?: (wallet: Wallet) => void;
  onViewTransactions: (wallet: Wallet) => void;
  onEdit: (wallet: Wallet) => void;
  onAddWallet?: () => void;
  onToggleHideBalance: (wallet: Wallet) => void;
  onToggleLock: (wallet: Wallet) => void;
  onToggleArchive: (wallet: Wallet) => void;
  onDelete: (wallet: Wallet) => void;
}

export const WalletQuickActionsSheet: React.FC<WalletQuickActionsSheetProps> = ({
  wallet,
  allWallets,
  isBalanceHidden = false,
  isRTL,
  onClose,
  onDeposit,
  onWithdraw,
  onTransfer,
  onAdjustBalance,
  onViewTransactions,
  onEdit,
  onAddWallet,
  onToggleHideBalance,
  onToggleLock,
  onToggleArchive,
  onDelete,
}) => {
  useEffect(() => {
    if (!wallet) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [wallet, onClose]);

  if (!wallet) return null;

  const cardColor = wallet.color?.startsWith('#') ? wallet.color : '#0E5E58';
  const canTransfer = canTransferFromWallet(wallet, allWallets);
  const ChevronEnd = isRTL ? ChevronLeft : ChevronRight;

  return (
    <>
      <div
        data-testid="wallet-quick-actions-backdrop"
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        className="fixed inset-0 z-50 pointer-events-none flex items-end sm:items-center justify-center p-0 sm:p-4"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-quick-actions-title"
          data-testid="wallet-quick-actions-sheet"
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--color-surface)] border-t sm:border border-[var(--color-line)] shadow-2xl raseedi-modal-enter pb-[env(safe-area-inset-bottom)] sm:pb-0"
        >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[var(--color-line)]" aria-hidden="true" />
        </div>

        {/* Header: Wallet Identity & Balance */}
        <div className="px-4 pt-3 pb-3.5 border-b border-[var(--color-line)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
              style={{
                background: `linear-gradient(135deg, ${cardColor} 0%, #072C21 100%)`,
              }}
            >
              <IconRenderer name={wallet.icon || 'Wallet'} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="wallet-quick-actions-title"
                className="text-sm font-bold text-[var(--color-ink)] truncate"
              >
                {wallet.name}
              </h3>
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)] mt-0.5 flex-wrap">
                <span className="font-mono">{wallet.currency}</span>
                <span aria-hidden="true">·</span>
                {isBalanceHidden ? (
                  <span className="font-semibold text-[var(--color-ink)]">••••••••</span>
                ) : (
                  <MoneyText
                    amount={wallet.balance}
                    currency={wallet.currency}
                    className="font-bold text-[var(--color-ink)] num-tabular"
                  />
                )}
                {(() => {
                  const cls = getWalletAssetClass(wallet);
                  const sub = getAssetSubtypeMeta(wallet.assetSubtype);
                  const label = sub
                    ? isRTL
                      ? sub.labelAr
                      : sub.labelEn
                    : cls === 'asset'
                    ? isRTL
                      ? 'أصل / مدخرات'
                      : 'Owned Asset'
                    : isRTL
                    ? 'متاح للصرف'
                    : 'Spendable';
                  return (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={cls === 'asset' ? 'text-[var(--color-gold-text)] font-semibold' : ''}>
                        {label}
                      </span>
                    </>
                  );
                })()}
                {wallet.isArchived && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--color-warning-text)] font-medium">
                      {isRTL ? 'متوقفة مؤقتاً' : 'Paused'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isRTL ? 'إغلاق القائمة السريعة' : 'Close quick actions'}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors duration-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Primary Balance Actions: Add Funds & Withdraw Funds */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="quick-action-deposit"
              onClick={() => onDeposit(wallet)}
              className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--color-income)]/10 hover:bg-[var(--color-income)]/16 active:opacity-90 border border-[var(--color-income)]/25 text-[var(--color-income)] transition-colors duration-200 min-h-[60px] text-start"
            >
              <span className="w-9 h-9 rounded-xl bg-[var(--color-income)]/15 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold leading-tight truncate">
                  {isRTL ? 'إضافة رصيد' : 'Add Funds'}
                </span>
                <span className="block text-xs opacity-80 mt-0.5 truncate">
                  {isRTL ? 'إيداع أو دخل' : 'Deposit / Income'}
                </span>
              </span>
            </button>

            <button
              type="button"
              data-testid="quick-action-withdraw"
              onClick={() => onWithdraw(wallet)}
              className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--color-expense)]/10 hover:bg-[var(--color-expense)]/16 active:opacity-90 border border-[var(--color-expense)]/25 text-[var(--color-expense)] transition-colors duration-200 min-h-[60px] text-start"
            >
              <span className="w-9 h-9 rounded-xl bg-[var(--color-expense)]/15 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold leading-tight truncate">
                  {isRTL ? 'سحب رصيد' : 'Withdraw'}
                </span>
                <span className="block text-xs opacity-80 mt-0.5 truncate">
                  {isRTL ? 'صرف أو سحب' : 'Expense / Out'}
                </span>
              </span>
            </button>
          </div>

          {/* Core Navigation, Transfer & Edit */}
          <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-bg)] divide-y divide-[var(--color-line)] overflow-hidden">
            <button
              type="button"
              data-testid="quick-action-transfer"
              disabled={!canTransfer}
              onClick={() => onTransfer(wallet)}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start transition-colors duration-200 hover:bg-[var(--color-surface)] disabled:opacity-45 disabled:cursor-not-allowed min-h-[54px]"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[var(--color-ink)] truncate">
                    {isRTL ? 'تحويل رصيد بين المحافظ' : 'Transfer Between Wallets'}
                  </span>
                  <span className="block text-xs text-[var(--color-muted)] truncate mt-0.5">
                    {canTransfer
                      ? isRTL
                        ? 'نقل رصيد من هذه المحفظة إلى محفظة أخرى'
                        : 'Move funds from this wallet to another'
                      : isRTL
                      ? 'يتطلب وجود محفظتين على الأقل'
                      : 'Requires at least 2 wallets'}
                  </span>
                </span>
              </span>
              <ChevronEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
            </button>

            <button
              type="button"
              data-testid="quick-action-view-transactions"
              onClick={() => onViewTransactions(wallet)}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start transition-colors duration-200 hover:bg-[var(--color-surface)] min-h-[54px]"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-ink)] flex items-center justify-center shrink-0">
                  <ReceiptText className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[var(--color-ink)] truncate">
                    {isRTL ? 'عرض المعاملات' : 'View Transactions'}
                  </span>
                  <span className="block text-xs text-[var(--color-muted)] truncate mt-0.5">
                    {isRTL ? 'تصفح كشف حساب المحفظة بالكامل' : 'Browse wallet ledger and history'}
                  </span>
                </span>
              </span>
              <ChevronEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
            </button>

            {onAdjustBalance && (
              <button
                type="button"
                data-testid="quick-action-adjust-balance"
                onClick={() => onAdjustBalance(wallet)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start transition-colors duration-200 hover:bg-[var(--color-surface)] min-h-[54px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[var(--color-gold-soft)] text-[var(--color-gold-text)] flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[var(--color-ink)] truncate">
                      {isRTL ? 'تعديل الرصيد (تسوية)' : 'Adjust Balance'}
                    </span>
                    <span className="block text-xs text-[var(--color-muted)] truncate mt-0.5">
                      {isRTL
                        ? 'ضبط الرصيد الفعلي الحالي بقيد تسوية تلقائي'
                        : 'Reconcile to actual current balance automatically'}
                    </span>
                  </span>
                </span>
                <ChevronEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
              </button>
            )}

            <button
              type="button"
              data-testid="quick-action-edit"
              onClick={() => onEdit(wallet)}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start transition-colors duration-200 hover:bg-[var(--color-surface)] min-h-[54px]"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-[var(--color-ink)] flex items-center justify-center shrink-0">
                  <Edit2 className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[var(--color-ink)] truncate">
                    {isRTL ? 'تعديل المحفظة' : 'Edit Wallet'}
                  </span>
                  <span className="block text-xs text-[var(--color-muted)] truncate mt-0.5">
                    {isRTL
                      ? 'تغيير الاسم، التصنيف، العملة أو الرصيد الافتتاحي'
                      : 'Update name, asset class, currency, or opening balance'}
                  </span>
                </span>
              </span>
              <ChevronEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
            </button>

            {onAddWallet && (
              <button
                type="button"
                data-testid="quick-action-add-wallet"
                onClick={() => onAddWallet()}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start transition-colors duration-200 hover:bg-[var(--color-surface)] min-h-[54px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[var(--color-ink)] truncate">
                      {isRTL ? 'إضافة محفظة أو أصل جديد' : 'Add New Wallet / Asset'}
                    </span>
                    <span className="block text-xs text-[var(--color-muted)] truncate mt-0.5">
                      {isRTL
                        ? 'إنشاء محفظة للصرف أو أصل ادخاري جديد'
                        : 'Create another spendable wallet or owned asset'}
                    </span>
                  </span>
                </span>
                <ChevronEnd className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
              </button>
            )}
          </div>

          {/* Privacy & Security Row: Hide/Show Balance + Lock/Unlock PIN */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="quick-action-hide-balance"
              onClick={() => onToggleHideBalance(wallet)}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl bg-[var(--color-bg)] hover:bg-[var(--color-surface-subtle)] border border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink)] transition-colors duration-200 min-h-[48px] active:opacity-90"
            >
              {isBalanceHidden ? (
                <>
                  <Eye className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                  <span className="truncate">{isRTL ? 'إظهار الرصيد' : 'Show Balance'}</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
                  <span className="truncate">{isRTL ? 'إخفاء الرصيد' : 'Hide Balance'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="quick-action-lock"
              onClick={() => onToggleLock(wallet)}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl border text-xs font-semibold transition-colors duration-200 min-h-[48px] active:opacity-90 ${
                wallet.isLocked
                  ? 'bg-[var(--color-gold-soft)] border-[var(--color-gold)]/45 text-[var(--color-gold-text)]'
                  : 'bg-[var(--color-bg)] hover:bg-[var(--color-surface-subtle)] border-[var(--color-line)] text-[var(--color-ink)]'
              }`}
            >
              {wallet.isLocked ? (
                <>
                  <Unlock className="w-4 h-4 shrink-0" />
                  <span className="truncate">{isRTL ? 'إلغاء القفل' : 'Remove Lock'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                  <span className="truncate">
                    {isRTL ? (
                      <>
                        قفل برمز <bdi dir="ltr">PIN</bdi>
                      </>
                    ) : (
                      'Lock with PIN'
                    )}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Secondary Lifecycle Actions: Pause/Resume & Delete */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              data-testid="quick-action-toggle-archive"
              onClick={() => onToggleArchive(wallet)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-[var(--color-bg)] hover:bg-[var(--color-surface-subtle)] border border-[var(--color-line)] text-xs font-semibold text-[var(--color-ink)] transition-colors duration-200 min-h-[46px]"
            >
              {wallet.isArchived ? (
                <>
                  <PlayCircle className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                  <span className="truncate">{isRTL ? 'إعادة تفعيل' : 'Resume Wallet'}</span>
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
                  <span className="truncate">{isRTL ? 'إيقاف مؤقت' : 'Pause Wallet'}</span>
                </>
              )}
            </button>

            <HoldToTriggerButton
              testId="quick-action-delete"
              ariaLabel={isRTL ? 'حذف المحفظة' : 'Delete Wallet'}
              isRTL={isRTL}
              onTrigger={() => onDelete(wallet)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-[var(--color-expense)]/10 hover:bg-[var(--color-expense)]/16 border border-[var(--color-expense)]/25 text-xs font-semibold text-[var(--color-expense)] transition-colors duration-200 min-h-[46px]"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{isRTL ? 'حذف المحفظة' : 'Delete Wallet'}</span>
            </HoldToTriggerButton>
          </div>
        </div>
      </div>
      </div>
    </>
  );
};
