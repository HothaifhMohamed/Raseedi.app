import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';

export async function takePhotoWithCapacitor(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }
  try {
    const image = await Camera.getPhoto({
      quality: 90,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Prompt,
    });
    return image.webPath || image.path || null;
  } catch (err) {
    console.warn('Capacitor Camera cancelled or failed:', err);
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

function attachPushListenersOnce(): void {
  if (pushListenersAttached || !Capacitor.isNativePlatform()) return;
  pushListenersAttached = true;

  PushNotifications.addListener('registration', () => {
    // Registration succeeded; token is intentionally never logged to console.
  });

  PushNotifications.addListener('registrationError', () => {
    // Intentionally silent without printing raw diagnostic payloads.
  });

  PushNotifications.addListener('pushNotificationReceived', () => {
    // Handled silently without logging notification content.
  });

  PushNotifications.addListener('pushNotificationActionPerformed', () => {
    // Handled silently without logging action metadata.
  });
}

export function isCapacitorNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function checkCapacitorPushPermission(): Promise<NativePushPermissionStatus> {
  if (!isCapacitorNativePlatform()) {
    return 'unsupported';
  }
  try {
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
  try {
    const result = await PushNotifications.requestPermissions();
    const status = normalizeCapacitorPermission(result?.receive);
    if (status === 'granted') {
      attachPushListenersOnce();
      PushNotifications.register().catch((err) => {
        console.warn('Push registration error:', err);
      });
    }
    return status;
  } catch {
    return 'denied';
  }
}

export function initCapacitorPushNotifications(): void {
  if (!isCapacitorNativePlatform()) {
    return;
  }
  attachPushListenersOnce();
  void requestCapacitorPushPermission();
}

