import {
  AcademyState,
  createEmptyAcademyState,
} from './academyTemplate';

export const ACADEMY_PREVIEW_STORAGE_KEY = 'raseedi_academy_template_preview_v1';

/**
 * Loads isolated local Academy template state (never touches Raseedi personal/org wallets or Firestore).
 */
export function loadLocalAcademyState(): AcademyState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyAcademyState();
  }
  try {
    const raw = window.localStorage.getItem(ACADEMY_PREVIEW_STORAGE_KEY);
    if (!raw) return createEmptyAcademyState();
    const parsed = JSON.parse(raw) as Partial<AcademyState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.wallets)) {
      return createEmptyAcademyState();
    }
    return {
      ...createEmptyAcademyState(parsed.academyName || 'أكاديمية طيبة'),
      ...parsed,
    };
  } catch {
    return createEmptyAcademyState();
  }
}

export function saveLocalAcademyState(state: AcademyState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ACADEMY_PREVIEW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota or restricted webview — ignore cleanly without affecting main app
  }
}

export function clearLocalAcademyState(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ACADEMY_PREVIEW_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
