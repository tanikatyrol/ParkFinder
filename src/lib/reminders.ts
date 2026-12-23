/** Device notifications for parking reminders (works while the app is open or in the background). */

export type NotificationState = NotificationPermission | "unsupported";

export function notificationState(): NotificationState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestNotifications(): Promise<NotificationState> {
  if (notificationState() !== "default") return notificationState();
  try {
    return await Notification.requestPermission();
  } catch {
    return notificationState();
  }
}

export async function notify(title: string, body: string, url = "/find") {
  if (notificationState() !== "granted") return;
  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: `parkfinder-reminder:${url}`, // one per parked vehicle
    data: { url },
  };
  try {
    // Phones require notifications to come from the service worker.
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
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
