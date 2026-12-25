import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_BAN_REASON_MAX_LENGTH,
  ADMIN_LAST_LOGIN_THROTTLE_MS,
  ADMIN_SEARCH_MAX_LENGTH,
  ADMIN_USERS_MAX_SCAN,
  buildAdminAuditEntry,
  buildErrorLogEntry,
  buildPseudonymousActorTag,
  buildSafeUserSummary,
  computeAccountAgeDays,
  computeActiveUserCounts,
  DAY_MS,
  DEFAULT_FEATURE_FLAGS,
  diffFeatureFlags,
  filterSortPaginateAdminUsers,
  formatLastLogin,
  formatSignupDate,
  normalizeFeatureFlags,
  normalizeTimestampMs,
  resolveSignupTimestampMs,
  sanitizeAdminSearchQuery,
  sanitizeErrorCode,
  sanitizeErrorMessage,
  sanitizeErrorRoute,
  shouldUpdateLastLogin,
  validateBanAction,
  type AdminUserLike,
} from './adminGaps';

const FIXED_NOW = Date.UTC(2026, 11, 24, 12, 0, 0); // 2026-12-24T12:00:00Z

describe('Admin Gaps 1: Signup day & account age', () => {
  it('normalizes numbers (ms/seconds), Date, ISO strings, and Firestore Timestamps without fabricating dates', () => {
    assert.equal(normalizeTimestampMs(null), null);
    assert.equal(normalizeTimestampMs(undefined), null);
    assert.equal(normalizeTimestampMs(''), null);
    assert.equal(normalizeTimestampMs(0), null);
    assert.equal(normalizeTimestampMs(-100), null);
    assert.equal(normalizeTimestampMs('not-a-date'), null);

    assert.equal(normalizeTimestampMs(FIXED_NOW), FIXED_NOW);
    assert.equal(normalizeTimestampMs(Math.floor(FIXED_NOW / 1000)), Math.floor(FIXED_NOW / 1000) * 1000);
    assert.equal(normalizeTimestampMs(new Date(FIXED_NOW)), FIXED_NOW);
    assert.equal(normalizeTimestampMs(new Date(FIXED_NOW).toISOString()), FIXED_NOW);
    assert.equal(normalizeTimestampMs({ seconds: Math.floor(FIXED_NOW / 1000), nanoseconds: 0 }), Math.floor(FIXED_NOW / 1000) * 1000);
    assert.equal(normalizeTimestampMs({ _seconds: Math.floor(FIXED_NOW / 1000), _nanoseconds: 500_000_000 }), Math.floor(FIXED_NOW / 1000) * 1000 + 500);
    assert.equal(normalizeTimestampMs({ toMillis: () => FIXED_NOW }), FIXED_NOW);
  });

  it('prefers registeredAt over createdAt and returns — for unknown signup dates', () => {
    assert.equal(resolveSignupTimestampMs({ registeredAt: FIXED_NOW - 10 * DAY_MS, createdAt: FIXED_NOW - 20 * DAY_MS }), FIXED_NOW - 10 * DAY_MS);
    assert.equal(resolveSignupTimestampMs({ createdAt: FIXED_NOW - 20 * DAY_MS }), FIXED_NOW - 20 * DAY_MS);
    assert.equal(resolveSignupTimestampMs({}), null);
    assert.equal(formatSignupDate(null, 'ar'), '—');
    assert.equal(formatSignupDate(undefined, 'en'), '—');
    assert.equal(computeAccountAgeDays(null, FIXED_NOW), null);
    assert.equal(computeAccountAgeDays(FIXED_NOW - 5 * DAY_MS, FIXED_NOW), 5);
    assert.equal(computeAccountAgeDays(FIXED_NOW + DAY_MS, FIXED_NOW), 0);
  });
});

