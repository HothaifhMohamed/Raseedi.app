import React, { useState } from 'react';
import { useFeatureFlags } from '../../services/featureFlagsClient';
import {
  FileText,
  Save,
  Layers,
  Tag,
  User,
  Repeat,
  Coins,
  Settings as SettingsIcon,
  HandCoins,
  Target,
  ChevronLeft,
  ChevronRight,
  Bell,
  Crown,
  X,
  ShieldCheck,
  Headphones,
  Mail,
  MessageCircle,
  ExternalLink,
  ClipboardCheck,
  FolderKanban,
  Users,
  FileSpreadsheet,
  Building2,
  CircleDollarSign,
  UploadCloud,
  KeyRound,
  LogIn,
  Wand2,
  Bug,
  Lightbulb,
  GraduationCap,
  Smartphone,
} from 'lucide-react';
import { DOWNLOADS_PAGE_PATH } from '../../services/androidPlatform';
import { isNativeAndroidOrCapacitor } from '../../services/nativeShell';
import { useApp } from '../../context/AppContext';
import { sanitizeMerchantRules } from '../../services/merchantRules';
import { RaseediCreditsCard } from '../rewards/RaseediCreditsCard';
import { SUPPORT_CONFIG } from '../../constants/support';
import { buildProblemReportUrl, buildSuggestionUrl } from '../../services/feedback';
import { useModalBackHandler } from '../../hooks/useModalBackHandler';
import { useAdSuppressingOverlay } from '../../hooks/useAdSuppressingOverlay';
import { BrandLogo } from '../common/BrandLogo';
import { DirectPWAInstallButton } from '../common/PWAInstallPrompt';
import {
  InlineSectionSkeleton,
  ModalOverlaySkeleton,
} from '../common/SkeletonLoaders';
import {
  doesTransactionAffectAccounting,
  getEffectiveTransactionAmount,
} from '../../services/calculations';
import { isPrimarySystemAdminEmail } from '../../services/licenseCodes';
import { auth, resolveFirebaseUserEmail } from '../../services/firebase';
import { canUserAccessAdminPanelUi } from '../../services/adminAuth';

import { EmptyStateGuide } from '../common/EmptyStateGuide';

const loadReportsModal = () => import('./ReportsModal');
const loadCategoriesManagerModal = () => import('./CategoriesManagerModal');
const loadDebtsPage = () => import('../debts/DebtsPage');
const loadGoalsPage = () => import('../goals/GoalsPage');
const loadSupportAndLegalModal = () => import('./SupportAndLegalModal');
const loadMoneyCirclesModal = () => import('./MoneyCirclesModal');
const loadMerchantRulesModal = () => import('./MerchantRulesModal');
const loadWhatsNewModal = () => import('./WhatsNewModal');
const loadAcademyTemplateModal = () => import('../academy/AcademyTemplateModal');

const ReportsModal = React.lazy(() =>
  loadReportsModal().then((m) => ({ default: m.ReportsModal }))
);
const CategoriesManagerModal = React.lazy(() =>
  loadCategoriesManagerModal().then((m) => ({ default: m.CategoriesManagerModal }))
);
const DebtsPage = React.lazy(() =>
  loadDebtsPage().then((m) => ({ default: m.DebtsPage }))
);
const GoalsPage = React.lazy(() =>
  loadGoalsPage().then((m) => ({ default: m.GoalsPage }))
);
const SupportAndLegalModal = React.lazy(() =>
  loadSupportAndLegalModal().then((m) => ({ default: m.SupportAndLegalModal }))
);
const MoneyCirclesModal = React.lazy(() =>
  loadMoneyCirclesModal().then((m) => ({ default: m.MoneyCirclesModal }))
);
const MerchantRulesModal = React.lazy(() =>
  loadMerchantRulesModal().then((m) => ({ default: m.MerchantRulesModal }))
);
const WhatsNewModal = React.lazy(() =>
  loadWhatsNewModal().then((m) => ({ default: m.WhatsNewModal }))
);
const AcademyTemplateModal = React.lazy(() =>
  loadAcademyTemplateModal().then((m) => ({ default: m.AcademyTemplateModal }))
);

