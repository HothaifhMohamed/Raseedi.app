import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LAUNCH_OFFER_MAX_SLOTS,
  LAUNCH_OFFER_DURATION_MONTHS,
  InMemoryLaunchOfferStore,
  addCalendarMonthsUtc,
  createAdminLaunchOfferGetHandler,
  createAdminLaunchOfferPostHandler,
  evaluateAndGrantLaunchOffer,
  evaluateLaunchOfferInRegistrationOrder,
  resolveAuthoritativeRegisteredAtMs,
  resolveFirebaseAuthCreatedAtMs,
  resolveLaunchOfferGate,
  toNeutralEntitlementEvaluationResponse,
} from './launchOffer';
import { resolveUserEntitlement } from './serverSecurity';
import { computeUserSubscriptionSummary } from './subscriptionHelpers';
import { PRIVILEGED_PROFILE_FIELDS } from './userProfileSync';

const ANNOUNCEMENT_MS = Date.UTC(2026, 11, 20, 10, 0, 0); // 2026-12-20T10:00:00Z

describe('Launch Offer — Announcement Gate & Pre-Announcement Exclusion', () => {
  test('gate is strictly DISABLED by default when config and env are unset (grants nobody)', async () => {
    const store = new InMemoryLaunchOfferStore();
    const res = await evaluateAndGrantLaunchOffer(store, {
      uid: 'user-unset-1',
      email: 'user1@example.com',
      authCreatedAtMs: Date.UTC(2026, 11, 25, 12, 0, 0),
      nowMs: Date.UTC(2026, 11, 25, 12, 0, 5),
      env: {},
    });

    assert.equal(res.status, 'gate_disabled');
    assert.equal(res.grantedNow, false);
    assert.equal(res.hasLaunchOffer, false);
    assert.equal(res.isPro, false);
    assert.equal(res.planTier, 'free');
    assert.equal(res.claimedCount, 0);
    assert.equal(store.grants.size, 0);
    assert.equal(store.slots.size, 0);
  });

  test('gate remains disabled when enabled=true lacks announcementStartMs or config.enabled=false overrides env', () => {
    const missingDate = resolveLaunchOfferGate({ enabled: true, announcementStartMs: null });
    assert.equal(missingDate.enabled, false);
    assert.equal(missingDate.announcementStartMs, null);

    const disabledDocOverridesEnv = resolveLaunchOfferGate(
      { enabled: false, announcementStartMs: ANNOUNCEMENT_MS },
      {
        LAUNCH_OFFER_ENABLED: 'true',
        LAUNCH_OFFER_ANNOUNCEMENT_START: new Date(ANNOUNCEMENT_MS).toISOString(),
      }
    );
    assert.equal(disabledDocOverridesEnv.enabled, false);

    const envActivatedWhenNoConfig = resolveLaunchOfferGate(null, {
      LAUNCH_OFFER_ENABLED: 'true',
      LAUNCH_OFFER_ANNOUNCEMENT_START: new Date(ANNOUNCEMENT_MS).toISOString(),
    });
    assert.equal(envActivatedWhenNoConfig.enabled, true);
    assert.equal(envActivatedWhenNoConfig.announcementStartMs, ANNOUNCEMENT_MS);
  });

  test('pre-announcement accounts and unavailable registration timestamps are excluded without consuming slots', async () => {
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: 100,
        claimedCount: 0,
      },
      users: {
        'user-older-doc': {
          uid: 'user-older-doc',
          email: 'olderdoc@example.com',
          createdAt: ANNOUNCEMENT_MS - 3600_000, // Firestore doc created before announcement
        },
      },
    });

    const preAuthRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'user-pre-auth',
      email: 'pre@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS - 1,
      nowMs: ANNOUNCEMENT_MS + 5000,
    });
    assert.equal(preAuthRes.status, 'pre_announcement');
    assert.equal(preAuthRes.grantedNow, false);
    assert.equal(preAuthRes.isPro, false);
    assert.equal(store.slots.size, 0);

    // Even if authCreatedAtMs looks newer, earlier userDoc.createdAt excludes pre-announcement user
    const olderDocRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'user-older-doc',
      email: 'olderdoc@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
      nowMs: ANNOUNCEMENT_MS + 5000,
    });
    assert.equal(olderDocRes.status, 'pre_announcement');
    assert.equal(olderDocRes.isPro, false);
    assert.equal(store.slots.size, 0);

    // Unavailable auth creation time fails closed
    const missingAuthTimeRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'user-no-time',
      email: 'notime@example.com',
      authCreatedAtMs: null,
      nowMs: ANNOUNCEMENT_MS + 5000,
    });
    assert.equal(missingAuthTimeRes.status, 'registration_time_unavailable');
    assert.equal(missingAuthTimeRes.isPro, false);
    assert.equal(store.slots.size, 0);

    // First post-announcement user still receives Slot #1
    const firstValidRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'user-valid-1',
      email: 'valid1@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS,
      nowMs: ANNOUNCEMENT_MS + 5000,
    });
    assert.equal(firstValidRes.status, 'granted');
    assert.equal(firstValidRes.grantedNow, true);
    assert.equal(firstValidRes.slotNumber, 1);
    assert.equal(firstValidRes.claimedCount, 1);
  });

  test('resolveAuthoritativeRegisteredAtMs uses earlier of auth creation time and Firestore user createdAt', () => {
    assert.equal(
      resolveAuthoritativeRegisteredAtMs({
        authCreatedAtMs: ANNOUNCEMENT_MS + 5000,
        userDocCreatedAt: ANNOUNCEMENT_MS - 5000,
      }),
      ANNOUNCEMENT_MS - 5000
    );
    assert.equal(
      resolveAuthoritativeRegisteredAtMs({
        authCreatedAtMs: null,
        userDocCreatedAt: ANNOUNCEMENT_MS + 5000,
      }),
      null
    );
  });
});

