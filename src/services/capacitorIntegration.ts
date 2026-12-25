import { Capacitor } from '@capacitor/core';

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

export type NativePushPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function isCapacitorNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Native FCM push plugin is intentionally removed because this build ships
 * without google-services.json. Web notifications continue using the browser
 * Notification API via notifications.ts.
 */
export async function checkCapacitorPushPermission(): Promise<NativePushPermissionStatus> {
  return 'unsupported';
}

export async function requestCapacitorPushPermission(): Promise<NativePushPermissionStatus> {
  return 'unsupported';
}

/**
 * Deferred no-op guard preserved for API compatibility.
 */
export function initCapacitorPushNotifications(): void {
  // No native push registration without Firebase/google-services.json.
}