export const MoreMenu: React.FC = () => {
  const {
    isOrgWorkspace,
    isWorkspaceModalOpen,
    setIsWorkspaceModalOpen,
    activeOrganization,
    orgCostCenters,
    orgParties,
    orgMembers,
    activeOrgSubscriptionState,
    legacyLocalOrgs,
    openOrgMigrationModal,
    pendingApprovalsCount,
    openOrgHub,
    transactions,
    categories,
    debts,
    goals,
    moneyCircles,
    settings,
    openCurrencyPicker,
    updateSettings,
    isPro,
    isBusinessPro,
    subscriptionSummary,
    setIsUpgradeModalOpen,
    setIsBackupOpen,
    setIsSettingsOpen,
    user,
    signInWithGoogleAccount,
    isAdminUser,
    refreshAdminStatus,
    openAdminPanel,
    t,
    isRTL,
  } = useApp();

  const canAccessAdminPanel = canUserAccessAdminPanelUi({
    isAdminUser,
    authUser: auth.currentUser
      ? {
          uid: auth.currentUser.uid,
          email: resolveFirebaseUserEmail(auth.currentUser),
          emailVerified: auth.currentUser.emailVerified,
          providerData: auth.currentUser.providerData,
        }
      : null,
    appUser: user,
  });

  React.useEffect(() => {
    if (canAccessAdminPanel && !isAdminUser) {
      void refreshAdminStatus();
    }
  }, [canAccessAdminPanel, isAdminUser, refreshAdminStatus]);

  React.useEffect(() => {
    const warmSubModals = () => {
      void Promise.allSettled([
        loadReportsModal(),
        loadCategoriesManagerModal(),
        loadDebtsPage(),
        loadGoalsPage(),
        loadSupportAndLegalModal(),
        loadMoneyCirclesModal(),
        loadMerchantRulesModal(),
        loadWhatsNewModal(),
      ]);
    };
    const timer = window.setTimeout(warmSubModals, 300);
    return () => window.clearTimeout(timer);
  }, []);

  const [reportsOpen, setReportsOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [moneyCirclesOpen, setMoneyCirclesOpen] = useState(false);
  const [merchantRulesOpen, setMerchantRulesOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [academyModalOpen, setAcademyModalOpen] = useState(false);
  const featureFlags = useFeatureFlags();
  const [supportLegalTab, setSupportLegalTab] = useState<'support' | 'legal' | null>(null);
  const [activeSubModal, setActiveSubModal] = useState<string | null>(null);

  const activeRulesWorkspaceKey =
    isOrgWorkspace && activeOrganization ? activeOrganization.id : 'personal';
  const merchantRulesCount = sanitizeMerchantRules(
    settings.merchantRulesByWorkspace?.[activeRulesWorkspaceKey]
  ).length;

  useModalBackHandler(reportsOpen, () => setReportsOpen(false), 'more-reports');
  useModalBackHandler(categoriesOpen, () => setCategoriesOpen(false), 'more-categories');
  useModalBackHandler(moneyCirclesOpen, () => setMoneyCirclesOpen(false), 'more-money-circles');
  useModalBackHandler(merchantRulesOpen, () => setMerchantRulesOpen(false), 'more-merchant-rules');
  useModalBackHandler(whatsNewOpen, () => setWhatsNewOpen(false), 'more-whats-new');
  useModalBackHandler(academyModalOpen, () => setAcademyModalOpen(false), 'more-academy');
  useModalBackHandler(supportLegalTab !== null, () => setSupportLegalTab(null), 'more-support-legal');
  useModalBackHandler(activeSubModal !== null, () => setActiveSubModal(null), 'more-submodal');
  useAdSuppressingOverlay(
    'more-submodals',
    Boolean(
      reportsOpen ||
        categoriesOpen ||
        moneyCirclesOpen ||
        merchantRulesOpen ||
        whatsNewOpen ||
        academyModalOpen ||
        supportLegalTab !== null ||
        activeSubModal !== null
    )
  );

  // Computed Groups list with totals
  const groupsList = React.useMemo(() => {
    const map = new Map<string, { count: number; totalExpense: number; totalIncome: number }>();
    transactions.forEach((tx) => {
      if (!doesTransactionAffectAccounting(tx)) return;
      if (tx.group?.trim()) {
        const g = tx.group.trim();
        const cur = map.get(g) || { count: 0, totalExpense: 0, totalIncome: 0 };
        const amt = getEffectiveTransactionAmount(tx);
        cur.count++;
        if (tx.type === 'expense') cur.totalExpense += amt;
        if (tx.type === 'income') cur.totalIncome += amt;
        map.set(g, cur);
      }
    });
    return Array.from(map.entries()).map(([name, data]) => ({ name, ...data }));
  }, [transactions]);

  // Computed Contacts list with counts
  const contactsList = React.useMemo(() => {
    const map = new Map<string, { count: number; totalExpense: number }>();
    transactions.forEach((tx) => {
      if (!doesTransactionAffectAccounting(tx)) return;
      if (tx.contact?.trim()) {
        const c = tx.contact.trim();
        const cur = map.get(c) || { count: 0, totalExpense: 0 };
        const amt = getEffectiveTransactionAmount(tx);
        cur.count++;
        if (tx.type === 'expense') cur.totalExpense += amt;
        map.set(c, cur);
      }
    });
    return Array.from(map.entries()).map(([name, data]) => ({ name, ...data }));
  }, [transactions]);

  // Recurring rules
  const recurringRules = React.useMemo(() => {
    return transactions.filter((tx) => tx.isRecurring && tx.recurrenceRule);
  }, [transactions]);

  const ArrowIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-y-auto min-w-0 w-full px-4 py-3 pb-24 space-y-4" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* 0. WORKSPACE SWITCHER TRIGGER CARD (Opens Standalone Workspace Modal) */}
      <div className="relative" data-testid="more-workspace-switcher">
        <button
          type="button"
          data-testid="more-workspace-switcher-btn"
          aria-expanded={isWorkspaceModalOpen}
          onClick={() => setIsWorkspaceModalOpen(true)}
          className="w-full p-3.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)]/60 shadow-xs transition-colors duration-200 flex items-center justify-between gap-3 text-start min-h-[54px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-accent)]/12 text-[var(--color-accent)] flex items-center justify-center shrink-0">
              {isOrgWorkspace ? <Building2 className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--color-muted)]">
                {t('switchWorkspace')}
              </div>
              <div className="text-xs font-bold text-[var(--color-ink)] truncate mt-0.5">
                {isOrgWorkspace && activeOrganization
                  ? activeOrganization.name
                  : t('personalWorkspace')}
              </div>
            </div>
          </div>

          <ArrowIcon className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
        </button>
      </div>

      {/* 1. HERO CARD: Admin Code Panel for Admin (all workspaces), Active Subscriber Summary, or Free Upgrade */}
      {canAccessAdminPanel ? (
        <div
          onClick={() => openAdminPanel()}
          data-testid="more-admin-hero-card"
          className="cursor-pointer p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-accent)]/40 shadow-sm hover:border-[var(--color-accent)] transition-colors flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <KeyRound className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-title text-sm font-bold text-[var(--color-ink)]">
                  {isRTL ? 'لوحة إدارة الاشتراكات' : 'Admin Subscriptions Panel'}
                </h2>
                <span className="text-xs px-1.5 py-0.5 rounded font-semibold bg-[var(--color-income)]/15 text-[var(--color-income)]">
                  {isRTL ? 'إدارة' : 'Admin'}
                </span>
              </div>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                {isRTL
                  ? 'حساب المدير مفعّل مدى الحياة (Business PRO) • اضغط لإدارة اشتراكات الحسابات والمؤسسات مباشرة'
                  : 'Admin lifetime Business PRO active • Tap to manage account & org subscriptions directly'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-medium hover:opacity-95 transition-opacity min-h-[38px]"
          >
            {isRTL ? 'فتح اللوحة' : 'Open Panel'}
          </button>
        </div>
      ) : (
        <div
          onClick={() => setIsUpgradeModalOpen(true)}
          data-testid="more-subscription-hero-card"
          className="cursor-pointer p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] shadow-sm hover:border-[var(--color-accent)] transition-colors flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {isPro ? (
              <Crown className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            ) : (
              <Crown className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-title text-sm font-bold text-[var(--color-ink)]">
                  {isBusinessPro ? (
                    isRTL ? (
                      <>
                        باقة <bdi dir="ltr">Business PRO</bdi> مفعّلة
                      </>
                    ) : (
                      'Business PRO Active'
                    )
                  ) : isPro ? (
                    isRTL ? (
                      <>
                        رصيدي <bdi dir="ltr">PRO</bdi> مفعّل
                      </>
                    ) : (
                      'Raseedi PRO Active'
                    )
                  ) : isRTL ? (
                    <>
                      الترقية إلى رصيدي <bdi dir="ltr">PRO</bdi>
                    </>
                  ) : (
                    'Upgrade to Raseedi PRO'
                  )}
                </h2>
                {!isPro && (
                  <span className="text-xs px-1.5 py-0.5 rounded font-semibold bg-[var(--color-accent)]/15 text-[var(--color-accent)]">
                    {isRTL ? 'مميز' : 'PRO'}
                  </span>
                )}
                {subscriptionSummary.isExpiringSoon && subscriptionSummary.daysRemaining !== null && (
                  <span className="text-xs px-1.5 py-0.5 rounded font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {isRTL
                      ? `متبقي ${subscriptionSummary.daysRemaining} أيام`
                      : `${subscriptionSummary.daysRemaining}d left`}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                {isPro ? (
                  subscriptionSummary.isLifetime ? (
                    isRTL ? (
                      'اشتراك دائم مدى الحياة • جميع المزايا مفتوحة'
                    ) : (
                      'Lifetime subscription • All features unlocked'
                    )
                  ) : subscriptionSummary.daysRemaining !== null ? (
                    isRTL ? (
                      `متبقي ${subscriptionSummary.daysRemaining} يوم على انتهاء الاشتراك`
                    ) : (
                      `${subscriptionSummary.daysRemaining} day(s) remaining on your plan`
                    )
                  ) : isRTL ? (
                    'جميع الميزات الاحترافية مفتوحة بالكامل بدون حدود'
                  ) : (
                    'All professional features unlocked without limits'
                  )
                ) : isRTL ? (
                  <>
                    محافظ غير محدودة، تقارير <bdi dir="ltr">PDF</bdi>، ميزانيات مخصصة، وبدون إعلانات
                  </>
                ) : (
                  'Unlimited wallets, PDF reports, category budgets, ad-free'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-medium hover:opacity-95 transition-opacity min-h-[38px]"
          >
            {isPro ? (isRTL ? 'إدارة الاشتراك' : 'Manage') : isRTL ? 'ترقية' : 'Upgrade'}
          </button>
        </div>
      )}

      {/* RASEEDI CREDITS REWARDS CARD (Strictly hidden for paid PRO / Business / Admin / Active Org) */}
      <RaseediCreditsCard />

      {/* LEGACY LOCAL ORGS MIGRATION BANNER */}
      {legacyLocalOrgs.length > 0 && (
        <button
          type="button"
          onClick={openOrgMigrationModal}
          className="w-full p-3.5 rounded-xl bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/35 hover:border-[var(--color-accent)] flex items-center justify-between gap-3 text-start transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <UploadCloud className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--color-ink)] truncate">
                {t('migrateLocalOrgsTitle')}
              </div>
              <div className="text-[11px] text-[var(--color-muted)] truncate">
                {isRTL
                  ? `${legacyLocalOrgs.length} مؤسسة محلية جاهزة للترحيل إلى السحابة`
                  : `${legacyLocalOrgs.length} local organization(s) ready to migrate`}
              </div>
            </div>
          </div>
          <ArrowIcon className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
        </button>
      )}

      {/* ENTERPRISE SECTION (Active Organization Workspace) */}
      {isOrgWorkspace && activeOrganization && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>{isRTL ? `إدارة الشركة — ${activeOrganization.name}` : `Enterprise — ${activeOrganization.name}`}</span>
            </h3>
            <button
              type="button"
              data-testid="more-open-org-hub-btn"
              onClick={() => openOrgHub('approvals')}
              className="text-[11px] font-bold text-[var(--color-accent)] hover:underline min-h-[32px] px-1"
            >
              {isRTL ? 'فتح المركز الشامل' : 'Open Full Hub'}
            </button>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl overflow-hidden divide-y divide-[var(--color-line)]">
            {/* Approvals Queue */}
            <button
              type="button"
              onClick={() => openOrgHub('approvals')}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <ClipboardCheck className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
                    <span>{t('approvalsQueue')}</span>
                    {pendingApprovalsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--color-warning)]/20 text-[var(--color-warning-text)] text-[11px] font-bold num-tabular">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL ? 'مراجعة واعتماد مصاريف وعهد الموظفين' : 'Review & approve team expenses'}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>

            {/* Cost Centers */}
            <button
              type="button"
              onClick={() => openOrgHub('cost_centers')}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <FolderKanban className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">{t('costCenters')}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL ? `${orgCostCenters.length} مركز تكلفة ومشروع` : `${orgCostCenters.length} active cost centers`}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>

            {/* Vendors, Clients & Aging */}
            <button
              type="button"
              onClick={() => openOrgHub('parties')}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <HandCoins className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">{t('vendorsAndClients')}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL ? `${orgParties.length} مورد وعميل • أعمار الديون` : `${orgParties.length} vendors & clients • Aging`}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>

            {/* Team, RBAC & Petty Cash */}
            <button
              type="button"
              onClick={() => openOrgHub('team')}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">{t('teamAndRoles')}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL
                      ? `${orgMembers.length} / ${activeOrgSubscriptionState?.seatLimit ?? activeOrganization.seatLimit ?? 5} مقاعد • عُهد وصلاحيات`
                      : `${orgMembers.length} / ${activeOrgSubscriptionState?.seatLimit ?? activeOrganization.seatLimit ?? 5} seats • Roles & petty cash`}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>

            {/* Enterprise Reports, Vouchers & Audit Log */}
            <button
              type="button"
              onClick={() => openOrgHub('reports')}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">{t('enterpriseReports')}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL ? 'الأرباح والخسائر، الضريبة، السندات المطبوعة، والتدقيق' : 'P&L, VAT, printable vouchers & audit log'}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: MONEY (المال والمعاملات) */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {isRTL ? 'المال والمعاملات' : 'Money & Accounts'}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl overflow-hidden divide-y divide-[var(--color-line)]">
          {/* Currencies & Rates */}
          <button
            onClick={() =>
              openCurrencyPicker((code) => updateSettings({ mainCurrency: code }), settings.mainCurrency)
            }
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Coins className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('currenciesRates')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? (
                    <>
                      146 عملة وأسعار حية (الرئيسية: <bdi dir="ltr">{settings.mainCurrency}</bdi>)
                    </>
                  ) : (
                    `146 currencies & live rates (${settings.mainCurrency})`
                  )}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Debts & Installments / Vendors & Clients */}
          <button
            onClick={() => (isOrgWorkspace ? openOrgHub('parties') : setActiveSubModal('debts'))}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <HandCoins className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isOrgWorkspace ? t('vendorsAndClients') : t('debtsTitle')}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isOrgWorkspace
                    ? isRTL
                      ? `الموردون والعملاء وأعمار الديون (${orgParties.length})`
                      : `Vendors, clients & aging (${orgParties.length})`
                    : isRTL
                    ? `سجل المستحقات والديون والأقساط (${debts.length})`
                    : `Debts & installments record (${debts.length})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Categories Manager */}
          <button
            onClick={() => setCategoriesOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Layers className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('categoriesManager')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? `${categories.length} تصنيف متاح مخصص` : `${categories.length} custom categories`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Merchant Auto-Categorization Rules */}
          <button
            type="button"
            data-testid="more-merchant-rules-btn"
            onClick={() => setMerchantRulesOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Wand2 className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isRTL ? 'قواعد التصنيف التلقائي للتجار' : 'Merchant Auto-Categorization Rules'}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL
                    ? `تصنيف تلقائي حسب اسم التاجر وعند الاستيراد (${merchantRulesCount})`
                    : `Auto-assign category, wallet & cost center (${merchantRulesCount})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>
        </div>
      </div>

      {/* SECTION 2: PLANNING (التخطيط المالي) */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {isRTL ? 'التخطيط المالي' : 'Financial Planning'}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl overflow-hidden divide-y divide-[var(--color-line)]">
          {/* Savings Goals */}
          <button
            onClick={() => setActiveSubModal('goals')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Target className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('goalsTitle')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? `أهداف الادخار وصناديق الطوارئ (${goals.length})` : `Savings goals & emergency funds (${goals.length})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Personal Money Circles (الجمعيات المالية) */}
          {!isOrgWorkspace && (
            <button
              type="button"
              data-testid="more-money-circles-btn"
              onClick={() => setMoneyCirclesOpen(true)}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <CircleDollarSign className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">{t('moneyCircles')}</div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL
                      ? `الجمعيات المالية للأفراد ومواعيد القبض (${moneyCircles.length})`
                      : `Rotating savings circles & payout turns (${moneyCircles.length})`}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>
          )}

          {/* Recurring Rules */}
          <button
            onClick={() => setActiveSubModal('recurring')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Repeat className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('recurringRulesManager')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? `المعاملات الدورية المجدولة تلقائياً (${recurringRules.length})` : `Scheduled recurring rules (${recurringRules.length})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Groups & Tags */}
          <button
            onClick={() => setActiveSubModal('groups')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Tag className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('groupsManager')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? `المجموعات والأوسمة والمناسبات (${groupsList.length})` : `Groups & tags (${groupsList.length})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Contacts */}
          <button
            onClick={() => setActiveSubModal('contacts')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <User className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('contactsManager')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? `جهات الاتصال والمدفوع لهم (${contactsList.length})` : `Contacts & payees (${contactsList.length})`}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Academy Template (isolated preview, zero mutation to main/org wallets) */}
          {featureFlags.academyTemplateEnabled && (
          <button
            type="button"
            data-testid="more-open-academy-btn"
            onClick={() => setAcademyModalOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <GraduationCap className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isRTL ? 'قالب الأكاديمية (أكاديمية طيبة)' : 'Academy Template (Tiba Academy)'}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL
                    ? 'محافظ المدرسين والتوزيع 70/30 والمتأخرات والربط (معاينة معزولة)'
                    : 'Teacher wallets, 70/30 split, arrears & webhook preview (isolated)'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>
          )}
        </div>
      </div>

      {/* SECTION 3: DATA (البيانات والتقارير) */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {isRTL ? 'البيانات والتقارير' : 'Data & Reports'}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl overflow-hidden divide-y divide-[var(--color-line)]">
          {/* Reports */}
          <button
            onClick={() => setReportsOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <FileText className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('reports')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? (
                    <>
                      تقارير أسبوعية وشهرية وتصدير <bdi dir="ltr">PDF</bdi> / <bdi dir="ltr">CSV</bdi>
                    </>
                  ) : (
                    'Weekly & monthly reports, export PDF / CSV'
                  )}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Backup & Restore */}
          <button
            onClick={() => setIsBackupOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Save className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('backupAndRestore')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? (
                    <>
                      مزامنة <bdi dir="ltr">Google</bdi> السحابية + <bdi dir="ltr">JSON</bdi> و <bdi dir="ltr">CSV</bdi>
                    </>
                  ) : (
                    'Google Cloud Sync + JSON / CSV backup'
                  )}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>
        </div>
      </div>

      {/* SECTION 4: SETTINGS (الإعدادات والتطبيق) */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {isRTL ? 'الإعدادات والتطبيق' : 'Settings & Preferences'}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl overflow-hidden divide-y divide-[var(--color-line)]">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <SettingsIcon className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">{t('settings')}</div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? 'اللغة والمظهر والعملات والرمز السري والخيارات' : 'Language, theme, PIN, and general options'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          <DirectPWAInstallButton variant="menu" />

          {!isNativeAndroidOrCapacitor() && featureFlags.downloadsPageEnabled && (
            <a
              href={DOWNLOADS_PAGE_PATH}
              data-testid="more-download-android-link"
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">
                    {isRTL ? 'تحميل تطبيق الأندرويد' : 'Download Android App'}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL ? 'تنزيل النسخة الرسمية بصيغة APK' : 'Get the official APK release'}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </a>
          )}

          {/* What's New */}
          <button
            type="button"
            data-testid="more-whats-new-btn"
            onClick={() => setWhatsNewOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-[var(--color-gold-text)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isRTL ? 'ما الجديد في رَصِيدِي' : "What's New"}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL ? 'استعرض أحدث المزايا والتحسينات العملية' : 'Explore the latest features and updates'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Support & Contact */}
          <button
            type="button"
            onClick={() => setSupportLegalTab('support')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <Headphones className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isRTL ? 'الدعم الفني والتواصل' : 'Support & Contact'}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL
                    ? 'البريد الإلكتروني، واتساب، وصفحات التواصل الاجتماعي'
                    : 'Email, WhatsApp, Facebook & Instagram channels'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {/* Privacy Policy & Terms */}
          <button
            type="button"
            onClick={() => setSupportLegalTab('legal')}
            className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[var(--color-muted)] shrink-0" />
              <div>
                <div className="font-semibold text-[var(--color-ink)]">
                  {isRTL ? (
                    <>
                      سياسة الخصوصية والشروط{' '}
                      <bdi dir="ltr">(Privacy Policy &amp; Terms)</bdi>
                    </>
                  ) : (
                    'Privacy Policy & Terms'
                  )}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isRTL
                    ? 'ملفات الارتباط، حفظ البيانات محلياً، وشروط الاستخدام'
                    : 'Cookies, offline-first data privacy & terms of use'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
          </button>

          {canAccessAdminPanel && (
            <button
              type="button"
              data-testid="more-admin-panel-btn"
              onClick={() => openAdminPanel()}
              className="w-full p-3.5 flex items-center justify-between text-xs hover:bg-[var(--color-bg)] transition-colors text-start min-h-[44px]"
            >
              <div className="flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--color-ink)]">
                    {isRTL ? 'لوحة إدارة الاشتراكات' : 'Admin Subscriptions Panel'}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {isRTL
                      ? 'إدارة اشتراكات الحسابات والمؤسسات مباشرة وتغيير الرمز السري'
                      : 'Manage account & organization subscriptions directly and update Admin PIN'}
                  </div>
                </div>
              </div>
              <ArrowIcon className="w-4 h-4 text-[var(--color-muted)]" />
            </button>
          )}
        </div>
      </div>

      {/* SECTION 4.5: ACCOUNT & DEVICE PRIVACY (الحساب وتسجيل الخروج) */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {isRTL ? 'الحساب والخصوصية' : 'Account & Session'}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {user?.isLoggedIn && user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  loading="lazy"
                  decoding="async"
                  className="w-9 h-9 rounded-full border border-[var(--color-line)] shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[var(--color-accent)]/15 text-[var(--color-accent)] flex items-center justify-center text-xs font-bold shrink-0">
                  {user?.isLoggedIn ? (user.name || 'R').charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--color-ink)] truncate">
                  {user?.isLoggedIn
                    ? user.name
                    : isRTL
                    ? 'وضع الزائر (حساب محلي)'
                    : 'Guest Session (Local Only)'}
                </div>
                <div className="text-[11px] text-[var(--color-muted)] truncate" dir={user?.isLoggedIn ? 'ltr' : undefined}>
                  {user?.isLoggedIn
                    ? user.email
                    : isRTL
                    ? 'البيانات محفوظة على هذا المتصفح فقط'
                    : 'Data is saved locally on this device only'}
                </div>
              </div>
            </div>
          </div>

          {!user?.isLoggedIn && (
            <button
              type="button"
              data-testid="more-google-signin-btn"
              onClick={() => void signInWithGoogleAccount()}
              className="w-full py-2.5 px-3 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold flex items-center justify-center gap-1.5 min-h-[42px]"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{isRTL ? 'ربط حساب جوجل' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Direct Support Card */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--color-muted)]">
          <span>{isRTL ? 'تواصل سريع مع فريق رَصِيدِي' : 'Quick Contact & Support'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`mailto:${SUPPORT_CONFIG.email}`}
            className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] flex items-center gap-2 text-xs text-[var(--color-ink)] transition-colors min-h-[44px]"
          >
            <Mail className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <span className="truncate font-medium">
              {isRTL ? 'تواصل معنا عبر البريد' : 'Email Support'}
            </span>
          </a>
          <a
            href={SUPPORT_CONFIG.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] flex items-center gap-2 text-xs text-[var(--color-ink)] transition-colors min-h-[44px]"
          >
            <MessageCircle className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <span className="truncate font-medium">
              {isRTL ? 'واتساب مباشر' : 'WhatsApp'}
            </span>
          </a>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={buildProblemReportUrl()}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="report-problem-btn"
            className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] flex items-center gap-2 text-xs text-[var(--color-ink)] transition-colors min-h-[44px]"
          >
            <Bug className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <span className="truncate font-medium">
              {isRTL ? 'واجهت مشكلة؟' : 'Report a problem'}
            </span>
          </a>
          <a
            href={buildSuggestionUrl()}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="suggest-improvement-btn"
            className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[var(--color-accent)] flex items-center gap-2 text-xs text-[var(--color-ink)] transition-colors min-h-[44px]"
          >
            <Lightbulb className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <span className="truncate font-medium">
              {isRTL ? 'اقترح تطوير' : 'Suggest an improvement'}
            </span>
          </a>
        </div>
      </div>

      {/* SECTION 5: FOLLOW US ON SOCIAL MEDIA (تابعنا على مواقع التواصل) */}
      <div className="space-y-1.5" data-testid="follow-us-section">
        <h3 className="text-xs font-semibold text-[var(--color-muted)] px-1 uppercase tracking-wider">
          {t('followUs')}
        </h3>
        <div className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-xl p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={SUPPORT_CONFIG.defaultFacebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="social-link-facebook"
              className="group px-3 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[#1877F2]/60 flex items-center justify-between gap-2.5 text-xs text-[var(--color-ink)] transition-colors min-h-[50px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[#1877F2]/12 text-[#1877F2]"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                    <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.7V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.7v8h3.1z" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-ink)] truncate">
                    {t('facebookPage')}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)] truncate">
                    {isRTL ? 'الصفحة الرسمية على فيسبوك' : 'Official Facebook Page'}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--color-muted)] group-hover:text-[#1877F2] shrink-0 transition-colors" />
            </a>

            <a
              href={SUPPORT_CONFIG.defaultInstagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="social-link-instagram"
              className="group px-3 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] hover:border-[#E1306C]/60 flex items-center justify-between gap-2.5 text-xs text-[var(--color-ink)] transition-colors min-h-[50px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[#E1306C]/12 text-[#E1306C]"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--color-ink)] truncate">
                    {t('instagramPage')}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)] truncate">
                    <bdi dir="ltr">@raseedi.app</bdi>
                  </div>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--color-muted)] group-hover:text-[#E1306C] shrink-0 transition-colors" />
            </a>
          </div>
        </div>
      </div>

      {/* Quick Footer & About App Card */}
      <div className="pt-1 pb-2 flex flex-col items-center gap-2 text-center">
        <button
          type="button"
          onClick={() => setSupportLegalTab('support')}
          className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-accent)] transition-colors"
        >
          <BrandLogo
            className="w-10 h-10 rounded-xl object-cover shadow-sm shrink-0"
            title={t('appName')}
            lazy={true}
          />
          <div className="text-start">
            <div className="font-title text-xs font-bold text-[var(--color-ink)]">
              {isRTL ? 'عن تطبيق رَصِيدِي' : 'About Raseedi'}
            </div>
            <div className="text-[11px] text-[var(--color-muted)]">
              {isRTL ? 'الإدارة المالية للأفراد والشركات' : 'Personal & Business Finance'}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSupportLegalTab('legal')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] text-[var(--color-muted)] hover:text-[var(--color-accent)] underline underline-offset-4 transition-colors min-h-[44px]"
        >
          {isRTL ? (
            <>
              سياسة الخصوصية وشروط الاستخدام{' '}
              <bdi dir="ltr">(Privacy Policy &amp; Terms)</bdi>
            </>
          ) : (
            'Privacy Policy & Terms of Use'
          )}
        </button>
      </div>

      {/* Modals (lazy-loaded on demand) */}
      {reportsOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <ReportsModal isOpen={reportsOpen} onClose={() => setReportsOpen(false)} />
        </React.Suspense>
      )}
      {categoriesOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <CategoriesManagerModal isOpen={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
        </React.Suspense>
      )}
      {moneyCirclesOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <MoneyCirclesModal isOpen={moneyCirclesOpen} onClose={() => setMoneyCirclesOpen(false)} />
        </React.Suspense>
      )}
      {supportLegalTab !== null && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <SupportAndLegalModal
            isOpen={true}
            initialTab={supportLegalTab}
            onClose={() => setSupportLegalTab(null)}
          />
        </React.Suspense>
      )}

      {/* Debts Sub-Modal */}
      {activeSubModal === 'debts' && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-bg)] text-[var(--color-ink)] overflow-y-auto">
          <div className="sticky top-0 z-30 p-3 bg-[var(--color-surface)] border-b border-[var(--color-line)] flex items-center justify-between">
            <span className="font-title text-sm font-bold">
              {isOrgWorkspace
                ? t('vendorsAndClients')
                : isRTL
                ? 'الديون والأقساط'
                : 'Debts & Installments'}
            </span>
            <button
              onClick={() => setActiveSubModal(null)}
              className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-lg border border-[var(--color-line)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 max-w-lg mx-auto w-full">
            <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
              <DebtsPage />
            </React.Suspense>
          </div>
        </div>
      )}

      {/* Goals Sub-Modal */}
      {activeSubModal === 'goals' && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-bg)] text-[var(--color-ink)] overflow-y-auto">
          <div className="sticky top-0 z-30 p-3 bg-[var(--color-surface)] border-b border-[var(--color-line)] flex items-center justify-between">
            <span className="font-title text-sm font-bold">{isRTL ? 'أهداف الادخار' : 'Savings Goals'}</span>
            <button
              onClick={() => setActiveSubModal(null)}
              className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-ink)] rounded-lg border border-[var(--color-line)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 max-w-lg mx-auto w-full">
            <React.Suspense fallback={<InlineSectionSkeleton isRTL={isRTL} />}>
              <GoalsPage />
            </React.Suspense>
          </div>
        </div>
      )}

      {/* Groups Sub-Modal */}
      {activeSubModal === 'groups' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 text-[var(--color-ink)] shadow-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-line)] mb-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Tag className="w-4 h-4 text-[var(--color-warning-text)]" />
                <span>{t('groupsManager')}</span>
              </h3>
              <button onClick={() => setActiveSubModal(null)} className="p-1 text-[var(--color-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {groupsList.length === 0 ? (
                <EmptyStateGuide
                  icon={<Tag className="w-6 h-6" />}
                  isRTL={isRTL}
                  title={isRTL ? 'لا توجد مجموعات أو وسوم بعد' : 'No groups or tags yet'}
                  description={
                    isRTL
                      ? 'تجمع الوسوم مصروفات مشروع أو مناسبة واحدة (مثل #سفر، #تجهيز) في ملخص واضح.'
                      : 'Tags group expenses for a trip, event, or project in one clear breakdown.'
                  }
                  tips={
                    isRTL
                      ? [
                          'أضف وسماً أثناء تسجيل المعاملة مثل: سفر، رمضان، أو صيانة.',
                          'يتم احتساب إجمالي المصروف والدخل تلقائياً لكل وسم دون تكرار.',
                        ]
                      : [
                          'Add a group/tag inside any transaction (e.g. trip, home, project).',
                          'Totals update automatically so you can review event spending anytime.',
                        ]
                  }
                />
              ) : (
                groupsList.map((g) => (
                  <div
                    key={g.name}
                    className="p-3 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-[var(--color-ink)]">#{g.name}</span>
                      <span className="text-xs text-[var(--color-muted)] block">
                        {g.count} {isRTL ? 'معاملة مسجلة' : 'transactions'}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-[var(--color-expense)] num-tabular">
                      −{g.totalExpense} {settings.mainCurrency}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Contacts Sub-Modal */}
      {activeSubModal === 'contacts' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 text-[var(--color-ink)] shadow-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-line)] mb-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <User className="w-4 h-4 text-[var(--color-accent)]" />
                <span>{t('contactsManager')}</span>
              </h3>
              <button onClick={() => setActiveSubModal(null)} className="p-1 text-[var(--color-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {contactsList.length === 0 ? (
                <EmptyStateGuide
                  icon={<User className="w-6 h-6" />}
                  isRTL={isRTL}
                  title={isRTL ? 'لا توجد جهات اتصال مسجلة بعد' : 'No contacts recorded yet'}
                  description={
                    isRTL
                      ? 'اربط معاملاتك بأسماء الأشخاص أو الجهات لمعرفة إجمالي المدفوعات لكل طرف.'
                      : 'Link transactions to people or payees to see total spending per contact.'
                  }
                  tips={
                    isRTL
                      ? [
                          'اكتب اسم الشخص أو الجهة في حقل جهة الاتصال عند إضافة أي معاملة.',
                          'يساعدك السجل في مراجعة المدفوعات المتكررة لصاحب العقار أو الموردين.',
                        ]
                      : [
                          'Fill in the contact field when adding rent, supplier, or shared expenses.',
                          'Quickly audit total transactions and amounts per payee.',
                        ]
                  }
                />
              ) : (
                contactsList.map((c) => (
                  <div
                    key={c.name}
                    className="p-3 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-[var(--color-ink)]">{c.name}</span>
                      <span className="text-xs text-[var(--color-muted)] block">
                        {c.count} {isRTL ? 'معاملة مرتبطة' : 'transactions linked'}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-[var(--color-ink)] num-tabular">
                      {c.totalExpense} {settings.mainCurrency}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recurring Rules Sub-Modal */}
      {activeSubModal === 'recurring' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 text-[var(--color-ink)] shadow-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-line)] mb-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Repeat className="w-4 h-4 text-[var(--color-accent)]" />
                <span>{t('recurringRulesManager')}</span>
              </h3>
              <button onClick={() => setActiveSubModal(null)} className="p-1 text-[var(--color-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {recurringRules.length === 0 ? (
                <EmptyStateGuide
                  icon={<Repeat className="w-6 h-6" />}
                  isRTL={isRTL}
                  title={isRTL ? 'لا توجد معاملات متكررة نشطة' : 'No active recurring rules'}
                  description={
                    isRTL
                      ? 'جدول الالتزامات الشهرية الثابتة مثل الإيجار والاشتراكات والراتب ليتم تذكيرك بمواعيدها.'
                      : 'Schedule fixed monthly obligations like rent, subscriptions, or salary.'
                  }
                  tips={
                    isRTL
                      ? [
                          'فعّل خيار «معاملة متكررة» عند إضافة راتب أو اشتراك شهري.',
                          'يعرض المدير الموعد القادم والتكرار الدوري في مكان واحد.',
                        ]
                      : [
                          'Enable recurring frequency when creating salary or subscription entries.',
                          'Review cadence and upcoming due dates here at a glance.',
                        ]
                  }
                />
              ) : (
                recurringRules.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-[var(--color-ink)]">
                      <span>{tx.notes || (isRTL ? 'معاملة دورية' : 'Recurring rule')}</span>
                      <span className="font-mono text-[var(--color-income)] num-tabular">
                        {tx.amount} {tx.currency}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--color-muted)]">
                      {isRTL ? 'تتكرر:' : 'Repeats:'} {tx.recurrenceRule?.frequency} • {isRTL ? 'الموعد القادم:' : 'Next due:'} {tx.recurrenceRule?.nextDueDate}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {merchantRulesOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <MerchantRulesModal
            isOpen={merchantRulesOpen}
            onClose={() => setMerchantRulesOpen(false)}
          />
        </React.Suspense>
      )}

      {whatsNewOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <WhatsNewModal
            isOpen={whatsNewOpen}
            onClose={() => setWhatsNewOpen(false)}
            isRTL={isRTL}
          />
        </React.Suspense>
      )}

      {academyModalOpen && (
        <React.Suspense fallback={<ModalOverlaySkeleton isRTL={isRTL} />}>
          <AcademyTemplateModal
            isOpen={academyModalOpen}
            onClose={() => setAcademyModalOpen(false)}
          />
        </React.Suspense>
      )}
    </div>
  );
};
