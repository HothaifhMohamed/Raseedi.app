import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  ReceiptText,
  Wallet as WalletIcon,
  MessageCircle,
  FileBarChart2,
  PlugZap,
  ShieldCheck,
  X,
  RotateCcw,
  AlertTriangle,
  Link2,
  Eye,
  KeyRound,
  Search,
  DatabaseBackup,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AcademyCurrency,
  AcademyPaymentMethod,
  AcademyRole,
  AcademyState,
  buildAcademyMigrationProposal,
  buildArrearsWhatsAppUrl,
  buildTibaReadOnlySnapshot,
  canRoleAccessAcademyScreen,
  canRoleManageKeysAndRoles,
  canRolePostPaymentsOrReversals,
  computeAcademyArrears,
  computeAcademyPaymentDistribution,
  computeAcademyWalletBalances,
  createLocalPreviewAcademyState,
  filterAcademyStateForRole,
  formatAcademyMoney,
  getDistributionRule,
  isEntryReversed,
  mapAndPostUnmappedEvent,
  postAcademyPayment,
  processIncomingAcademyWebhookEvent,
  reverseAcademyPayment,
} from '../../services/academyTemplate';
import {
  clearLocalAcademyState,
  loadLocalAcademyState,
  saveLocalAcademyState,
} from '../../services/academyStorage';
import { normalizeArabicPersianNumerals, parseLocalizedNumber } from '../../services/numbers';
import { useModalBackHandler } from '../../hooks/useModalBackHandler';
import { useAdSuppressingOverlay } from '../../hooks/useAdSuppressingOverlay';

type AcademyScreenId =
  | 'dashboard'
  | 'students'
  | 'payment'
  | 'wallets'
  | 'arrears'
  | 'reports'
  | 'integrations'
  | 'roles';

interface AcademyTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_PERIOD = '2026-12';

const METHOD_LABELS: Record<AcademyPaymentMethod, { ar: string; en: string }> = {
  cash: { ar: 'نقدي', en: 'Cash' },
  bank_transfer: { ar: 'تحويل بنكي', en: 'Bank Transfer' },
  instapay: { ar: 'إنستاباي', en: 'InstaPay' },
  vodafone_cash: { ar: 'فودافون كاش', en: 'Vodafone Cash' },
  card: { ar: 'بطاقة بنكية', en: 'Card' },
  other: { ar: 'أخرى', en: 'Other' },
};

const ROLE_LABELS: Record<AcademyRole, { ar: string; en: string }> = {
  manager: { ar: 'مدير الأكاديمية', en: 'Manager' },
  accountant: { ar: 'محاسب', en: 'Accountant' },
  teacher: { ar: 'مدرس (نطاقه فقط)', en: 'Teacher (Own Only)' },
};