describe('Admin Gaps 2: Bounded pagination, search, sort, and filtering', () => {
  const sampleUsers: AdminUserLike[] = [
    {
      uid: 'u1',
      email: 'alice@example.com',
      displayName: 'Alice Smith',
      isPro: true,
      planTier: 'personal_pro',
      createdAt: FIXED_NOW - 2 * DAY_MS,
      lastLoginAt: FIXED_NOW - 1 * DAY_MS,
    },
    {
      uid: 'u2',
      email: 'bob@example.com',
      displayName: 'Bob Jones',
      isPro: false,
      planTier: 'free',
      createdAt: FIXED_NOW - 40 * DAY_MS,
      lastLoginAt: FIXED_NOW - 10 * DAY_MS,
      disabled: true,
    },
    {
      uid: 'u3',
      email: 'carol@example.com',
      displayName: 'Carol Lee',
      isPro: true,
      planTier: 'business_pro',
      createdAt: FIXED_NOW - 15 * DAY_MS,
      lastLoginAt: FIXED_NOW - 45 * DAY_MS,
    },
    {
      uid: 'u4',
      email: 'dave+test@example.com',
      displayName: 'Dave (.*)',
      isPro: false,
      planTier: 'free',
      createdAt: null,
      lastLoginAt: null,
    },
  ];

  it('caps and sanitizes search queries without regex interpretation', () => {
    const tooLong = 'a'.repeat(ADMIN_SEARCH_MAX_LENGTH + 40);
    assert.equal(sanitizeAdminSearchQuery(tooLong).length, ADMIN_SEARCH_MAX_LENGTH);
    assert.equal(sanitizeAdminSearchQuery('  Bob\u0000Jones  '), 'bobjones');

    // Literal regex metacharacters must not throw or match unrelated users
    const regexSearch = filterSortPaginateAdminUsers(sampleUsers, { search: '(.*)' }, FIXED_NOW);
    assert.equal(regexSearch.total, 1);
    assert.equal(regexSearch.users[0].uid, 'u4');

    const plusSearch = filterSortPaginateAdminUsers(sampleUsers, { search: 'dave+test' }, FIXED_NOW);
    assert.equal(plusSearch.total, 1);
    assert.equal(plusSearch.users[0].uid, 'u4');
  });

  it('sorts, filters by status & signup date, and paginates accurately', () => {
    const newest = filterSortPaginateAdminUsers(sampleUsers, { sort: 'signup_desc', page: 1, pageSize: 2 }, FIXED_NOW);
    assert.equal(newest.total, 4);
    assert.equal(newest.totalPages, 2);
    assert.deepEqual(newest.users.map((u) => u.uid), ['u1', 'u3']);

    const page2 = filterSortPaginateAdminUsers(sampleUsers, { sort: 'signup_desc', page: 2, pageSize: 2 }, FIXED_NOW);
    assert.deepEqual(page2.users.map((u) => u.uid), ['u2', 'u4']);

    const disabledOnly = filterSortPaginateAdminUsers(sampleUsers, { status: 'disabled' }, FIXED_NOW);
    assert.equal(disabledOnly.total, 1);
    assert.equal(disabledOnly.users[0].uid, 'u2');

    const last30dSignups = filterSortPaginateAdminUsers(
      sampleUsers,
      { signupFromMs: FIXED_NOW - 30 * DAY_MS, signupToMs: FIXED_NOW },
      FIXED_NOW
    );
    assert.deepEqual(last30dSignups.users.map((u) => u.uid), ['u1', 'u3']);

    assert.equal(ADMIN_USERS_MAX_SCAN, 500);
  });
});

describe('Admin Gaps 3: Audit trail builder & secret-free summaries', () => {
  it('builds strictly whitelisted audit entries with sanitized summaries', () => {
    const entry = buildAdminAuditEntry({
      id: 'aud_1',
      actorUid: 'admin_uid',
      actorEmail: 'HAPAYPAL2003@gmail.com',
      action: 'user_disable',
      targetType: 'user',
      targetUid: 'user_123',
      beforeSummary: 'status: active',
      afterSummary: 'status: disabled (auth+app)',
      reason: 'Abuse report for bob@example.com with Bearer secretToken123456',
      timestampMs: FIXED_NOW,
    });
    assert.equal(entry.actorEmail, 'hapaypal2003@gmail.com');
    assert.ok(!entry.reason.includes('bob@example.com'));
    assert.ok(!entry.reason.includes('secretToken123456'));
    assert.equal(entry.timestampMs, FIXED_NOW);
  });
});

