"use client";

import type { Map as LeafletMap } from "leaflet";
import { WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useOnline } from "@/hooks/useOnline";

const CAR_PIN = `<svg class="pin-drop-in" width="46" height="56" viewBox="0 0 44 54" aria-hidden="true">
<path d="M22 53C22 53 3 35 3 21A19 19 0 0 1 41 21C41 35 22 53 22 53Z" style="fill:var(--color-blue);stroke:var(--color-white)" stroke-width="3"/>
<g fill="none" style="stroke:var(--color-white)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" transform="translate(10 9)">
<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
<circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></g></svg>`;

const P_PIN = `<span class="p-pin p-pin-on" aria-hidden="true">P</span>`;

export function ParkingMap({
  latitude,
  longitude,
  accuracy,
  className = "h-56",
  carPark = false,
  pinTitle = carPark ? "Car park" : "Your car",
  label = "Map showing where your car is parked",
  offlineNote = "Map pictures need internet — your car's position is still saved.",
  you,
}: {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  className?: string;
  pinTitle?: string;
  /** The pin marks a car park, not your car. */
  carPark?: boolean;
  label?: string;
  offlineNote?: string;
  /** Where you are now, to show both on one map. */
  you?: { latitude: number; longitude: number } | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const point = useRef({ latitude, longitude, accuracy, you });
  const [failed, setFailed] = useState(false);
  const title = useRef(pinTitle);
  const isCarPark = useRef(carPark);
  /** Moves the pin without rebuilding the map, e.g. while GPS accuracy improves. */
  const move = useRef<() => void>(null);

  useEffect(() => {
    let map: LeafletMap | null = null;
    let cancelled = false;
    const draw = async () => {
      const leaflet = await import("leaflet");
      const L = leaflet.default ?? leaflet;
      if (cancelled || !container.current) return;
      map = L.map(container.current, {
        zoom: 17,
        center: [point.current.latitude, point.current.longitude],
        scrollWheelZoom: false,
        // Let one finger scroll the page on phones; pinch still zooms.
        dragging: !L.Browser.mobile,
        zoomControl: !L.Browser.mobile,
      });
      map.attributionControl.setPrefix(false);
      let pictured = false;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      })
        .on("tileload", () => {
          pictured = true;
          setFailed(false);
        })
        .on("tileerror", () => !pictured && setFailed(true))
        .addTo(map);
      const me = L.marker([0, 0], {
        keyboard: false,
        icon: L.divIcon({ className: "car-pin", html: '<span class="me-dot"></span>', iconSize: [44, 44], iconAnchor: [22, 22] }),
      }).bindTooltip("You", { direction: "top", offset: [0, -10] });
      // A straight dashed line between you and your car. Not a route.
      const line = L.polyline([], { weight: 4, interactive: false, className: "map-link" });
      const circle = L.circle([0, 0], { radius: 0, weight: 1, fillOpacity: 0.1, className: "map-accuracy" });
      const marker = L.marker([0, 0], {
        title: title.current,
        icon: isCarPark.current
          ? L.divIcon({ className: "car-pin", html: P_PIN, iconSize: [44, 44], iconAnchor: [22, 22] })
          : L.divIcon({ className: "car-pin", html: CAR_PIN, iconSize: [46, 56], iconAnchor: [23, 55] }),
      });
      move.current = () => {
        const { latitude, longitude, accuracy, you } = point.current;
        if (you) {
          me.setLatLng([you.latitude, you.longitude]).addTo(map!);
          line
            .setLatLngs([
              [you.latitude, you.longitude],
              [latitude, longitude],
            ])
            .addTo(map!);
          // Extra room at the top, where the "map couldn't load" note sits.
          map?.fitBounds([[latitude, longitude], [you.latitude, you.longitude]], {
            paddingTopLeft: [36, 72],
            paddingBottomRight: [36, 36],
            maxZoom: 18,
            animate: false,
          });
        } else {
          me.remove();
          line.remove();
          map?.setView([latitude, longitude], map.getZoom(), { animate: false });
        }
        marker.setLatLng([latitude, longitude]).addTo(map!);
        if (accuracy && accuracy > 15) circle.setLatLng([latitude, longitude]).setRadius(accuracy).addTo(map!);
        else circle.remove();
      };
      move.current();
    };
    // The map code itself didn't download.
    draw().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      move.current = null;
      map?.remove();
    };
  }, []);

  const youLat = you?.latitude;
  const youLon = you?.longitude;
  useEffect(() => {
    const you = youLat === undefined || youLon === undefined ? null : { latitude: youLat, longitude: youLon };
    point.current = { latitude, longitude, accuracy, you };
    move.current?.();
  }, [latitude, longitude, accuracy, youLat, youLon]);

  return (
    <div className={`relative isolate overflow-hidden rounded-2xl border border-border ${className}`}>
      <div ref={container} className="size-full" role="region" aria-label={label} />
      {(!online || failed) && (
        <div className="absolute inset-x-2 top-2 z-1000 flex items-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 text-xs font-medium text-text-secondary">
          <WifiOff aria-hidden className="size-4 shrink-0 text-warning-ink" />
          {online ? "The map couldn't load. Directions still work." : offlineNote}
        </div>
      )}
    </div>
  );
}
