/**
 * How a reminder will reach the person, given what this phone can do. Shown
 * next to every reminder so nobody relies on an alert that won't come.
 */
import { canScheduleReminders } from "./scheduled-reminders";
import { notificationState } from "./reminders";

export type ReminderReach =
  /** The phone raises the alert at that time, even with ParkFinder closed. */
  | "closed"
  /** Alerts are on and the browser can't schedule: they come while the app is open or in the background. */
  | "open"
  /** Alerts aren't allowed: the reminder shows inside the app, and the calendar is the safe bet. */
  | "in-app"
  /** This browser can't show alerts at all. */
  | "none";

export function reminderReach(): ReminderReach {
  if (canScheduleReminders() && notificationState() === "granted") return "closed";
  switch (notificationState()) {
    case "granted":
      return "open";
    case "unsupported":
      return "none";
    default:
      return "in-app";
  }
}

/** One plain sentence about where the alert will come from. */
export function reminderReachText(reach: ReminderReach): string {
  switch (reach) {
    case "closed":
      return "Your phone will alert you at that time, even with ParkFinder closed.";
    case "open":
      return "You'll get an alert while ParkFinder is open or in the background.";
    case "in-app":
      return "You'll see the reminder when you open ParkFinder. For an alert when it's closed, add it to your calendar.";
    case "none":
      return "This browser can't show alerts. Add the reminder to your calendar to be sure.";
  }
}
