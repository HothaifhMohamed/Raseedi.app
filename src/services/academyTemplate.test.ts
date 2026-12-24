import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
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
  mapAndPostUnmappedEvent,
  postAcademyPayment,
  processIncomingAcademyWebhookEvent,
  reverseAcademyPayment,
} from './academyTemplate';
import {
  ACADEMY_WEBHOOK_MAX_SKEW_SECONDS,
  computeAcademyWebhookSignature,
  createAcademyWebhookMemoryRegistry,
  generateAcademyApiKey,
  hashIntegrationSecret,
  sanitizeAcademyAuditMetadata,
  validateAcademyWebhookPayload,
  verifyAcademyWebhookHmac,
  verifyHashedIntegrationSecret,
} from './academyWebhookSecurity';

describe('Academy Template — Distribution Math', () => {
  it('uses default 70/30 split when no override or custom rule is given', () => {
    const out = computeAcademyPaymentDistribution({ grossAmount: 1000 });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.result.grossMinor, 100000);
    assert.equal(out.result.discountMinor, 0);
    assert.equal(out.result.netMinor, 100000);
    assert.equal(out.result.teacherPercent, 70);
    assert.equal(out.result.academyPercent, 30);
    assert.equal(out.result.teacherMinor, 70000);
    assert.equal(out.result.academyMinor, 30000);
    assert.equal(out.result.usedOverride, false);
    assert.equal(out.result.overrideReason, null);
  });

  it('applies discount strictly BEFORE distribution', () => {
    const out = computeAcademyPaymentDistribution({
      grossAmount: 1000,
      discountAmount: 200,
      ruleTeacherPercent: 70,
    });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.result.netMinor, 80000);
    assert.equal(out.result.teacherMinor, 56000); // 70% of 800
    assert.equal(out.result.academyMinor, 24000); // 30% of 800
    assert.equal(out.result.teacherMinor + out.result.academyMinor, out.result.netMinor);
  });

  it('supports configurable course × teacher distribution rules', () => {
    const out = computeAcademyPaymentDistribution({
      grossAmount: 1000,
      ruleTeacherPercent: 60,
    });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.result.teacherMinor, 60000);
    assert.equal(out.result.academyMinor, 40000);
    assert.equal(out.result.usedOverride, false);
  });

  it('rejects per-payment override when reason is missing or blank', () => {
    const noReason = computeAcademyPaymentDistribution({
      grossAmount: 1000,
      overrideTeacherPercent: 80,
    });
    assert.equal(noReason.ok, false);
    if (!noReason.ok) assert.equal(noReason.error, 'OVERRIDE_REASON_REQUIRED');

    const blankReason = computeAcademyPaymentDistribution({
      grossAmount: 1000,
      overrideTeacherPercent: 80,
      overrideReason: '   ',
    });
    assert.equal(blankReason.ok, false);
    if (!blankReason.ok) assert.equal(blankReason.error, 'OVERRIDE_REASON_REQUIRED');
  });

  it('accepts per-payment override with recorded reason', () => {
    const out = computeAcademyPaymentDistribution({
      grossAmount: 1000,
      overrideTeacherPercent: 80,
      overrideReason: 'منحة خاصة بموافقة الإدارة',
    });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.result.usedOverride, true);
    assert.equal(out.result.teacherMinor, 80000);
    assert.equal(out.result.academyMinor, 20000);
    assert.equal(out.result.overrideReason, 'منحة خاصة بموافقة الإدارة');
  });

  it('preserves exact minor-unit sum on rounding edge cases', () => {
    for (const amount of [100.01, 333.33, 99.99, 0.01, 149.97, 777.77]) {
      for (const pct of [70, 66.66, 33.33, 75, 10]) {
        const out = computeAcademyPaymentDistribution({
          grossAmount: amount,
          ruleTeacherPercent: pct,
        });
        assert.equal(out.ok, true);
        if (!out.ok) continue;
        assert.equal(
          out.result.teacherMinor + out.result.academyMinor,
          out.result.netMinor,
          `Sum mismatch for amount=${amount}, pct=${pct}`
        );
      }
    }
  });
});

