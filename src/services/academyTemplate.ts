/**
 * Pure domain types, distribution math, reversal-only ledger, role isolation,
 * external ID mapping, conflict detection, Tiba read-only view, WhatsApp arrears
 * reminders, and read-only migration proposal helpers for the Raseedi Academy Template MVP.
 *
 * ZERO side effects, ZERO Firestore mutations, SSR/Node-safe.
 */

export type AcademyRole = 'manager' | 'accountant' | 'teacher';
export type AcademyCurrency = 'EGP' | 'USD';
export type AcademyWalletKind = 'academy' | 'teacher';
export type AcademyPaymentSource = 'manual' | 'webhook' | 'tiba';
export type AcademyPaymentMethod =
  | 'cash'
  | 'bank_transfer'
  | 'instapay'
  | 'vodafone_cash'
  | 'card'
  | 'other';

export const DEFAULT_TEACHER_SHARE_PERCENT = 70;
export const DEFAULT_ACADEMY_SHARE_PERCENT = 30;

export interface AcademyTeacher {
  id: string;
  name: string;
  phone?: string;
  externalId?: string;
  walletId: string;
  linkedUserUid?: string;
}

export interface AcademyCourse {
  id: string;
  name: string;
  teacherId: string;
  currency: AcademyCurrency;
  monthlyFeeMinor: number;
  externalId?: string;
}

export interface AcademyStudent {
  id: string;
  name: string;
  phone?: string;
  courseId: string;
  teacherId: string;
  currency: AcademyCurrency;
  monthlyFeeMinor: number;
  externalId?: string;
}

export interface AcademyWallet {
  id: string;
  kind: AcademyWalletKind;
  name: string;
  currency: AcademyCurrency;
  teacherId?: string;
}

export interface AcademyDistributionRule {
  id: string;
  courseId: string;
  teacherId: string;
  teacherPercent: number; // 0..100, default 70
  academyPercent: number; // 100 - teacherPercent, default 30
  updatedAtMs: number;
}

export interface AcademyPaymentDistributionResult {
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  teacherPercent: number;
  academyPercent: number;
  teacherMinor: number;
  academyMinor: number;
  usedOverride: boolean;
  overrideReason: string | null;
}

export interface AcademyPaymentEntry {
  id: string;
  kind: 'payment' | 'reversal';
  /** For reversals: references the original payment entry id (never deletes/edits it). */
  reversesEntryId?: string;
  reversalReason?: string;
  eventId: string;
  sourceRef: string;
  source: AcademyPaymentSource;
  occurredAt: string; // ISO date or datetime
  period: string; // e.g. YYYY-MM
  method: AcademyPaymentMethod;
  currency: AcademyCurrency;
  studentId: string;
  teacherId: string;
  courseId: string;
  academyWalletId: string;
  teacherWalletId: string;
  /** Signed minor units (positive for payment, negative for reversal). */
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  teacherPercent: number;
  academyPercent: number;
  teacherMinor: number;
  academyMinor: number;
  usedOverride: boolean;
  overrideReason: string | null;
  actorRole: AcademyRole;
  actorLabel: string;
  createdAtMs: number;
  note?: string;
  /** If true, flagged as suspected duplicate across two sources (excluded from double-count). */
  conflictFlagId?: string;
}

export interface AcademyExternalMapping {
  id: string;
  entityType: 'student' | 'teacher' | 'course';
  externalId: string;
  internalId: string;
  label: string;
  updatedAtMs: number;
}

export interface AcademyUnmappedEventPayload {
  event_id: string;
  type: string;
  occurred_at: string;
  student_external_id: string;
  teacher_external_id: string;
  course_external_id: string;
  amount: number;
  discount_amount?: number;
  currency: AcademyCurrency;
  period: string;
  method: AcademyPaymentMethod;
  source_ref: string;
  override_teacher_percent?: number;
  override_reason?: string;
}

export interface AcademyUnmappedEvent {
  id: string;
  payload: AcademyUnmappedEventPayload;
  missingEntities: Array<'student' | 'teacher' | 'course'>;
  status: 'unmapped' | 'mapped_posted' | 'conflict_held';
  receivedAtMs: number;
  postedEntryId?: string;
  conflictFlagId?: string;
}

export interface AcademyConflictFlag {
  id: string;
  status: 'open' | 'resolved_keep_first' | 'resolved_confirmed_separate';
  studentId: string;
  period: string;
  currency: AcademyCurrency;
  netMinor: number;
  existingEntryId: string;
  existingSource: AcademyPaymentSource;
  incomingSource: AcademyPaymentSource;
  incomingEventId: string;
  incomingSourceRef: string;
  detectedAtMs: number;
  resolutionNote?: string;
}

export interface AcademyAuditEntry {
  id: string;
  action:
    | 'payment_posted'
    | 'payment_reversed'
    | 'rule_updated'
    | 'mapping_saved'
    | 'unmapped_received'
    | 'unmapped_posted'
    | 'conflict_flagged'
    | 'duplicate_ignored'
    | 'migration_proposal_generated';
  actorRole: AcademyRole | 'webhook';
  actorLabel: string;
  entityId: string;
  summary: string;
  createdAtMs: number;
}

export interface AcademyMigrationInventoryItem {
  workspaceId: string;
  workspaceName: string;
  currency: string;
  walletCount: number;
  recordedBalanceMinor: number;
  proposedOpeningEntryMinor: number;
  balanceChanged: false;
}

export interface AcademyMigrationProposal {
  id: string;
  generatedAtMs: number;
  status: 'pending_approval';
  applied: false;
  items: AcademyMigrationInventoryItem[];
  note: string;
}

