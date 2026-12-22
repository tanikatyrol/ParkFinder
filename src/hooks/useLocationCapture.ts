"use client";

import { useEffect, useRef, useState } from "react";
import { captureLocation, GeoError, type GeoErrorCode } from "@/lib/geo";

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

/**
 * GPS for the parking form: captured only when asked (automatically on a new
 * save), usable from the first fix, and improved while the driver keeps typing.
 */
export function useLocationCapture(initial: Position | null, autoStart: boolean) {
  const [position, setPosition] = useState(initial);
  const [attempt, setAttempt] = useState(autoStart ? 1 : 0);
  const [locating, setLocating] = useState(autoStart);
  const [error, setError] = useState<GeoErrorCode | null>(null);
  /** The same value as `position`, readable by a save that is already waiting. */
  const latest = useRef(initial);
  const waiting = useRef(new Set<() => void>());

  const release = () => {
    for (const done of [...waiting.current]) done();
  };

  useEffect(() => {
    if (!attempt) return;
    let active = true;
    const capture = captureLocation({
      onProgress: (fix) => {
        if (!active) return;
        latest.current = fix;
        setPosition(fix);
        release();
      },
    });
    capture.promise
      .catch((problem: unknown) => {
        if (active) setError(problem instanceof GeoError ? problem.code : "unavailable");
      })
      .finally(() => {
        if (!active) return;
        setLocating(false);
        release();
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

  /** Stops listening and keeps whatever fix there is. */
  const stop = () => {
    setLocating(false);
    setAttempt(0);
    release();
  };

  const remove = () => {
    latest.current = null;
    setPosition(null);
    setError(null);
    stop();
  };

  /** The position, waiting up to `ms` for a first fix if one is still on its way. */
  const waitForFix = (ms: number) =>
    new Promise<Position | null>((resolve) => {
      if (latest.current || !locating) return resolve(latest.current);
      const done = () => {
        clearTimeout(timer);
        waiting.current.delete(done);
        resolve(latest.current);
      };
      const timer = setTimeout(done, ms);
      waiting.current.add(done);
    });

  return { position, locating, error, start, stop, remove, waitForFix };
}

export type LocationState = ReturnType<typeof useLocationCapture>;
