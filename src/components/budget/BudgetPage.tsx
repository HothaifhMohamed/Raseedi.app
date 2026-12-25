import React, { useState, useMemo } from 'react';
import {
  PieChart as BudgetIcon,
  Plus,
  AlertTriangle,
  Edit2,
  Trash2,
  X,
  Crown,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Budget } from '../../types';
import {
  formatCurrencyAmount,
  calculateBudgetProgress,
  filterTransactionsExcludingExcludedWallets,
  getActiveFiscalMonthStr,
  getCustomMonthDateRange,
} from '../../services/calculations';
import { normalizeArabicPersianNumerals, parseLocalizedNumber } from '../../services/numbers';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { MoneyText } from '../common/MoneyText';
import { useModalBackHandler } from '../../hooks/useModalBackHandler';
import { HairlineEmptyState, HairlineFigure } from '../common/HairlineVisuals';
import { EmptyStateGuide } from '../common/EmptyStateGuide';
import { shouldShowPersonalUpgradeUi } from '../../services/subscriptionHelpers';
import { useAdSuppressingOverlay } from '../../hooks/useAdSuppressingOverlay';
import {
  HoldToTriggerButton,
  SaveActionButton,
  useSaveButtonState,
} from '../common/MicroInteractions';

export const BudgetPage: React.FC = () => {
  const {
    budgets,
    categories,
    wallets,
    transactions,
    settings,
    addBudget,
    updateBudget,
    deleteBudget,
    isPro,
    subscriptionSummary,
    setIsUpgradeModalOpen,
    t,
    isRTL,
  } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const saveState = useSaveButtonState();

  useModalBackHandler(isModalOpen, () => setIsModalOpen(false), 'budget-edit');
  useModalBackHandler(confirmDeleteId !== null, () => setConfirmDeleteId(null), 'budget-confirm-delete');
  useAdSuppressingOverlay('budget-modals', Boolean(isModalOpen || confirmDeleteId));

  // Form State
  const [budgetName, setBudgetName] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetMonth, setBudgetMonth] = useState('');
  const [budgetCategoryId, setBudgetCategoryId] = useState('');
  const [budgetWalletId, setBudgetWalletId] = useState('');
  const [rollover, setRollover] = useState(false);

  const currentMonthStr = useMemo(() => {
    return getActiveFiscalMonthStr(new Date(), settings.firstDayOfMonth || 1);
  }, [settings.firstDayOfMonth]);

  const openCreateModal = (b?: Budget) => {
    if (!b && !isPro && budgets.length >= 1) {
      setIsUpgradeModalOpen(true);
      return;
    }

    if (b) {
      setEditingBudget(b);
      setBudgetName(b.name);
      setBudgetAmount(String(b.amount));
      setBudgetMonth(b.month);
      setBudgetCategoryId(b.categoryId || '');
      setBudgetWalletId(b.walletId || '');
      setRollover(b.rollover);
    } else {
      setEditingBudget(null);
      setBudgetName('');
      setBudgetAmount('');
      setBudgetMonth(currentMonthStr);
      setBudgetCategoryId('');
      setBudgetWalletId('');
      setRollover(false);
    }
    saveState.reset();
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseLocalizedNumber(budgetAmount);
    if (!budgetName.trim() || isNaN(amountNum) || amountNum <= 0) return;

    if (budgetCategoryId && !isPro) {
      setIsUpgradeModalOpen(true);
      return;
    }

    if (!saveState.begin()) return;

    const payload = {
      name: budgetName.trim(),
      amount: amountNum,
      month: budgetMonth || currentMonthStr,
      categoryId: budgetCategoryId || undefined,
      walletId: budgetWalletId || undefined,
      rollover,
    };

    try {
      if (editingBudget) {
        updateBudget(editingBudget.id, payload);
      } else {
        addBudget(payload);
      }
      saveState.succeed(() => setIsModalOpen(false));
    } catch {
      saveState.fail();
    }
  };

  const includedTransactions = useMemo(
    () => filterTransactionsExcludingExcludedWallets(transactions, wallets),
    [transactions, wallets]
  );

  // Calculate status for each budget (respecting custom fiscal month start, dynamic rollover, and excluded wallets)
  const budgetStatuses = useMemo(() => {
    const firstDay = settings.firstDayOfMonth || 1;
    return budgets.map((b) => {
      const progress = calculateBudgetProgress(
        b,
        b.walletId ? transactions : includedTransactions,
        settings.mainCurrency,
        settings.customExchangeRates,
        {
          firstDayOfMonth: firstDay,
          allBudgets: budgets,
          wallets,
        }
      );
      const dateRange = getCustomMonthDateRange(b.month, firstDay);
      const cat = categories.find((c) => c.id === b.categoryId);
      const wallet = wallets.find((w) => w.id === b.walletId);
      return {
        budget: b,
        category: cat,
        wallet,
        dateRange,
        ...progress,
      };
    });
  }, [
    budgets,
    transactions,
    includedTransactions,
    categories,
    wallets,
    settings.mainCurrency,
    settings.customExchangeRates,
    settings.ratesUpdatedAtMs,
    settings.firstDayOfMonth,
  ]);

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-y-auto px-4 py-3 pb-24 space-y-4" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="p-4 rounded-2xl raseedi-surface-rest flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <HairlineFigure
            figure="terrain"
            surface="surface"
            tone="accent"
            intensity={0.75}
            stroke={1.0}
            label={t('budgetTitle')}
            className="w-12 sm:w-14 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-title text-base font-bold text-[var(--color-ink)] leading-snug">
              {t('budgetTitle')}
            </h2>
            <div className="h-px w-8 bg-[var(--color-gold)]/60 mt-1.5" aria-hidden="true" />
            <p className="text-xs text-[var(--color-muted)] mt-1">
              {isRTL ? 'تتبع حدود الصرف وضبط الميزانيات' : 'Track spending limits & monthly budgets'}
            </p>
          </div>
        </div>

        <button
          onClick={() => openCreateModal()}
          className="flex items-center gap-1.5 px-3.5 py-2 raseedi-gold-cta raseedi-press bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs hover:opacity-95 transition-opacity min-h-[44px] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addBudget')}</span>
          {shouldShowPersonalUpgradeUi(subscriptionSummary) && budgets.length >= 1 && (
            <Crown className="w-3.5 h-3.5 ms-0.5" />
          )}
        </button>
      </div>

      {/* Free Limit Warning Banner */}
      {shouldShowPersonalUpgradeUi(subscriptionSummary) && budgets.length >= 1 && (
        <div className="p-2.5 bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl flex items-center justify-between text-xs text-[var(--color-muted)]">
          <span>
            {isRTL ? (
              <>المجاني: ميزانية واحدة شاملة • ميزانيات التصنيفات لـ <bdi dir="ltr">PRO</bdi></>
            ) : (
              'Free: 1 overall budget • Per-category for PRO'
            )}
          </span>
          <button
            onClick={() => setIsUpgradeModalOpen(true)}
            className="text-[var(--color-accent)] font-semibold hover:underline flex items-center gap-1"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isRTL ? 'ترقية' : 'Upgrade'}</span>
          </button>
        </div>
      )}

      {/* Budgets List */}
      {budgetStatuses.length === 0 ? (
        <div className="my-2 raseedi-surface-rest rounded-2xl p-3 space-y-3">
          <HairlineEmptyState
            figure="plot"
            surface="surface"
            title={t('noBudgetsTitle')}
            description={t('noBudgetsDesc')}
            action={
              <button
                onClick={() => openCreateModal()}
                className="flex items-center gap-1.5 px-4 py-2 raseedi-gold-cta raseedi-press bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs hover:opacity-95 min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>{t('addBudget')}</span>
              </button>
            }
          />
          <EmptyStateGuide
            isRTL={isRTL}
            tipTitleAr="نصائح لضبط ميزانيتك الشهرية"
            tipTitleEn="Monthly budgeting tips"
            tipsAr={[
              'جرّب قاعدة 50/30/20: 50% للضروريات، 30% للالتزامات والكماليات، و20% للادخار.',
              'يمكنك ضبط «بداية الشهر المالي» من الإعدادات ليوافق يوم نزول راتبك بدلاً من اليوم الأول.',
              'يُنبهك رصيدي تلقائياً عند الوصول إلى 80% من حد الميزانية لتعديل وتيرة الصرف مبكراً.',
            ]}
            tipsEn={[
              'Try the 50/30/20 guideline: 50% essentials, 30% lifestyle, and 20% savings.',
              'Set your custom Financial Month Start Day in Settings to align budgets with payday.',
              'Raseedi alerts you at 80% usage so you can adjust spending before exceeding the cap.',
            ]}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {budgetStatuses.map((item) => (
            <div
              key={item.budget.id}
              className={`p-4 rounded-2xl border transition-colors ${
                item.isExceeded
                  ? 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/40 shadow-[var(--shadow-rest)] raseedi-soft-enter'
                  : item.isWarning
                  ? 'bg-[var(--color-warning)]/10 border-[var(--color-warning)]/40 shadow-[var(--shadow-rest)] raseedi-soft-enter'
                  : 'raseedi-surface-rest'
              }`}
            >
              {/* Top Row: Name + Badges + Edit/Delete */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      item.isExceeded
                        ? 'bg-[var(--color-expense)] text-white'
                        : item.isWarning
                        ? 'bg-[var(--color-warning)] text-[#1C1A17]'
                        : 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                    }`}
                  >
                    {item.isExceeded ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <BudgetIcon className="w-4 h-4" />
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-bold text-[var(--color-ink)]">{item.budget.name}</h3>
                    <div className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--color-muted)] mt-0.5">
                      <span>
                        {(() => {
                          const mMatch = /^(\d{4})-(\d{2})$/.exec((item.budget.month || '').trim());
                          if (!mMatch) return item.budget.month;
                          const dt = new Date(Number(mMatch[1]), Number(mMatch[2]) - 1, 1);
                          return dt.toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', {
                            month: 'long',
                            year: 'numeric',
                            calendar: 'gregory',
                          });
                        })()}
                      </span>
                      {(settings.firstDayOfMonth || 1) > 1 && (
                        <span>
                          (<bdi dir="ltr">{item.dateRange.startDate}</bdi> {isRTL ? '←' : '→'}{' '}
                          <bdi dir="ltr">{item.dateRange.endDate}</bdi>)
                        </span>
                      )}
                      {item.category && (
                        <>
                          <span>•</span>
                          <span>{isRTL ? item.category.nameAr : item.category.nameEn}</span>
                        </>
                      )}
                      {item.wallet && (
                        <>
                          <span>•</span>
                          <span>{item.wallet.name}</span>
                        </>
                      )}
                      {item.budget.rollover && (
                        <>
                          <span>•</span>
                          <span className="text-[var(--color-accent)]">
                            {item.effectiveRolloverAmount !== 0 ? (
                              <>
                                {isRTL ? 'مرحل:' : 'Rollover:'}{' '}
                                <bdi dir="ltr" className="num-tabular">
                                  {item.effectiveRolloverAmount > 0 ? '+' : ''}
                                  {formatCurrencyAmount(item.effectiveRolloverAmount, settings.mainCurrency, {
                                    decimalPlaces: settings.decimalPlaces,
                                    digitFormat: settings.digitFormat,
                                    language: settings.language,
                                  })}
                                </bdi>
                              </>
                            ) : isRTL ? (
                              'ترحيل نشط'
                            ) : (
                              'Rollover'
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openCreateModal(item.budget)}
                    className="p-2 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center raseedi-press transition-colors"
                    title={t('edit')}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <HoldToTriggerButton
                    onTrigger={() => setConfirmDeleteId(item.budget.id)}
                    ariaLabel={t('delete')}
                    isRTL={isRTL}
                    title={t('delete')}
                    className="p-2 text-[var(--color-muted)] hover:text-[var(--color-expense)] rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center raseedi-press transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </HoldToTriggerButton>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="w-full h-2 rounded-full bg-[var(--color-line)]/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full raseedi-progress-fill ${
                      item.isExceeded
                        ? 'bg-[var(--color-expense)]'
                        : item.isWarning
                        ? 'bg-[var(--color-warning)]'
                        : 'bg-[var(--color-income)]'
                    }`}
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, item.percentage / 100))})`,
                    }}
                  />
                </div>

                {/* Amounts & Percentage */}
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  <div className="flex items-center gap-1 text-[var(--color-muted)] min-w-0">
                    <span>{isRTL ? 'صُرف:' : 'Spent:'}</span>
                    <MoneyText
                      amount={item.spent}
                      currency={settings.mainCurrency}
                      className="font-bold text-[var(--color-ink)] text-xs"
                    />
                    <span>/</span>
                    <MoneyText
                      amount={item.budget.amount + item.effectiveRolloverAmount}
                      currency={settings.mainCurrency}
                      className="text-xs text-[var(--color-muted)]"
                    />
                  </div>

                  <bdi
                    dir="ltr"
                    className={`font-bold num-tabular ${
                      item.isExceeded
                        ? 'text-[var(--color-expense)]'
                        : item.isWarning
                        ? 'text-[var(--color-warning-text)]'
                        : 'text-[var(--color-income)]'
                    }`}
                  >
                    {item.percentage}%
                  </bdi>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Budget Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl raseedi-surface-overlay p-5 text-[var(--color-ink)] raseedi-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-line)] mb-4">
              <h3 className="font-title text-sm font-bold">
                {editingBudget ? t('editBudget') : t('addBudget')}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-10 h-10 rounded-lg border border-[var(--color-line)] flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] raseedi-press"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                  {t('budgetName')}
                </label>
                <input
                  type="text"
                  required
                  value={budgetName}
                  onChange={(e) => setBudgetName(e.target.value)}
                  placeholder="مثال: ميزانية المعيشة الشهرية..."
                  className="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                    {t('budgetAmount')}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    required
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(normalizeArabicPersianNumerals(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] num-tabular min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                    {isRTL ? 'الشهر' : 'Month'}
                  </label>
                  <input
                    type="month"
                    required
                    value={budgetMonth}
                    onChange={(e) => setBudgetMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] min-h-[44px]"
                  />
                </div>
              </div>

              {/* Category (Pro Feature) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[var(--color-ink)]">
                    {t('category')} ({isRTL ? 'اختياري' : 'Optional'})
                  </label>
                  {!isPro && (
                    <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-[var(--color-accent)]/15 text-[var(--color-accent)] flex items-center gap-0.5">
                      <Crown className="w-2.5 h-2.5" />
                      <bdi dir="ltr">PRO</bdi>
                    </span>
                  )}
                </div>
                <select
                  value={budgetCategoryId}
                  onChange={(e) => {
                    if (e.target.value && !isPro) {
                      setIsUpgradeModalOpen(true);
                    } else {
                      setBudgetCategoryId(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-line)] rounded-xl text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] min-h-[44px]"
                >
                  <option value="">{isRTL ? 'عام (كل التصنيفات)' : 'Overall (All categories)'}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isRTL ? c.nameAr : c.nameEn} {!isPro ? ' (PRO)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Rollover Toggle */}
              <div className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-xl border border-[var(--color-line)]">
                <div>
                  <span className="block text-xs font-semibold text-[var(--color-ink)]">
                    {t('rolloverRemaining')}
                  </span>
                  <span className="text-xs text-[var(--color-muted)]">
                    {isRTL ? 'ترحيل الفائض أو العجز للشهر التالي' : 'Roll surplus/deficit to next month'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={rollover}
                  onChange={(e) => setRollover(e.target.checked)}
                  className="w-4 h-4 accent-[var(--color-accent)] rounded cursor-pointer min-h-[20px] min-w-[20px]"
                />
              </div>

              <div className="pt-2 flex items-center gap-2">
                <SaveActionButton
                  type="submit"
                  phase={saveState.phase}
                  pendingLabel={isRTL ? 'جاري الحفظ...' : 'Saving...'}
                  successLabel={isRTL ? 'تم الحفظ' : 'Saved'}
                  className="flex-1 py-2.5 raseedi-gold-cta bg-[var(--color-accent)] text-[var(--color-on-accent)] font-medium rounded-xl text-xs hover:opacity-95 transition-opacity min-h-[44px] inline-flex items-center justify-center"
                >
                  {t('save')}
                </SaveActionButton>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-[var(--color-bg)] border border-[var(--color-line)] text-[var(--color-muted)] rounded-xl text-xs min-h-[44px]"
                >
                  {t('cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmationModal
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId) deleteBudget(confirmDeleteId);
        }}
        title={t('delete')}
        message={isRTL ? 'هل تريد حذف هذه الميزانية؟' : 'Are you sure you want to delete this budget?'}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />
    </div>
  );
};