export interface AcademyState {
  academyName: string;
  defaultCurrency: AcademyCurrency;
  teachers: AcademyTeacher[];
  courses: AcademyCourse[];
  students: AcademyStudent[];
  wallets: AcademyWallet[];
  distributionRules: AcademyDistributionRule[];
  entries: AcademyPaymentEntry[];
  mappings: AcademyExternalMapping[];
  unmappedInbox: AcademyUnmappedEvent[];
  conflicts: AcademyConflictFlag[];
  auditLog: AcademyAuditEntry[];
  migrationProposal: AcademyMigrationProposal | null;
}

export interface AcademyArrearsRow {
  studentId: string;
  studentName: string;
  phone?: string;
  teacherId: string;
  teacherName: string;
  courseId: string;
  courseName: string;
  period: string;
  currency: AcademyCurrency;
  expectedMinor: number;
  paidMinor: number;
  remainingMinor: number;
  hasOpenConflict: boolean;
}

export interface TibaReadOnlyRow {
  studentId: string;
  studentExternalId: string;
  studentName: string;
  courseName: string;
  teacherName: string;
  period: string;
  currency: AcademyCurrency;
  status: 'paid' | 'partial' | 'unpaid' | 'conflict';
  paidMinor: number;
  expectedMinor: number;
  sources: AcademyPaymentSource[];
  lastEntryId?: string;
  conflictFlagId?: string;
}

