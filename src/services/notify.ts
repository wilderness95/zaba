import { Platform } from 'react-native';

/**
 * Local notifications. expo-notifications is loaded lazily, only when reminders are used, so the
 * app starts the same in Expo Go and on devices where notifications are off.
 */
type NotificationsModule = typeof import('expo-notifications');

let mod: NotificationsModule | null = null;
let ready = false;

function load(): NotificationsModule {
  if (!mod) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  }
  if (!ready) {
    mod.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    ready = true;
  }
  return mod;
}

export const notificationsSupported = true;

export async function requestNotificationPermission(): Promise<boolean> {
  const N = load();
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('reminders', { name: 'Emlékeztetők', importance: N.AndroidImportance.DEFAULT });
  }
  const current = await N.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await N.requestPermissionsAsync();
  return asked.granted;
}

/** Replaces every scheduled reminder of the app with these. */
export async function replaceScheduled(items: { at: Date; title: string; body: string }[]): Promise<void> {
  const N = load();
  await N.cancelAllScheduledNotificationsAsync();
  for (const item of items) {
    await N.scheduleNotificationAsync({
      content: { title: item.title, body: item.body },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: 'reminders' },
    });
  }
}

export async function cancelAllScheduled(): Promise<void> {
  if (!mod) return;
  await mod.cancelAllScheduledNotificationsAsync();
}
