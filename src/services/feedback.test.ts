import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProblemReportUrl,
  buildSuggestionUrl,
  ERROR_LOG_STORAGE_KEY,
  logClientError,
  MAX_ERROR_LOG_ENTRIES,
  sanitizeErrorMessage,
} from './feedback';

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

test('problem report opens WhatsApp support with structured prefill', () => {
  const url = buildProblemReportUrl('/wallets');
  assert.ok(url.startsWith('https://wa.me/201102880776?text='));
  const text = decodeURIComponent(url.split('?text=')[1]);
  assert.match(text, /واجهت مشكلة/);
  assert.match(text, /نوع المشكلة:/);
  assert.match(text, /الوصف:/);
  assert.match(text, /الصفحة: \/wallets/);
});

test('suggestion entry is separate from problem report', () => {
  const url = buildSuggestionUrl('/');
  const text = decodeURIComponent(url.split('?text=')[1]);
  assert.match(text, /اقتراح تطوير/);
  assert.doesNotMatch(text, /واجهت مشكلة/);
});

test('sanitize strips emails, phone numbers, urls and long digits', () => {
  const out = sanitizeErrorMessage(
    'Failed for user@example.com amount 1234567 call +201012345678 at https://x.com/a?b=1',
  );
  assert.doesNotMatch(out, /user@example\.com/);
  assert.doesNotMatch(out, /1234567/);
  assert.doesNotMatch(out, /201012345678/);
  assert.doesNotMatch(out, /https?:/);
});

test('error log stores only page/message/timestamp/version, capped and deduped', () => {
  const storage = fakeStorage();
  const entry = logClientError('Boom for a@b.com', {
    page: '/budgets?secret=1',
    timestamp: '2026-12-16T12:00:00.000Z',
    storage,
  });
  assert.ok(entry);
  assert.equal(entry.page, '/budgets');
  assert.doesNotMatch(entry.message, /a@b\.com/);
  assert.deepEqual(Object.keys(entry).sort(), ['appVersion', 'message', 'page', 'timestamp']);

  // Immediate duplicate is deduped.
  logClientError('Boom for a@b.com', {
    page: '/budgets',
    timestamp: '2026-12-16T12:00:02.000Z',
    storage,
  });
  assert.equal(JSON.parse(storage.getItem(ERROR_LOG_STORAGE_KEY)!).length, 1);

  for (let i = 0; i < MAX_ERROR_LOG_ENTRIES + 5; i++) {
    logClientError(`Error ${i}`, {
      page: '/',
      timestamp: new Date(Date.parse('2026-12-16T13:00:00Z') + i * 10000).toISOString(),
      storage,
    });
  }
  assert.equal(
    JSON.parse(storage.getItem(ERROR_LOG_STORAGE_KEY)!).length,
    MAX_ERROR_LOG_ENTRIES,
  );
});

test('error logging never throws without storage', () => {
  assert.equal(logClientError('x', { storage: null }), null);
});