describe('Admin Gaps 4: Ban / disable validation', () => {
  const PRIMARY = 'hapaypal2003@gmail.com';

  it('blocks self-disable, primary admin disable, missing reason, and oversized reason', () => {
    const self = validateBanAction({
      actorUid: 'admin1',
      targetUid: 'admin1',
      targetEmail: 'other@example.com',
      primaryAdminEmail: PRIMARY,
      disabled: true,
      reason: 'Testing self disable',
    });
    assert.equal(self.ok, false);
    if (self.ok === false) assert.equal(self.code, 'CANNOT_DISABLE_SELF');

    const primary = validateBanAction({
      actorUid: 'admin2',
      targetUid: 'owner1',
      targetEmail: 'HAPAYPAL2003@gmail.com',
      primaryAdminEmail: PRIMARY,
      disabled: true,
      reason: 'Testing primary disable',
    });
    assert.equal(primary.ok, false);
    if (primary.ok === false) assert.equal(primary.code, 'CANNOT_DISABLE_PRIMARY_ADMIN');

    const noReason = validateBanAction({
      actorUid: 'admin1',
      targetUid: 'user9',
      targetEmail: 'user9@example.com',
      primaryAdminEmail: PRIMARY,
      disabled: true,
      reason: 'ok',
    });
    assert.equal(noReason.ok, false);
    if (noReason.ok === false) assert.equal(noReason.code, 'REASON_REQUIRED');

    const tooLong = validateBanAction({
      actorUid: 'admin1',
      targetUid: 'user9',
      targetEmail: 'user9@example.com',
      primaryAdminEmail: PRIMARY,
      disabled: true,
      reason: 'x'.repeat(ADMIN_BAN_REASON_MAX_LENGTH + 5),
    });
    assert.equal(tooLong.ok, false);
    if (tooLong.ok === false) assert.equal(tooLong.code, 'REASON_TOO_LONG');
  });

  it('accepts valid disable and re-enable actions', () => {
    const disableRes = validateBanAction({
      actorUid: 'admin1',
      targetUid: 'user9',
      targetEmail: 'user9@example.com',
      primaryAdminEmail: PRIMARY,
      disabled: true,
      reason: 'Repeated spam activity',
    });
    assert.equal(disableRes.ok, true);
    if (disableRes.ok) {
      assert.equal(disableRes.disabled, true);
      assert.equal(disableRes.reason, 'Repeated spam activity');
    }

    const enableRes = validateBanAction({
      actorUid: 'admin1',
      targetUid: 'user9',
      targetEmail: 'user9@example.com',
      primaryAdminEmail: PRIMARY,
      disabled: false,
      reason: 'Appeal approved',
    });
    assert.equal(enableRes.ok, true);
    if (enableRes.ok) assert.equal(enableRes.disabled, false);
  });
});

describe('Admin Gaps 5: Last login throttle & active 7d/30d counts', () => {
  it('throttles lastLoginAt writes to at most once per hour', () => {
    assert.equal(shouldUpdateLastLogin(null, FIXED_NOW), true);
    assert.equal(shouldUpdateLastLogin(FIXED_NOW - 10 * 60_000, FIXED_NOW), false);
    assert.equal(shouldUpdateLastLogin(FIXED_NOW - ADMIN_LAST_LOGIN_THROTTLE_MS + 1, FIXED_NOW), false);
    assert.equal(shouldUpdateLastLogin(FIXED_NOW - ADMIN_LAST_LOGIN_THROTTLE_MS, FIXED_NOW), true);
  });

  it('formats unknown last login as — and computes active 7d/30d counts accurately', () => {
    assert.equal(formatLastLogin(null, 'ar', FIXED_NOW), '—');
    assert.equal(formatLastLogin(undefined, 'en', FIXED_NOW), '—');
    assert.equal(formatLastLogin(FIXED_NOW - 30_000, 'ar', FIXED_NOW), 'الآن');

    const counts = computeActiveUserCounts(
      [
        { uid: '1', email: 'a@b.c', isPro: true, lastLoginAt: FIXED_NOW - 2 * DAY_MS },
        { uid: '2', email: 'b@b.c', isPro: false, lastLoginAt: FIXED_NOW - 20 * DAY_MS },
        { uid: '3', email: 'c@b.c', isPro: false, lastLoginAt: FIXED_NOW - 60 * DAY_MS, disabled: true },
        { uid: '4', email: 'd@b.c', isPro: false, lastLoginAt: null },
      ],
      FIXED_NOW
    );
    assert.deepEqual(counts, {
      totalScanned: 4,
      active7d: 1,
      active30d: 2,
      disabledCount: 1,
      proCount: 1,
    });
  });
});

