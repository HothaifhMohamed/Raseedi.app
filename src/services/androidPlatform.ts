/**
 * Pure, deterministic, SSR/Node-safe platform helpers for Raseedi Android & mobile web.
 * Zero DOM/Capacitor imports so all decision logic is directly unit-testable.
 */
import {
  parsePublicRouteFromLocation,
  type PublicRouteSection,
} from './publicRoutes';

export const LIVE_APP_HOST = 'raseedi-app-steel.vercel.app';
export const LIVE_APP_ORIGIN = `https://${LIVE_APP_HOST}`;
export const ANDROID_APK_ASSET_NAME = 'raseedi.apk';
export const ANDROID_DOWNLOAD_URL =
  'https://github.com/HothaifhMohamed/Raseedi.app/releases/latest/download/raseedi.apk';
export const ANDROID_RELEASE_TAG_DOWNLOAD_URL =
  'https://github.com/HothaifhMohamed/Raseedi.app/releases/download/android-latest/raseedi.apk';
export const ANDROID_APP_VERSION = '1.0.1';
export const ANDROID_SIGNING_SHA256 =
  'F7:11:A3:B1:C2:77:A1:90:BC:8F:D7:DC:69:17:42:A8:B8:1C:0C:48:9A:AA:99:5D:C7:34:28:79:19:46:5C:1A';
export const DOWNLOADS_PAGE_PATH = '/downloads';
export const MOBILE_DOWNLOAD_NOTICE_STORAGE_KEY = 'raseedi_android_download_notice_v1';
export const CUSTOM_APP_SCHEME = 'raseedi:';

const UNSAFE_SCHEME_REGEX = /^(javascript|data|vbscript|file|blob):/i;
const EXTERNAL_APP_SCHEMES = new Set(['whatsapp:', 'mailto:', 'tel:', 'sms:', 'intent:']);
const KNOWN_APP_ROUTES = new Set(['/', '/home', '/budget', '/wallets', '/more']);

export type LinkClassification = 'internal' | 'external' | 'unsafe';

/**
 * Classifies a link URL so native WebView keeps only the live Raseedi origin inside,
 * routes WhatsApp/social/ad/other http(s) URLs outside the WebView, and blocks unsafe schemes.
 */
export function classifyExternalUrl(
  rawUrl: string | null | undefined,
  currentOrigin: string = LIVE_APP_ORIGIN
): LinkClassification {
  const value = String(rawUrl || '').trim();
  if (!value) return 'unsafe';
  if (UNSAFE_SCHEME_REGEX.test(value)) return 'unsafe';

  // Relative app paths and hash fragments stay inside the app
  if (value.startsWith('#')) return 'internal';
  if (value.startsWith('/')) {
    // Reject protocol-relative URLs (//evil.com)
    if (value.startsWith('//')) return 'external';
    return 'internal';
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return 'unsafe';
  }

  const protocol = parsed.protocol.toLowerCase();
  if (EXTERNAL_APP_SCHEMES.has(protocol)) {
    return 'external';
  }
  if (protocol !== 'https:' && protocol !== 'http:') {
    return 'unsafe';
  }

  const host = parsed.hostname.toLowerCase();
  // WhatsApp & social/ad hosts must always open outside WebView
  if (
    host === 'wa.me' ||
    host === 'api.whatsapp.com' ||
    host.endsWith('.whatsapp.com') ||
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 't.me' ||
    host === 'github.com' ||
    host.endsWith('.github.com')
  ) {
    return 'external';
  }

  // Strictly match the live Raseedi origin (over HTTPS) or explicitly provided same origin
  if (host === LIVE_APP_HOST && protocol === 'https:') {
    return 'internal';
  }
  try {
    const base = new URL(currentOrigin);
    if (
      parsed.origin.toLowerCase() === base.origin.toLowerCase() &&
      host === LIVE_APP_HOST
    ) {
      return 'internal';
    }
  } catch {
    // Ignore malformed currentOrigin
  }

  return 'external';
}

export type DeepLinkParseResult =
  | {
      allowed: true;
      targetPath: string;
      publicSection?: PublicRouteSection;
    }
  | {
      allowed: false;
      reason:
        | 'EMPTY'
        | 'UNSAFE_SCHEME'
        | 'INVALID_URL'
        | 'DISALLOWED_HOST'
        | 'UNSAFE_PATH'
        | 'UNKNOWN_ROUTE';
    };

/**
 * Validates incoming Capacitor appUrlOpen / launch URLs.
 * Allows only https://raseedi-app-steel.vercel.app/* and raseedi://*
 * and maps strictly to known public or internal app routes.
 */
