/** Browsers cannot show scheduled notifications reliably without a server: reminders are phone-only. */
export const notificationsSupported = false;

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function replaceScheduled(_items: { at: Date; title: string; body: string }[]): Promise<void> {}

export async function cancelAllScheduled(): Promise<void> {}
