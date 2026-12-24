/**
 * Server-side Academy Webhook Security helpers.
 * - HMAC-SHA256 over `${timestamp}.${rawBody}`
 * - Constant-time comparison (`crypto.timingSafeEqual`)
 * - Rejects stale/future timestamps (> 5 minutes)
 * - Scrypt-hashed secrets with rotate/revoke and separate read vs write key scopes
 * - Secret-free audit log sanitization
 */
import crypto from 'node:crypto';
import type { AcademyCurrency, AcademyPaymentMethod, AcademyUnmappedEventPayload } from './academyTemplate';

export const ACADEMY_WEBHOOK_MAX_SKEW_SECONDS = 300; // 5 minutes

export type AcademyKeyScope = 'read' | 'write';
export type AcademyKeyStatus = 'active' | 'rotated' | 'revoked';

export interface AcademyApiKeyRecord {
  keyId: string;
  scope: AcademyKeyScope;
  prefix: string;
  secretHash: string; // scrypt:<saltHex>:<hashHex> — never plaintext
  status: AcademyKeyStatus;
  createdAtMs: number;
  rotatedAtMs?: number;
  revokedAtMs?: number;
}

export interface AcademyApiKeyPublicView {
  keyId: string;
  scope: AcademyKeyScope;
  prefix: string;
  status: AcademyKeyStatus;
  createdAtMs: number;
  rotatedAtMs?: number;
  revokedAtMs?: number;
}

export interface AcademyWebhookAuditRecord {
  id: string;
  eventId: string;
  sourceRef: string;
  keyId: string | null;
  outcome:
    | 'accepted'
    | 'duplicate'
    | 'rejected_signature'
    | 'rejected_timestamp'
    | 'rejected_payload'
    | 'rejected_key'
    | 'rejected_scope';
  timestampHeader: string | null;
  receivedAtMs: number;
  currency?: string;
  amount?: number;
  period?: string;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9._:-]{1,128}$/;
const PERIOD_REGEX = /^\d{4}-\d{2}$/;
const ALLOWED_CURRENCIES = new Set<AcademyCurrency>(['EGP', 'USD']);
const ALLOWED_METHODS = new Set<AcademyPaymentMethod>([
  'cash',
  'bank_transfer',
  'instapay',
  'vodafone_cash',
  'card',
  'other',
]);

