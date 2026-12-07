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

export function initCapacitorPushNotifications(): void {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  PushNotifications.requestPermissions().then((result) => {
    if (result.receive === 'granted') {
      PushNotifications.register().catch((err) => {
        console.warn('Push registration error:', err);
      });
    }
  });

  PushNotifications.addListener('registration', (token) => {
    console.log('Push registration token:', token.value);
  });

  PushNotifications.addListener('registrationError', (error) => {
    console.warn('Push registration error:', error);
  });

  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    console.log('Push notification received: ', notification);
  });

  PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
    console.log('Push notification action performed', notification);
  });
}