describe('Academy Template — Immutable Reversal-Only Ledger', () => {
  it('reverses a payment by appending a negative reversal without deleting the original', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    const original = state.entries[0];
    assert.ok(original);

    const noReason = reverseAcademyPayment({
      state,
      entryId: original.id,
      reason: '  ',
      actorRole: 'manager',
      actorLabel: 'Manager',
    });
    assert.equal(noReason.ok, false);
    if (!noReason.ok) assert.equal(noReason.error, 'REVERSAL_REASON_REQUIRED');

    const rev = reverseAcademyPayment({
      state,
      entryId: original.id,
      reason: 'خطأ في مبلغ التحصيل',
      actorRole: 'accountant',
      actorLabel: 'Accountant',
      nowMs: 1766200000000,
    });
    assert.equal(rev.ok, true);
    if (!rev.ok) return;

    // Original entry still exists untouched
    const stillThere = rev.state.entries.find((e) => e.id === original.id);
    assert.deepEqual(stillThere, original);
    assert.equal(rev.state.entries.length, state.entries.length + 1);
    assert.equal(rev.reversal.kind, 'reversal');
    assert.equal(rev.reversal.reversesEntryId, original.id);
    assert.equal(rev.reversal.netMinor, -original.netMinor);
    assert.equal(rev.reversal.teacherMinor, -original.teacherMinor);
    assert.equal(rev.reversal.academyMinor, -original.academyMinor);

    // Balances net to zero
    const balances = computeAcademyWalletBalances(rev.state);
    for (const b of balances) {
      assert.equal(b.netMinor, 0);
    }

    // Audit trail recorded
    assert.equal(rev.state.auditLog[0].action, 'payment_reversed');

    // Double reversal rejected
    const secondRev = reverseAcademyPayment({
      state: rev.state,
      entryId: original.id,
      reason: 'محاولة عكس ثانية',
      actorRole: 'manager',
      actorLabel: 'Manager',
    });
    assert.equal(secondRev.ok, false);
    if (!secondRev.ok) assert.equal(secondRev.error, 'ALREADY_REVERSED');
  });
});

