import { SUPPORT_CONFIG } from '../constants/support';

/**
 * Feedback + privacy-safe client error logging.
 * Error entries contain ONLY: page pathname, sanitized error message,
 * timestamp and app version. Never financial amounts, names, emails,
 * phone numbers or any user-entered content.
 */

export const ERROR_LOG_STORAGE_KEY = 'raseedi_error_log_v1';
export const MAX_ERROR_LOG_ENTRIES = 20;
const MAX_MESSAGE_LENGTH = 200;

export interface ClientErrorEntry {
  page: string;
  message: string;
  timestamp: string;
  appVersion: string;
}

export function getAppVersion(): string {
  try {
    return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Strip anything that could identify a person or carry financial data. */
export function sanitizeErrorMessage(raw: unknown): string {
  let text = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : String(raw ?? '');
  text = text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\+?\d[\d\s-]{6,}\d/g, '[number]')
    .replace(/\d{3,}(?:[.,]\d+)?/g, '[number]')
    .replace(/https?:\/\/[^\s)]+/g, '[url]')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) text = 'Unknown error';
  return text.slice(0, MAX_MESSAGE_LENGTH);
}

export function currentPagePath(): string {
  try {
    return typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
  } catch {
    return '/';
  }
}

export function buildProblemReportUrl(page: string = currentPagePath()): string {
  const message = [
    'السلام عليكم، واجهت مشكلة في تطبيق رصيدي.',
    'نوع المشكلة: ',
    'الوصف: ',
    `الصفحة: ${page}`,
    `إصدار التطبيق: ${getAppVersion()}`,
  ].join('\n');
  return `${SUPPORT_CONFIG.whatsappUrl}?text=${encodeURIComponent(message)}`;
}

export function buildSuggestionUrl(page: string = currentPagePath()): string {
  const message = [
    'السلام عليكم، عندي اقتراح تطوير لتطبيق رصيدي.',
    'الاقتراح: ',
    'الفائدة المتوقعة: ',
    `الصفحة: ${page}`,
  ].join('\n');
  return `${SUPPORT_CONFIG.whatsappUrl}?text=${encodeURIComponent(message)}`;
}

function readLog(storage: Storage): ClientErrorEntry[] {
  try {
    const parsed = JSON.parse(storage.getItem(ERROR_LOG_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Append one entry to the local ring buffer. Never throws, never blocks UX. */
export function logClientError(
  rawMessage: unknown,
  options: { page?: string; timestamp?: string; storage?: Storage | null } = {},
): ClientErrorEntry | null {
  try {
    const storage =
      options.storage !== undefined
        ? options.storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!storage) return null;
    const entry: ClientErrorEntry = {
      page: (options.page || currentPagePath()).split('?')[0].slice(0, 120),
      message: sanitizeErrorMessage(rawMessage),
      timestamp: options.timestamp || new Date().toISOString(),
      appVersion: getAppVersion(),
    };
    const log = readLog(storage);
    const last = log[log.length - 1];
    // Dedupe immediate repeats (same page + message within 5 seconds).
    if (
      last &&
      last.page === entry.page &&
      last.message === entry.message &&
      Math.abs(Date.parse(entry.timestamp) - Date.parse(last.timestamp)) < 5000
    ) {
      return last;
    }
    log.push(entry);
    storage.setItem(
      ERROR_LOG_STORAGE_KEY,
      JSON.stringify(log.slice(-MAX_ERROR_LOG_ENTRIES)),
    );
    return entry;
  } catch {
    return null;
  }
}

let loggingInitialized = false;

/** Install global error listeners once. Safe to call repeatedly. */
export function initClientErrorLogging(): void {
  if (loggingInitialized || typeof window === 'undefined') return;
  loggingInitialized = true;
  window.addEventListener('error', (event) => {
    logClientError(event.message || (event.error as Error | undefined)?.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { message?: unknown } | undefined;
    logClientError(reason?.message ?? String(event.reason ?? 'Unhandled rejection'));
  });
}
