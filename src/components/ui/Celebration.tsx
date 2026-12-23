"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Parky } from "../brand/Parky";

export interface Celebration {
  title: string;
  message?: string;
}

const CelebrationContext = createContext<(celebration: Celebration) => void>(() => {});

/** A short, happy moment after something worth it: a spot saved, a car found. */
export const useCelebrate = () => useContext(CelebrationContext);

const DURATION = 2_600;
const COLOURS = ["var(--color-blue)", "var(--color-heading)", "var(--color-success)", "var(--color-warning)", "var(--color-blue)"];

/** Confetti thrown outwards from the card, the same every time (no randomness while rendering). */
const PIECES = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.35;
  const reach = 110 + ((i * 47) % 90);
  return {
    "--x": `${Math.round(Math.cos(angle) * reach)}px`,
    "--y": `${Math.round(Math.sin(angle) * reach * 0.85 + 60)}px`,
    "--r": `${(i % 2 ? 1 : -1) * (180 + ((i * 71) % 360))}deg`,
    "--d": `${(i % 7) * 28}ms`,
    "--c": COLOURS[i % COLOURS.length],
  } as React.CSSProperties;
});

export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState<(Celebration & { key: number }) | null>(null);
  const celebrate = useCallback(
    (next: Celebration) => setShown((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 })),
    [],
  );

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), DURATION);
    return () => clearTimeout(timer);
  }, [shown]);

  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      {/* Never in the way: taps go straight through. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-0 z-60 grid place-items-center p-6">
        {shown && <div key={`scrim-${shown.key}`} aria-hidden className="celebrate-scrim absolute inset-0 bg-scrim/35" />}
        {shown && (
          <div key={shown.key} className="celebrate relative">
            <div aria-hidden className="absolute inset-0">
              {PIECES.map((style, i) => (
                <span key={i} className="confetti" style={style} />
              ))}
            </div>
            <div className="relative flex w-64 flex-col items-center rounded-[1.75rem] border border-border bg-card px-6 pt-4 pb-5 text-center shadow-overlay">
              <Parky mood="excited" className="h-32 w-36" />
              <p className="mt-2 text-xl font-bold tracking-tight">{shown.title}</p>
              {shown.message && <p className="text-sm text-text-secondary">{shown.message}</p>}
            </div>
          </div>
        )}
      </div>
    </CelebrationContext.Provider>
  );
}
