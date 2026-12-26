/** The calendar event for a "return to your car" reminder, shared by every place that offers it. */
import type { CalendarEvent } from "./calendar";
import { sessionTitle, spotSummary } from "./format";
import type { ParkingSession } from "./types";

export function reminderCalendarEvent(
  session: Pick<ParkingSession, "id" | "parkingLocation" | "floor" | "parkingZone" | "parkingBay" | "notes" | "latitude" | "longitude">,
  remindAt: string,
  /** Changes whenever the reminder's time does, so a moved reminder gets a new event. */
  uidSuffix: string | number = Date.parse(remindAt),
): CalendarEvent {
  const spot = spotSummary(session);
  return {
    uid: `${session.id}-${uidSuffix}`,
    start: new Date(remindAt),
    title: "Return to your car 🚗",
    description: [`Parked at ${sessionTitle(session)}`, spot, session.notes].filter(Boolean).join("\n"),
    location: session.parkingLocation || undefined,
    latitude: session.latitude,
    longitude: session.longitude,
  };
}