export function parseDeepLinkUrl(rawUrl: string | null | undefined): DeepLinkParseResult {
  const value = String(rawUrl || '').trim();
  if (!value) return { allowed: false, reason: 'EMPTY' };
  if (UNSAFE_SCHEME_REGEX.test(value)) return { allowed: false, reason: 'UNSAFE_SCHEME' };
  if (value.includes('..') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) {
    return { allowed: false, reason: 'UNSAFE_PATH' };
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { allowed: false, reason: 'INVALID_URL' };
  }

  const protocol = parsed.protocol.toLowerCase();
  let normalizedPath = '';

  if (protocol === 'https:') {
    if (parsed.hostname.toLowerCase() !== LIVE_APP_HOST) {
      return { allowed: false, reason: 'DISALLOWED_HOST' };
    }
    normalizedPath = parsed.pathname || '/';
  } else if (protocol === CUSTOM_APP_SCHEME) {
    // Support raseedi://downloads, raseedi://privacy, raseedi:///downloads, raseedi://open/downloads
    const hostPart = parsed.hostname ? `/${parsed.hostname}` : '';
    const pathPart = parsed.pathname || '';
    if (parsed.hostname.toLowerCase() === 'open' && pathPart) {
      normalizedPath = pathPart;
    } else {
      normalizedPath = `${hostPart}${pathPart}` || '/';
    }
  } else {
    return { allowed: false, reason: 'UNSAFE_SCHEME' };
  }

  // Normalize & reject path traversal or control chars
  if (
    !normalizedPath.startsWith('/') ||
    normalizedPath.startsWith('//') ||
    normalizedPath.includes('..') ||
    normalizedPath.includes('\\') ||
    /[\u0000-\u001f]/.test(normalizedPath)
  ) {
    return { allowed: false, reason: 'UNSAFE_PATH' };
  }

  const trimmed =
    normalizedPath.length > 1 ? normalizedPath.replace(/\/+$/, '') : normalizedPath;

  const publicSection = parsePublicRouteFromLocation(trimmed, parsed.hash);
  if (publicSection !== 'overview') {
    return {
      allowed: true,
      targetPath: trimmed,
      publicSection,
    };
  }

  if (KNOWN_APP_ROUTES.has(trimmed.toLowerCase())) {
    return {
      allowed: true,
      targetPath: trimmed.toLowerCase(),
    };
  }

  return { allowed: false, reason: 'UNKNOWN_ROUTE' };
}

export type AndroidBackAction = 'close_modal' | 'history_back' | 'exit_app';

/**
 * Hardware back button priority order on Android:
 * 1. Close open modal/sheet/menu first
 * 2. Navigate back in app history if possible
 * 3. Exit app only at root
 */
export function resolveAndroidBackAction(params: {
  hasOpenModal: boolean;
  canGoBackInHistory: boolean;
  isAtRoot: boolean;
}): AndroidBackAction {
  if (params.hasOpenModal) return 'close_modal';
  if (params.canGoBackInHistory && !params.isAtRoot) return 'history_back';
  return 'exit_app';
}

/**
 * Determines whether the one-time mobile-web Android app download notice should appear.
 * - Mobile web ONLY (never native Capacitor, never desktop)
 * - Never on /downloads itself
 * - At most once per device/browser (versioned localStorage key)
 * - Never stacks on top of the notification primer or another open overlay/modal
 */
export function shouldShowMobileDownloadNotice(params: {
  isNative: boolean;
  isMobileViewportOrUA: boolean;
  isDownloadsPage: boolean;
  alreadyShownOrDismissed: boolean;
  isNotificationPrimerVisible: boolean;
  isOverlayOpen: boolean;
}): boolean {
  if (params.isNative) return false;
  if (!params.isMobileViewportOrUA) return false;
  if (params.isDownloadsPage) return false;
  if (params.alreadyShownOrDismissed) return false;
  if (params.isNotificationPrimerVisible) return false;
  if (params.isOverlayOpen) return false;
  return true;
}

export function isMobileWebUserAgent(userAgent?: string | null): boolean {
  const ua = String(userAgent || '');
  if (!ua) return false;
  return /Android|iPhone|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
}

/**
 * Biometric unlock decision logic.
 * Biometric is strictly optional and NEVER bypasses/replaces the PIN requirement.
 */
export function resolveBiometricLockAction(params: {
  isNative: boolean;
  isPinEnabled: boolean;
  isBiometricEnabled: boolean;
  isBiometricAvailable: boolean;
  biometricFailedOrUnavailable: boolean;
  isPinLockedOut?: boolean;
}): 'offer_biometric' | 'pin_only' {
  if (params.isPinLockedOut) return 'pin_only';
  if (!params.isNative) return 'pin_only';
  if (!params.isPinEnabled) return 'pin_only';
  if (!params.isBiometricEnabled) return 'pin_only';
  if (!params.isBiometricAvailable) return 'pin_only';
  if (params.biometricFailedOrUnavailable) return 'pin_only';
  return 'offer_biometric';
}

export function resolveBiometricSettingState(params: {
  isPinEnabled: boolean;
  requestedEnabled: boolean;
}): boolean {
  if (!params.isPinEnabled) return false;
  return Boolean(params.requestedEnabled);
}

export function computeOfflineTransition(
  prevOnline: boolean,
  nextOnline: boolean
): { isOnline: boolean; showOfflineBanner: boolean; shouldAutoRecover: boolean } {
  return {
    isOnline: nextOnline,
    showOfflineBanner: !nextOnline,
    shouldAutoRecover: !prevOnline && nextOnline,
  };
}