describe('Academy Template — Webhook Security (HMAC, Skew, Scrypt, Scopes)', () => {
  const secret = 'test_webhook_secret_only_for_unit_tests_32bytes';
  const body = JSON.stringify({
    event_id: 'evt_hmac_1',
    type: 'payment.succeeded',
    occurred_at: '2026-12-20',
    student_external_id: 'TIBA-S-302',
    teacher_external_id: 'TIBA-T-101',
    course_external_id: 'TIBA-C-201',
    amount: 1000,
    currency: 'EGP',
    period: '2026-12',
    method: 'instapay',
    source_ref: 'REF-HMAC-1',
  });
  const nowMs = 1_766_500_000_000;
  const nowSec = Math.floor(nowMs / 1000);

  it('accepts valid HMAC-SHA256 within 5-minute window', () => {
    const ts = String(nowSec);
    const sig = computeAcademyWebhookSignature(secret, ts, body);
    const res = verifyAcademyWebhookHmac({ secret, timestamp: ts, rawBody: body, signature: sig, nowMs });
    assert.equal(res.ok, true);
  });

  it('rejects missing headers, invalid signature, and tampered body', () => {
    const missing = verifyAcademyWebhookHmac({ secret, timestamp: '', rawBody: body, signature: '', nowMs });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.code, 'MISSING_HEADERS');

    const ts = String(nowSec);
    const sig = computeAcademyWebhookSignature(secret, ts, body);

    const badSig = verifyAcademyWebhookHmac({ secret, timestamp: ts, rawBody: body, signature: '0'.repeat(sig.length), nowMs });
    assert.equal(badSig.ok, false);
    if (!badSig.ok) assert.equal(badSig.code, 'INVALID_SIGNATURE');

    const tampered = verifyAcademyWebhookHmac({
      secret,
      timestamp: ts,
      rawBody: body.replace('1000', '9999'),
      signature: sig,
      nowMs,
    });
    assert.equal(tampered.ok, false);
    if (!tampered.ok) assert.equal(tampered.code, 'INVALID_SIGNATURE');
  });

  it('rejects stale or skewed timestamps older/newer than 5 minutes', () => {
    const oldTs = String(nowSec - (ACADEMY_WEBHOOK_MAX_SKEW_SECONDS + 1));
    const oldSig = computeAcademyWebhookSignature(secret, oldTs, body);
    const oldRes = verifyAcademyWebhookHmac({ secret, timestamp: oldTs, rawBody: body, signature: oldSig, nowMs });
    assert.equal(oldRes.ok, false);
    if (!oldRes.ok) assert.equal(oldRes.code, 'STALE_TIMESTAMP');

    const futureTs = String(nowSec + (ACADEMY_WEBHOOK_MAX_SKEW_SECONDS + 5));
    const futureSig = computeAcademyWebhookSignature(secret, futureTs, body);
    const futureRes = verifyAcademyWebhookHmac({ secret, timestamp: futureTs, rawBody: body, signature: futureSig, nowMs });
    assert.equal(futureRes.ok, false);
    if (!futureRes.ok) assert.equal(futureRes.code, 'STALE_TIMESTAMP');
  });

  it('validates webhook payloads and rejects bad currencies, negative amounts, and unreasoned overrides', () => {
    assert.equal(validateAcademyWebhookPayload(JSON.parse(body)).ok, true);
    assert.equal(validateAcademyWebhookPayload({ ...JSON.parse(body), currency: 'EUR' }).ok, false);
    assert.equal(validateAcademyWebhookPayload({ ...JSON.parse(body), amount: -50 }).ok, false);
    assert.equal(
      validateAcademyWebhookPayload({ ...JSON.parse(body), override_teacher_percent: 80 }).ok,
      false
    );
  });

  it('hashes secrets with scrypt, enforces read vs write scope, and supports rotate/revoke', () => {
    const hashed = hashIntegrationSecret('my_secret_value');
    assert.ok(hashed.startsWith('scrypt:'));
    assert.notEqual(hashed, 'my_secret_value');
    assert.equal(verifyHashedIntegrationSecret('my_secret_value', hashed), true);
    assert.equal(verifyHashedIntegrationSecret('wrong_value', hashed), false);

    const readKey = generateAcademyApiKey('read');
    assert.equal(readKey.record.scope, 'read');
    assert.ok(readKey.record.secretHash.startsWith('scrypt:'));

    const registry = createAcademyWebhookMemoryRegistry();
    const w1 = registry.rotateKey('write', 1000);
    const r1 = registry.rotateKey('read', 1000);
    assert.equal(registry.verifyReadKey(r1.secretPlainOnce)?.keyId, r1.key.keyId);
    assert.equal(registry.verifyReadKey(w1.secretPlainOnce), null); // write key cannot be used as read key
    assert.ok(registry.getWriteKeySecretForVerification(w1.key.keyId));

    // Rotate invalidates previous active write key
    const w2 = registry.rotateKey('write', 2000);
    assert.equal(registry.getWriteKeySecretForVerification(w1.key.keyId), null);
    assert.ok(registry.getWriteKeySecretForVerification(w2.key.keyId));
    const listAfterRotate = registry.listPublicKeys();
    assert.equal(listAfterRotate.find((k) => k.keyId === w1.key.keyId)?.status, 'rotated');

    // Revoke blocks key immediately
    registry.revokeKey(w2.key.keyId, 3000);
    assert.equal(registry.getWriteKeySecretForVerification(w2.key.keyId), null);
    assert.equal(
      registry.listPublicKeys().find((k) => k.keyId === w2.key.keyId)?.status,
      'revoked'
    );

    // Public key view never leaks secretHash
    for (const view of registry.listPublicKeys()) {
      assert.equal('secretHash' in view, false);
    }
  });

  it('strips secrets, signatures, tokens, and hashes from audit metadata', () => {
    const clean = sanitizeAcademyAuditMetadata({
      event_id: 'evt_1',
      amount: 500,
      secret: 'should-drop',
      signature: 'should-drop',
      token: 'should-drop',
      secretHash: 'should-drop',
      apiKey: 'should-drop',
    });
    assert.deepEqual(clean, { event_id: 'evt_1', amount: 500 });
  });

  it('mounts webhook route with raw body before express.json in server.ts', () => {
    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const webhookIdx = serverSource.indexOf("'/api/integrations/academy/payments'");
    const rawIdx = serverSource.indexOf('express.raw(', webhookIdx);
    const jsonIdx = serverSource.indexOf("app.use('/api', express.json");
    assert.ok(webhookIdx > -1, 'Webhook route missing in server.ts');
    assert.ok(rawIdx > webhookIdx && rawIdx < jsonIdx, 'express.raw must run before express.json');
    assert.ok(serverSource.includes('duplicate: true'), 'Duplicate webhook must return HTTP 200 duplicate:true');
  });
});

