import { formatWhen, sessionTitle, spotSummary } from "./format";
import { mapsLinks } from "./geo";
import type { ParkingPhoto, ParkingSession } from "./types";

/** What the share text can say about the car itself: "My car · WXY 1234". */
export interface ShareExtras {
  /** The vehicle's name, when more than one is set up. */
  vehicle?: string | null;
  plate?: string | null;
}

/**
 * The message a family member reads when they've been asked to find the car:
 * where it is, and how to get there, in the words used on the spot's page.
 */
export function shareText(session: ParkingSession, extras: ShareExtras = {}): string {
  const lines: string[] = [];
  const car = [extras.vehicle, extras.plate].filter(Boolean).join(" · ");
  lines.push(`🚗 ${car ? `${car} is parked at` : "My car is parked at"} ${sessionTitle(session)}`);
  // Floor, zone and bay read best one to a line on a phone.
  const spot = spotSummary(session);
  if (spot) lines.push(spot);
  lines.push(`Parked ${formatWhen(session.parkedAt)}`);
  if (session.notes.trim()) lines.push(session.notes.trim());
  if (session.latitude !== null && session.longitude !== null) {
    const { pin } = mapsLinks(session.latitude, session.longitude);
    lines.push("", "Where it is on the map:", pin);
  }
  lines.push("Sent from ParkFinder");
  return lines.join("\n");
}

/** Opens the phone's share sheet (WhatsApp, Messages…), or copies to the clipboard. */
export async function shareParking(session: ParkingSession, extras: ShareExtras = {}): Promise<"shared" | "copied" | "cancelled"> {
  const text = shareText(session, extras);
  if (typeof navigator !== "undefined" && navigator.share) {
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

/** A WhatsApp link with the parking details already written in the message. */
export function whatsappUrl(session: ParkingSession, extras: ShareExtras = {}): string {
  return `https://wa.me/?text=${encodeURIComponent(shareText(session, extras))}`;
}

/** The first photo, if the phone's share sheet can take it along. */
async function photoFile(
  session: ParkingSession,
  loadPhoto: ((photo: ParkingPhoto) => Promise<Blob | null>) | undefined,
): Promise<File | null> {
  const photo = session.photos[0];
  if (!photo || !loadPhoto) return null;
  try {
    const blob = await loadPhoto(photo);
    if (!blob) return null;
    const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
    const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    return new File([blob], `parking.${extension}`, { type });
  } catch {
    return null;
  }
}

/** Whether a link to WhatsApp exists for this spot at all (always: the details are text). */
export const canShareOnWhatsApp = (session: ParkingSession) => Boolean(shareText(session));

/**
 * Sends the parking details on WhatsApp. On a phone that can share files, the
 * phone's own share sheet opens with the first photo and the words, so
 * WhatsApp can be picked there; otherwise WhatsApp itself opens with the words
 * ready and asks who to send them to.
 */
export async function shareWhatsApp(
  session: ParkingSession,
  loadPhoto?: (photo: ParkingPhoto) => Promise<Blob | null>,
  extras: ShareExtras = {},
): Promise<"shared" | "opened" | "cancelled"> {
  const text = shareText(session, extras);
  const phone: Navigator | undefined = typeof navigator !== "undefined" ? navigator : undefined;
  // The share sheet only works from a tap, so the photo must already be in hand;
  // fetching it first would lose the tap on some phones.
  if (phone && typeof phone.share === "function") {
    const canShareFiles = typeof phone.canShare === "function";
    const file = canShareFiles ? await photoFile(session, loadPhoto) : null;
    const files = file && phone.canShare({ files: [file] }) ? [file] : null;
    try {
      await phone.share(files ? { title: "Where I parked", text, files } : { title: "Where I parked", text });
      return "shared";
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "cancelled";
      // Any other refusal (some browsers): fall through to the WhatsApp link.
    }
  }
  window.open(whatsappUrl(session, extras), "_blank", "noopener");
  return "opened";
}