export function hashIntegrationSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyHashedIntegrationSecret(secret: string, storedHash: string): boolean {
  if (!secret || !storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function computeAcademyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
}

export function verifyAcademyWebhookHmac(params: {
  secret: string;
  timestamp: string | undefined | null;
  rawBody: string;
  signature: string | undefined | null;
  nowMs?: number;
  maxSkewSeconds?: number;
}):
  | { ok: true; timestampSec: number }
  | { ok: false; code: 'MISSING_HEADERS' | 'STALE_TIMESTAMP' | 'INVALID_SIGNATURE' } {
  const tsRaw = String(params.timestamp ?? '').trim();
  const sigRaw = String(params.signature ?? '').trim().replace(/^sha256=/i, '');
  if (!tsRaw || !sigRaw || !params.secret) {
    return { ok: false, code: 'MISSING_HEADERS' };
  }

  if (!/^\d{9,13}$/.test(tsRaw)) {
    return { ok: false, code: 'STALE_TIMESTAMP' };
  }
  const tsNum = Number(tsRaw);
  const timestampSec = tsRaw.length > 11 ? Math.floor(tsNum / 1000) : tsNum;
  if (!Number.isFinite(timestampSec) || timestampSec <= 0) {
    return { ok: false, code: 'STALE_TIMESTAMP' };
  }

  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const maxSkew = params.maxSkewSeconds ?? ACADEMY_WEBHOOK_MAX_SKEW_SECONDS;
  if (Math.abs(nowSec - timestampSec) > maxSkew) {
    return { ok: false, code: 'STALE_TIMESTAMP' };
  }

  const expectedHex = computeAcademyWebhookSignature(params.secret, tsRaw, params.rawBody);
  const providedBuf = Buffer.from(sigRaw.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return { ok: false, code: 'INVALID_SIGNATURE' };
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { ok: false, code: 'INVALID_SIGNATURE' };
  }

  return { ok: true, timestampSec };
}

export function validateAcademyWebhookPayload(
  raw: unknown
):
  | { ok: true; payload: AcademyUnmappedEventPayload }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'INVALID_PAYLOAD_OBJECT' };
  }
  const obj = raw as Record<string, unknown>;

  const eventId = String(obj.event_id ?? '').trim();
  const type = String(obj.type ?? '').trim();
  const occurredAt = String(obj.occurred_at ?? '').trim();
  const studentExternalId = String(obj.student_external_id ?? '').trim();
  const teacherExternalId = String(obj.teacher_external_id ?? '').trim();
  const courseExternalId = String(obj.course_external_id ?? '').trim();
  const period = String(obj.period ?? '').trim();
  const currency = String(obj.currency ?? '').trim().toUpperCase() as AcademyCurrency;
  const method = String(obj.method ?? '').trim().toLowerCase() as AcademyPaymentMethod;
  const sourceRef = String(obj.source_ref ?? '').trim();
  const amount = Number(obj.amount);

  if (
    !SAFE_ID_REGEX.test(eventId) ||
    !SAFE_ID_REGEX.test(sourceRef) ||
    !SAFE_ID_REGEX.test(studentExternalId) ||
    !SAFE_ID_REGEX.test(teacherExternalId) ||
    !SAFE_ID_REGEX.test(courseExternalId) ||
    !type ||
    type.length > 64 ||
    !occurredAt ||
    occurredAt.length > 40 ||
    Number.isNaN(Date.parse(occurredAt)) ||
    !PERIOD_REGEX.test(period) ||
    !ALLOWED_CURRENCIES.has(currency) ||
    !ALLOWED_METHODS.has(method) ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10_000_000
  ) {
    return { ok: false, error: 'INVALID_PAYLOAD_FIELDS' };
  }

  let discountAmount: number | undefined;
  if (obj.discount_amount !== undefined && obj.discount_amount !== null) {
    const parsedDisc = Number(obj.discount_amount);
    if (!Number.isFinite(parsedDisc) || parsedDisc < 0 || parsedDisc > amount) {
      return { ok: false, error: 'INVALID_DISCOUNT_AMOUNT' };
    }
    discountAmount = parsedDisc;
  }

  let overrideTeacherPercent: number | undefined;
  let overrideReason: string | undefined;
  if (obj.override_teacher_percent !== undefined && obj.override_teacher_percent !== null) {
    const parsedPct = Number(obj.override_teacher_percent);
    const reason = String(obj.override_reason ?? '').trim();
    if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100 || !reason) {
      return { ok: false, error: 'INVALID_OVERRIDE' };
    }
    overrideTeacherPercent = parsedPct;
    overrideReason = reason.slice(0, 300);
  }

  return {
    ok: true,
    payload: {
      event_id: eventId,
      type,
      occurred_at: occurredAt,
      student_external_id: studentExternalId,
      teacher_external_id: teacherExternalId,
      course_external_id: courseExternalId,
      amount,
      discount_amount: discountAmount,
      currency,
      period,
      method,
      source_ref: sourceRef,
      override_teacher_percent: overrideTeacherPercent,
      override_reason: overrideReason,
    },
  };
}

export function generateAcademyApiKey(
  scope: AcademyKeyScope,
  nowMs = Date.now()
): { record: AcademyApiKeyRecord; secretPlainOnce: string } {
  const keyId = `ak_${scope}_${crypto.randomBytes(6).toString('hex')}`;
  const secretPlainOnce = `rsd_${scope}_${crypto.randomBytes(24).toString('hex')}`;
  const record: AcademyApiKeyRecord = {
    keyId,
    scope,
    prefix: secretPlainOnce.slice(0, 14),
    secretHash: hashIntegrationSecret(secretPlainOnce),
    status: 'active',
    createdAtMs: nowMs,
  };
  return { record, secretPlainOnce };
}

