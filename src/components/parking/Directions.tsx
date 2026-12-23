"use client";

import { Car, Footprints } from "lucide-react";
import { mapsLinks, type TravelMode } from "@/lib/geo";
import { useAppleDevice } from "@/lib/install";
import { buttonClass } from "../ui/Button";

/** Hands navigation to the maps apps people already use. */
export function Directions({ latitude, longitude, mode }: { latitude: number; longitude: number; mode: TravelMode }) {
  const apple = useAppleDevice();
  const links = mapsLinks(latitude, longitude, mode);
  const apps = [
    { name: "Google Maps", href: links.google },
    ...(mode === "driving" ? [{ name: "Waze", href: links.waze }] : []),
    ...(apple ? [{ name: "Apple Maps", href: links.apple }] : []),
  ];
  const Icon = mode === "walking" ? Footprints : Car;
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-text-secondary">
        <Icon aria-hidden className="size-4" />
        {mode === "walking" ? "Walk there with" : "Drive there with"}
      </p>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {apps.map((app, i) => (
          <a
            key={app.name}
            href={app.href}
            target="_blank"
            rel="noreferrer"
            className={buttonClass(i ? "secondary" : "soft", "md", "px-2! whitespace-nowrap")}
          >
            {app.name}
          </a>
        ))}
      </div>
    </div>
  );
}
