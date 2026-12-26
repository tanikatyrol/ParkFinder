"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { useReadAloud } from "@/hooks/useReadAloud";
import { spokenSpot } from "@/lib/format";
import type { LocalSession } from "@/lib/types";

/**
 * "Read aloud": speaks where the car is, for anyone who finds small text
 * tiring to read. Hidden where the browser has no voice.
 */
export function ReadAloudButton({
  session,
  own,
  tone = "onPage",
}: {
  session: LocalSession;
  /** False when someone else saved the spot. */
  own: boolean;
  /** "onNavy": on the navy card, as a square icon button. "plain": text on a card. */
  tone?: "onPage" | "onNavy" | "plain";
}) {
  const voice = useReadAloud();
  const now = useNow();
  if (!voice.supported) return null;
  const label = voice.speaking ? "Stop reading aloud" : "Read aloud where my car is";
  const speak = () => voice.toggle(spokenSpot(session, { now: now || Date.now(), own }));
  const Icon = voice.speaking ? VolumeX : Volume2;

  if (tone === "onNavy") {
    return (
      <button
        type="button"
        aria-pressed={voice.speaking}
        aria-label={label}
        onClick={speak}
        className={`grid min-h-14 min-w-14 place-items-center rounded-2xl transition active:scale-[0.98] ${
          voice.speaking ? "bg-white text-[#142d4e]" : "bg-white/12 text-white hover:bg-white/20"
        }`}
      >
        <Icon aria-hidden className="size-6" />
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={voice.speaking}
      onClick={speak}
      className={`flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl px-4 text-lg font-extrabold transition active:scale-[0.98] ${
        tone === "plain" ? "text-link hover:bg-blue-light" : "bg-blue-light text-link hover:bg-blue/15"
      }`}
    >
      <Icon aria-hidden className="size-6 shrink-0" />
      {voice.speaking ? "Stop reading" : "Read aloud"}
    </button>
  );
}
