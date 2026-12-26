/** Device notifications for parking reminders (works while the app is open or in the background). */

export type NotificationState = NotificationPermission | "unsupported";

/** The browser's notification support, if it has any (some embedded browsers have none at all). */
const notifications = (): typeof Notification | undefined =>
  typeof window === "undefined" ? undefined : (window as { Notification?: typeof Notification }).Notification;

export function notificationState(): NotificationState {
  const api = notifications();
  return api ? api.permission : "unsupported";
}

export async function requestNotifications(): Promise<NotificationState> {
  if (notificationState() !== "default") return notificationState();
  try {
    return await (notifications() as typeof Notification).requestPermission();
  } catch {
    return notificationState();
  }
}

/** One alert per parked vehicle, so a newer reminder replaces an older one. */
export const reminderTag = (url = "/find") => `parkfinder-reminder:${url}`;

export async function notify(title: string, body: string, url = "/find", tag = reminderTag(url)) {
  const NotificationApi = notifications();
  if (!NotificationApi || NotificationApi.permission !== "granted") return;
  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag,
    data: { url },
  };
  try {
    // Phones require notifications to come from the service worker.
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new NotificationApi(title, options);
  } catch (error) {
    console.warn("Couldn't show a notification:", error);
  }
}

const acknowledgedKey = (sessionId: string, remindAt: string) => `parkfinder:reminded:${sessionId}:${remindAt}`;

export function wasReminded(sessionId: string, remindAt: string): boolean {
  return localStorage.getItem(acknowledgedKey(sessionId, remindAt)) === "1";
}

export function markReminded(sessionId: string, remindAt: string) {
  localStorage.setItem(acknowledgedKey(sessionId, remindAt), "1");
}

export const REMINDER_PRESETS = [
  { minutes: 30, label: "30 min" },
  { minutes: 60, label: "1 hour" },
  { minutes: 120, label: "2 hours" },
  { minutes: 180, label: "3 hours" },
] as const;

/** The quick choices offered straight after a one-tap save. */
export const QUICK_REMINDER_PRESETS = [
  { minutes: 60, label: "1 hour" },
  { minutes: 120, label: "2 hours" },
  { minutes: 180, label: "3 hours" },
] as const;

/** The alert shown when it's time to head back to a spot. */
export const REMINDER_TITLE = "Time to head back to your car";