export interface AcademyWalletBalanceRow {
  wallet: AcademyWallet;
  netMinor: number;
  postedCount: number;
  reversedCount: number;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function formatAcademyMoney(minor: number, currency: AcademyCurrency): string {
  const val = fromMinorUnits(minor);
  const formatted = val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
}

export function buildIdempotencyKey(eventId: string, sourceRef: string): string {
  return `${String(eventId || '').trim()}::${String(sourceRef || '').trim()}`;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getDistributionRule(
  state: Pick<AcademyState, 'distributionRules'>,
  courseId: string,
  teacherId: string
): { teacherPercent: number; academyPercent: number } {
  const found = state.distributionRules.find(
    (r) => r.courseId === courseId && r.teacherId === teacherId
  );
  if (!found) {
    return {
      teacherPercent: DEFAULT_TEACHER_SHARE_PERCENT,
      academyPercent: DEFAULT_ACADEMY_SHARE_PERCENT,
    };
  }
  const teacherPercent = Math.max(0, Math.min(100, Math.round(found.teacherPercent * 100) / 100));
  return {
    teacherPercent,
    academyPercent: Math.round((100 - teacherPercent) * 100) / 100,
  };
}

/**
 * Computes payment split strictly using integer minor units:
 * 1. Discount is applied BEFORE distribution.
 * 2. Override percent requires a non-empty reason (fail closed).
 * 3. Rounding remainder goes to academy so teacherMinor + academyMinor === netMinor always.
 */
export function computeAcademyPaymentDistribution(params: {
  grossAmount: number;
  discountAmount?: number;
  ruleTeacherPercent?: number;
  overrideTeacherPercent?: number;
  overrideReason?: string;
}): { ok: true; result: AcademyPaymentDistributionResult } | { ok: false; error: string } {
  const grossMinor = toMinorUnits(params.grossAmount);
  if (!Number.isFinite(params.grossAmount) || grossMinor <= 0) {
    return { ok: false, error: 'INVALID_AMOUNT' };
  }

  const rawDiscount = params.discountAmount ?? 0;
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    return { ok: false, error: 'INVALID_DISCOUNT' };
  }
  const discountMinor = toMinorUnits(rawDiscount);
  if (discountMinor > grossMinor) {
    return { ok: false, error: 'DISCOUNT_EXCEEDS_AMOUNT' };
  }

  const hasOverride = params.overrideTeacherPercent !== undefined && params.overrideTeacherPercent !== null;
  let teacherPercent =
    params.ruleTeacherPercent !== undefined
      ? params.ruleTeacherPercent
      : DEFAULT_TEACHER_SHARE_PERCENT;
  let overrideReason: string | null = null;

  if (hasOverride) {
    const cleanReason = String(params.overrideReason ?? '').trim();
    if (!cleanReason) {
      return { ok: false, error: 'OVERRIDE_REASON_REQUIRED' };
    }
    const candidate = Number(params.overrideTeacherPercent);
    if (!Number.isFinite(candidate) || candidate < 0 || candidate > 100) {
      return { ok: false, error: 'INVALID_OVERRIDE_PERCENT' };
    }
    teacherPercent = Math.round(candidate * 100) / 100;
    overrideReason = cleanReason.slice(0, 300);
  } else {
    if (!Number.isFinite(teacherPercent) || teacherPercent < 0 || teacherPercent > 100) {
      teacherPercent = DEFAULT_TEACHER_SHARE_PERCENT;
    } else {
      teacherPercent = Math.round(teacherPercent * 100) / 100;
    }
  }

  const academyPercent = Math.round((100 - teacherPercent) * 100) / 100;
  const netMinor = grossMinor - discountMinor;
  const teacherMinor = Math.round((netMinor * teacherPercent) / 100);
  const academyMinor = netMinor - teacherMinor;

  return {
    ok: true,
    result: {
      grossMinor,
      discountMinor,
      netMinor,
      teacherPercent,
      academyPercent,
      teacherMinor,
      academyMinor,
      usedOverride: hasOverride,
      overrideReason,
    },
  };
}

export function isEntryReversed(state: Pick<AcademyState, 'entries'>, entryId: string): boolean {
  return state.entries.some((e) => e.kind === 'reversal' && e.reversesEntryId === entryId);
}

/**
 * Detects suspected duplicate payment across two distinct sources
 * (same studentId, period, netMinor, currency) among active non-reversed entries.
 */
export function detectAcademyConflict(
  state: Pick<AcademyState, 'entries'>,
  candidate: {
    studentId: string;
    period: string;
    netMinor: number;
    currency: AcademyCurrency;
    source: AcademyPaymentSource;
    eventId: string;
    sourceRef: string;
  }
): AcademyPaymentEntry | null {
  return (
    state.entries.find(
      (e) =>
        e.kind === 'payment' &&
        !isEntryReversed(state, e.id) &&
        e.studentId === candidate.studentId &&
        e.period === candidate.period &&
        e.currency === candidate.currency &&
        e.netMinor === candidate.netMinor &&
        e.source !== candidate.source &&
        e.eventId !== candidate.eventId
    ) || null
  );
}

export interface PostPaymentInput {
  eventId?: string;
  sourceRef?: string;
  source: AcademyPaymentSource;
  occurredAt: string;
  period: string;
  method: AcademyPaymentMethod;
  currency: AcademyCurrency;
  studentId: string;
  teacherId: string;
  courseId: string;
  grossAmount: number;
  discountAmount?: number;
  overrideTeacherPercent?: number;
  overrideReason?: string;
  actorRole: AcademyRole;
  actorLabel: string;
  note?: string;
  nowMs?: number;
}

export type PostPaymentOutcome =
  | { ok: true; state: AcademyState; entry: AcademyPaymentEntry; duplicate: false; conflictFlag: null }
  | { ok: true; state: AcademyState; entry: AcademyPaymentEntry | null; duplicate: true; conflictFlag: null }
  | { ok: true; state: AcademyState; entry: null; duplicate: false; conflictFlag: AcademyConflictFlag }
  | { ok: false; error: string };

/**
 * Posts an immutable payment entry.
 * - Duplicate event_id or source_ref => returns duplicate:true without double posting.
 * - Cross-source match (same student/period/netMinor/currency) => records open conflict flag instead of double-counting.
 * - Discount applied BEFORE distribution; override requires non-empty reason.
 */
export function postAcademyPayment(
  state: AcademyState,
  input: PostPaymentInput
): PostPaymentOutcome {
  if (input.actorRole === 'teacher') {
    return { ok: false, error: 'FORBIDDEN_ROLE' };
  }

  const nowMs = input.nowMs ?? Date.now();
  const eventId = String(input.eventId || makeId('evt')).trim();
  const sourceRef = String(input.sourceRef || eventId).trim();

  // Exact idempotency check (event_id OR source_ref)
  const existingDup = state.entries.find(
    (e) =>
      e.kind === 'payment' &&
      ((eventId && e.eventId === eventId) || (sourceRef && e.sourceRef === sourceRef))
  );
  if (existingDup) {
    const audit: AcademyAuditEntry = {
      id: makeId('aud'),
      action: 'duplicate_ignored',
      actorRole: input.source === 'webhook' ? 'webhook' : input.actorRole,
      actorLabel: input.actorLabel,
      entityId: existingDup.id,
      summary: `تجاهل دفعة مكررة (${eventId} / ${sourceRef})`,
      createdAtMs: nowMs,
    };
    return {
      ok: true,
      duplicate: true,
      entry: existingDup,
      conflictFlag: null,
      state: { ...state, auditLog: [audit, ...state.auditLog] },
    };
  }

  const student = state.students.find((s) => s.id === input.studentId);
  const teacher = state.teachers.find((t) => t.id === input.teacherId);
  const course = state.courses.find((c) => c.id === input.courseId);
  const academyWallet = state.wallets.find(
    (w) => w.kind === 'academy' && w.currency === input.currency
  ) || state.wallets.find((w) => w.kind === 'academy');
  const teacherWallet = teacher
    ? state.wallets.find((w) => w.id === teacher.walletId)
    : undefined;

  if (!student || !teacher || !course || !academyWallet || !teacherWallet) {
    return { ok: false, error: 'ENTITY_NOT_FOUND' };
  }

  const rule = getDistributionRule(state, course.id, teacher.id);
  const dist = computeAcademyPaymentDistribution({
    grossAmount: input.grossAmount,
    discountAmount: input.discountAmount,
    ruleTeacherPercent: rule.teacherPercent,
    overrideTeacherPercent: input.overrideTeacherPercent,
    overrideReason: input.overrideReason,
  });
  if (dist.ok === false) {
    return { ok: false, error: 'error' in dist ? dist.error : 'INVALID_AMOUNT' };
  }

  // Conflict detection across two different sources (flag instead of double-counting)
  const conflictMatch = detectAcademyConflict(state, {
    studentId: student.id,
    period: input.period,
    netMinor: dist.result.netMinor,
    currency: input.currency,
    source: input.source,
    eventId,
    sourceRef,
  });
  if (conflictMatch) {
    const conflictFlag: AcademyConflictFlag = {
      id: makeId('cnf'),
      status: 'open',
      studentId: student.id,
      period: input.period,
      currency: input.currency,
      netMinor: dist.result.netMinor,
      existingEntryId: conflictMatch.id,
      existingSource: conflictMatch.source,
      incomingSource: input.source,
      incomingEventId: eventId,
      incomingSourceRef: sourceRef,
      detectedAtMs: nowMs,
    };
    const audit: AcademyAuditEntry = {
      id: makeId('aud'),
      action: 'conflict_flagged',
      actorRole: input.source === 'webhook' ? 'webhook' : input.actorRole,
      actorLabel: input.actorLabel,
      entityId: conflictFlag.id,
      summary: `تعارض محتمل للطالب ${student.name} (${input.period}) — لم يُحتسب مرتين`,
      createdAtMs: nowMs,
    };
    return {
      ok: true,
      duplicate: false,
      entry: null,
      conflictFlag,
      state: {
        ...state,
        conflicts: [conflictFlag, ...state.conflicts],
        auditLog: [audit, ...state.auditLog],
      },
    };
  }

  const entry: AcademyPaymentEntry = {
    id: makeId('pay'),
    kind: 'payment',
    eventId,
    sourceRef,
    source: input.source,
    occurredAt: input.occurredAt,
    period: input.period,
    method: input.method,
    currency: input.currency,
    studentId: student.id,
    teacherId: teacher.id,
    courseId: course.id,
    academyWalletId: academyWallet.id,
    teacherWalletId: teacherWallet.id,
    grossMinor: dist.result.grossMinor,
    discountMinor: dist.result.discountMinor,
    netMinor: dist.result.netMinor,
    teacherPercent: dist.result.teacherPercent,
    academyPercent: dist.result.academyPercent,
    teacherMinor: dist.result.teacherMinor,
    academyMinor: dist.result.academyMinor,
    usedOverride: dist.result.usedOverride,
    overrideReason: dist.result.overrideReason,
    actorRole: input.actorRole,
    actorLabel: input.actorLabel,
    createdAtMs: nowMs,
    note: input.note?.trim() || undefined,
  };

  const audit: AcademyAuditEntry = {
    id: makeId('aud'),
    action: 'payment_posted',
    actorRole: input.source === 'webhook' ? 'webhook' : input.actorRole,
    actorLabel: input.actorLabel,
    entityId: entry.id,
    summary: `تسجيل دفعة ${student.name} (${formatAcademyMoney(entry.netMinor, entry.currency)}) — توزيع ${entry.teacherPercent}/${entry.academyPercent}${entry.usedOverride ? ` (تجاوز: ${entry.overrideReason})` : ''}`,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    duplicate: false,
    conflictFlag: null,
    entry,
    state: {
      ...state,
      entries: [entry, ...state.entries],
      auditLog: [audit, ...state.auditLog],
    },
  };
}

/**
 * Reverses a posted payment strictly via an opposite reversal entry.
 * NEVER deletes or mutates the original posted entry.
 */
export function reverseAcademyPayment(params: {
  state: AcademyState;
  entryId: string;
  reason: string;
  actorRole: AcademyRole;
  actorLabel: string;
  nowMs?: number;
}): { ok: true; state: AcademyState; reversal: AcademyPaymentEntry } | { ok: false; error: string } {
  const { state, entryId, actorRole, actorLabel } = params;
  if (actorRole === 'teacher') {
    return { ok: false, error: 'FORBIDDEN_ROLE' };
  }
  const cleanReason = String(params.reason ?? '').trim();
  if (!cleanReason) {
    return { ok: false, error: 'REVERSAL_REASON_REQUIRED' };
  }
  const original = state.entries.find((e) => e.id === entryId && e.kind === 'payment');
  if (!original) {
    return { ok: false, error: 'ENTRY_NOT_FOUND' };
  }
  if (isEntryReversed(state, original.id)) {
    return { ok: false, error: 'ALREADY_REVERSED' };
  }

  const nowMs = params.nowMs ?? Date.now();
  const reversal: AcademyPaymentEntry = {
    ...original,
    id: makeId('rev'),
    kind: 'reversal',
    reversesEntryId: original.id,
    reversalReason: cleanReason.slice(0, 300),
    eventId: `rev_${original.eventId}`,
    sourceRef: `rev_${original.sourceRef}`,
    grossMinor: -original.grossMinor,
    discountMinor: -original.discountMinor,
    netMinor: -original.netMinor,
    teacherMinor: -original.teacherMinor,
    academyMinor: -original.academyMinor,
    actorRole,
    actorLabel,
    createdAtMs: nowMs,
    occurredAt: new Date(nowMs).toISOString().slice(0, 10),
  };

  const audit: AcademyAuditEntry = {
    id: makeId('aud'),
    action: 'payment_reversed',
    actorRole,
    actorLabel,
    entityId: reversal.id,
    summary: `عكس قيد ${original.id} (${formatAcademyMoney(original.netMinor, original.currency)}) — السبب: ${reversal.reversalReason}`,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    reversal,
    state: {
      ...state,
      entries: [reversal, ...state.entries],
      auditLog: [audit, ...state.auditLog],
    },
  };
}

/**
 * Computes wallet balances strictly from the immutable ledger (payments + reversals).
 */
export function computeAcademyWalletBalances(state: AcademyState): AcademyWalletBalanceRow[] {
  return state.wallets.map((wallet) => {
    let netMinor = 0;
    let postedCount = 0;
    let reversedCount = 0;

    for (const entry of state.entries) {
      if (wallet.kind === 'academy' && entry.academyWalletId === wallet.id) {
        netMinor += entry.academyMinor;
        if (entry.kind === 'payment') postedCount += 1;
        else reversedCount += 1;
      } else if (wallet.kind === 'teacher' && entry.teacherWalletId === wallet.id) {
        netMinor += entry.teacherMinor;
        if (entry.kind === 'payment') postedCount += 1;
        else reversedCount += 1;
      }
    }

    return { wallet, netMinor, postedCount, reversedCount };
  });
}

/* -------------------------------------------------------------------------- */
/* External ID Mapping & Unmapped Inbox                                       */
/* -------------------------------------------------------------------------- */

export function resolveAcademyExternalIds(
  state: Pick<AcademyState, 'mappings' | 'students' | 'teachers' | 'courses'>,
  payload: Pick<
    AcademyUnmappedEventPayload,
    'student_external_id' | 'teacher_external_id' | 'course_external_id'
  >
): {
  studentId: string | null;
  teacherId: string | null;
  courseId: string | null;
  missingEntities: Array<'student' | 'teacher' | 'course'>;
} {
  const findMapped = (
    entityType: 'student' | 'teacher' | 'course',
    externalId: string
  ): string | null => {
    const clean = String(externalId || '').trim();
    if (!clean) return null;
    const mapping = state.mappings.find(
      (m) => m.entityType === entityType && m.externalId === clean
    );
    if (mapping) return mapping.internalId;
    if (entityType === 'student') {
      return state.students.find((s) => s.externalId === clean)?.id || null;
    }
    if (entityType === 'teacher') {
      return state.teachers.find((t) => t.externalId === clean)?.id || null;
    }
    return state.courses.find((c) => c.externalId === clean)?.id || null;
  };

  const studentId = findMapped('student', payload.student_external_id);
  const teacherId = findMapped('teacher', payload.teacher_external_id);
  const courseId = findMapped('course', payload.course_external_id);

  const missingEntities: Array<'student' | 'teacher' | 'course'> = [];
  if (!studentId) missingEntities.push('student');
  if (!teacherId) missingEntities.push('teacher');
  if (!courseId) missingEntities.push('course');

  return { studentId, teacherId, courseId, missingEntities };
}

/**
 * Processes an incoming webhook payload:
 * - Unmapped IDs go safely into `unmappedInbox` with zero balance mutation.
 * - Mapped IDs post once via `postAcademyPayment` (idempotent + conflict-aware).
 */
export function processIncomingAcademyWebhookEvent(
  state: AcademyState,
  payload: AcademyUnmappedEventPayload,
  nowMs = Date.now()
): {
  state: AcademyState;
  status: 'posted' | 'duplicate' | 'unmapped' | 'conflict';
  unmappedItem?: AcademyUnmappedEvent;
  entry?: AcademyPaymentEntry | null;
  conflictFlag?: AcademyConflictFlag | null;
} {
  // Check exact duplicate in inbox first
  const existingInbox = state.unmappedInbox.find(
    (item) =>
      item.payload.event_id === payload.event_id ||
      item.payload.source_ref === payload.source_ref
  );
  if (existingInbox && existingInbox.status !== 'unmapped') {
    return { state, status: 'duplicate', unmappedItem: existingInbox };
  }

  const resolved = resolveAcademyExternalIds(state, payload);
  if (resolved.missingEntities.length > 0) {
    if (existingInbox) {
      return { state, status: 'unmapped', unmappedItem: existingInbox };
    }
    const inboxItem: AcademyUnmappedEvent = {
      id: makeId('unm'),
      payload,
      missingEntities: resolved.missingEntities,
      status: 'unmapped',
      receivedAtMs: nowMs,
    };
    const audit: AcademyAuditEntry = {
      id: makeId('aud'),
      action: 'unmapped_received',
      actorRole: 'webhook',
      actorLabel: 'Webhook Inbox',
      entityId: inboxItem.id,
      summary: `حدث غير مربوط في صندوق المراجعة (${payload.event_id}) — ينقص: ${resolved.missingEntities.join(', ')}`,
      createdAtMs: nowMs,
    };
    return {
      status: 'unmapped',
      unmappedItem: inboxItem,
      state: {
        ...state,
        unmappedInbox: [inboxItem, ...state.unmappedInbox],
        auditLog: [audit, ...state.auditLog],
      },
    };
  }

  const posted = postAcademyPayment(state, {
    eventId: payload.event_id,
    sourceRef: payload.source_ref,
    source: 'webhook',
    occurredAt: payload.occurred_at,
    period: payload.period,
    method: payload.method,
    currency: payload.currency,
    studentId: resolved.studentId!,
    teacherId: resolved.teacherId!,
    courseId: resolved.courseId!,
    grossAmount: payload.amount,
    discountAmount: payload.discount_amount ?? 0,
    overrideTeacherPercent: payload.override_teacher_percent,
    overrideReason: payload.override_reason,
    actorRole: 'accountant',
    actorLabel: 'Webhook Server',
    nowMs,
  });

  if (!posted.ok) {
    return { state, status: 'unmapped' };
  }
  if (posted.duplicate) {
    return { state: posted.state, status: 'duplicate', entry: posted.entry };
  }
  if (posted.conflictFlag) {
    return {
      state: posted.state,
      status: 'conflict',
      conflictFlag: posted.conflictFlag,
    };
  }
  return { state: posted.state, status: 'posted', entry: posted.entry };
}

/**
 * Retroactively maps an unmapped inbox event and posts it ONCE.
 */
export function mapAndPostUnmappedEvent(params: {
  state: AcademyState;
  unmappedId: string;
  studentId: string;
  teacherId: string;
  courseId: string;
  actorRole: AcademyRole;
  actorLabel: string;
  nowMs?: number;
}):
  | { ok: true; state: AcademyState; postedStatus: 'posted' | 'duplicate' | 'conflict' }
  | { ok: false; error: string } {
  const { state, unmappedId, studentId, teacherId, courseId, actorRole, actorLabel } = params;
  if (actorRole === 'teacher') return { ok: false, error: 'FORBIDDEN_ROLE' };

  const item = state.unmappedInbox.find((u) => u.id === unmappedId);
  if (!item) return { ok: false, error: 'UNMAPPED_NOT_FOUND' };
  if (item.status === 'mapped_posted') {
    return { ok: true, state, postedStatus: 'duplicate' };
  }

  const nowMs = params.nowMs ?? Date.now();
  const nextMappings = [...state.mappings];
  const upsertMapping = (
    entityType: 'student' | 'teacher' | 'course',
    externalId: string,
    internalId: string,
    label: string
  ) => {
    const clean = externalId.trim();
    if (!clean) return;
    const idx = nextMappings.findIndex(
      (m) => m.entityType === entityType && m.externalId === clean
    );
    const rec: AcademyExternalMapping = {
      id: idx >= 0 ? nextMappings[idx].id : makeId('map'),
      entityType,
      externalId: clean,
      internalId,
      label,
      updatedAtMs: nowMs,
    };
    if (idx >= 0) nextMappings[idx] = rec;
    else nextMappings.push(rec);
  };

  const student = state.students.find((s) => s.id === studentId);
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const course = state.courses.find((c) => c.id === courseId);
  if (!student || !teacher || !course) return { ok: false, error: 'ENTITY_NOT_FOUND' };

  upsertMapping('student', item.payload.student_external_id, student.id, student.name);
  upsertMapping('teacher', item.payload.teacher_external_id, teacher.id, teacher.name);
  upsertMapping('course', item.payload.course_external_id, course.id, course.name);

  const stateWithMappings: AcademyState = { ...state, mappings: nextMappings };
  const posted = postAcademyPayment(stateWithMappings, {
    eventId: item.payload.event_id,
    sourceRef: item.payload.source_ref,
    source: 'webhook',
    occurredAt: item.payload.occurred_at,
    period: item.payload.period,
    method: item.payload.method,
    currency: item.payload.currency,
    studentId: student.id,
    teacherId: teacher.id,
    courseId: course.id,
    grossAmount: item.payload.amount,
    discountAmount: item.payload.discount_amount ?? 0,
    overrideTeacherPercent: item.payload.override_teacher_percent,
    overrideReason: item.payload.override_reason,
    actorRole,
    actorLabel,
    nowMs,
  });

  if (posted.ok === false) {
    return { ok: false, error: 'error' in posted ? posted.error : 'POST_FAILED' };
  }

  const postedStatus: 'posted' | 'duplicate' | 'conflict' = posted.conflictFlag
    ? 'conflict'
    : posted.duplicate
    ? 'duplicate'
    : 'posted';

  const updatedInbox = posted.state.unmappedInbox.map((u) =>
    u.id === unmappedId
      ? {
          ...u,
          status: posted.conflictFlag ? ('conflict_held' as const) : ('mapped_posted' as const),
          postedEntryId: posted.entry?.id,
          conflictFlagId: posted.conflictFlag?.id,
        }
      : u
  );

  const audit: AcademyAuditEntry = {
    id: makeId('aud'),
    action: 'unmapped_posted',
    actorRole,
    actorLabel,
    entityId: unmappedId,
    summary: `ربط وترحيل حدث ${item.payload.event_id} (${postedStatus})`,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    postedStatus,
    state: {
      ...posted.state,
      unmappedInbox: updatedInbox,
      auditLog: [audit, ...posted.state.auditLog],
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Role Isolation (Teacher-Own-Only)                                          */
/* -------------------------------------------------------------------------- */

export function canRoleAccessAcademyScreen(
  role: AcademyRole,
  screen:
    | 'dashboard'
    | 'students'
    | 'payment'
    | 'wallets'
    | 'arrears'
    | 'reports'
    | 'integrations'
    | 'roles'
): boolean {
  if (role === 'manager') return true;
  if (role === 'accountant') return true;
  // Teacher sees only own wallet, own students, own arrears, own reports, and roles view
  return (
    screen === 'dashboard' ||
    screen === 'students' ||
    screen === 'wallets' ||
    screen === 'arrears' ||
    screen === 'reports' ||
    screen === 'roles'
  );
}

export function canRoleManageKeysAndRoles(role: AcademyRole): boolean {
  return role === 'manager';
}

export function canRolePostPaymentsOrReversals(role: AcademyRole): boolean {
  return role === 'manager' || role === 'accountant';
}

/**
 * Enforces strict teacher-own-only isolation. Fails closed when teacherId is missing.
 */
export function filterAcademyStateForRole(
  state: AcademyState,
  role: AcademyRole,
  activeTeacherId?: string | null
): AcademyState {
  if (role === 'manager' || role === 'accountant') {
    return state;
  }

  const tid = String(activeTeacherId || '').trim();
  if (!tid) {
    return {
      ...state,
      teachers: [],
      courses: [],
      students: [],
      wallets: [],
      distributionRules: [],
      entries: [],
      mappings: [],
      unmappedInbox: [],
      conflicts: [],
      auditLog: [],
      migrationProposal: null,
    };
  }

  return {
    ...state,
    teachers: state.teachers.filter((t) => t.id === tid),
    courses: state.courses.filter((c) => c.teacherId === tid),
    students: state.students.filter((s) => s.teacherId === tid),
    wallets: state.wallets.filter((w) => w.kind === 'teacher' && w.teacherId === tid),
    distributionRules: state.distributionRules.filter((r) => r.teacherId === tid),
    entries: state.entries.filter((e) => e.teacherId === tid),
    mappings: [],
    unmappedInbox: [],
    conflicts: [],
    auditLog: state.auditLog.filter((a) =>
      state.entries.some((e) => e.teacherId === tid && e.id === a.entityId)
    ),
    migrationProposal: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Arrears + WhatsApp Reminder + Tiba Read-Only View                          */
/* -------------------------------------------------------------------------- */

export function computeAcademyArrears(
  state: AcademyState,
  period: string
): AcademyArrearsRow[] {
  const rows: AcademyArrearsRow[] = [];

  for (const student of state.students) {
    const teacher = state.teachers.find((t) => t.id === student.teacherId);
    const course = state.courses.find((c) => c.id === student.courseId);
    const paidMinor = state.entries
      .filter((e) => e.studentId === student.id && e.period === period && e.currency === student.currency)
      .reduce((sum, e) => sum + e.grossMinor, 0);

    const remainingMinor = Math.max(0, student.monthlyFeeMinor - paidMinor);
    if (remainingMinor > 0) {
      const hasOpenConflict = state.conflicts.some(
        (c) => c.status === 'open' && c.studentId === student.id && c.period === period
      );
      rows.push({
        studentId: student.id,
        studentName: student.name,
        phone: student.phone,
        teacherId: student.teacherId,
        teacherName: teacher?.name || '—',
        courseId: student.courseId,
        courseName: course?.name || '—',
        period,
        currency: student.currency,
        expectedMinor: student.monthlyFeeMinor,
        paidMinor: Math.max(0, paidMinor),
        remainingMinor,
        hasOpenConflict,
      });
    }
  }

  return rows;
}

export function buildArrearsWhatsAppUrl(params: {
  phone?: string;
  studentName: string;
  courseName: string;
  period: string;
  remainingMinor: number;
  currency: AcademyCurrency;
  academyName: string;
}): string | null {
  const digits = String(params.phone || '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;

  const amountText = formatAcademyMoney(params.remainingMinor, params.currency);
  const message = `السلام عليكم، تذكير لطيف من ${params.academyName} بخصوص اشتراك الطالب/ة ${params.studentName} في كورس ${params.courseName} عن شهر ${params.period}. المتبقي: ${amountText}. شكراً لتعاونكم.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Tiba Read-Only View:
 * Manual Raseedi payments immediately appear as `paid`.
 * Suspected duplicate across two sources surfaces `conflict` without double-counting.
 */
export function buildTibaReadOnlySnapshot(
  state: AcademyState,
  period: string
): TibaReadOnlyRow[] {
  return state.students.map((student) => {
    const teacher = state.teachers.find((t) => t.id === student.teacherId);
    const course = state.courses.find((c) => c.id === student.courseId);
    const periodEntries = state.entries.filter(
      (e) =>
        e.studentId === student.id &&
        e.period === period &&
        e.currency === student.currency
    );

    const activeGrossMinor = periodEntries.reduce((sum, e) => sum + e.grossMinor, 0);
    const openConflict = state.conflicts.find(
      (c) => c.status === 'open' && c.studentId === student.id && c.period === period
    );
    const sources = Array.from(
      new Set(
        periodEntries
          .filter((e) => e.kind === 'payment' && !isEntryReversed(state, e.id))
          .map((e) => e.source)
      )
    );

    let status: TibaReadOnlyRow['status'] = 'unpaid';
    if (openConflict) status = 'conflict';
    else if (activeGrossMinor >= student.monthlyFeeMinor && student.monthlyFeeMinor > 0) {
      status = 'paid';
    } else if (activeGrossMinor > 0) {
      status = 'partial';
    }

    const latestPayment = periodEntries.find(
      (e) => e.kind === 'payment' && !isEntryReversed(state, e.id)
    );

    return {
      studentId: student.id,
      studentExternalId: student.externalId || student.id,
      studentName: student.name,
      courseName: course?.name || '—',
      teacherName: teacher?.name || '—',
      period,
      currency: student.currency,
      status,
      paidMinor: Math.max(0, activeGrossMinor),
      expectedMinor: student.monthlyFeeMinor,
      sources,
      lastEntryId: latestPayment?.id,
      conflictFlagId: openConflict?.id,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Migration Inventory & Opening Balance Proposal (NO BALANCE MUTATION)       */
/* -------------------------------------------------------------------------- */

export function buildAcademyMigrationProposal(params: {
  organizations: Array<{ id: string; name: string; currency: string }>;
  wallets: Array<{ workspaceId?: string; balance: number }>;
  nowMs?: number;
}): AcademyMigrationProposal {
  const academyPattern = /أكاديم|اكاديم|academy|طيبة|طيبه|tiba|taiba/i;
  const matched = params.organizations.filter((o) => academyPattern.test(o.name));

  const items: AcademyMigrationInventoryItem[] = matched.map((org) => {
    const orgWallets = params.wallets.filter((w) => w.workspaceId === org.id);
    const balanceMinor = orgWallets.reduce((sum, w) => sum + toMinorUnits(w.balance), 0);
    return {
      workspaceId: org.id,
      workspaceName: org.name,
      currency: org.currency || 'EGP',
      walletCount: orgWallets.length,
      recordedBalanceMinor: balanceMinor,
      proposedOpeningEntryMinor: balanceMinor,
      balanceChanged: false,
    };
  });

  return {
    id: makeId('mig'),
    generatedAtMs: params.nowMs ?? Date.now(),
    status: 'pending_approval',
    applied: false,
    items,
    note: 'تقرير جرد ومقترح رصيد افتتاحي فقط — لم يتم تغيير أي رصيد. يتطلب موافقة محمد قبل تطبيق أي قيد افتتاحي.',
  };
}

/* -------------------------------------------------------------------------- */
/* Clean Empty State & Explicit Local Preview Seed (NEVER writes Firestore)   */
/* -------------------------------------------------------------------------- */

export function createEmptyAcademyState(academyName = 'أكاديمية طيبة'): AcademyState {
  return {
    academyName,
    defaultCurrency: 'EGP',
    teachers: [],
    courses: [],
    students: [],
    wallets: [
      { id: 'w_academy_egp', kind: 'academy', name: 'محفظة الأكاديمية (EGP)', currency: 'EGP' },
      { id: 'w_academy_usd', kind: 'academy', name: 'محفظة الأكاديمية (USD)', currency: 'USD' },
    ],
    distributionRules: [],
    entries: [],
    mappings: [],
    unmappedInbox: [],
    conflicts: [],
    auditLog: [],
    migrationProposal: null,
  };
}

/**
 * Local-only preview sample dataset for reviewing all 8 Academy screens safely.
 * Explicitly NEVER writes to Firestore or mutates existing user wallets.
 */
export function createLocalPreviewAcademyState(currentPeriod = '2026-12'): AcademyState {
  const base: AcademyState = {
    academyName: 'أكاديمية طيبة',
    defaultCurrency: 'EGP',
    teachers: [
      { id: 't_ahmed', name: 'أ. أحمد محمود', phone: '201001112233', externalId: 'TIBA-T-101', walletId: 'w_t_ahmed' },
      { id: 't_sara', name: 'أ. سارة علي', phone: '201112223344', externalId: 'TIBA-T-102', walletId: 'w_t_sara' },
    ],
    courses: [
      { id: 'c_math', name: 'الرياضيات المتقدمة', teacherId: 't_ahmed', currency: 'EGP', monthlyFeeMinor: 100000, externalId: 'TIBA-C-201' },
      { id: 'c_eng', name: 'اللغة الإنجليزية', teacherId: 't_sara', currency: 'EGP', monthlyFeeMinor: 80000, externalId: 'TIBA-C-202' },
    ],
    students: [
      { id: 's_youssef', name: 'يوسف حسن', phone: '201223334455', courseId: 'c_math', teacherId: 't_ahmed', currency: 'EGP', monthlyFeeMinor: 100000, externalId: 'TIBA-S-301' },
      { id: 's_mariam', name: 'مريم طارق', phone: '201554443322', courseId: 'c_math', teacherId: 't_ahmed', currency: 'EGP', monthlyFeeMinor: 100000, externalId: 'TIBA-S-302' },
      { id: 's_omar', name: 'عمر خالد', phone: '201009998877', courseId: 'c_eng', teacherId: 't_sara', currency: 'EGP', monthlyFeeMinor: 80000, externalId: 'TIBA-S-303' },
    ],
    wallets: [
      { id: 'w_academy_egp', kind: 'academy', name: 'محفظة الأكاديمية (EGP)', currency: 'EGP' },
      { id: 'w_academy_usd', kind: 'academy', name: 'محفظة الأكاديمية (USD)', currency: 'USD' },
      { id: 'w_t_ahmed', kind: 'teacher', name: 'محفظة أ. أحمد محمود', currency: 'EGP', teacherId: 't_ahmed' },
      { id: 'w_t_sara', kind: 'teacher', name: 'محفظة أ. سارة علي', currency: 'EGP', teacherId: 't_sara' },
    ],
    distributionRules: [
      { id: 'rule_math_ahmed', courseId: 'c_math', teacherId: 't_ahmed', teacherPercent: 70, academyPercent: 30, updatedAtMs: 1766000000000 },
      { id: 'rule_eng_sara', courseId: 'c_eng', teacherId: 't_sara', teacherPercent: 70, academyPercent: 30, updatedAtMs: 1766000000000 },
    ],
    entries: [],
    mappings: [
      { id: 'map_t1', entityType: 'teacher', externalId: 'TIBA-T-101', internalId: 't_ahmed', label: 'أ. أحمد محمود', updatedAtMs: 1766000000000 },
      { id: 'map_t2', entityType: 'teacher', externalId: 'TIBA-T-102', internalId: 't_sara', label: 'أ. سارة علي', updatedAtMs: 1766000000000 },
      { id: 'map_c1', entityType: 'course', externalId: 'TIBA-C-201', internalId: 'c_math', label: 'الرياضيات المتقدمة', updatedAtMs: 1766000000000 },
      { id: 'map_c2', entityType: 'course', externalId: 'TIBA-C-202', internalId: 'c_eng', label: 'اللغة الإنجليزية', updatedAtMs: 1766000000000 },
      { id: 'map_s1', entityType: 'student', externalId: 'TIBA-S-301', internalId: 's_youssef', label: 'يوسف حسن', updatedAtMs: 1766000000000 },
      { id: 'map_s2', entityType: 'student', externalId: 'TIBA-S-302', internalId: 's_mariam', label: 'مريم طارق', updatedAtMs: 1766000000000 },
      { id: 'map_s3', entityType: 'student', externalId: 'TIBA-S-303', internalId: 's_omar', label: 'عمر خالد', updatedAtMs: 1766000000000 },
    ],
    unmappedInbox: [
      {
        id: 'unm_preview_1',
        payload: {
          event_id: 'evt_unmapped_preview_1',
          type: 'payment.succeeded',
          occurred_at: `${currentPeriod}-15`,
          student_external_id: 'TIBA-S-999',
          teacher_external_id: 'TIBA-T-101',
          course_external_id: 'TIBA-C-201',
          amount: 1000,
          currency: 'EGP',
          period: currentPeriod,
          method: 'instapay',
          source_ref: 'TIBA-REF-999',
        },
        missingEntities: ['student'],
        status: 'unmapped',
        receivedAtMs: 1766100000000,
      },
    ],
    conflicts: [],
    auditLog: [],
    migrationProposal: null,
  };

  const first = postAcademyPayment(base, {
    eventId: 'evt_manual_preview_1',
    sourceRef: 'MAN-001',
    source: 'manual',
    occurredAt: `${currentPeriod}-05`,
    period: currentPeriod,
    method: 'cash',
    currency: 'EGP',
    studentId: 's_youssef',
    teacherId: 't_ahmed',
    courseId: 'c_math',
    grossAmount: 1000,
    discountAmount: 0,
    actorRole: 'accountant',
    actorLabel: 'معاينة محلية',
    nowMs: 1766050000000,
  });

  return first.ok ? first.state : base;
}
