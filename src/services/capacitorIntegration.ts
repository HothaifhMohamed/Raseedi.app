import { Capacitor } from '@capacitor/core';
import { getCachedFeatureFlags } from './featureFlagsClient';

export async function takePhotoWithCapacitor(): Promise<string | null> {
  if (!isCapacitorNativePlatform()) {
    return null;
  }
  try {
    const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
    const image = await Camera.getPhoto({
      quality: 90,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Prompt,
    });
    return image.webPath || image.path || null;
  } catch {
    return null;
  }
}

let pushListenersAttached = false;

export type NativePushPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

function normalizeCapacitorPermission(receive?: string): NativePushPermissionStatus {
  if (receive === 'granted') return 'granted';
  if (receive === 'denied') return 'denied';
  if (receive === 'prompt' || receive === 'prompt-with-rationale') return 'default';
  return 'default';
}

export function isCapacitorNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function loadPushPlugin() {
  if (!isCapacitorNativePlatform()) return null;
  try {
    const mod = await import('@capacitor/push-notifications');
    return mod.PushNotifications || null;
  } catch {
    return null;
  }
}

async function attachPushListenersOnce(): Promise<boolean> {
  if (pushListenersAttached || !isCapacitorNativePlatform()) return pushListenersAttached;
  const PushNotifications = await loadPushPlugin();
  if (!PushNotifications) return false;
  pushListenersAttached = true;

  try {
    await PushNotifications.addListener('registration', () => {
      // Registration succeeded; token is intentionally never logged to console.
    });
    await PushNotifications.addListener('registrationError', () => {
      // Intentionally silent without printing raw diagnostic payloads.
    });
    await PushNotifications.addListener('pushNotificationReceived', () => {
      // Handled silently without logging notification content.
    });
    await PushNotifications.addListener('pushNotificationActionPerformed', () => {
      // Handled silently without logging action metadata.
    });
  } catch {
    pushListenersAttached = false;
    return false;
  }
  return true;
}

export async function checkCapacitorPushPermission(): Promise<NativePushPermissionStatus> {
  if (!isCapacitorNativePlatform()) {
    return 'unsupported';
  }
  try {
    const PushNotifications = await loadPushPlugin();
    if (!PushNotifications) return 'unsupported';
    const result = await PushNotifications.checkPermissions();
    return normalizeCapacitorPermission(result?.receive);
  } catch {
    return 'unsupported';
  }
}

export async function requestCapacitorPushPermission(): Promise<NativePushPermissionStatus> {
  if (!isCapacitorNativePlatform()) {
    return 'unsupported';
  }
  if (getCachedFeatureFlags().pushNotificationsEnabled === false) {
    return 'denied';
  }
  try {
    const PushNotifications = await loadPushPlugin();
    if (!PushNotifications) return 'unsupported';
    const result = await PushNotifications.requestPermissions();
    const status = normalizeCapacitorPermission(result?.receive);
    if (status === 'granted') {
      const attached = await attachPushListenersOnce();
      if (attached) {
        // Safe even if google-services.json/FCM is absent: rejection is swallowed without crashing or logging tokens.
        void PushNotifications.register().catch(() => {});
      }
    }
    return status;
  } catch {
    return 'denied';
  }
}

/**
 * Deferred no-op guard: push notifications are never auto-registered at startup
 * to avoid crashes/prompts before user intent or when google-services.json is absent.
 */
export function initCapacitorPushNotifications(): void {
  // Intentionally deferred until explicit user permission action (requestCapacitorPushPermission).
}
