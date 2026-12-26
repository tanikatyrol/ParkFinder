"use client";

import { shareWhatsApp, type ShareExtras } from "@/lib/share";
import type { LocalSession } from "@/lib/types";
import { useParking } from "../providers/ParkingProvider";
import { useToast } from "../ui/Toast";
import { useVehicles } from "../vehicles/useVehicles";

/** "My car · WXY 1234", when it helps a family member recognise which car it is. */
export function shareExtras(session: LocalSession, vehicle: { name: string; plate: string } | null | undefined): ShareExtras {
  return { vehicle: vehicle?.name ?? null, plate: vehicle?.plate ?? null };
}

/** Sends the parking details on WhatsApp: "Tell the family". */
export async function sendOnWhatsApp(
  session: LocalSession,
  loadPhoto: (sessionId: string, photo: { id: string; storagePath: string | null }) => Promise<Blob | null>,
  extras: ShareExtras,
  toast: (message: string, tone?: "success" | "error" | "info") => void,
) {
  try {
    const result = await shareWhatsApp(session, (photo) => loadPhoto(session.id, photo), extras);
    if (result === "opened") toast("WhatsApp is open with your parking details", "info");
  } catch {
    toast("Couldn't open WhatsApp. Try Share instead.", "error");
  }
}

/** The name and plate of a record's vehicle, when there's more than one. */
export function useShareExtras(session: LocalSession): ShareExtras {
  const { several, choiceFor } = useVehicles();
  return shareExtras(session, several ? choiceFor(session) : null);
}

const tones = {
  /** On the navy card: a light button. */
  onNavy: "bg-white text-[#0b6e5f] hover:bg-blue-light",
  /** On the page: WhatsApp's green. */
  onPage: "bg-[#0b6e5f] text-white hover:bg-[#095b4f]",
};

function WhatsAppMark() {
  // A speech bubble with a phone in it, drawn here so it stays crisp in large text.
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 shrink-0" fill="currentColor">
      <path d="M12 2a9.9 9.9 0 0 0-8.6 14.8L2 22l5.3-1.4A9.9 9.9 0 1 0 12 2Zm0 18.1c-1.5 0-2.9-.4-4.1-1.1l-.3-.2-3.1.8.8-3-.2-.3a8.2 8.2 0 1 1 6.9 3.8Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8.9c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.3.2-.5.6-1 .1-.2.1-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.8.8-1 1.9-.6 3.2.7 2.2 2.9 4.4 5.6 5.2 1.3.4 2.2.3 2.9-.2.5-.4.8-1.1.9-1.5.1-.3 0-.4-.1-.5Z" />
    </svg>
  );
}

/** "Tell the family": sends where the car is on WhatsApp, in one tap. */
export function WhatsAppAction({ session, tone = "onPage" }: { session: LocalSession; tone?: keyof typeof tones }) {
  const { loadPhoto } = useParking();
  const toast = useToast();
  const extras = useShareExtras(session);
  return (
    <button
      type="button"
      onClick={() => void sendOnWhatsApp(session, loadPhoto, extras, toast)}
      className={`flex min-h-14 min-w-0 items-center justify-center gap-2.5 rounded-2xl px-3 text-lg font-extrabold transition active:scale-[0.98] ${tones[tone]}`}
    >
      <WhatsAppMark />
      <span className="truncate">Tell the family</span>
    </button>
  );
}
