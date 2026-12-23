"use client";

import { Ellipsis, ShieldAlert } from "lucide-react";
import { useId } from "react";
import { useInstall } from "@/lib/install";
import { notNow, useNotNow } from "@/lib/keep-spots";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";

/**
 * For iPhone users in the browser while accounts are off: Safari can delete
 * their saved spots, and adding the app to the Home Screen prevents it.
 */
export function KeepSpotsNotice({ className = "" }: { className?: string }) {
  const { mode, ready, current, sessions } = useParking();
  const { platform } = useInstall();
  const hidden = useNotNow();
  const titleId = useId();
  if (hidden || !ready || platform !== "ios" || mode !== "local") return null;

  return (
    <section aria-labelledby={titleId} className={`rounded-card border border-blue/30 bg-blue-light p-4 ${className}`}>
      <h2 id={titleId} className="flex items-center gap-2.5 font-bold">
        <ShieldAlert aria-hidden className="size-5 shrink-0 text-primary" />
        Keep your saved spots safe
      </h2>
      <p className="mt-2 text-sm text-text-secondary">
        Safari can delete them if you don&apos;t open ParkFinder for about a week. Adding it to your Home Screen stops
        that.
      </p>
      <p className="mt-2 text-sm">
        In Safari, tap <b>Share</b> (on newer iPhones, <Ellipsis aria-label="the three dots" className="inline size-4" />{" "}
        first), then <b>Add to Home Screen</b>.
      </p>
      {/* The Home Screen version has its own, empty storage. */}
      <p className="mt-2 text-sm text-text-secondary">
        {current
          ? "Do this after you've found your car, as your current spot won't appear there. Until then, open ParkFinder every few days."
          : sessions.length
            ? "Spots you've already saved stay in Safari and won't appear there."
            : "Do this before you save your first spot."}
      </p>
      <div className="mt-1 -mb-2 flex justify-end">
        <Button variant="ghost" size="sm" onClick={notNow}>
          Not now
        </Button>
      </div>
    </section>
  );
}
