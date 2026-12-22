export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export type GeoErrorCode = "denied" | "unavailable" | "timeout" | "unsupported";

export class GeoError extends Error {
  constructor(public code: GeoErrorCode) {
    super(code);
  }
}

export const geoErrorMessage: Record<GeoErrorCode, string> = {
  denied: "Location access is off. Allow it in your browser's site settings, or just add the floor and bay below.",
  unavailable: "No GPS signal here (common indoors). Add the place name and floor below.",
  timeout: "Finding your location took too long. Try again, or fill in the details below.",
  unsupported: "This browser can't share your location. Fill in the details below.",
};

export async function geolocationPermission(): Promise<PermissionState | "unknown"> {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "unknown";
  }
}

/**
 * Watches the GPS for a few seconds and keeps the most accurate fix, which is
 * noticeably better than the first reading phones usually return. `onProgress`
 * hands over each better fix straight away, so nothing waits for the best one.
 */
export function captureLocation({
  maxWaitMs = 10_000,
  goodEnoughMeters = 20,
  onProgress,
}: { maxWaitMs?: number; goodEnoughMeters?: number; onProgress?: (fix: Coordinates) => void } = {}) {
  let cancel = () => {};
  const promise = new Promise<Coordinates>((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new GeoError("unsupported"));
      return;
    }
    let best: Coordinates | null = null;
    let done = false;
    let watchId: number | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const finish = (error?: GeoError) => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (best) resolve(best);
      else reject(error ?? new GeoError("timeout"));
    };
    cancel = () => finish(new GeoError("timeout"));

    watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!best || coords.accuracy < best.accuracy) {
          best = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
          onProgress?.(best);
        }
        if (coords.accuracy <= goodEnoughMeters) finish();
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) finish(new GeoError("denied"));
        else if (!best) finish(new GeoError(error.code === error.TIMEOUT ? "timeout" : "unavailable"));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    // Settle with the best fix after a short wait; give up entirely after 20s.
    timers.push(setTimeout(() => best && finish(), maxWaitMs));
    timers.push(setTimeout(() => finish(), 20_000));
  });
  return { promise, cancel: () => cancel() };
}

export type TravelMode = "walking" | "driving";

export function mapsLinks(latitude: number, longitude: number, mode: TravelMode = "walking") {
  const point = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=${mode}`,
    apple: `https://maps.apple.com/?daddr=${point}&dirflg=${mode === "walking" ? "w" : "d"}`,
    /** Waze has no walking mode: only offer it for driving. */
    waze: `https://waze.com/ul?ll=${encodeURIComponent(point)}&navigate=yes`,
    pin: `https://www.google.com/maps/search/?api=1&query=${point}`,
  };
}

/** Straight-line distance in metres (haversine). */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Previously used place names, nearest first when we know where we are. */
export function suggestPlaces(
  history: { parkingLocation: string; latitude: number | null; longitude: number | null }[],
  here: { latitude: number; longitude: number } | null,
  limit = 3,
): { name: string; nearby: boolean }[] {
  const places = new Map<string, { name: string; distance: number }>();
  for (const item of history) {
    const name = item.parkingLocation.trim();
    if (!name) continue;
    const distance =
      here && item.latitude !== null && item.longitude !== null
        ? distanceMeters(here, { latitude: item.latitude, longitude: item.longitude })
        : Infinity;
    const known = places.get(name.toLowerCase());
    if (!known) places.set(name.toLowerCase(), { name, distance });
    else known.distance = Math.min(known.distance, distance);
  }
  return [...places.values()]
    .sort((a, b) => a.distance - b.distance || 0)
    .slice(0, limit)
    .map((p) => ({ name: p.name, nearby: p.distance <= 250 }));
}
