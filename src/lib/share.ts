import { formatDateTime, sessionTitle, spotSummary } from "./format";
import { mapsLinks } from "./geo";
import type { ParkingSession } from "./types";

export function shareText(session: ParkingSession): string {
  const lines = [`🚗 My car is parked at ${sessionTitle(session)}`];
  const spot = spotSummary(session);
  if (spot) lines.push(spot);
  lines.push(`Parked ${formatDateTime(session.parkedAt)}`);
  if (session.notes) lines.push(session.notes);
  if (session.latitude !== null && session.longitude !== null) {
    lines.push(mapsLinks(session.latitude, session.longitude).pin);
  }
  return lines.join("\n");
}

/** Opens the phone's share sheet (WhatsApp, Messages…), or copies to the clipboard. */
export async function shareParking(session: ParkingSession): Promise<"shared" | "copied" | "cancelled"> {
  const text = shareText(session);
  if (navigator.share) {
    try {
      await navigator.share({ title: "Where I parked", text });
      return "shared";
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "cancelled";
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