describe('Academy Template — Idempotency, Unmapped Inbox, Conflicts & Tiba', () => {
  it('ignores duplicate event_id or source_ref without double posting', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    const first = postAcademyPayment(state, {
      eventId: 'evt_dup_1',
      sourceRef: 'REF_DUP_1',
      source: 'webhook',
      occurredAt: '2026-12-10',
      period: '2026-12',
      method: 'instapay',
      currency: 'EGP',
      studentId: 's_mariam',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      grossAmount: 1000,
      actorRole: 'accountant',
      actorLabel: 'Webhook',
    });
    assert.equal(first.ok && !first.duplicate && !first.conflictFlag, true);
    if (!first.ok) return;

    const dupByEvent = postAcademyPayment(first.state, {
      eventId: 'evt_dup_1',
      sourceRef: 'REF_OTHER',
      source: 'webhook',
      occurredAt: '2026-12-10',
      period: '2026-12',
      method: 'instapay',
      currency: 'EGP',
      studentId: 's_mariam',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      grossAmount: 1000,
      actorRole: 'accountant',
      actorLabel: 'Webhook',
    });
    assert.equal(dupByEvent.ok && dupByEvent.duplicate, true);
    if (!dupByEvent.ok) return;
    assert.equal(dupByEvent.state.entries.length, first.state.entries.length);

    const dupByRef = postAcademyPayment(first.state, {
      eventId: 'evt_other',
      sourceRef: 'REF_DUP_1',
      source: 'webhook',
      occurredAt: '2026-12-10',
      period: '2026-12',
      method: 'instapay',
      currency: 'EGP',
      studentId: 's_mariam',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      grossAmount: 1000,
      actorRole: 'accountant',
      actorLabel: 'Webhook',
    });
    assert.equal(dupByRef.ok && dupByRef.duplicate, true);
    if (!dupByRef.ok) return;
    assert.equal(dupByRef.state.entries.length, first.state.entries.length);
  });

  it('queues unmapped webhook events with zero balance mutation and posts ONCE after retroactive mapping', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    const beforeCount = state.entries.length;
    const beforeBalances = computeAcademyWalletBalances(state).map((b) => b.netMinor);

    const incoming = processIncomingAcademyWebhookEvent(state, {
      event_id: 'evt_unmapped_new',
      type: 'payment.succeeded',
      occurred_at: '2026-12-18',
      student_external_id: 'TIBA-UNKNOWN-S',
      teacher_external_id: 'TIBA-T-101',
      course_external_id: 'TIBA-C-201',
      amount: 1000,
      currency: 'EGP',
      period: '2026-12',
      method: 'bank_transfer',
      source_ref: 'TIBA-REF-UNKNOWN-S',
    });
    assert.equal(incoming.status, 'unmapped');
    assert.ok(incoming.unmappedItem);
    assert.equal(incoming.state.entries.length, beforeCount);
    assert.deepEqual(
      computeAcademyWalletBalances(incoming.state).map((b) => b.netMinor),
      beforeBalances
    );

    const mapped = mapAndPostUnmappedEvent({
      state: incoming.state,
      unmappedId: incoming.unmappedItem!.id,
      studentId: 's_mariam',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      actorRole: 'manager',
      actorLabel: 'Manager',
    });
    assert.equal(mapped.ok, true);
    if (!mapped.ok) return;
    assert.equal(mapped.postedStatus, 'posted');
    assert.equal(mapped.state.entries.length, beforeCount + 1);

    // Repeating mapAndPost on same inbox item does not double post
    const again = mapAndPostUnmappedEvent({
      state: mapped.state,
      unmappedId: incoming.unmappedItem!.id,
      studentId: 's_mariam',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      actorRole: 'manager',
      actorLabel: 'Manager',
    });
    assert.equal(again.ok, true);
    if (!again.ok) return;
    assert.equal(again.postedStatus, 'duplicate');
    assert.equal(again.state.entries.length, beforeCount + 1);
  });

  it('flags cross-source suspected duplicates instead of double-counting and surfaces them in Tiba view', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    // s_youssef already has a manual payment of 1000 EGP in 2026-12
    const snapBefore = buildTibaReadOnlySnapshot(state, '2026-12');
    const youssefBefore = snapBefore.find((r) => r.studentId === 's_youssef');
    assert.equal(youssefBefore?.status, 'paid');

    const conflictAttempt = postAcademyPayment(state, {
      eventId: 'evt_tiba_dup_1',
      sourceRef: 'TIBA-DUP-1',
      source: 'webhook',
      occurredAt: '2026-12-06',
      period: '2026-12',
      method: 'instapay',
      currency: 'EGP',
      studentId: 's_youssef',
      teacherId: 't_ahmed',
      courseId: 'c_math',
      grossAmount: 1000,
      actorRole: 'accountant',
      actorLabel: 'Webhook',
    });
    assert.equal(conflictAttempt.ok, true);
    if (!conflictAttempt.ok) return;
    assert.ok(conflictAttempt.conflictFlag);
    assert.equal(conflictAttempt.entry, null);
    assert.equal(conflictAttempt.state.entries.length, state.entries.length); // NO double-count

    const snapAfter = buildTibaReadOnlySnapshot(conflictAttempt.state, '2026-12');
    const youssefAfter = snapAfter.find((r) => r.studentId === 's_youssef');
    assert.equal(youssefAfter?.status, 'conflict');
  });
});

