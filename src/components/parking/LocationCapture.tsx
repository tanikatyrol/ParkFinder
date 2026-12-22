"use client";

import { CircleCheck, LoaderCircle, LocateFixed, MapPinOff } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { captureLocation, geoErrorMessage, GeoError, type Coordinates, type GeoErrorCode } from "@/lib/geo";
import { Button } from "../ui/Button";
import { ParkingMap } from "./ParkingMap";

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

/** Captures GPS only when asked (automatically on a new save), with a manual fallback. */
export function LocationCapture({
  value,
  onChange,
  autoStart,
}: {
  value: Position | null;
  onChange: (position: Position | null) => void;
  autoStart: boolean;
}) {
  const [attempt, setAttempt] = useState(autoStart ? 1 : 0);
  const [locating, setLocating] = useState(autoStart);
  const [error, setError] = useState<GeoErrorCode | null>(null);

  const found = useEffectEvent((position: Coordinates) => onChange(position));

  useEffect(() => {
    if (!attempt) return;
    const capture = captureLocation();
    let active = true;
    capture.promise
      .then((position) => {
        if (!active) return;
        found(position);
        setLocating(false);
      })
      .catch((problem: unknown) => {
        if (!active) return;
        setError(problem instanceof GeoError ? problem.code : "unavailable");
        setLocating(false);
      });
    return () => {
      active = false;
      capture.cancel();
    };
  }, [attempt]);

  const start = () => {
    setError(null);
    setLocating(true);
    setAttempt((n) => n + 1);
  };

  const stop = () => {
    setLocating(false);
    setAttempt(0);
  };

  if (locating) {
    return (
      <div role="status" className="flex items-center gap-3 rounded-2xl bg-accent-50 px-4 py-3">
        <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-accent" />
        <span className="flex-1 text-sm font-medium text-accent-600">Finding your location…</span>
        <Button variant="ghost" size="sm" onClick={stop}>
          Skip
        </Button>
      </div>
    );
  }

  if (value) {
    return (
      <div>
        <div className="mb-3 flex items-center gap-3">
          <CircleCheck aria-hidden className="size-6 shrink-0 text-emerald-600" />
          <p className="font-semibold">
            GPS location saved
            {value.accuracy !== null && (
              <span className="block text-sm font-normal text-muted">
                Accurate to about {Math.max(1, Math.round(value.accuracy))} m
              </span>
            )}
          </p>
        </div>
        <ParkingMap {...value} className="h-40" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="soft" size="sm" onClick={start}>
            <LocateFixed aria-hidden className="size-4" />
            Update
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            Remove
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 flex gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <MapPinOff aria-hidden className="mt-0.5 size-4.5 shrink-0" />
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