describe('Launch Offer — Cap (100), Registration Order, Idempotency & Audit', () => {
  test('atomic cap strictly enforces 100 slots under 120 concurrent registrations', async () => {
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: LAUNCH_OFFER_MAX_SLOTS,
        claimedCount: 0,
      },
    });

    const candidates = Array.from({ length: 120 }, (_, i) => ({
      uid: `uid_${String(i + 1).padStart(3, '0')}`,
      email: `user${i + 1}@example.com`,
      authCreatedAtMs: ANNOUNCEMENT_MS + (i + 1) * 1000,
      nowMs: ANNOUNCEMENT_MS + (i + 1) * 1000 + 500,
    }));

    const results = await Promise.all(
      candidates.map((c) => evaluateAndGrantLaunchOffer(store, c))
    );

    const granted = results.filter((r) => r.status === 'granted');
    const capped = results.filter((r) => r.status === 'cap_reached');

    assert.equal(granted.length, 100);
    assert.equal(capped.length, 20);
    assert.equal(store.config?.claimedCount, 100);
    assert.equal(store.grants.size, 100);
    assert.equal(store.slots.size, 100);

    const slotNumbers = new Set(granted.map((r) => r.slotNumber));
    assert.equal(slotNumbers.size, 100);
    assert.ok(slotNumbers.has(1));
    assert.ok(slotNumbers.has(100));

    // Additional sequential registration after cap cannot obtain a slot
    const extraRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'uid_121',
      email: 'user121@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 999_000,
      nowMs: ANNOUNCEMENT_MS + 999_500,
    });
    assert.equal(extraRes.status, 'cap_reached');
    assert.equal(extraRes.grantedNow, false);
    assert.equal(extraRes.isPro, false);
    assert.equal(store.config?.claimedCount, 100);
  });

  test('evaluateLaunchOfferInRegistrationOrder assigns slots strictly by registration timestamp ascending', async () => {
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: 100,
        claimedCount: 0,
      },
    });

    const batch = await evaluateLaunchOfferInRegistrationOrder(
      store,
      [
        { uid: 'uid-third', email: 'third@example.com', authCreatedAtMs: ANNOUNCEMENT_MS + 3000 },
        { uid: 'uid-pre', email: 'pre@example.com', authCreatedAtMs: ANNOUNCEMENT_MS - 1000 },
        { uid: 'uid-first', email: 'first@example.com', authCreatedAtMs: ANNOUNCEMENT_MS + 1000 },
        { uid: 'uid-second', email: 'second@example.com', authCreatedAtMs: ANNOUNCEMENT_MS + 2000 },
      ],
      { nowMs: ANNOUNCEMENT_MS + 10_000 }
    );

    const byUid = new Map(batch.map((b) => [b.uid, b.result]));
    assert.equal(byUid.get('uid-pre')?.status, 'pre_announcement');
    assert.equal(byUid.get('uid-pre')?.slotNumber, null);
    assert.equal(byUid.get('uid-first')?.slotNumber, 1);
    assert.equal(byUid.get('uid-second')?.slotNumber, 2);
    assert.equal(byUid.get('uid-third')?.slotNumber, 3);
    assert.equal(store.config?.claimedCount, 3);
  });

  test('idempotent across retries, concurrent calls for same UID, and recreated account with same email', async () => {
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: 100,
        claimedCount: 0,
      },
    });

    const firstGrantAt = ANNOUNCEMENT_MS + 2000;
    const expectedExpiry = addCalendarMonthsUtc(firstGrantAt, LAUNCH_OFFER_DURATION_MONTHS);

    const [r1, r2, r3] = await Promise.all([
      evaluateAndGrantLaunchOffer(store, {
        uid: 'uid-dup',
        email: 'SameUser@Example.COM ',
        authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
        nowMs: firstGrantAt,
      }),
      evaluateAndGrantLaunchOffer(store, {
        uid: 'uid-dup',
        email: 'SameUser@Example.COM',
        authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
        nowMs: firstGrantAt + 5000,
      }),
      evaluateAndGrantLaunchOffer(store, {
        uid: 'uid-dup',
        email: 'sameuser@example.com',
        authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
        nowMs: firstGrantAt + 9000,
      }),
    ]);

    assert.equal(r1.status, 'granted');
    assert.equal(r1.grantedNow, true);
    assert.equal(r1.slotNumber, 1);
    assert.equal(r1.expiresAtMs, expectedExpiry);

    assert.equal(r2.status, 'already_granted');
    assert.equal(r2.grantedNow, false);
    assert.equal(r2.slotNumber, 1);
    assert.equal(r2.expiresAtMs, expectedExpiry);

    assert.equal(r3.status, 'already_granted');
    assert.equal(r3.grantedNow, false);
    assert.equal(r3.slotNumber, 1);
    assert.equal(store.config?.claimedCount, 1);

    // Different UID re-registering with the exact same normalized email cannot claim a 2nd slot
    const recreateAbuseRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'uid-recreated-new',
      email: 'sameuser@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 20_000,
      nowMs: ANNOUNCEMENT_MS + 25_000,
    });
    assert.equal(recreateAbuseRes.status, 'already_granted');
    assert.equal(recreateAbuseRes.grantedNow, false);
    assert.equal(store.config?.claimedCount, 1);
    assert.equal(store.grants.size, 1);
    assert.equal(store.slots.size, 1);
    assert.equal(store.users.get('uid-recreated-new'), undefined);
  });

  test('writes full server-side audit record and preserves existing superior plans without downgrade', async () => {
    const existingBusinessExpiry = Date.UTC(2027, 11, 1, 0, 0, 0);
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: 100,
        claimedCount: 0,
      },
      users: {
        'uid-business': {
          uid: 'uid-business',
          email: 'biz@example.com',
          isPro: true,
          proActive: true,
          planTier: 'business_pro',
          proPlan: 'business_yearly',
          billingCycle: 'yearly',
          expiresAt: existingBusinessExpiry,
          proExpiresAt: existingBusinessExpiry,
          createdAt: ANNOUNCEMENT_MS + 1000,
        },
      },
    });

    const bizRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'uid-business',
      email: 'biz@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
      nowMs: ANNOUNCEMENT_MS + 5000,
    });
    assert.equal(bizRes.status, 'already_subscribed');
    assert.equal(bizRes.planTier, 'business_pro');
    assert.equal(bizRes.expiresAtMs, existingBusinessExpiry);
    assert.equal(store.config?.claimedCount, 0);

    const grantAt = Date.UTC(2026, 11, 21, 14, 30, 0);
    const regAt = Date.UTC(2026, 11, 21, 14, 29, 0);
    const normalRes = await evaluateAndGrantLaunchOffer(store, {
      uid: 'uid-audit-1',
      email: '  AuditUser@Example.com ',
      authCreatedAtMs: regAt,
      nowMs: grantAt,
    });
    assert.equal(normalRes.status, 'granted');
    assert.equal(normalRes.slotNumber, 1);

    const auditRecord = store.grants.get('uid-audit-1');
    assert.ok(auditRecord);
    assert.equal(auditRecord.uid, 'uid-audit-1');
    assert.equal(auditRecord.email, 'audituser@example.com');
    assert.equal(auditRecord.slotNumber, 1);
    assert.equal(auditRecord.registeredAtMs, regAt);
    assert.equal(auditRecord.announcementStartMs, ANNOUNCEMENT_MS);
    assert.equal(auditRecord.grantedAtMs, grantAt);
    assert.equal(auditRecord.expiresAtMs, addCalendarMonthsUtc(grantAt, 2));
    assert.equal(auditRecord.planTier, 'personal_pro');
    assert.equal(auditRecord.billingCycle, 'code');
    assert.equal(auditRecord.durationMonths, 2);
  });
});