describe('Academy Template — Roles, Arrears & Read-Only Migration Proposal', () => {
  it('enforces strict teacher-own-only isolation and fails closed without teacherId', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    const missingTeacher = filterAcademyStateForRole(state, 'teacher', '');
    assert.equal(missingTeacher.wallets.length, 0);
    assert.equal(missingTeacher.students.length, 0);
    assert.equal(missingTeacher.entries.length, 0);

    const ahmedView = filterAcademyStateForRole(state, 'teacher', 't_ahmed');
    assert.equal(ahmedView.teachers.length, 1);
    assert.equal(ahmedView.teachers[0].id, 't_ahmed');
    assert.ok(ahmedView.wallets.every((w) => w.kind === 'teacher' && w.teacherId === 't_ahmed'));
    assert.ok(ahmedView.students.every((s) => s.teacherId === 't_ahmed'));
    assert.ok(ahmedView.entries.every((e) => e.teacherId === 't_ahmed'));
    assert.equal(ahmedView.mappings.length, 0);
    assert.equal(ahmedView.unmappedInbox.length, 0);
    assert.equal(ahmedView.conflicts.length, 0);
    assert.equal(ahmedView.migrationProposal, null);

    assert.equal(canRoleAccessAcademyScreen('teacher', 'payment'), false);
    assert.equal(canRoleAccessAcademyScreen('teacher', 'integrations'), false);
    assert.equal(canRoleAccessAcademyScreen('teacher', 'wallets'), true);
    assert.equal(canRolePostPaymentsOrReversals('teacher'), false);
    assert.equal(canRolePostPaymentsOrReversals('accountant'), true);
    assert.equal(canRoleManageKeysAndRoles('accountant'), false);
    assert.equal(canRoleManageKeysAndRoles('manager'), true);
  });

  it('computes arrears and generates safe WhatsApp reminder URLs', () => {
    const state = createLocalPreviewAcademyState('2026-12');
    const arrears = computeAcademyArrears(state, '2026-12');
    assert.equal(arrears.some((r) => r.studentId === 's_youssef'), false); // paid
    const mariam = arrears.find((r) => r.studentId === 's_mariam');
    assert.ok(mariam);
    const url = buildArrearsWhatsAppUrl({
      phone: mariam!.phone,
      studentName: mariam!.studentName,
      courseName: mariam!.courseName,
      period: mariam!.period,
      remainingMinor: mariam!.remainingMinor,
      currency: mariam!.currency,
      academyName: state.academyName,
    });
    assert.ok(url?.startsWith('https://wa.me/201554443322?text='));
    assert.equal(
      buildArrearsWhatsAppUrl({
        phone: '123',
        studentName: 'Test',
        courseName: 'Math',
        period: '2026-12',
        remainingMinor: 1000,
        currency: 'EGP',
        academyName: 'أكاديمية طيبة',
      }),
      null
    );
  });

  it('inventories existing academy organizations without changing any balances', () => {
    const proposal = buildAcademyMigrationProposal({
      organizations: [
        { id: 'org_tiba', name: 'أكاديمية طيبة', currency: 'EGP' },
        { id: 'org_other', name: 'شركة أخرى للتجارة', currency: 'EGP' },
      ],
      wallets: [
        { workspaceId: 'org_tiba', balance: 15000.5 },
        { workspaceId: 'org_tiba', balance: 4999.5 },
        { workspaceId: 'org_other', balance: 99999 },
      ],
    });
    assert.equal(proposal.status, 'pending_approval');
    assert.equal(proposal.applied, false);
    assert.equal(proposal.items.length, 1);
    assert.equal(proposal.items[0].workspaceId, 'org_tiba');
    assert.equal(proposal.items[0].walletCount, 2);
    assert.equal(proposal.items[0].recordedBalanceMinor, 2000000);
    assert.equal(proposal.items[0].proposedOpeningEntryMinor, 2000000);
    assert.equal(proposal.items[0].balanceChanged, false);
  });
});