export const AcademyTemplateModal: React.FC<AcademyTemplateModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { isRTL, wallets: mainWallets, activeOrganization, legacyLocalOrgs } = useApp();

  useModalBackHandler(isOpen, onClose, 'academy-template');
  useAdSuppressingOverlay('academy-template-modal', isOpen);

  const [state, setState] = useState<AcademyState>(() => loadLocalAcademyState());
  const [activeScreen, setActiveScreen] = useState<AcademyScreenId>('dashboard');
  const [activeRole, setActiveRole] = useState<AcademyRole>('manager');
  const [activeTeacherId, setActiveTeacherId] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(DEFAULT_PERIOD);
  const [studentSearch, setStudentSearch] = useState<string>('');

  // Record Payment form state
  const [payStudentId, setPayStudentId] = useState<string>('');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payDiscount, setPayDiscount] = useState<string>('0');
  const [payCurrency, setPayCurrency] = useState<AcademyCurrency>('EGP');
  const [payMethod, setPayMethod] = useState<AcademyPaymentMethod>('cash');
  const [payOverrideEnabled, setPayOverrideEnabled] = useState<boolean>(false);
  const [payOverridePct, setPayOverridePct] = useState<string>('70');
  const [payOverrideReason, setPayOverrideReason] = useState<string>('');
  const [payNote, setPayNote] = useState<string>('');
  const [payFeedback, setPayFeedback] = useState<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);

  // Reversal dialog state
  const [reversingEntryId, setReversingEntryId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState<string>('');

  // Mapping retroactive form state
  const [mapSelections, setMapSelections] = useState<
    Record<string, { studentId: string; teacherId: string; courseId: string }>
  >({});

  // Server integration metadata (client NEVER holds/verifies webhook secret)
  const [integrationMessage, setIntegrationMessage] = useState<string | null>(null);

  const persist = (next: AcademyState) => {
    setState(next);
    saveLocalAcademyState(next);
  };

  // Resolve active teacher fallback safely (fail closed if empty)
  const effectiveTeacherId = activeTeacherId || state.teachers[0]?.id || '';

  // Strictly role-scoped view state
  const scopedState = useMemo(
    () => filterAcademyStateForRole(state, activeRole, effectiveTeacherId),
    [state, activeRole, effectiveTeacherId]
  );

  const walletBalances = useMemo(
    () => computeAcademyWalletBalances(scopedState),
    [scopedState]
  );

  const arrearsRows = useMemo(
    () => computeAcademyArrears(scopedState, selectedPeriod),
    [scopedState, selectedPeriod]
  );

  const tibaRows = useMemo(
    () => buildTibaReadOnlySnapshot(scopedState, selectedPeriod),
    [scopedState, selectedPeriod]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return scopedState.students;
    return scopedState.students.filter((s) => s.name.toLowerCase().includes(q));
  }, [scopedState.students, studentSearch]);

  const selectedPayStudent = useMemo(
    () => scopedState.students.find((s) => s.id === payStudentId) || scopedState.students[0] || null,
    [scopedState.students, payStudentId]
  );

  const liveDistributionPreview = useMemo(() => {
    if (!selectedPayStudent) return null;
    const rule = getDistributionRule(state, selectedPayStudent.courseId, selectedPayStudent.teacherId);
    const gross = parseLocalizedNumber(payAmount);
    const disc = parseLocalizedNumber(payDiscount);
    if (Number.isNaN(gross) || gross <= 0) return null;
    return computeAcademyPaymentDistribution({
      grossAmount: gross,
      discountAmount: Number.isNaN(disc) ? 0 : disc,
      ruleTeacherPercent: rule.teacherPercent,
      overrideTeacherPercent: payOverrideEnabled ? Number(payOverridePct) : undefined,
      overrideReason: payOverrideEnabled ? payOverrideReason : undefined,
    });
  }, [
    selectedPayStudent,
    state,
    payAmount,
    payDiscount,
    payOverrideEnabled,
    payOverridePct,
    payOverrideReason,
  ]);

  const allTabs: Array<{ id: AcademyScreenId; labelAr: string; labelEn: string; icon: React.ReactNode }> = [
    { id: 'dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'students', labelAr: 'مالية الطلاب', labelEn: 'Students', icon: <Users className="w-4 h-4" /> },
    { id: 'payment', labelAr: 'تسجيل دفعة', labelEn: 'Record Payment', icon: <ReceiptText className="w-4 h-4" /> },
    { id: 'wallets', labelAr: 'المحافظ', labelEn: 'Wallets', icon: <WalletIcon className="w-4 h-4" /> },
    { id: 'arrears', labelAr: 'المتأخرات', labelEn: 'Arrears', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'reports', labelAr: 'التقارير والتدقيق', labelEn: 'Reports', icon: <FileBarChart2 className="w-4 h-4" /> },
    { id: 'integrations', labelAr: 'التكامل وطيبة', labelEn: 'Integrations', icon: <PlugZap className="w-4 h-4" /> },
    { id: 'roles', labelAr: 'الأدوار', labelEn: 'Roles', icon: <ShieldCheck className="w-4 h-4" /> },
  ];
  const visibleTabs = allTabs.filter((tab) => canRoleAccessAcademyScreen(activeRole, tab.id));

  // If teacher switches role while on a restricted screen, fall back to dashboard cleanly
  const currentScreen: AcademyScreenId = canRoleAccessAcademyScreen(activeRole, activeScreen)
    ? activeScreen
    : 'dashboard';

  if (!isOpen) return null;

  const handleLoadPreviewSample = () => {
    const sample = createLocalPreviewAcademyState(selectedPeriod);
    persist(sample);
    setActiveTeacherId(sample.teachers[0]?.id || '');
    setPayStudentId(sample.students[0]?.id || '');
    setPayAmount('1000');
    setPayFeedback({
      kind: 'ok',
      text: isRTL
        ? 'تم تحميل بيانات معاينة محلية فقط — لم يتم تعديل قاعدة البيانات أو أي محفظة حقيقية.'
        : 'Local preview dataset loaded only — no database or real wallet modified.',
    });
  };

  const handleClearPreview = () => {
    clearLocalAcademyState();
    const empty = loadLocalAcademyState();
    setState(empty);
    setActiveTeacherId('');
    setPayStudentId('');
    setPayFeedback(null);
  };

  const handleGenerateMigrationProposal = () => {
    const orgs: Array<{ id: string; name: string; currency: string }> = [];
    if (activeOrganization) {
      orgs.push({
        id: activeOrganization.id,
        name: activeOrganization.name,
        currency: activeOrganization.currency,
      });
    }
    for (const legacy of legacyLocalOrgs) {
      orgs.push({
        id: legacy.organization.id,
        name: legacy.organization.name,
        currency: legacy.organization.currency,
      });
    }
    const proposal = buildAcademyMigrationProposal({
      organizations: orgs,
      wallets: mainWallets.map((w) => ({ workspaceId: w.workspaceId, balance: w.balance })),
    });
    persist({
      ...state,
      migrationProposal: proposal,
      auditLog: [
        {
          id: `aud_${Date.now().toString(36)}`,
          action: 'migration_proposal_generated',
          actorRole: activeRole,
          actorLabel: ROLE_LABELS[activeRole].ar,
          entityId: proposal.id,
          summary: `إنشاء تقرير جرد ومقترح رصيد افتتاحي فقط (${proposal.items.length} حساب) بدون أي تعديل للأرصدة`,
          createdAtMs: Date.now(),
        },
        ...state.auditLog,
      ],
    });
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRolePostPaymentsOrReversals(activeRole)) return;
    if (!selectedPayStudent) {
      setPayFeedback({
        kind: 'error',
        text: isRTL ? 'أضف أو حمّل بيانات طلاب أولاً.' : 'Load or add student records first.',
      });
      return;
    }
    const gross = parseLocalizedNumber(payAmount);
    const disc = parseLocalizedNumber(payDiscount);

    const outcome = postAcademyPayment(state, {
      source: 'manual',
      occurredAt: new Date().toISOString().slice(0, 10),
      period: selectedPeriod,
      method: payMethod,
      currency: payCurrency,
      studentId: selectedPayStudent.id,
      teacherId: selectedPayStudent.teacherId,
      courseId: selectedPayStudent.courseId,
      grossAmount: gross,
      discountAmount: Number.isNaN(disc) ? 0 : disc,
      overrideTeacherPercent: payOverrideEnabled ? Number(payOverridePct) : undefined,
      overrideReason: payOverrideEnabled ? payOverrideReason : undefined,
      actorRole: activeRole,
      actorLabel: ROLE_LABELS[activeRole].ar,
      note: payNote,
    });

    if (outcome.ok === false) {
      const errCode = 'error' in outcome ? outcome.error : 'INVALID_PAYMENT';
      const msg =
        errCode === 'OVERRIDE_REASON_REQUIRED'
          ? isRTL
            ? 'يجب إدخال سبب واضح عند تجاوز نسبة التوزيع الافتراضية.'
            : 'A reason is required when overriding the default split.'
          : errCode === 'DISCOUNT_EXCEEDS_AMOUNT'
          ? isRTL
            ? 'قيمة الخصم لا يمكن أن تتجاوز المبلغ.'
            : 'Discount cannot exceed payment amount.'
          : isRTL
          ? 'تحقق من صحة المبلغ وبيانات الدفعة.'
          : 'Please check payment amount and details.';
      setPayFeedback({ kind: 'error', text: msg });
      return;
    }

    persist(outcome.state);
    if (outcome.conflictFlag) {
      setPayFeedback({
        kind: 'warn',
        text: isRTL
          ? 'تم رصد تعارض دفعة مكررة من مصدرين مختلفين — تم وضع علامة مراجعة ولم تُحتسب مرتين.'
          : 'Suspected duplicate across two sources — flagged without double-counting.',
      });
      return;
    }
    if (outcome.duplicate) {
      setPayFeedback({
        kind: 'warn',
        text: isRTL ? 'دفعة مكررة — تم تجاهل الترحيل المزدوج.' : 'Duplicate ignored without double posting.',
      });
      return;
    }
    setPayAmount('');
    setPayDiscount('0');
    setPayOverrideEnabled(false);
    setPayOverrideReason('');
    setPayNote('');
    setPayFeedback({
      kind: 'ok',
      text: isRTL
        ? 'تم تسجيل الدفعة كقيد غير قابل للحذف أو التعديل — وظهر الطالب مدفوعاً في عرض طيبة.'
        : 'Payment posted as an immutable entry and reflected as paid in Tiba view.',
    });
  };

  const handleConfirmReversal = () => {
    if (!reversingEntryId) return;
    const outcome = reverseAcademyPayment({
      state,
      entryId: reversingEntryId,
      reason: reversalReason,
      actorRole: activeRole,
      actorLabel: ROLE_LABELS[activeRole].ar,
    });
    if (outcome.ok === false) {
      const errCode = 'error' in outcome ? outcome.error : 'REVERSAL_FAILED';
      setPayFeedback({
        kind: 'error',
        text:
          errCode === 'REVERSAL_REASON_REQUIRED'
            ? isRTL
              ? 'سبب القيد العكسي إلزامي.'
              : 'Reversal reason is required.'
            : isRTL
            ? 'تعذر تنفيذ القيد العكسي.'
            : 'Unable to post reversal.',
      });
      return;
    }
    persist(outcome.state);
    setReversingEntryId(null);
    setReversalReason('');
    setPayFeedback({
      kind: 'ok',
      text: isRTL
        ? 'تم إنشاء قيد عكسي مع بقاء القيد الأصلي في السجل والتدقيق.'
        : 'Reversal entry posted; original entry remains preserved in ledger & audit log.',
    });
  };

  const handleUpdateRulePercent = (courseId: string, teacherId: string, nextTeacherPct: number) => {
    if (!canRolePostPaymentsOrReversals(activeRole)) return;
    const clamped = Math.max(0, Math.min(100, Math.round(nextTeacherPct)));
    const existingIdx = state.distributionRules.findIndex(
      (r) => r.courseId === courseId && r.teacherId === teacherId
    );
    const updated = [...state.distributionRules];
    const rec = {
      id: existingIdx >= 0 ? updated[existingIdx].id : `rule_${courseId}_${teacherId}`,
      courseId,
      teacherId,
      teacherPercent: clamped,
      academyPercent: 100 - clamped,
      updatedAtMs: Date.now(),
    };
    if (existingIdx >= 0) updated[existingIdx] = rec;
    else updated.push(rec);

    persist({
      ...state,
      distributionRules: updated,
      auditLog: [
        {
          id: `aud_${Date.now().toString(36)}`,
          action: 'rule_updated',
          actorRole: activeRole,
          actorLabel: ROLE_LABELS[activeRole].ar,
          entityId: rec.id,
          summary: `تحديث قاعدة التوزيع إلى ${clamped}/${100 - clamped} (مدرس/أكاديمية)`,
          createdAtMs: Date.now(),
        },
        ...state.auditLog,
      ],
    });
  };

  const handleSimulateConflictWebhook = () => {
    const sampleStudent = state.students[0];
    if (!sampleStudent) return;
    const res = processIncomingAcademyWebhookEvent(state, {
      event_id: `evt_wh_conflict_${Date.now().toString(36)}`,
      type: 'payment.succeeded',
      occurred_at: new Date().toISOString().slice(0, 10),
      student_external_id: sampleStudent.externalId || sampleStudent.id,
      teacher_external_id: state.teachers.find((t) => t.id === sampleStudent.teacherId)?.externalId || '',
      course_external_id: state.courses.find((c) => c.id === sampleStudent.courseId)?.externalId || '',
      amount: sampleStudent.monthlyFeeMinor / 100,
      currency: sampleStudent.currency,
      period: selectedPeriod,
      method: 'instapay',
      source_ref: `TIBA-DUP-${Date.now().toString(36)}`,
    });
    persist(res.state);
    setIntegrationMessage(
      res.status === 'conflict'
        ? isRTL
          ? 'تم رصد تعارض مع دفعة يدوية سابقة — لم يُحتسب المبلغ مرتين وظهر في عرض طيبة.'
          : 'Conflict detected against an existing manual payment — not double-counted.'
        : isRTL
        ? `نتيجة المحاكاة المحلية: ${res.status}`
        : `Local preview result: ${res.status}`
    );
  };

  const handleMapAndPost = (unmappedId: string) => {
    const sel = mapSelections[unmappedId];
    const studentId = sel?.studentId || state.students[0]?.id || '';
    const teacherId = sel?.teacherId || state.teachers[0]?.id || '';
    const courseId = sel?.courseId || state.courses[0]?.id || '';
    const outcome = mapAndPostUnmappedEvent({
      state,
      unmappedId,
      studentId,
      teacherId,
      courseId,
      actorRole: activeRole,
      actorLabel: ROLE_LABELS[activeRole].ar,
    });
    if (!outcome.ok) {
      setIntegrationMessage(isRTL ? 'اختر الطالب والمدرس والكورس أولاً.' : 'Select student, teacher, and course first.');
      return;
    }
    persist(outcome.state);
    setIntegrationMessage(
      isRTL
        ? `تم الربط والترحيل مرة واحدة (${outcome.postedStatus}).`
        : `Mapped and posted once (${outcome.postedStatus}).`
    );
  };

  const totalAcademyMinor = walletBalances
    .filter((b) => b.wallet.kind === 'academy')
    .reduce((sum, b) => sum + b.netMinor, 0);
  const totalTeacherMinor = walletBalances
    .filter((b) => b.wallet.kind === 'teacher')
    .reduce((sum, b) => sum + b.netMinor, 0);
  const totalArrearsMinor = arrearsRows.reduce((sum, r) => sum + r.remainingMinor, 0);
  const openConflictsCount = scopedState.conflicts.filter((c) => c.status === 'open').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-0 sm:p-4"
      dir={isRTL ? 'rtl' : 'ltr'}
      data-testid="academy-template-modal"
    >
      <div className="w-full h-full sm:h-[90vh] sm:max-w-5xl bg-[var(--color-bg)] sm:rounded-2xl border border-[var(--color-line)] flex flex-col overflow-hidden raseedi-surface-overlay">
        {/* Top Bar (3 concise zones) */}
        <header className="px-4 sm:px-6 py-3.5 bg-[var(--color-surface)] border-b border-[var(--color-line)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <GraduationCap className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            <h2 className="font-title text-base font-bold text-[var(--color-ink)] truncate whitespace-nowrap">
              {state.academyName}
            </h2>
            <span className="hidden sm:inline text-xs text-[var(--color-muted)] whitespace-nowrap">
              · {ROLE_LABELS[activeRole][isRTL ? 'ar' : 'en']}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              type="month"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              aria-label={isRTL ? 'الفترة المالية' : 'Billing period'}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[40px] num-tabular"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label={isRTL ? 'إغلاق' : 'Close'}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Quiet Local Preview Notice + Actions */}
        <div className="px-4 sm:px-6 py-2 bg-[var(--color-gold-soft)] border-b border-[var(--color-line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-gold-text)] shrink-0">
          <span>
            {isRTL
              ? 'معاينة محلية معزولة — لا تغيّر أي بيانات سحابية أو محافظ حالية'
              : 'Isolated local preview — does not modify Firestore or existing wallets'}
          </span>
          <div className="flex items-center gap-2">
            {state.students.length === 0 ? (
              <button
                type="button"
                data-testid="academy-load-preview-btn"
                onClick={handleLoadPreviewSample}
                className="px-3 py-1 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold min-h-[34px] whitespace-nowrap"
              >
                {isRTL ? 'تحميل معاينة محلية' : 'Load Local Preview'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClearPreview}
                className="px-2.5 py-1 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] font-medium min-h-[34px] whitespace-nowrap"
              >
                {isRTL ? 'تفريغ المعاينة' : 'Clear Preview'}
              </button>
            )}
          </div>
        </div>

        {/* 8-Screen Horizontal Navigation Strip */}
        <nav
          aria-label={isRTL ? 'شاشات قالب الأكاديمية' : 'Academy template screens'}
          className="px-4 sm:px-6 py-2 bg-[var(--color-surface)] border-b border-[var(--color-line)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
        >
          {visibleTabs.map((tab) => {
            const active = currentScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`academy-tab-${tab.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveScreen(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] transition-colors ${
                  active
                    ? 'bg-[var(--color-accent)]/12 text-[var(--color-accent)]'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-bg)]'
                }`}
              >
                {tab.icon}
                <span>{isRTL ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Viewport */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* SCREEN 1: DASHBOARD */}
          {currentScreen === 'dashboard' && (
            <div className="space-y-5" data-testid="academy-screen-dashboard">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {activeRole !== 'teacher' && (
                  <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-1">
                    <span className="text-xs text-[var(--color-muted)]">
                      {isRTL ? 'رصيد الأكاديمية' : 'Academy Balance'}
                    </span>
                    <div className="text-lg font-bold text-[var(--color-ink)] num-tabular">
                      <bdi dir="ltr">{formatAcademyMoney(totalAcademyMinor, 'EGP')}</bdi>
                    </div>
                  </div>
                )}
                <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-1">
                  <span className="text-xs text-[var(--color-muted)]">
                    {activeRole === 'teacher'
                      ? isRTL
                        ? 'رصيد محفظتي'
                        : 'My Wallet'
                      : isRTL
                      ? 'مستحقات المدرسين'
                      : 'Teachers Total'}
                  </span>
                  <div className="text-lg font-bold text-[var(--color-income)] num-tabular">
                    <bdi dir="ltr">{formatAcademyMoney(totalTeacherMinor, 'EGP')}</bdi>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-1">
                  <span className="text-xs text-[var(--color-muted)]">
                    {isRTL ? 'المتأخرات المفتوحة' : 'Open Arrears'}
                  </span>
                  <div className="text-lg font-bold text-[var(--color-expense)] num-tabular">
                    <bdi dir="ltr">{formatAcademyMoney(totalArrearsMinor, 'EGP')}</bdi>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-1">
                  <span className="text-xs text-[var(--color-muted)]">
                    {isRTL ? 'تعارضات معلّقة' : 'Open Conflicts'}
                  </span>
                  <div className="text-lg font-bold text-[var(--color-gold-text)] num-tabular">
                    {openConflictsCount}
                  </div>
                </div>
              </div>

              {activeRole !== 'teacher' && (
                <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
                      <DatabaseBackup className="w-4 h-4 text-[var(--color-accent)]" />
                      <span>{isRTL ? 'جرد ومقترح الرصيد الافتتاحي للأكاديمية الحالية' : 'Existing Academy Inventory Proposal'}</span>
                    </h3>
                    <p className="text-xs text-[var(--color-muted)]">
                      {isRTL
                        ? 'تقرير قراءة فقط بدون أي تعديل للأرصدة حتى موافقة محمد.'
                        : 'Read-only report with zero balance changes until approved by Mohmad.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateMigrationProposal}
                    className="px-4 py-2.5 rounded-xl border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-semibold min-h-[44px] hover:bg-[var(--color-accent)]/10 transition-colors"
                  >
                    {isRTL ? 'توليد تقرير الجرد' : 'Generate Inventory Report'}
                  </button>
                </div>
              )}

              <section className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--color-line)] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--color-ink)]">
                    {isRTL ? 'أحدث القيود (غير قابلة للحذف أو التعديل)' : 'Recent Immutable Entries'}
                  </h3>
                  <span className="text-xs text-[var(--color-muted)] num-tabular">
                    {scopedState.entries.length}
                  </span>
                </div>
                {scopedState.entries.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[var(--color-muted)]">
                    {isRTL ? 'لا توجد قيود مسجلة بعد. استخدم زر المعاينة المحلية أو سجّل دفعة.' : 'No entries yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--color-line)]">
                    {scopedState.entries.slice(0, 8).map((entry) => {
                      const student = scopedState.students.find((s) => s.id === entry.studentId);
                      const reversed = entry.kind === 'payment' && isEntryReversed(state, entry.id);
                      return (
                        <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--color-ink)] truncate">
                              {entry.kind === 'reversal'
                                ? isRTL
                                  ? `قيد عكسي · ${student?.name || ''}`
                                  : `Reversal · ${student?.name || ''}`
                                : student?.name || entry.studentId}
                            </div>
                            <div className="text-[var(--color-muted)] mt-0.5">
                              {entry.period} · {METHOD_LABELS[entry.method][isRTL ? 'ar' : 'en']} · {entry.teacherPercent}/{entry.academyPercent}
                              {reversed ? (isRTL ? ' · معكوس' : ' · Reversed') : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`font-bold num-tabular ${
                                entry.netMinor < 0 ? 'text-[var(--color-expense)]' : 'text-[var(--color-income)]'
                              }`}
                            >
                              <bdi dir="ltr">{formatAcademyMoney(entry.netMinor, entry.currency)}</bdi>
                            </span>
                            {entry.kind === 'payment' &&
                              !reversed &&
                              canRolePostPaymentsOrReversals(activeRole) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReversingEntryId(entry.id);
                                    setReversalReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-expense)]/40 text-[var(--color-expense)] min-h-[36px]"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{isRTL ? 'عكس' : 'Reverse'}</span>
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SCREEN 2: STUDENTS FINANCE */}
          {currentScreen === 'students' && (
            <div className="space-y-4" data-testid="academy-screen-students">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder={isRTL ? 'بحث باسم الطالب...' : 'Search by student name...'}
                  className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-line)] text-xs text-[var(--color-ink)] min-h-[44px]"
                />
              </div>

              <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)]">
                      <th className="p-3 text-start font-semibold">{isRTL ? 'الطالب' : 'Student'}</th>
                      <th className="p-3 text-start font-semibold">{isRTL ? 'الكورس' : 'Course'}</th>
                      <th className="p-3 text-start font-semibold">{isRTL ? 'المدرس' : 'Teacher'}</th>
                      <th className="p-3 text-end font-semibold">{isRTL ? 'المطلوب' : 'Fee'}</th>
                      <th className="p-3 text-end font-semibold">{isRTL ? 'المدفوع' : 'Paid'}</th>
                      <th className="p-3 text-start font-semibold">{isRTL ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-line)]">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[var(--color-muted)]">
                          {isRTL ? 'لا يوجد طلاب في النطاق الحالي.' : 'No students in current scope.'}
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => {
                        const course = state.courses.find((c) => c.id === s.courseId);
                        const teacher = state.teachers.find((t) => t.id === s.teacherId);
                        const paidMinor = scopedState.entries
                          .filter((e) => e.studentId === s.id && e.period === selectedPeriod)
                          .reduce((sum, e) => sum + e.grossMinor, 0);
                        const statusText =
                          paidMinor >= s.monthlyFeeMinor
                            ? isRTL
                              ? 'مدفوع'
                              : 'Paid'
                            : paidMinor > 0
                            ? isRTL
                              ? 'جزئي'
                              : 'Partial'
                            : isRTL
                            ? 'غير مدفوع'
                            : 'Unpaid';
                        return (
                          <tr key={s.id} className="hover:bg-[var(--color-bg)]/50">
                            <td className="p-3 font-semibold text-[var(--color-ink)]">{s.name}</td>
                            <td className="p-3 text-[var(--color-muted)]">{course?.name || '—'}</td>
                            <td className="p-3 text-[var(--color-muted)]">{teacher?.name || '—'}</td>
                            <td className="p-3 text-end num-tabular">
                              <bdi dir="ltr">{formatAcademyMoney(s.monthlyFeeMinor, s.currency)}</bdi>
                            </td>
                            <td className="p-3 text-end num-tabular text-[var(--color-income)] font-semibold">
                              <bdi dir="ltr">{formatAcademyMoney(Math.max(0, paidMinor), s.currency)}</bdi>
                            </td>
                            <td className="p-3 font-semibold">{statusText}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SCREEN 3: RECORD PAYMENT WITH LIVE DISTRIBUTION PREVIEW */}
          {currentScreen === 'payment' && (
            <form
              onSubmit={handleRecordPayment}
              className="max-w-2xl space-y-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5"
              data-testid="academy-screen-payment"
            >
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                {isRTL ? 'تسجيل دفعة جديدة ومعاينة التوزيع' : 'Record Payment & Distribution Preview'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'الطالب' : 'Student'}
                  </label>
                  <select
                    value={selectedPayStudent?.id || ''}
                    onChange={(e) => setPayStudentId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                  >
                    {scopedState.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'طريقة الدفع' : 'Method'}
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as AcademyPaymentMethod)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                  >
                    {(Object.keys(METHOD_LABELS) as AcademyPaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {METHOD_LABELS[m][isRTL ? 'ar' : 'en']}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'المبلغ قبل الخصم' : 'Gross Amount'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={payAmount}
                    onChange={(e) => setPayAmount(normalizeArabicPersianNumerals(e.target.value))}
                    placeholder="1000"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs num-tabular min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'الخصم (يُطبق قبل التوزيع)' : 'Discount (Applied Before Split)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={payDiscount}
                    onChange={(e) => setPayDiscount(normalizeArabicPersianNumerals(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs num-tabular min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'العملة' : 'Currency'}
                  </label>
                  <select
                    value={payCurrency}
                    onChange={(e) => setPayCurrency(e.target.value as AcademyCurrency)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                  >
                    <option value="EGP">EGP</option>
                    <option value="USD">USD</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-muted)] mb-1">
                    {isRTL ? 'ملاحظة (اختياري)' : 'Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                  />
                </div>
              </div>

              {/* Per-payment override requiring reason */}
              <div className="pt-2 border-t border-[var(--color-line)] space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payOverrideEnabled}
                    onChange={(e) => setPayOverrideEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[var(--color-accent)]"
                  />
                  <span>{isRTL ? 'تجاوز نسبة التوزيع لهذه الدفعة فقط (السبب إلزامي)' : 'Override split for this payment (reason required)'}</span>
                </label>

                {payOverrideEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={payOverridePct}
                      onChange={(e) => setPayOverridePct(e.target.value)}
                      placeholder="%"
                      className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs num-tabular min-h-[44px]"
                    />
                    <input
                      type="text"
                      value={payOverrideReason}
                      onChange={(e) => setPayOverrideReason(e.target.value)}
                      placeholder={isRTL ? 'سبب التجاوز (إلزامي)...' : 'Override reason (required)...'}
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                    />
                  </div>
                )}
              </div>

              {/* Live Distribution Preview */}
              {liveDistributionPreview && (
                <div className="pt-3 border-t border-[var(--color-line)] text-xs space-y-1.5">
                  {liveDistributionPreview.ok ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[var(--color-muted)]">{isRTL ? 'الصافي بعد الخصم' : 'Net after discount'}</span>
                        <span className="font-bold num-tabular">
                          <bdi dir="ltr">{formatAcademyMoney(liveDistributionPreview.result.netMinor, payCurrency)}</bdi>
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--color-muted)]">
                          {isRTL ? 'نصيب المدرس' : 'Teacher share'} ({liveDistributionPreview.result.teacherPercent}%)
                        </span>
                        <span className="font-bold text-[var(--color-income)] num-tabular">
                          <bdi dir="ltr">{formatAcademyMoney(liveDistributionPreview.result.teacherMinor, payCurrency)}</bdi>
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--color-muted)]">
                          {isRTL ? 'نصيب الأكاديمية' : 'Academy share'} ({liveDistributionPreview.result.academyPercent}%)
                        </span>
                        <span className="font-bold text-[var(--color-accent)] num-tabular">
                          <bdi dir="ltr">{formatAcademyMoney(liveDistributionPreview.result.academyMinor, payCurrency)}</bdi>
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-[var(--color-expense)] font-semibold">
                      {('error' in liveDistributionPreview &&
                        liveDistributionPreview.error === 'OVERRIDE_REASON_REQUIRED')
                        ? isRTL
                          ? 'أدخل سبب التجاوز لإكمال معاينة التوزيع.'
                          : 'Enter an override reason to preview split.'
                        : 'error' in liveDistributionPreview
                        ? liveDistributionPreview.error
                        : ''}
                    </div>
                  )}
                </div>
              )}

              {payFeedback && (
                <div
                  role="status"
                  className={`p-3 rounded-xl text-xs font-medium border ${
                    payFeedback.kind === 'error'
                      ? 'bg-[var(--color-expense)]/10 border-[var(--color-expense)]/30 text-[var(--color-expense)]'
                      : payFeedback.kind === 'warn'
                      ? 'bg-[var(--color-gold-soft)] border-[var(--color-gold)]/40 text-[var(--color-gold-text)]'
                      : 'bg-[var(--color-income)]/10 border-[var(--color-income)]/30 text-[var(--color-income)]'
                  }`}
                >
                  {payFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={!selectedPayStudent}
                className="w-full py-2.5 rounded-xl raseedi-gold-cta bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold min-h-[44px] disabled:opacity-45"
              >
                {isRTL ? 'تسجيل الدفعة (قيد غير قابل للحذف)' : 'Post Immutable Payment'}
              </button>
            </form>
          )}

          {/* SCREEN 4: TEACHERS & ACADEMY WALLETS */}
          {currentScreen === 'wallets' && (
            <div className="space-y-4" data-testid="academy-screen-wallets">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {walletBalances.map((row) => (
                  <div
                    key={row.wallet.id}
                    className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-2"
                  >
                    <div className="text-xs text-[var(--color-muted)]">
                      {row.wallet.kind === 'academy'
                        ? isRTL
                          ? 'محفظة الأكاديمية الرئيسية'
                          : 'Academy Master Wallet'
                        : isRTL
                        ? 'محفظة مدرس'
                        : 'Teacher Wallet'}
                    </div>
                    <div className="text-sm font-bold text-[var(--color-ink)]">{row.wallet.name}</div>
                    <div className="text-xl font-bold text-[var(--color-accent)] num-tabular">
                      <bdi dir="ltr">{formatAcademyMoney(row.netMinor, row.wallet.currency)}</bdi>
                    </div>
                    <div className="text-xs text-[var(--color-muted)]">
                      {isRTL
                        ? `${row.postedCount} قيد · ${row.reversedCount} عكسي`
                        : `${row.postedCount} posted · ${row.reversedCount} reversed`}
                    </div>
                  </div>
                ))}
              </div>

              {/* Distribution rules per course x teacher */}
              {activeRole !== 'teacher' && (
                <section className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--color-line)]">
                    <h3 className="text-sm font-bold text-[var(--color-ink)]">
                      {isRTL ? 'قواعد التوزيع (كورس × مدرس — الافتراضي 70/30)' : 'Distribution Rules (Course × Teacher — Default 70/30)'}
                    </h3>
                  </div>
                  <div className="divide-y divide-[var(--color-line)]">
                    {state.courses.map((course) => {
                      const teacher = state.teachers.find((t) => t.id === course.teacherId);
                      const rule = getDistributionRule(state, course.id, course.teacherId);
                      return (
                        <div key={course.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <div className="font-semibold text-[var(--color-ink)]">{course.name}</div>
                            <div className="text-[var(--color-muted)]">{teacher?.name || '—'}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[var(--color-muted)]">{isRTL ? 'مدرس %' : 'Teacher %'}</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={rule.teacherPercent}
                              onChange={(e) => handleUpdateRulePercent(course.id, course.teacherId, Number(e.target.value))}
                              className="w-16 px-2 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] text-center num-tabular min-h-[38px]"
                            />
                            <span className="text-[var(--color-muted)] num-tabular">
                              / {rule.academyPercent}% {isRTL ? 'أكاديمية' : 'academy'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* SCREEN 5: ARREARS WITH WHATSAPP REMINDER */}
          {currentScreen === 'arrears' && (
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden" data-testid="academy-screen-arrears">
              <div className="px-4 py-3 border-b border-[var(--color-line)]">
                <h3 className="text-sm font-bold text-[var(--color-ink)]">
                  {isRTL ? `المتأخرات عن ${selectedPeriod}` : `Arrears for ${selectedPeriod}`}
                </h3>
              </div>
              {arrearsRows.length === 0 ? (
                <p className="p-6 text-center text-xs text-[var(--color-muted)]">
                  {isRTL ? 'لا توجد متأخرات مستحقة لهذه الفترة.' : 'No overdue balances for this period.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--color-line)]">
                  {arrearsRows.map((row) => {
                    const waUrl = buildArrearsWhatsAppUrl({
                      phone: row.phone,
                      studentName: row.studentName,
                      courseName: row.courseName,
                      period: row.period,
                      remainingMinor: row.remainingMinor,
                      currency: row.currency,
                      academyName: state.academyName,
                    });
                    return (
                      <div key={row.studentId} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-bold text-[var(--color-ink)]">{row.studentName}</div>
                          <div className="text-[var(--color-muted)]">
                            {row.courseName} · {row.teacherName}
                            {row.hasOpenConflict ? (isRTL ? ' · تعارض قيد المراجعة' : ' · Conflict under review') : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-[var(--color-expense)] num-tabular">
                            <bdi dir="ltr">{formatAcademyMoney(row.remainingMinor, row.currency)}</bdi>
                          </span>
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--color-income)] text-white font-semibold min-h-[44px]"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>{isRTL ? 'تذكير واتساب' : 'WhatsApp'}</span>
                            </a>
                          ) : (
                            <span className="text-[var(--color-muted)]">{isRTL ? 'لا يوجد رقم هاتف' : 'No phone'}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 6: REPORTS, AUDIT TRAIL & MIGRATION PROPOSAL */}
          {currentScreen === 'reports' && (
            <div className="space-y-4" data-testid="academy-screen-reports">
              {activeRole !== 'teacher' && state.migrationProposal && (
                <section className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-gold)]/40 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--color-gold-text)]">
                    <span>{isRTL ? 'مقترح الرصيد الافتتاحي (لم يُطبَّق)' : 'Opening Balance Proposal (Not Applied)'}</span>
                    <span>{isRTL ? 'بانتظار موافقة محمد' : 'Pending Mohmad Approval'}</span>
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">{state.migrationProposal.note}</p>
                  {state.migrationProposal.items.length === 0 ? (
                    <p className="text-xs text-[var(--color-ink)]">
                      {isRTL ? 'لم يتم العثور على مساحة أكاديمية محلية مفعلة حالياً.' : 'No active academy workspace matched in current session.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--color-line)] text-xs">
                      {state.migrationProposal.items.map((item) => (
                        <div key={item.workspaceId} className="py-2 flex justify-between">
                          <span className="font-semibold text-[var(--color-ink)]">
                            {item.workspaceName} · {item.walletCount} {isRTL ? 'محفظة' : 'wallets'}
                          </span>
                          <span className="num-tabular font-bold">
                            <bdi dir="ltr">{formatAcademyMoney(item.recordedBalanceMinor, (item.currency === 'USD' ? 'USD' : 'EGP'))}</bdi>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              <section className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--color-line)]">
                  <h3 className="text-sm font-bold text-[var(--color-ink)]">
                    {isRTL ? 'سجل التدقيق (تصحيحات بقيد عكسي فقط)' : 'Audit Trail (Reversal-Only Corrections)'}
                  </h3>
                </div>
                {scopedState.auditLog.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[var(--color-muted)]">
                    {isRTL ? 'لا توجد سجلات تدقيق بعد.' : 'No audit entries yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--color-line)] text-xs">
                    {scopedState.auditLog.map((log) => (
                      <div key={log.id} className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="text-[var(--color-ink)]">{log.summary}</span>
                        <span className="text-[var(--color-muted)]">
                          {log.actorLabel} · <bdi dir="ltr">{new Date(log.createdAtMs).toISOString().slice(0, 16).replace('T', ' ')}</bdi>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SCREEN 7: INTEGRATION SETTINGS, MAPPING, UNMAPPED INBOX & TIBA READ-ONLY */}
          {currentScreen === 'integrations' && (
            <div className="space-y-4" data-testid="academy-screen-integrations">
              {/* Webhook Server Endpoint Metadata (NO secret held in browser) */}
              <section className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-2 text-xs">
                <h3 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[var(--color-accent)]" />
                  <span>{isRTL ? 'نقطة تكامل المدفوعات (خادم فقط)' : 'Server-Side Payment Webhook'}</span>
                </h3>
                <div className="font-mono text-[var(--color-ink)] bg-[var(--color-bg)] px-3 py-2 rounded-lg border border-[var(--color-line)]" dir="ltr">
                  POST /api/integrations/academy/payments
                </div>
                <p className="text-[var(--color-muted)]">
                  {isRTL
                    ? 'توقيع HMAC-SHA256 على timestamp.body مع رفض أي توقيت أقدم من 5 دقائق ومنع التكرار عبر event_id و source_ref. مفاتيح القراءة منفصلة عن مفاتيح الكتابة ومُخزّنة مُشفّرة (scrypt) على الخادم فقط — لا يحتفظ المتصفح بأي سر.'
                    : 'HMAC-SHA256 over timestamp.body, 5-minute replay guard, idempotent on event_id + source_ref, separate read/write scrypt-hashed keys server-side only.'}
                </p>
                {canRoleManageKeysAndRoles(activeRole) && (
                  <div className="pt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSimulateConflictWebhook}
                      className="px-3 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] text-[var(--color-ink)] font-semibold min-h-[44px]"
                    >
                      {isRTL ? 'اختبار تعارض مكرر محلياً' : 'Test Duplicate Conflict Locally'}
                    </button>
                  </div>
                )}
                {integrationMessage && (
                  <div className="p-2.5 rounded-xl bg-[var(--color-gold-soft)] text-[var(--color-gold-text)] font-medium">
                    {integrationMessage}
                  </div>
                )}
              </section>

              {/* Tiba Read-Only View */}
              <section className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--color-line)] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[var(--color-accent)]" />
                    <span>{isRTL ? 'عرض طيبة (قراءة فقط)' : 'Tiba View (Read-Only)'}</span>
                  </h3>
                  <span className="text-xs text-[var(--color-muted)]">{selectedPeriod}</span>
                </div>
                <div className="divide-y divide-[var(--color-line)] text-xs">
                  {tibaRows.length === 0 ? (
                    <p className="p-6 text-center text-[var(--color-muted)]">
                      {isRTL ? 'لا توجد سجلات لعرضها.' : 'No rows to display.'}
                    </p>
                  ) : (
                    tibaRows.map((row) => (
                      <div key={row.studentId} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[var(--color-ink)]">
                            {row.studentName} · <bdi dir="ltr" className="font-mono text-[var(--color-muted)]">{row.studentExternalId}</bdi>
                          </div>
                          <div className="text-[var(--color-muted)]">
                            {row.courseName} · {row.sources.length > 0 ? row.sources.join(' + ') : '—'}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="num-tabular font-semibold">
                            <bdi dir="ltr">{formatAcademyMoney(row.paidMinor, row.currency)}</bdi>
                          </span>
                          <span
                            className={`font-bold ${
                              row.status === 'conflict'
                                ? 'text-[var(--color-gold-text)]'
                                : row.status === 'paid'
                                ? 'text-[var(--color-income)]'
                                : 'text-[var(--color-expense)]'
                            }`}
                          >
                            {row.status === 'conflict'
                              ? isRTL
                                ? 'تعارض مكرر'
                                : 'Conflict'
                              : row.status === 'paid'
                              ? isRTL
                                ? 'مدفوع'
                                : 'Paid'
                              : row.status === 'partial'
                              ? isRTL
                                ? 'جزئي'
                                : 'Partial'
                              : isRTL
                              ? 'غير مدفوع'
                              : 'Unpaid'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Unmapped Inbox (Retroactive Mapping) */}
              <section className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--color-line)]">
                  <h3 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[var(--color-accent)]" />
                    <span>{isRTL ? 'صندوق الأحداث غير المربوطة' : 'Unmapped Events Inbox'}</span>
                  </h3>
                </div>
                <div className="divide-y divide-[var(--color-line)] text-xs">
                  {state.unmappedInbox.length === 0 ? (
                    <p className="p-6 text-center text-[var(--color-muted)]">
                      {isRTL ? 'صندوق المراجعة فارغ.' : 'Inbox is empty.'}
                    </p>
                  ) : (
                    state.unmappedInbox.map((u) => {
                      const sel = mapSelections[u.id] || {
                        studentId: state.students[0]?.id || '',
                        teacherId: state.teachers[0]?.id || '',
                        courseId: state.courses[0]?.id || '',
                      };
                      return (
                        <div key={u.id} className="p-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[var(--color-ink)]" dir="ltr">
                              {u.payload.event_id} · {u.payload.student_external_id}
                            </span>
                            <span className="font-semibold text-[var(--color-gold-text)]">
                              {u.status === 'mapped_posted'
                                ? isRTL
                                  ? 'تم الربط والترحيل'
                                  : 'Mapped & Posted'
                                : isRTL
                                ? `ينقص ربط: ${u.missingEntities.join(', ')}`
                                : `Missing: ${u.missingEntities.join(', ')}`}
                            </span>
                          </div>
                          {u.status === 'unmapped' && state.students.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={sel.studentId}
                                onChange={(e) =>
                                  setMapSelections({ ...mapSelections, [u.id]: { ...sel, studentId: e.target.value } })
                                }
                                className="px-2 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] min-h-[40px]"
                              >
                                {state.students.map((s) => (
                                  <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                              </select>
                              <select
                                value={sel.teacherId}
                                onChange={(e) =>
                                  setMapSelections({ ...mapSelections, [u.id]: { ...sel, teacherId: e.target.value } })
                                }
                                className="px-2 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] min-h-[40px]"
                              >
                                {state.teachers.map((t) => (
                                  <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                              </select>
                              <select
                                value={sel.courseId}
                                onChange={(e) =>
                                  setMapSelections({ ...mapSelections, [u.id]: { ...sel, courseId: e.target.value } })
                                }
                                className="px-2 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-line)] min-h-[40px]"
                              >
                                {state.courses.map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleMapAndPost(u.id)}
                                className="px-3 py-2 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold min-h-[40px]"
                              >
                                {isRTL ? 'ربط وترحيل مرة واحدة' : 'Map & Post Once'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          )}

          {/* SCREEN 8: ROLES & ACCESS CONTROL */}
          {currentScreen === 'roles' && (
            <div className="space-y-4 max-w-2xl" data-testid="academy-screen-roles">
              <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] space-y-3">
                <h3 className="text-sm font-bold text-[var(--color-ink)]">
                  {isRTL ? 'اختبار الصلاحيات (عزل المدرس لنطاقه فقط)' : 'Role Access & Teacher Isolation'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['manager', 'accountant', 'teacher'] as AcademyRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      data-testid={`academy-role-${role}`}
                      onClick={() => setActiveRole(role)}
                      className={`p-3 rounded-xl border text-xs font-semibold min-h-[44px] transition-colors ${
                        activeRole === role
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/12 text-[var(--color-accent)]'
                          : 'border-[var(--color-line)] bg-[var(--color-bg)] text-[var(--color-muted)]'
                      }`}
                    >
                      {ROLE_LABELS[role][isRTL ? 'ar' : 'en']}
                    </button>
                  ))}
                </div>

                {activeRole === 'teacher' && (
                  <div className="pt-2 space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--color-muted)]">
                      {isRTL ? 'اختر المدرس النشط للمعاينة المعزولة' : 'Select Active Teacher Scope'}
                    </label>
                    <select
                      value={effectiveTeacherId}
                      onChange={(e) => setActiveTeacherId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
                    >
                      {state.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-[var(--color-muted)]">
                      {isRTL
                        ? 'وضع المدرس يعرض محفظته وطلابه فقط، ويخفي رصيد الأكاديمية وباقي المدرسين وإعدادات التكامل.'
                        : 'Teacher mode strictly isolates to own wallet and students; hides academy balance, other teachers, and integrations.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Reversal Modal */}
        {reversingEntryId && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--color-surface)] border border-[var(--color-line)] p-5 space-y-3">
              <h4 className="text-sm font-bold text-[var(--color-ink)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--color-expense)]" />
                <span>{isRTL ? 'إنشاء قيد عكسي' : 'Post Reversal Entry'}</span>
              </h4>
              <p className="text-xs text-[var(--color-muted)]">
                {isRTL
                  ? 'لا يتم حذف أو تعديل القيد الأصلي أبداً؛ سيُضاف قيد عكسي مقابل مع تسجيل السبب في سجل التدقيق.'
                  : 'Original entry is never deleted or edited; an opposite reversal entry will be appended to the audit trail.'}
              </p>
              <input
                type="text"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                placeholder={isRTL ? 'سبب القيد العكسي (إلزامي)...' : 'Reversal reason (required)...'}
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-line)] text-xs min-h-[44px]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmReversal}
                  className="flex-1 py-2.5 rounded-xl bg-[var(--color-expense)] text-white text-xs font-bold min-h-[44px]"
                >
                  {isRTL ? 'تأكيد العكس' : 'Confirm Reversal'}
                </button>
                <button
                  type="button"
                  onClick={() => setReversingEntryId(null)}
                  className="px-4 py-2.5 rounded-xl border border-[var(--color-line)] text-xs min-h-[44px]"
                >
                  {isRTL ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