describe('Launch Offer — Expiry (+2 Months) Enforcement Across App, Server & Rules', () => {
  test('addCalendarMonthsUtc adds +2 calendar months and clamps month-end dates safely', () => {
    const dec15 = Date.UTC(2026, 11, 15, 12, 0, 0);
    assert.equal(addCalendarMonthsUtc(dec15, 2), Date.UTC(2027, 1, 15, 12, 0, 0));

    // Dec 31 -> Feb 28 (non-leap year 2027)
    const dec31 = Date.UTC(2026, 11, 31, 23, 59, 59);
    assert.equal(addCalendarMonthsUtc(dec31, 2), Date.UTC(2027, 1, 28, 23, 59, 59));

    // Dec 31, 2023 -> Feb 29, 2024 (leap year)
    const dec31Leap = Date.UTC(2023, 11, 31, 8, 0, 0);
    assert.equal(addCalendarMonthsUtc(dec31Leap, 2), Date.UTC(2024, 1, 29, 8, 0, 0));
  });

  test('server resolveUserEntitlement and app computeUserSubscriptionSummary enforce +2 month expiry strictly', async () => {
    const store = new InMemoryLaunchOfferStore({
      config: {
        enabled: true,
        announcementStartMs: ANNOUNCEMENT_MS,
        maxSlots: 100,
        claimedCount: 0,
      },
    });

    const grantAt = Date.UTC(2026, 11, 20, 12, 0, 0);
    await evaluateAndGrantLaunchOffer(store, {
      uid: 'uid-expiry-check',
      email: 'expiry@example.com',
      authCreatedAtMs: grantAt - 1000,
      nowMs: grantAt,
    });

    const userDoc = store.users.get('uid-expiry-check');
    assert.ok(userDoc);
    const expectedExpiry = Date.UTC(2027, 1, 20, 12, 0, 0);
    assert.equal(userDoc.expiresAt, expectedExpiry);
    assert.equal(userDoc.proExpiresAt, expectedExpiry);

    // 1 ms before expiry -> active Personal PRO
    const serverBefore = resolveUserEntitlement(userDoc, expectedExpiry - 1);
    assert.equal(serverBefore.isPro, true);
    assert.equal(serverBefore.planTier, 'personal_pro');
    assert.equal(serverBefore.billingCycle, 'code');
    assert.equal(serverBefore.expiresAt, expectedExpiry);

    const appBefore = computeUserSubscriptionSummary({
      verifiedPro: {
        uid: 'uid-expiry-check',
        isPro: true,
        proActive: true,
        proPlan: 'code',
        planTier: 'personal_pro',
        billingCycle: 'code',
        startedAt: grantAt,
        expiresAt: expectedExpiry,
        proExpiresAt: expectedExpiry,
        verifiedAt: grantAt,
      },
      nowMs: expectedExpiry - 1,
    });
    assert.equal(appBefore.isPro, true);
    assert.equal(appBefore.isLifetime, false);
    assert.equal(appBefore.isExpired, false);
    assert.equal(appBefore.planTier, 'personal_pro');

    // At expiry -> revoked back to Free on both Server and App
    const serverAtExpiry = resolveUserEntitlement(userDoc, expectedExpiry);
    assert.equal(serverAtExpiry.isPro, false);
    assert.equal(serverAtExpiry.planTier, 'free');
    assert.equal(serverAtExpiry.billingCycle, 'free');

    const appAtExpiry = computeUserSubscriptionSummary({
      verifiedPro: {
        uid: 'uid-expiry-check',
        isPro: true,
        proActive: true,
        proPlan: 'code',
        planTier: 'personal_pro',
        billingCycle: 'code',
        startedAt: grantAt,
        expiresAt: expectedExpiry,
        proExpiresAt: expectedExpiry,
        verifiedAt: grantAt,
      },
      nowMs: expectedExpiry,
    });
    assert.equal(appAtExpiry.isPro, false);
    assert.equal(appAtExpiry.planTier, 'free');
    assert.equal(appAtExpiry.billingCycle, 'free');
    assert.equal(appAtExpiry.isExpired, true);
  });

  test('server auth timestamp resolver falls back to Identity Toolkit lookup and fails closed without credentials', async () => {
    const resolvedFromAdmin = await resolveFirebaseAuthCreatedAtMs({
      uid: 'u1',
      getUserRecord: async () => ({
        metadata: { creationTime: '2026-12-20T12:00:00.000Z' },
      }),
    });
    assert.equal(resolvedFromAdmin, Date.UTC(2026, 11, 20, 12, 0, 0));

    const resolvedFromRest = await resolveFirebaseAuthCreatedAtMs({
      uid: 'u2',
      idToken: 'tok-123',
      firebaseApiKey: 'key-123',
      getUserRecord: async () => {
        throw new Error('auth admin unavailable');
      },
      fetchImpl: (async () =>
        ({
          ok: true,
          json: async () => ({
            users: [{ localId: 'u2', createdAt: String(Date.UTC(2026, 11, 21, 9, 0, 0)) }],
          }),
        }) as unknown as Response),
    });
    assert.equal(resolvedFromRest, Date.UTC(2026, 11, 21, 9, 0, 0));

    const failClosed = await resolveFirebaseAuthCreatedAtMs({
      uid: 'u3',
      getUserRecord: async () => {
        throw new Error('fail');
      },
    });
    assert.equal(failClosed, null);
  });
});

