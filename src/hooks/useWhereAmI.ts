"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { captureLocation, GeoError, geoErrorMessage, geolocationPermission, type Coordinates } from "@/lib/geo";

/**
 * Your position, for showing how far away something is. Looks straight away
 * if location is already allowed; otherwise only when `locate` is called.
 */
export function useWhereAmI(enabled: boolean) {
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const capture = useRef<{ cancel: () => void } | null>(null);

  const locate = () => {
    capture.current?.cancel();
    setError(null);
    setLocating(true);
    const request = captureLocation({ onProgress: (fix) => capture.current === request && setPosition(fix) });
    capture.current = request;
    request.promise
      .catch((problem: unknown) => {
        if (capture.current === request) setError(geoErrorMessage[problem instanceof GeoError ? problem.code : "unavailable"]);
      })
      .finally(() => {
        if (capture.current === request) setLocating(false);
      });
  };

  const autoLocate = useEffectEvent((active: () => boolean) => {
    void geolocationPermission().then((state) => {
      if (state === "granted" && active()) locate();
    });
  });

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    autoLocate(() => active);
    return () => {
      active = false;
      const request = capture.current;
      capture.current = null;
      request?.cancel();
    };
  }, [enabled]);

  return { position, locating, error, locate };
}
