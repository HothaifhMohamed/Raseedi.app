import { sanitizeErrorCode, sanitizeErrorMessage, sanitizeErrorRoute } from './adminGaps';

const REPORT_COOLDOWN_MS = 30_000;
const recentReports = new Map<string, number>();

export const CLIENT_APP_VERSION = '1.0.1';

/**
 * Sends a privacy-safe, strictly sanitized client error report to POST /api/errors/report.
 * Never sends stack traces, emails, names, financial amounts, or request bodies.
 * Never throws or blocks user flows.
 */
export async function reportClientError(input: {
  code: string;
  message: unknown;
  route?: string;
  getIdToken?: () => Promise<string | null>;
}): Promise<void> {
  try {
    if (typeof fetch !== 'function') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const code = sanitizeErrorCode(input.code);
    const route = sanitizeErrorRoute(
      input.route || (typeof window !== 'undefined' ? window.location.pathname : '/')
    );
    const message = sanitizeErrorMessage(input.message);
    const dedupeKey = `${code}|${route}`;
    const now = Date.now();
    const lastSent = recentReports.get(dedupeKey) || 0;
    if (now - lastSent < REPORT_COOLDOWN_MS) return;
    recentReports.set(dedupeKey, now);
    if (recentReports.size > 50) {
      const oldest = recentReports.keys().next().value;
      if (oldest) recentReports.delete(oldest);
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (input.getIdToken) {
      try {
        const token = await input.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Anonymous error report is still fine (pseudonymous 'anon')
      }
    }

    await fetch('/api/errors/report', {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        code,
        message,
        route,
        appVersion: CLIENT_APP_VERSION,
      }),
    }).catch(() => {});
  } catch {
    // Never interrupt app execution for telemetry
  }
}