describe('Launch Offer — Server-Only Security, Admin Gate & Neutral Entitlement Endpoint', () => {
  function createMockRes() {
    let statusCode = 200;
    let body: unknown = undefined;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        body = payload;
        return res;
      },
      getStatus: () => statusCode,
      getBody: () => body,
    };
    return res;
  }

  test('server endpoints fail closed and client profile sync treats launchOffer fields as privileged', () => {
    for (const field of ['launchOfferSlot', 'launchOfferGrantedAt', 'launchOfferExpiresAt']) {
      assert.ok(PRIVILEGED_PROFILE_FIELDS.has(field), `${field} must be in PRIVILEGED_PROFILE_FIELDS`);
    }

    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.ok(
      /app\.post\(\s*'\/api\/entitlements\/evaluate'\s*,\s*entitlementEvalLimiter\s*,\s*requireFirebaseAuth/.test(
        serverSource
      )
    );
    assert.equal(serverSource.includes('/api/launch-offer/evaluate'), false);
    assert.ok(serverSource.includes('toNeutralEntitlementEvaluationResponse(result)'));
    assert.ok(
      /app\.get\(\s*'\/api\/admin\/launch-offer'\s*,\s*redeemIpLimiter\s*,\s*requireFirebaseAuth/.test(
        serverSource
      )
    );
    assert.ok(
      /app\.post\(\s*'\/api\/admin\/launch-offer'\s*,\s*redeemIpLimiter\s*,\s*requireFirebaseAuth/.test(
        serverSource
      )
    );
    assert.ok(serverSource.includes('createAdminLaunchOfferGetHandler'));
    assert.ok(serverSource.includes('createAdminLaunchOfferPostHandler'));
    assert.ok(serverSource.includes('isAdminRequestUser'));
    assert.ok(serverSource.includes('verifyServerAdminSession'));
    assert.ok(/respondCloudAdminUnavailable\(res\)|CLOUD_ADMIN_UNAVAILABLE/.test(serverSource));
    assert.ok(serverSource.includes('adminDb.runTransaction'));

    const firebaseClientSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/firebase.ts'),
      'utf8'
    );
    assert.equal(firebaseClientSource.includes('/api/launch-offer/evaluate'), false);
    assert.ok(firebaseClientSource.includes("fetch('/api/entitlements/evaluate'"));
    const helperStart = firebaseClientSource.indexOf('export interface EntitlementEvaluationResult');
    const helperEnd = firebaseClientSource.indexOf('let cachedCloudAdminReady');
    assert.ok(helperStart >= 0 && helperEnd > helperStart);
    const helperBlock = firebaseClientSource.slice(helperStart, helperEnd);
    assert.equal(/launch|offer|campaign/i.test(helperBlock), false);

    const appContextSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
      'utf8'
    );
    assert.equal(appContextSource.includes('/api/launch-offer/evaluate'), false);
    assert.equal(appContextSource.includes('evaluateLaunchOfferForCurrentUser'), false);
    assert.ok(appContextSource.includes('evaluateEntitlementsForCurrentUser'));

    // Launch offer gate stays disabled by default with no active date hardcoded anywhere in source
    const launchOfferSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/launchOffer.ts'),
      'utf8'
    );
    assert.ok(
      launchOfferSource.includes('return { enabled: false, announcementStartMs: null, maxSlots, claimedCount };')
    );
  });

  test('GET and POST /api/admin/launch-offer enforce 401 unauth, 403 non-admin, 403 missing session without leaking or mutating', async () => {
    let fetchCalls = 0;
    let updateCalls = 0;
    let storedConfig: { enabled: boolean; announcementStartMs: number | null; claimedCount: number } = {
      enabled: false,
      announcementStartMs: null,
      claimedCount: 3,
    };

    const getHandler = createAdminLaunchOfferGetHandler({
      isAdminUser: (u) => u.uid === 'admin-uid',
      verifyAdminSession: async (req, uid) =>
        uid === 'admin-uid' && req.headers?.['x-admin-session'] === 'valid-session',
      isAdminDbReady: () => true,
      onUnavailable: (res) => res.status(503).json({ error: 'UNAVAILABLE' }),
      fetchState: async () => {
        fetchCalls += 1;
        return {
          configData: {
            enabled: storedConfig.enabled,
            announcementStartMs: storedConfig.announcementStartMs,
            maxSlots: LAUNCH_OFFER_MAX_SLOTS,
            claimedCount: storedConfig.claimedCount,
          },
          grants: [{ uid: 'u1', slotNumber: 1 }],
        };
      },
      getEnv: () => ({}),
    });

    const postHandler = createAdminLaunchOfferPostHandler({
      isAdminUser: (u) => u.uid === 'admin-uid',
      verifyAdminSession: async (req, uid) =>
        uid === 'admin-uid' && req.headers?.['x-admin-session'] === 'valid-session',
      isAdminDbReady: () => true,
      onUnavailable: (res) => res.status(503).json({ error: 'UNAVAILABLE' }),
      updateConfig: async ({ enabled, announcementStartMs }) => {
        updateCalls += 1;
        storedConfig = { ...storedConfig, enabled, announcementStartMs };
      },
      now: () => ANNOUNCEMENT_MS,
    });

    // 1. Unauthenticated => 401, no read/write
    const getUnauth = createMockRes();
    await getHandler({}, getUnauth);
    assert.equal(getUnauth.getStatus(), 401);
    assert.deepEqual(Object.keys(getUnauth.getBody() as Record<string, unknown>).sort(), ['error', 'message']);

    const postUnauth = createMockRes();
    await postHandler({ body: { enabled: true, announcementStartMs: ANNOUNCEMENT_MS } }, postUnauth);
    assert.equal(postUnauth.getStatus(), 401);

    // 2. Authenticated non-admin => 403 FORBIDDEN, no config leaked, no read/write
    const getNonAdmin = createMockRes();
    await getHandler(
      { authUser: { uid: 'regular-uid' }, headers: { 'x-admin-session': 'valid-session' } },
      getNonAdmin
    );
    assert.equal(getNonAdmin.getStatus(), 403);
    assert.equal((getNonAdmin.getBody() as { error: string }).error, 'FORBIDDEN');
    assert.equal('enabled' in (getNonAdmin.getBody() as Record<string, unknown>), false);
    assert.equal('grants' in (getNonAdmin.getBody() as Record<string, unknown>), false);

    const postNonAdmin = createMockRes();
    await postHandler(
      {
        authUser: { uid: 'regular-uid' },
        headers: { 'x-admin-session': 'valid-session' },
        body: { enabled: true, announcementStartMs: ANNOUNCEMENT_MS },
      },
      postNonAdmin
    );
    assert.equal(postNonAdmin.getStatus(), 403);
    assert.equal((postNonAdmin.getBody() as { error: string }).error, 'FORBIDDEN');

    // 3. Authenticated admin WITHOUT valid X-Admin-Session => 403 ADMIN_SESSION_REQUIRED, no leak, no mutation
    const getAdminNoSession = createMockRes();
    await getHandler({ authUser: { uid: 'admin-uid' }, headers: {} }, getAdminNoSession);
    assert.equal(getAdminNoSession.getStatus(), 403);
    assert.equal((getAdminNoSession.getBody() as { error: string }).error, 'ADMIN_SESSION_REQUIRED');
    assert.equal('claimedCount' in (getAdminNoSession.getBody() as Record<string, unknown>), false);

    const postAdminBadSession = createMockRes();
    await postHandler(
      {
        authUser: { uid: 'admin-uid' },
        headers: { 'x-admin-session': 'wrong-token' },
        body: { enabled: true, announcementStartMs: ANNOUNCEMENT_MS },
      },
      postAdminBadSession
    );
    assert.equal(postAdminBadSession.getStatus(), 403);
    assert.equal((postAdminBadSession.getBody() as { error: string }).error, 'ADMIN_SESSION_REQUIRED');

    assert.equal(fetchCalls, 0);
    assert.equal(updateCalls, 0);
    assert.equal(storedConfig.enabled, false);

    // 4. Authenticated admin WITH valid session => 200 GET & POST succeed
    const getAdminOk = createMockRes();
    await getHandler(
      { authUser: { uid: 'admin-uid' }, headers: { 'x-admin-session': 'valid-session' } },
      getAdminOk
    );
    assert.equal(getAdminOk.getStatus(), 200);
    assert.equal((getAdminOk.getBody() as { ok: boolean }).ok, true);
    assert.equal((getAdminOk.getBody() as { maxSlots: number }).maxSlots, LAUNCH_OFFER_MAX_SLOTS);
    assert.equal(fetchCalls, 1);

    const postAdminOk = createMockRes();
    await postHandler(
      {
        authUser: { uid: 'admin-uid' },
        headers: { 'x-admin-session': 'valid-session' },
        body: { enabled: true, announcementStartMs: ANNOUNCEMENT_MS },
      },
      postAdminOk
    );
    assert.equal(postAdminOk.getStatus(), 200);
    assert.equal((postAdminOk.getBody() as { enabled: boolean }).enabled, true);
    assert.equal(updateCalls, 1);
    assert.equal(storedConfig.enabled, true);
  });

  test('neutral entitlement response leaks zero offer terms when OFF and preserves active grant behavior when ON', async () => {
    // OFF case
    const offStore = new InMemoryLaunchOfferStore();
    const offInternal = await evaluateAndGrantLaunchOffer(offStore, {
      uid: 'u-off',
      email: 'off@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
      nowMs: ANNOUNCEMENT_MS + 2000,
      env: {},
    });
    const offNeutral = toNeutralEntitlementEvaluationResponse(offInternal);
    assert.deepEqual(offNeutral, { ok: true, active: false, updated: false });
    assert.equal(
      /launch|offer|campaign|slot|maxSlots|claimedCount|status|planTier|billingCycle|startedAtMs|expiresAtMs/i.test(
        JSON.stringify(offNeutral)
      ),
      false
    );

    // ON case: pre-announcement user (ineligible) also returns strictly neutral inactive payload
    const onStore = new InMemoryLaunchOfferStore({
      config: { enabled: true, announcementStartMs: ANNOUNCEMENT_MS },
    });
    const preInternal = await evaluateAndGrantLaunchOffer(onStore, {
      uid: 'u-pre',
      email: 'pre@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS - 1000,
      nowMs: ANNOUNCEMENT_MS + 5000,
      env: {},
    });
    assert.equal(preInternal.status, 'pre_announcement');
    assert.deepEqual(toNeutralEntitlementEvaluationResponse(preInternal), {
      ok: true,
      active: false,
      updated: false,
    });

    // ON case: eligible new user receives neutral active payload with zero slot/count/offer fields
    const grantedInternal = await evaluateAndGrantLaunchOffer(onStore, {
      uid: 'u-new',
      email: 'new@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
      nowMs: ANNOUNCEMENT_MS + 5000,
      env: {},
    });
    assert.equal(grantedInternal.status, 'granted');
    const grantedNeutral = toNeutralEntitlementEvaluationResponse(grantedInternal);
    assert.deepEqual(grantedNeutral, {
      ok: true,
      active: true,
      updated: true,
      planTier: 'personal_pro',
      billingCycle: 'code',
      startedAtMs: grantedInternal.startedAtMs,
      expiresAtMs: grantedInternal.expiresAtMs,
    });
    assert.equal(/launch|offer|campaign|slot|claimedCount|maxSlots|status/i.test(JSON.stringify(grantedNeutral)), false);

    // Re-evaluating the same user stays idempotent with updated=false
    const repeatInternal = await evaluateAndGrantLaunchOffer(onStore, {
      uid: 'u-new',
      email: 'new@example.com',
      authCreatedAtMs: ANNOUNCEMENT_MS + 1000,
      nowMs: ANNOUNCEMENT_MS + 9000,
      env: {},
    });
    assert.equal(repeatInternal.status, 'already_granted');
    const repeatNeutral = toNeutralEntitlementEvaluationResponse(repeatInternal);
    assert.equal(repeatNeutral.ok, true);
    assert.equal(repeatNeutral.active, true);
    assert.equal(repeatNeutral.updated, false);
    assert.equal(repeatNeutral.expiresAtMs, grantedInternal.expiresAtMs);
  });

  test('no launch offer announcement banner or promotional UI copy exists in components', () => {
    const componentsDir = path.resolve(process.cwd(), 'src/components');
    const files = fs.readdirSync(componentsDir).filter((f) => /\.(tsx|ts)$/.test(f));
    for (const file of files) {
      const content = fs.readFileSync(path.join(componentsDir, file), 'utf8');
      assert.equal(
        /launchOffer|first 100|أول 100|شهرين مجاناً|2 months free/i.test(content),
        false,
        `Unexpected launch offer announcement copy/token in ${file}`
      );
    }
  });
});
