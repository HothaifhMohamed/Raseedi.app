import crypto from 'node:crypto';

function readTimestampOrNumberMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as {
      toMillis?: () => number;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      if (Number.isFinite(ms) && ms > 0) return Math.floor(ms);
    }
    const secs =
      typeof maybeTs.seconds === 'number'
        ? maybeTs.seconds
        : typeof maybeTs._seconds === 'number'
        ? maybeTs._seconds
        : null;
    if (secs !== null && Number.isFinite(secs) && secs > 0) {
      return Math.floor(secs * 1000);
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export const LAUNCH_OFFER_MAX_SLOTS = 100;
export const LAUNCH_OFFER_DURATION_MONTHS = 2;
export const LAUNCH_OFFER_CONFIG_COLLECTION = 'appConfig';
export const LAUNCH_OFFER_CONFIG_DOC_ID = 'launchOffer';
export const LAUNCH_OFFER_GRANTS_COLLECTION = 'launchOfferGrants';
export const LAUNCH_OFFER_SLOTS_COLLECTION = 'launchOfferSlots';
export const LAUNCH_OFFER_EMAIL_CLAIMS_COLLECTION = 'launchOfferEmailClaims';

export interface LaunchOfferConfigDoc {
  enabled?: boolean;
  announcementStartMs?: number | null;
  maxSlots?: number;
  claimedCount?: number;
  updatedAtMs?: number;
}

export interface LaunchOfferGrantRecord {
  uid: string;
  email: string | null;
  slotNumber: number;
  registeredAtMs: number;
  announcementStartMs: number;
  grantedAtMs: number;
  expiresAtMs: number;
  planTier: 'personal_pro';
  billingCycle: 'code';
  durationMonths: number;
}

export interface LaunchOfferSlotRecord {
  slotNumber: number;
  uid: string;
  grantedAtMs: number;
  expiresAtMs: number;
}

export interface LaunchOfferEmailClaimRecord {
  emailHash: string;
  uid: string;
  slotNumber: number;
  grantedAtMs: number;
  expiresAtMs: number;
}

export type LaunchOfferEvaluationStatus =
  | 'granted'
  | 'already_granted'
  | 'gate_disabled'
  | 'pre_announcement'
  | 'cap_reached'
  | 'already_subscribed'
  | 'registration_time_unavailable';

export interface LaunchOfferEvaluationResult {
  ok: boolean;
  status: LaunchOfferEvaluationStatus;
  grantedNow: boolean;
  hasLaunchOffer: boolean;
  isPro: boolean;
  planTier: 'free' | 'personal_pro' | 'business_pro';
  billingCycle: 'free' | 'monthly' | 'yearly' | 'lifetime' | 'trial' | 'code';
  startedAtMs: number | null;
  expiresAtMs: number | null;
  slotNumber: number | null;
  claimedCount: number;
  maxSlots: number;
}

export interface NeutralEntitlementEvaluationResponse {
  ok: boolean;
  active: boolean;
  updated: boolean;
  planTier?: 'free' | 'personal_pro' | 'business_pro';
  billingCycle?: 'free' | 'monthly' | 'yearly' | 'lifetime' | 'trial' | 'code';
  startedAtMs?: number | null;
  expiresAtMs?: number | null;
}

/**
 * Projects internal evaluation output onto a strictly neutral response payload.
 * When disabled or not held by the caller, returns only `{ ok: true, active: false, updated: false }`
 * with zero dates, caps, counts, durations, plans, or terms.
 */
export function toNeutralEntitlementEvaluationResponse(
  result: LaunchOfferEvaluationResult
): NeutralEntitlementEvaluationResponse {
  if (result.status === 'gate_disabled' || !result.hasLaunchOffer) {
    return {
      ok: true,
      active: false,
      updated: false,
    };
  }

  return {
    ok: true,
    active: result.isPro,
    updated: result.grantedNow,
    planTier: result.planTier,
    billingCycle: result.billingCycle,
    startedAtMs: result.startedAtMs,
    expiresAtMs: result.expiresAtMs,
  };
}

export interface LaunchOfferTransactionContext {
  getConfig(): Promise<LaunchOfferConfigDoc | null>;
  getGrantByUid(uid: string): Promise<LaunchOfferGrantRecord | null>;
  getGrantByEmailHash(emailHash: string): Promise<LaunchOfferEmailClaimRecord | null>;
  getUser(uid: string): Promise<Record<string, unknown> | null>;
  setConfig(data: LaunchOfferConfigDoc & Record<string, unknown>): void;
  createSlot(slotNumber: number, data: LaunchOfferSlotRecord & Record<string, unknown>): void;
  createGrant(uid: string, data: LaunchOfferGrantRecord & Record<string, unknown>): void;
  createEmailClaim(emailHash: string, data: LaunchOfferEmailClaimRecord & Record<string, unknown>): void;
  mergeUser(uid: string, data: Record<string, unknown>, isNewUser: boolean): void;
}

export interface TransactionalLaunchOfferStore {
  runTransaction<T>(fn: (tx: LaunchOfferTransactionContext) => Promise<T>): Promise<T>;
}

/**
 * Adds exact calendar months in UTC, clamping end-of-month dates
 * (e.g. Dec 31 + 2 months -> Feb 28/29 instead of overflowing into March).
 */
export function addCalendarMonthsUtc(grantDateMs: number, months: number = LAUNCH_OFFER_DURATION_MONTHS): number {
  const safeBase = Number.isFinite(grantDateMs) ? Math.floor(grantDateMs) : Date.now();
  const safeMonths = Number.isFinite(months) ? Math.trunc(months) : LAUNCH_OFFER_DURATION_MONTHS;
  const d = new Date(safeBase);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();

  const totalMonthIndex = month + safeMonths;
  const targetYear = year + Math.floor(totalMonthIndex / 12);
  const targetMonth = ((totalMonthIndex % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  return Date.UTC(
    targetYear,
    targetMonth,
    clampedDay,
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds()
  );
}

export function normalizeLaunchOfferEmail(email?: string | null): string {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase().slice(0, 254);
}

export function hashLaunchOfferEmail(email: string): string {
  return crypto
    .createHash('sha256')
    .update(`raseedi-launch-offer:${normalizeLaunchOfferEmail(email)}`)
    .digest('hex');
}

function parseEpochOrIsoTimestamp(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{10,16}$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n > 0) {
        return trimmed.length === 10 ? n * 1000 : Math.floor(n);
      }
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return readTimestampOrNumberMs(raw);
}

/**
 * Resolves whether the launch offer gate is currently active and its announcement start timestamp.
 * Strictly DISABLED by default whenever unset or not explicitly enabled.
 */
export function resolveLaunchOfferGate(
  config?: LaunchOfferConfigDoc | null,
  env?: {
    LAUNCH_OFFER_ENABLED?: string;
    LAUNCH_OFFER_ANNOUNCEMENT_START?: string;
  }
): {
  enabled: boolean;
  announcementStartMs: number | null;
  maxSlots: number;
  claimedCount: number;
} {
  const claimedCount = Math.max(0, Math.floor(Number(config?.claimedCount || 0) || 0));
  const rawMax = config?.maxSlots;
  const maxSlots =
    typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax >= 0
      ? Math.min(LAUNCH_OFFER_MAX_SLOTS, Math.floor(rawMax))
      : LAUNCH_OFFER_MAX_SLOTS;

  if (config && config.enabled === false) {
    return { enabled: false, announcementStartMs: null, maxSlots, claimedCount };
  }

  if (config?.enabled === true) {
    const configStart = parseEpochOrIsoTimestamp(config.announcementStartMs);
    if (configStart !== null && configStart > 0) {
      return { enabled: true, announcementStartMs: configStart, maxSlots, claimedCount };
    }
    return { enabled: false, announcementStartMs: null, maxSlots, claimedCount };
  }

  // Only allow env activation when no Firestore config has disabled it AND both env flags are explicitly set
  if (!config && env?.LAUNCH_OFFER_ENABLED?.trim().toLowerCase() === 'true') {
    const envStart = parseEpochOrIsoTimestamp(env.LAUNCH_OFFER_ANNOUNCEMENT_START);
    if (envStart !== null && envStart > 0) {
      return { enabled: true, announcementStartMs: envStart, maxSlots, claimedCount };
    }
  }

  return { enabled: false, announcementStartMs: null, maxSlots, claimedCount };
}

export function resolveAuthoritativeRegisteredAtMs(params: {
  authCreatedAtMs?: number | null;
  userDocCreatedAt?: unknown;
}): number | null {
  const authMs =
    typeof params.authCreatedAtMs === 'number' &&
    Number.isFinite(params.authCreatedAtMs) &&
    params.authCreatedAtMs > 0
      ? Math.floor(params.authCreatedAtMs)
      : null;

  if (authMs === null) {
    return null;
  }

  const docCreatedMs = readTimestampOrNumberMs(params.userDocCreatedAt);
  if (docCreatedMs !== null && docCreatedMs > 0) {
    return Math.min(authMs, docCreatedMs);
  }
  return authMs;
}

export async function resolveFirebaseAuthCreatedAtMs(params: {
  uid: string;
  idToken?: string;
  firebaseApiKey?: string;
  getUserRecord?: (uid: string) => Promise<{ metadata?: { creationTime?: string } }>;
  fetchImpl?: typeof fetch;
}): Promise<number | null> {
  if (params.getUserRecord) {
    const lookupPromise = (async () => {
      const record = await params.getUserRecord!(params.uid);
      const creationTime = record?.metadata?.creationTime;
      if (typeof creationTime === 'string' && creationTime.trim()) {
        const parsed = Date.parse(creationTime);
        if (Number.isFinite(parsed) && parsed > 0) {
          return parsed;
        }
      }
      return null;
    })();

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), 2500);
    });

    try {
      const resolved = await Promise.race([lookupPromise, timeoutPromise]);
      if (resolved !== null) {
        return resolved;
      }
    } catch {
      // Fall back to Identity Toolkit lookup using caller's verified ID token
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
      void lookupPromise.catch(() => {});
    }
  }

  if (params.idToken && params.firebaseApiKey) {
    const fetcher = params.fetchImpl || fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetcher(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(params.firebaseApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: params.idToken }),
          signal: controller.signal,
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          users?: Array<{ localId?: string; createdAt?: string | number }>;
        };
        const match = Array.isArray(json.users)
          ? json.users.find((u) => !u.localId || u.localId === params.uid) || json.users[0]
          : undefined;
        const createdNum = Number(match?.createdAt);
        if (Number.isFinite(createdNum) && createdNum > 0) {
          return Math.floor(createdNum);
        }
      }
    } catch {
      // Ignore network/abort error and fail closed with null
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

function resolveUserCurrentActivePlan(
  userData: Record<string, unknown> | null,
  nowMs: number
): {
  hasSuperiorActiveSub: boolean;
  isActive: boolean;
  planTier: 'free' | 'personal_pro' | 'business_pro';
  billingCycle: 'free' | 'monthly' | 'yearly' | 'lifetime' | 'trial' | 'code';
  startedAtMs: number | null;
  expiresAtMs: number | null;
} {
  if (!userData || (!userData.isPro && !userData.proActive)) {
    return {
      hasSuperiorActiveSub: false,
      isActive: false,
      planTier: 'free',
      billingCycle: 'free',
      startedAtMs: null,
      expiresAtMs: null,
    };
  }

  const expiresAtMs =
    readTimestampOrNumberMs(userData.proExpiresAt) ??
    readTimestampOrNumberMs(userData.expiresAt);
  const startedAtMs = readTimestampOrNumberMs(userData.startedAt);

  if (expiresAtMs !== null && expiresAtMs <= nowMs) {
    return {
      hasSuperiorActiveSub: false,
      isActive: false,
      planTier: 'free',
      billingCycle: 'free',
      startedAtMs,
      expiresAtMs,
    };
  }

  const rawTier = String(userData.planTier || '').trim().toLowerCase();
  const rawPlan = String(userData.proPlan || '').trim().toLowerCase();
  const isBusiness =
    rawTier === 'business_pro' ||
    rawTier === 'business' ||
    rawPlan === 'business_monthly' ||
    rawPlan === 'business_yearly' ||
    rawPlan === 'trial';
  const planTier = isBusiness ? 'business_pro' : 'personal_pro';

  const rawCycle = String(userData.billingCycle || '').trim().toLowerCase();
  const billingCycle: 'monthly' | 'yearly' | 'lifetime' | 'trial' | 'code' =
    rawCycle === 'monthly' ||
    rawCycle === 'yearly' ||
    rawCycle === 'lifetime' ||
    rawCycle === 'trial' ||
    rawCycle === 'code'
      ? rawCycle
      : expiresAtMs === null
      ? 'lifetime'
      : 'code';

  const twoMonthsOut = addCalendarMonthsUtc(nowMs, LAUNCH_OFFER_DURATION_MONTHS);
  const hasSuperiorActiveSub =
    isBusiness ||
    billingCycle === 'lifetime' ||
    expiresAtMs === null ||
    expiresAtMs > twoMonthsOut;

  return {
    hasSuperiorActiveSub,
    isActive: true,
    planTier,
    billingCycle,
    startedAtMs,
    expiresAtMs,
  };
}

export async function evaluateAndGrantLaunchOffer(
  store: TransactionalLaunchOfferStore,
  input: {
    uid: string;
    email?: string | null;
    authCreatedAtMs: number | null;
    nowMs?: number;
    env?: {
      LAUNCH_OFFER_ENABLED?: string;
      LAUNCH_OFFER_ANNOUNCEMENT_START?: string;
    };
  }
): Promise<LaunchOfferEvaluationResult> {
  const cleanUid = String(input.uid || '').trim();
  const normalizedEmail = normalizeLaunchOfferEmail(input.email);
  const emailHash = normalizedEmail ? hashLaunchOfferEmail(normalizedEmail) : '';
  const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();

  return store.runTransaction(async (tx) => {
    const [configDoc, existingGrantByUid, existingGrantByEmail, existingUserDoc] = await Promise.all([
      tx.getConfig(),
      tx.getGrantByUid(cleanUid),
      emailHash ? tx.getGrantByEmailHash(emailHash) : Promise.resolve(null),
      tx.getUser(cleanUid),
    ]);

    const gate = resolveLaunchOfferGate(configDoc, input.env);
    const currentUserSub = resolveUserCurrentActivePlan(existingUserDoc, nowMs);

    // 1. Announcement gate disabled / unset -> grant nobody, touch nothing
    if (!gate.enabled || gate.announcementStartMs === null) {
      return {
        ok: true,
        status: 'gate_disabled',
        grantedNow: false,
        hasLaunchOffer: Boolean(existingGrantByUid),
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs,
        expiresAtMs: currentUserSub.expiresAtMs,
        slotNumber: existingGrantByUid?.slotNumber ?? null,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 2. Idempotency: existing grant by UID, existing user launchOffer metadata, or prior claim by same email
    const userHasLaunchFields =
      existingUserDoc !== null &&
      existingUserDoc !== undefined &&
      (typeof existingUserDoc.launchOfferSlot === 'number' ||
        typeof existingUserDoc.launchOfferGrantedAt === 'number');

    if (existingGrantByUid || existingGrantByEmail || userHasLaunchFields) {
      const slotNumber =
        existingGrantByUid?.slotNumber ??
        existingGrantByEmail?.slotNumber ??
        (typeof existingUserDoc?.launchOfferSlot === 'number'
          ? existingUserDoc.launchOfferSlot
          : null);
      const grantedAtMs =
        existingGrantByUid?.grantedAtMs ??
        existingGrantByEmail?.grantedAtMs ??
        readTimestampOrNumberMs(existingUserDoc?.launchOfferGrantedAt);
      const launchExpiresAtMs =
        existingGrantByUid?.expiresAtMs ??
        existingGrantByEmail?.expiresAtMs ??
        readTimestampOrNumberMs(existingUserDoc?.launchOfferExpiresAt);

      return {
        ok: true,
        status: 'already_granted',
        grantedNow: false,
        hasLaunchOffer: true,
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs ?? grantedAtMs ?? null,
        expiresAtMs: currentUserSub.expiresAtMs ?? launchExpiresAtMs ?? null,
        slotNumber,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 3. Authoritative registration timestamp required (fail closed)
    const registeredAtMs = resolveAuthoritativeRegisteredAtMs({
      authCreatedAtMs: input.authCreatedAtMs,
      userDocCreatedAt: existingUserDoc?.createdAt,
    });
    if (registeredAtMs === null) {
      return {
        ok: true,
        status: 'registration_time_unavailable',
        grantedNow: false,
        hasLaunchOffer: false,
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs,
        expiresAtMs: currentUserSub.expiresAtMs,
        slotNumber: null,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 4. Pre-announcement accounts are excluded and NEVER consume slots
    if (registeredAtMs < gate.announcementStartMs) {
      return {
        ok: true,
        status: 'pre_announcement',
        grantedNow: false,
        hasLaunchOffer: false,
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs,
        expiresAtMs: currentUserSub.expiresAtMs,
        slotNumber: null,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 5. Never downgrade a user who already has Business PRO, Lifetime PRO, or a longer paid plan
    if (currentUserSub.hasSuperiorActiveSub) {
      return {
        ok: true,
        status: 'already_subscribed',
        grantedNow: false,
        hasLaunchOffer: false,
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs,
        expiresAtMs: currentUserSub.expiresAtMs,
        slotNumber: null,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 6. Atomic cap check (strictly <= 100)
    if (gate.claimedCount >= gate.maxSlots || gate.claimedCount >= LAUNCH_OFFER_MAX_SLOTS) {
      return {
        ok: true,
        status: 'cap_reached',
        grantedNow: false,
        hasLaunchOffer: false,
        isPro: currentUserSub.isActive,
        planTier: currentUserSub.planTier,
        billingCycle: currentUserSub.billingCycle,
        startedAtMs: currentUserSub.startedAtMs,
        expiresAtMs: currentUserSub.expiresAtMs,
        slotNumber: null,
        claimedCount: gate.claimedCount,
        maxSlots: gate.maxSlots,
      };
    }

    // 7. Allocate slot & compute grant + 2 calendar month expiry
    const slotNumber = gate.claimedCount + 1;
    const grantedAtMs = nowMs;
    const expiresAtMs = addCalendarMonthsUtc(grantedAtMs, LAUNCH_OFFER_DURATION_MONTHS);

    tx.setConfig({
      enabled: true,
      announcementStartMs: gate.announcementStartMs,
      maxSlots: gate.maxSlots,
      claimedCount: slotNumber,
      updatedAtMs: nowMs,
    });

    tx.createSlot(slotNumber, {
      slotNumber,
      uid: cleanUid,
      grantedAtMs,
      expiresAtMs,
    });

    tx.createGrant(cleanUid, {
      uid: cleanUid,
      email: normalizedEmail || null,
      slotNumber,
      registeredAtMs,
      announcementStartMs: gate.announcementStartMs,
      grantedAtMs,
      expiresAtMs,
      planTier: 'personal_pro',
      billingCycle: 'code',
      durationMonths: LAUNCH_OFFER_DURATION_MONTHS,
    });

    if (emailHash) {
      tx.createEmailClaim(emailHash, {
        emailHash,
        uid: cleanUid,
        slotNumber,
        grantedAtMs,
        expiresAtMs,
      });
    }

    const userUpdate: Record<string, unknown> = {
      uid: cleanUid,
      isPro: true,
      proActive: true,
      proPlan: 'code',
      planTier: 'personal_pro',
      billingCycle: 'code',
      startedAt: grantedAtMs,
      expiresAt: expiresAtMs,
      proExpiresAt: expiresAtMs,
      launchOfferSlot: slotNumber,
      launchOfferGrantedAt: grantedAtMs,
      launchOfferExpiresAt: expiresAtMs,
    };
    if (normalizedEmail) {
      userUpdate.email = normalizedEmail;
    }

    tx.mergeUser(cleanUid, userUpdate, !existingUserDoc);

    return {
      ok: true,
      status: 'granted',
      grantedNow: true,
      hasLaunchOffer: true,
      isPro: true,
      planTier: 'personal_pro',
      billingCycle: 'code',
      startedAtMs: grantedAtMs,
      expiresAtMs,
      slotNumber,
      claimedCount: slotNumber,
      maxSlots: gate.maxSlots,
    };
  });
}

/**
 * Evaluates a batch of candidate registrations strictly in ascending registration order
 * (`registeredAtMs ASC`, tie-broken by `uid ASC`).
 */
export async function evaluateLaunchOfferInRegistrationOrder(
  store: TransactionalLaunchOfferStore,
  candidates: Array<{
    uid: string;
    email?: string | null;
    authCreatedAtMs: number | null;
  }>,
  options?: {
    nowMs?: number;
    env?: {
      LAUNCH_OFFER_ENABLED?: string;
      LAUNCH_OFFER_ANNOUNCEMENT_START?: string;
    };
  }
): Promise<Array<{ uid: string; result: LaunchOfferEvaluationResult }>> {
  const ordered = [...candidates].sort((a, b) => {
    const tA = typeof a.authCreatedAtMs === 'number' ? a.authCreatedAtMs : Number.MAX_SAFE_INTEGER;
    const tB = typeof b.authCreatedAtMs === 'number' ? b.authCreatedAtMs : Number.MAX_SAFE_INTEGER;
    if (tA !== tB) return tA - tB;
    return a.uid.localeCompare(b.uid);
  });

  const results: Array<{ uid: string; result: LaunchOfferEvaluationResult }> = [];
  for (const candidate of ordered) {
    const result = await evaluateAndGrantLaunchOffer(store, {
      uid: candidate.uid,
      email: candidate.email,
      authCreatedAtMs: candidate.authCreatedAtMs,
      nowMs: options?.nowMs,
      env: options?.env,
    });
    results.push({ uid: candidate.uid, result });
  }
  return results;
}

/**
 * Deterministic transactional in-memory store with optimistic concurrency retries,
 * matching Firestore `runTransaction` semantics for unit & concurrency tests.
 */
export class InMemoryLaunchOfferStore implements TransactionalLaunchOfferStore {
  config: (LaunchOfferConfigDoc & Record<string, unknown>) | null = null;
  grants = new Map<string, LaunchOfferGrantRecord & Record<string, unknown>>();
  slots = new Map<number, LaunchOfferSlotRecord & Record<string, unknown>>();
  emailClaims = new Map<string, LaunchOfferEmailClaimRecord & Record<string, unknown>>();
  users = new Map<string, Record<string, unknown>>();
  private txChain: Promise<unknown> = Promise.resolve();

  constructor(initial?: {
    config?: (LaunchOfferConfigDoc & Record<string, unknown>) | null;
    users?: Record<string, Record<string, unknown>>;
  }) {
    if (initial?.config) {
      this.config = { ...initial.config };
    }
    if (initial?.users) {
      for (const [uid, data] of Object.entries(initial.users)) {
        this.users.set(uid, { ...data });
      }
    }
  }

  async runTransaction<T>(fn: (tx: LaunchOfferTransactionContext) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const stagedWrites: Array<() => void> = [];
      const tx: LaunchOfferTransactionContext = {
        getConfig: async () => (this.config ? { ...this.config } : null),
        getGrantByUid: async (uid) => {
          const item = this.grants.get(uid);
          return item ? { ...item } : null;
        },
        getGrantByEmailHash: async (emailHash) => {
          const item = this.emailClaims.get(emailHash);
          return item ? { ...item } : null;
        },
        getUser: async (uid) => {
          const item = this.users.get(uid);
          return item ? { ...item } : null;
        },
        setConfig: (data) => {
          stagedWrites.push(() => {
            this.config = { ...(this.config || {}), ...data };
          });
        },
        createSlot: (slotNumber, data) => {
          stagedWrites.push(() => {
            if (this.slots.has(slotNumber)) {
              throw new Error(`SLOT_ALREADY_EXISTS:${slotNumber}`);
            }
            this.slots.set(slotNumber, { ...data });
          });
        },
        createGrant: (uid, data) => {
          stagedWrites.push(() => {
            if (this.grants.has(uid)) {
              throw new Error(`GRANT_ALREADY_EXISTS:${uid}`);
            }
            this.grants.set(uid, { ...data });
          });
        },
        createEmailClaim: (emailHash, data) => {
          stagedWrites.push(() => {
            if (this.emailClaims.has(emailHash)) {
              throw new Error(`EMAIL_CLAIM_ALREADY_EXISTS:${emailHash}`);
            }
            this.emailClaims.set(emailHash, { ...data });
          });
        },
        mergeUser: (uid, data) => {
          stagedWrites.push(() => {
            const existing = this.users.get(uid) || {};
            this.users.set(uid, { ...existing, ...data });
          });
        },
      };

      const outcome = await fn(tx);
      for (const apply of stagedWrites) {
        apply();
      }
      return outcome;
    };

    const next = this.txChain.then(run, run);
    this.txChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }
}

export interface RouteRequestLike {
  authUser?: { uid: string; email?: string | null; [key: string]: unknown };
  headers?: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

export interface RouteResponseLike {
  status: (code: number) => RouteResponseLike;
  json: (body: unknown) => unknown;
}

export function createAdminLaunchOfferGetHandler(deps: {
  isAdminUser: (authUser: NonNullable<RouteRequestLike['authUser']>) => boolean;
  verifyAdminSession: (req: RouteRequestLike, uid: string) => Promise<boolean>;
  isAdminDbReady: () => boolean;
  onUnavailable: (res: RouteResponseLike) => void;
  fetchState: () => Promise<{
    configData: LaunchOfferConfigDoc | null;
    grants: unknown[];
  }>;
  getEnv?: () => {
    LAUNCH_OFFER_ENABLED?: string;
    LAUNCH_OFFER_ANNOUNCEMENT_START?: string;
  };
  onError?: (err: unknown, res: RouteResponseLike) => void;
}) {
  return async (req: RouteRequestLike, res: RouteResponseLike): Promise<void> => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'يجب تسجيل الدخول بحساب جوجل للمتابعة.',
      });
      return;
    }
    if (!deps.isAdminUser(authUser)) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'صلاحيات مالك النظام مطلوبة.' });
      return;
    }
    if (!(await deps.verifyAdminSession(req, authUser.uid))) {
      res.status(403).json({
        error: 'ADMIN_SESSION_REQUIRED',
        message: 'يتطلب التحقق من رمز مرور الإدارة أولاً.',
      });
      return;
    }
    if (!deps.isAdminDbReady()) {
      deps.onUnavailable(res);
      return;
    }

    try {
      const { configData, grants } = await deps.fetchState();
      const gate = resolveLaunchOfferGate(configData, deps.getEnv?.());
      res.json({
        ok: true,
        enabled: gate.enabled,
        announcementStartMs: gate.announcementStartMs,
        maxSlots: gate.maxSlots,
        claimedCount: gate.claimedCount,
        grants,
      });
    } catch (err) {
      if (deps.onError) {
        deps.onError(err, res);
        return;
      }
      res.status(500).json({ error: 'ADMIN_LAUNCH_OFFER_FETCH_FAILED' });
    }
  };
}

export function createAdminLaunchOfferPostHandler(deps: {
  isAdminUser: (authUser: NonNullable<RouteRequestLike['authUser']>) => boolean;
  verifyAdminSession: (req: RouteRequestLike, uid: string) => Promise<boolean>;
  isAdminDbReady: () => boolean;
  onUnavailable: (res: RouteResponseLike) => void;
  updateConfig: (params: {
    enabled: boolean;
    announcementStartMs: number | null;
    updatedByUid: string;
    nowMs: number;
  }) => Promise<void>;
  now?: () => number;
  onError?: (err: unknown, res: RouteResponseLike) => void;
}) {
  return async (req: RouteRequestLike, res: RouteResponseLike): Promise<void> => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'يجب تسجيل الدخول بحساب جوجل للمتابعة.',
      });
      return;
    }
    if (!deps.isAdminUser(authUser)) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'صلاحيات مالك النظام مطلوبة.' });
      return;
    }
    if (!(await deps.verifyAdminSession(req, authUser.uid))) {
      res.status(403).json({
        error: 'ADMIN_SESSION_REQUIRED',
        message: 'يتطلب التحقق من رمز مرور الإدارة أولاً.',
      });
      return;
    }
    if (!deps.isAdminDbReady()) {
      deps.onUnavailable(res);
      return;
    }

    const rawEnabled = req.body?.enabled;
    const rawStart = req.body?.announcementStartMs;
    if (typeof rawEnabled !== 'boolean') {
      res.status(400).json({ error: 'INVALID_ENABLED_FLAG' });
      return;
    }
    const cleanStartMs =
      rawEnabled && typeof rawStart === 'number' && Number.isFinite(rawStart) && rawStart > 0
        ? Math.floor(rawStart)
        : null;
    if (rawEnabled && cleanStartMs === null) {
      res.status(400).json({ error: 'INVALID_ANNOUNCEMENT_START' });
      return;
    }

    try {
      const nowMs = deps.now ? deps.now() : Date.now();
      await deps.updateConfig({
        enabled: rawEnabled,
        announcementStartMs: rawEnabled ? cleanStartMs : null,
        updatedByUid: authUser.uid,
        nowMs,
      });
      res.json({
        ok: true,
        enabled: rawEnabled,
        announcementStartMs: rawEnabled ? cleanStartMs : null,
        maxSlots: LAUNCH_OFFER_MAX_SLOTS,
      });
    } catch (err) {
      if (deps.onError) {
        deps.onError(err, res);
        return;
      }
      res.status(500).json({ error: 'ADMIN_LAUNCH_OFFER_UPDATE_FAILED' });
    }
  };
}