describe('Admin Gaps 6: Feature kill switches', () => {
  it('defaults preserve current behavior and keep launchOfferEvalEnabled OFF', () => {
    assert.equal(DEFAULT_FEATURE_FLAGS.receiptScanEnabled, true);
    assert.equal(DEFAULT_FEATURE_FLAGS.rewardedAdsEnabled, true);
    assert.equal(DEFAULT_FEATURE_FLAGS.launchOfferEvalEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.academyTemplateEnabled, true);
    assert.equal(DEFAULT_FEATURE_FLAGS.pushNotificationsEnabled, true);
    assert.equal(DEFAULT_FEATURE_FLAGS.downloadsPageEnabled, true);
  });

  it('fails safe to defaults on malformed payloads and computes clean diffs', () => {
    const normalized = normalizeFeatureFlags({
      receiptScanEnabled: 'yes',
      rewardedAdsEnabled: false,
      launchOfferEvalEnabled: null,
      unknownKey: true,
    });
    assert.equal(normalized.receiptScanEnabled, true);
    assert.equal(normalized.rewardedAdsEnabled, false);
    assert.equal(normalized.launchOfferEvalEnabled, false);
    assert.equal(normalized.downloadsPageEnabled, true);
    assert.ok(diffFeatureFlags(DEFAULT_FEATURE_FLAGS, normalized).includes('rewardedAdsEnabled: on -> off'));
  });
});

describe('Admin Gaps 7: Privacy-safe error log sanitization', () => {
  it('strips emails, tokens, JWTs, API keys, URL queries, amounts, and phone numbers', () => {
    const raw =
      'Failed for user@example.com with Bearer abcDEF123456 and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sigKeyHere ' +
      'paid $250.00 and 1,500 EGP phone +201012345678 at https://raseedi.app/api?token=secret123&uid=abc ' +
      'key AIzaSyAbCdEfGhIjKlMnOpQrSt';
    const sanitized = sanitizeErrorMessage(raw, 400);
    assert.ok(!sanitized.includes('user@example.com'));
    assert.ok(!sanitized.includes('abcDEF123456'));
    assert.ok(!sanitized.includes('eyJhbGci'));
    assert.ok(!sanitized.includes('$250.00'));
    assert.ok(!sanitized.includes('1,500 EGP'));
    assert.ok(!sanitized.includes('201012345678'));
    assert.ok(!sanitized.includes('secret123'));
    assert.ok(!sanitized.includes('AIzaSy'));
    assert.ok(sanitized.includes('[email]'));
    assert.ok(sanitized.includes('[token]'));
    assert.ok(sanitized.includes('[jwt]'));
    assert.ok(sanitized.includes('[amount]'));
    assert.ok(sanitized.includes('[key]'));
  });

  it('produces pseudonymous truncated actor tag and sanitizes route/code', () => {
    assert.equal(buildPseudonymousActorTag('abcdef1234567890fedcba'), 'u_abcdef1234');
    assert.equal(buildPseudonymousActorTag(''), 'anon');
    assert.equal(sanitizeErrorCode('bad code! 123'), 'BADCODE123');
    assert.equal(sanitizeErrorRoute('/api/scan-receipt?token=abc#frag'), '/api/scan-receipt');

    const entry = buildErrorLogEntry({
      id: 'err_1',
      source: 'client',
      code: 'REACT_ERROR_BOUNDARY',
      message: 'Crash for test@domain.com',
      route: '/wallets?id=99',
      appVersion: '1.0.1',
      actorHash: 'u_1234567890',
      timestampMs: FIXED_NOW,
    });
    assert.equal(entry.route, '/wallets');
    assert.ok(!entry.message.includes('test@domain.com'));
    assert.equal('stack' in entry, false);
    assert.equal('email' in entry, false);
  });
});

