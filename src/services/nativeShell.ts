/**
 * Runtime Capacitor v9 shell integration for Raseedi Android.
 * Safe no-ops on web. Never logs tokens, PINs, or secrets.
 */
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Network } from '@capacitor/network';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import {
  classifyExternalUrl,
  parseDeepLinkUrl,
  resolveAndroidBackAction,
  type DeepLinkParseResult,
} from './androidPlatform';

let splashHidden = false;
let splashFallbackTimer: number | null = null;

export function isNativeAndroidOrCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Hides the native splash screen once the first React frame is ready.
 * Schedules a hard safety timeout so the splash screen can never hang indefinitely.
 */
export function hideNativeSplashSafely(maxWaitMs = 4000): void {
  if (!isNativeAndroidOrCapacitor() || splashHidden) return;

  const doHide = () => {
    if (splashHidden) return;
    splashHidden = true;
    if (splashFallbackTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(splashFallbackTimer);
      splashFallbackTimer = null;
    }
    SplashScreen.hide().catch(() => {
      // Ignore if already hidden
    });
  };

  if (typeof window !== 'undefined' && splashFallbackTimer === null) {
    splashFallbackTimer = window.setTimeout(doHide, maxWaitMs);
  }
  doHide();
}

export function armNativeSplashSafetyTimeout(timeoutMs = 6000): () => void {
  if (!isNativeAndroidOrCapacitor() || splashHidden || typeof window === 'undefined') {
    return () => {};
  }
  const id = window.setTimeout(() => {
    hideNativeSplashSafely(0);
  }, timeoutMs);
  return () => window.clearTimeout(id);
}

/**
 * Opens external URLs (WhatsApp, Facebook/Instagram, ad/rewarded links, non-live hosts)
 * strictly outside the WebView on native Capacitor, and safely in a new tab on web.
 * Rejects unsafe schemes (javascript:, data:, etc.).
 */
export async function openExternalUrlSafe(rawUrl: string): Promise<boolean> {
  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : undefined;
  const kind = classifyExternalUrl(rawUrl, currentOrigin);
  if (kind === 'unsafe') return false;

  if (kind === 'internal') {
    if (typeof window !== 'undefined') {
      window.location.assign(rawUrl);
      return true;
    }
    return false;
  }

  if (isNativeAndroidOrCapacitor()) {
    try {
      await Browser.open({ url: rawUrl });
      return true;
    } catch {
      // Fallback to system anchor navigation for non-http schemes like whatsapp:// or mailto:
      if (typeof window !== 'undefined') {
        try {
          window.location.href = rawUrl;
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  if (typeof window !== 'undefined') {
    const win = window.open(rawUrl, '_blank', 'noopener,noreferrer');
    if (win) return true;
    return false;
  }
  return false;
}

/**
 * Global click interceptor on native Capacitor so external anchor links
 * (including wa.me, api.whatsapp.com, social, and ad links) leave the WebView.
 */
export function installNativeExternalLinkInterceptor(): () => void {
  if (!isNativeAndroidOrCapacitor() || typeof document === 'undefined') {
    return () => {};
  }

  const handler = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href) return;

    const kind = classifyExternalUrl(href, window.location.origin);
    if (kind === 'unsafe') {
      event.preventDefault();
      return;
    }
    if (kind === 'external') {
      event.preventDefault();
      void openExternalUrlSafe(href);
    }
  };

  document.addEventListener('click', handler, true);
  return () => document.removeEventListener('click', handler, true);
}

/**
 * Native Capacitor Share + Filesystem fallback for text/URLs/files.
 * User cancellation is always treated silently (returns 'cancelled').
 */
export async function shareContentSafe(params: {
  title?: string;
  text?: string;
  url?: string;
  fileName?: string;
  fileContent?: string;
  mimeType?: string;
}): Promise<'shared' | 'cancelled' | 'copied' | 'unavailable'> {
  if (isNativeAndroidOrCapacitor()) {
    try {
      let fileUri: string | undefined;
      if (params.fileName && typeof params.fileContent === 'string') {
        const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const written = await Filesystem.writeFile({
          path: `exports/${safeName}`,
          data: params.fileContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        fileUri = written.uri;
      }

      await Share.share({
        title: params.title,
        text: params.text,
        url: fileUri || params.url,
        files: fileUri ? [fileUri] : undefined,
        dialogTitle: params.title,
      });
      return 'shared';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (/cancel|abort|dismiss/i.test(msg)) {
        return 'cancelled';
      }
      return 'unavailable';
    }
  }

  // Web Share API fallback
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (params.fileName && typeof params.fileContent === 'string' && typeof File !== 'undefined') {
        const file = new File([params.fileContent], params.fileName, {
          type: params.mimeType || 'application/json',
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: params.title, files: [file] });
          return 'shared';
        }
      }
      await navigator.share({
        title: params.title,
        text: params.text,
        url: params.url,
      });
      return 'shared';
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name;
      if (name === 'AbortError') return 'cancelled';
    }
  }

  // Clipboard fallback on web when Share API is unavailable
  const fallbackText = params.url || params.text || '';
  if (fallbackText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fallbackText);
      return 'copied';
    } catch {
      return 'unavailable';
    }
  }
  return 'unavailable';
}

/**
 * Exports a text/JSON/CSV file cleanly on both native Android (Filesystem + Share)
 * and standard web browsers (Blob download link).
 */
