"use client";

import { CircleCheck, LoaderCircle, LocateFixed, MapPinOff } from "lucide-react";
import type { LocationState } from "@/hooks/useLocationCapture";
import { geoErrorMessage } from "@/lib/geo";
import { Button } from "../ui/Button";
import { ParkingMap } from "./ParkingMap";

/** Beyond this the fix says which building you're at, not where in it. */
const ROUGH_METRES = 100;

/** The GPS part of the parking form, with a manual fallback when it fails. */
export function LocationCapture({ location }: { location: LocationState }) {
  const { position, locating, error, start, stop, remove } = location;

  if (position) {
    const accuracy = position.accuracy === null ? null : Math.max(1, Math.round(position.accuracy));
    return (
      <div>
        <div role="status" className="mb-3 flex items-center gap-3">
          {locating ? (
            <LoaderCircle aria-hidden className="size-6 shrink-0 animate-spin text-primary" />
          ) : (
            <CircleCheck aria-hidden className="size-6 shrink-0 text-success" />
          )}
          <p className="font-semibold">
            {locating ? "Location found, improving…" : "GPS location ready"}
            {accuracy !== null && (
              <span className="block text-sm font-normal text-text-secondary">Accurate to about {accuracy} m</span>
            )}
          </p>
        </div>
        {!locating && accuracy !== null && accuracy > ROUGH_METRES && (
          <p className="mb-3 rounded-2xl bg-warning/10 px-4 py-3 text-sm ring-1 ring-warning/30">
            This is only a rough position. Add the floor and bay or a photo so you can find your car.
          </p>
        )}
        <ParkingMap {...position} className="h-40" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="soft" size="sm" onClick={locating ? stop : start}>
            {!locating && <LocateFixed aria-hidden className="size-4" />}
            {locating ? "Use this" : "Update"}
          </Button>
          <Button variant="ghost" size="sm" onClick={remove}>
            Remove
          </Button>
        </div>
        {error && !locating && (
          <p role="alert" className="mt-2 rounded-2xl bg-warning/10 px-4 py-3 text-sm ring-1 ring-warning/30">
            Couldn&apos;t get a new position, so the earlier one is unchanged.
          </p>
        )}
      </div>
    );
  }

  if (locating) {
    return (
      <div role="status" className="flex items-center gap-3 rounded-2xl bg-primary/10 px-4 py-3">
        <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-primary" />
        <span className="flex-1 text-sm font-medium text-primary">Finding your location…</span>
        <Button variant="ghost" size="sm" onClick={stop}>
          Skip
        </Button>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 flex gap-2.5 rounded-2xl bg-warning/10 px-4 py-3 text-sm ring-1 ring-warning/30">
          <MapPinOff aria-hidden className="mt-0.5 size-4.5 shrink-0 text-warning" />
          {geoErrorMessage[error]}
        </p>
      )}
      <Button variant="soft" className="w-full" onClick={start}>
        <LocateFixed aria-hidden className="size-5" />
        {error ? "Try GPS again" : "Add my GPS location"}
      </Button>
    </div>
  );
}