export function toPublicKeyView(record: AcademyApiKeyRecord): AcademyApiKeyPublicView {
  return {
    keyId: record.keyId,
    scope: record.scope,
    prefix: record.prefix,
    status: record.status,
    createdAtMs: record.createdAtMs,
    rotatedAtMs: record.rotatedAtMs,
    revokedAtMs: record.revokedAtMs,
  };
}

/**
 * Strips any secret/signature/token fields so audit logs never persist secrets.
 */
export function sanitizeAcademyAuditMetadata(
  input: Record<string, unknown>
): Record<string, unknown> {
  const forbidden = /secret|signature|token|authorization|password|pin|hash|apikey|api_key/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (forbidden.test(k)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * Self-contained idempotency & audit helper used by server.ts and unit tests.
 */
export function createAcademyWebhookMemoryRegistry() {
  const keys = new Map<string, AcademyApiKeyRecord>();
  const processedIdempotencyKeys = new Set<string>();
  const auditLogs: AcademyWebhookAuditRecord[] = [];
  const rawSecretsForHmacOnly = new Map<string, string>();

  const recordAudit = (entry: Omit<AcademyWebhookAuditRecord, 'id'>) => {
    const rec: AcademyWebhookAuditRecord = {
      id: `wh_aud_${crypto.randomBytes(6).toString('hex')}`,
      ...entry,
    };
    auditLogs.unshift(rec);
    if (auditLogs.length > 200) auditLogs.length = 200;
    return rec;
  };

  return {
    listPublicKeys: (): AcademyApiKeyPublicView[] =>
      Array.from(keys.values()).map(toPublicKeyView),
    rotateKey: (scope: AcademyKeyScope, nowMs = Date.now()) => {
      for (const existing of keys.values()) {
        if (existing.scope === scope && existing.status === 'active') {
          existing.status = 'rotated';
          existing.rotatedAtMs = nowMs;
          rawSecretsForHmacOnly.delete(existing.keyId);
        }
      }
      const generated = generateAcademyApiKey(scope, nowMs);
      keys.set(generated.record.keyId, generated.record);
      if (scope === 'write') {
        rawSecretsForHmacOnly.set(generated.record.keyId, generated.secretPlainOnce);
      }
      return {
        key: toPublicKeyView(generated.record),
        secretPlainOnce: generated.secretPlainOnce,
      };
    },
    revokeKey: (keyId: string, nowMs = Date.now()): AcademyApiKeyPublicView | null => {
      const existing = keys.get(keyId);
      if (!existing) return null;
      existing.status = 'revoked';
      existing.revokedAtMs = nowMs;
      rawSecretsForHmacOnly.delete(keyId);
      return toPublicKeyView(existing);
    },
    getWriteKeySecretForVerification: (keyId: string): { record: AcademyApiKeyRecord; secret: string } | null => {
      const record = keys.get(keyId);
      if (!record || record.status !== 'active') return null;
      const secret = rawSecretsForHmacOnly.get(keyId);
      if (!secret) return null;
      return { record, secret };
    },
    verifyReadKey: (providedSecret: string): AcademyApiKeyPublicView | null => {
      if (!providedSecret) return null;
      for (const record of keys.values()) {
        if (record.scope === 'read' && record.status === 'active') {
          if (verifyHashedIntegrationSecret(providedSecret, record.secretHash)) {
            return toPublicKeyView(record);
          }
        }
      }
      return null;
    },
    hasProcessed: (eventId: string, sourceRef: string): boolean => {
      return processedIdempotencyKeys.has(`evt:${eventId}`) || processedIdempotencyKeys.has(`ref:${sourceRef}`);
    },
    markProcessed: (eventId: string, sourceRef: string) => {
      processedIdempotencyKeys.add(`evt:${eventId}`);
      processedIdempotencyKeys.add(`ref:${sourceRef}`);
    },
    recordAudit,
    getAuditLogs: (): AcademyWebhookAuditRecord[] => [...auditLogs],
  };
}