export async function exportTextFilePlatformAware(params: {
  fileName: string;
  content: string;
  mimeType: string;
  title?: string;
}): Promise<boolean> {
  if (isNativeAndroidOrCapacitor()) {
    const res = await shareContentSafe({
      title: params.title || params.fileName,
      fileName: params.fileName,
      fileContent: params.content,
      mimeType: params.mimeType,
    });
    return res === 'shared' || res === 'cancelled';
  }

  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  const blob = new Blob([params.content], { type: params.mimeType });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = params.fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Subscribes to network status using @capacitor/network on native
 * and navigator.onLine + online/offline events on web.
 */
export function subscribePlatformNetworkStatus(
  onChange: (isOnline: boolean) => void
): () => void {
  let active = true;

  if (isNativeAndroidOrCapacitor()) {
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    Network.getStatus()
      .then((status) => {
        if (active) onChange(Boolean(status.connected));
      })
      .catch(() => {
        if (active && typeof navigator !== 'undefined') onChange(navigator.onLine);
      });

    Network.addListener('networkStatusChange', (status) => {
      if (active) onChange(Boolean(status.connected));
    })
      .then((handle) => {
        listenerHandle = handle;
      })
      .catch(() => {
        // Fallback silently to browser events below
      });

    const handleOnline = () => onChange(true);
    const handleOffline = () => onChange(false);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      active = false;
      if (listenerHandle) void listenerHandle.remove().catch(() => {});
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }

  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);
  if (typeof window !== 'undefined') {
    onChange(typeof navigator === 'undefined' ? true : navigator.onLine);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }
  return () => {
    active = false;
  };
}

/**
 * Registers the Android hardware back button with strict precedence:
 * modal/sheet/menu -> app history back -> root exit.
 */
export function registerAndroidBackButton(callbacks: {
  hasOpenModal: () => boolean;
  closeTopModal: () => boolean;
  canGoBackInHistory: () => boolean;
  goBackInHistory: () => void;
  isAtRoot: () => boolean;
}): () => void {
  if (!isNativeAndroidOrCapacitor()) return () => {};

  let handle: { remove: () => Promise<void> } | null = null;
  CapApp.addListener('backButton', ({ canGoBack }) => {
    const action = resolveAndroidBackAction({
      hasOpenModal: callbacks.hasOpenModal(),
      canGoBackInHistory: callbacks.canGoBackInHistory() || Boolean(canGoBack),
      isAtRoot: callbacks.isAtRoot(),
    });

    if (action === 'close_modal') {
      callbacks.closeTopModal();
      return;
    }
    if (action === 'history_back') {
      callbacks.goBackInHistory();
      return;
    }
    void CapApp.exitApp();
  })
    .then((h) => {
      handle = h;
    })
    .catch(() => {});

  return () => {
    if (handle) void handle.remove().catch(() => {});
  };
}

/**
 * Listens for Android App Links (https://raseedi-app-steel.vercel.app/*) and raseedi:// URLs.
 * Validates host/scheme strictly via parseDeepLinkUrl before invoking onRoute.
 */
export function registerAndroidDeepLinkListener(
  onRoute: (result: Extract<DeepLinkParseResult, { allowed: true }>) => void
): () => void {
  if (!isNativeAndroidOrCapacitor()) return () => {};

  let active = true;
  let handle: { remove: () => Promise<void> } | null = null;

  const dispatchIfValid = (rawUrl?: string | null) => {
    if (!active || !rawUrl) return;
    const parsed = parseDeepLinkUrl(rawUrl);
    if (parsed.allowed) {
      onRoute(parsed);
    }
  };

  CapApp.getLaunchUrl()
    .then((launch) => {
      dispatchIfValid(launch?.url);
    })
    .catch(() => {});

  CapApp.addListener('appUrlOpen', (event) => {
    dispatchIfValid(event?.url);
  })
    .then((h) => {
      handle = h;
    })
    .catch(() => {});

  return () => {
    active = false;
    if (handle) void handle.remove().catch(() => {});
  };
}

/**
 * Checks whether native biometric hardware + enrollment is available.
 * Always returns false on web. Never stores any biometric data.
 */
export async function checkNativeBiometricAvailable(): Promise<boolean> {
  if (!isNativeAndroidOrCapacitor()) return false;
  try {
    const result = await NativeBiometric.isAvailable();
    return Boolean(result?.isAvailable);
  } catch {
    return false;
  }
}

/**
 * Prompts the OS biometric sheet as an optional unlock alternative to the existing PIN.
 * Any failure, cancel, unavailability, or enrollment change returns verified: false
 * so the caller cleanly falls back to PIN entry without lockout loops.
 */
export async function verifyNativeBiometric(options: {
  reason: string;
  title: string;
  negativeButtonText: string;
}): Promise<{ verified: boolean; cancelled?: boolean }> {
  if (!isNativeAndroidOrCapacitor()) {
    return { verified: false };
  }
  try {
    const availability = await NativeBiometric.isAvailable();
    if (!availability?.isAvailable) {
      return { verified: false };
    }
    await NativeBiometric.verifyIdentity({
      reason: options.reason,
      title: options.title,
      negativeButtonText: options.negativeButtonText,
      useFallback: false,
      maxAttempts: 3,
    });
    return { verified: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err || '');
    return {
      verified: false,
      cancelled: /cancel|user|negative/i.test(msg),
    };
  }
}