describe('Admin Gaps 8: Safe read-only user summary & security rules contract', () => {
  it('returns counts and status only without exposing financial contents', () => {
    const summary = buildSafeUserSummary({
      user: {
        uid: 'u1',
        email: 'user@example.com',
        displayName: 'Test User',
        isPro: true,
        planTier: 'personal_pro',
        billingCycle: 'monthly',
        createdAt: FIXED_NOW - 10 * DAY_MS,
        lastLoginAt: FIXED_NOW - DAY_MS,
      },
      backupMeta: {
        totalTransactions: 42,
        wallets: [{ balance: 99999, name: 'Secret Cash' }],
        categories: [{ id: 'c1' }, { id: 'c2' }],
        budgets: [{ limit: 5000 }],
        debts: [],
        goals: [{ target: 10000 }],
        updatedAtMs: FIXED_NOW - 3600_000,
      },
      orgCount: 2,
      nowMs: FIXED_NOW,
    });
    assert.equal(summary.impersonationSupported, false);
    assert.equal(summary.accountAgeDays, 10);
    assert.equal(summary.orgCount, 2);
    assert.equal(summary.backupMeta.totalTransactions, 42);
    assert.equal(summary.backupMeta.walletsCount, 1);
    assert.equal(summary.backupMeta.categoriesCount, 2);
    assert.ok(!JSON.stringify(summary).includes('Secret Cash'));
    assert.ok(!JSON.stringify(summary).includes('99999'));
  });

  it('locks down adminAuditLogs, adminErrorLogs, disabled*, and lastLoginAt in firestore.rules', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('match /adminAuditLogs/{logId}'));
    assert.ok(rules.includes('match /adminErrorLogs/{errorId}'));
    // Both collections must forbid client create/update/delete
    const auditBlock = rules.slice(rules.indexOf('match /adminAuditLogs/{logId}'), rules.indexOf('match /adminErrorLogs/{errorId}'));
    assert.ok(auditBlock.includes('allow get, list: if isAdmin();'));
    assert.ok(auditBlock.includes('allow create, update, delete: if false;'));
    const errorBlock = rules.slice(rules.indexOf('match /adminErrorLogs/{errorId}'), rules.indexOf('match /usernames/{username}'));
    assert.ok(errorBlock.includes('allow get, list: if isAdmin();'));
    assert.ok(errorBlock.includes('allow create, update, delete: if false;'));
    // Owner cannot mutate disabled* or lastLoginAt
    assert.ok(rules.includes("incoming().get('disabled', false) == existing().get('disabled', false)"));
    assert.ok(rules.includes("incoming().get('lastLoginAt', null) == existing().get('lastLoginAt', null)"));
  });

  it('enforces auth, session, and server-side checks in server.ts for all new admin routes', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    for (const route of [
      '/api/admin/users/:uid/summary',
      '/api/admin/users/:uid/status',
      '/api/admin/audit-logs',
      '/api/admin/feature-flags',
      '/api/admin/error-logs',
      '/api/feature-flags',
      '/api/errors/report',
    ]) {
      assert.ok(serverSrc.includes(`'${route}'`), `Missing server route ${route}`);
    }
    assert.ok(serverSrc.includes("error: 'ACCOUNT_DISABLED'"));
    assert.ok(serverSrc.includes("error: 'FEATURE_DISABLED'"));
    assert.ok(serverSrc.includes('touchUserLastLoginThrottled'));
    assert.ok(serverSrc.includes('hashActorUidPseudonymous'));
    // No fake password reset endpoint added
    assert.ok(!serverSrc.includes('/api/admin/users/:uid/reset-password'));
  });
});
