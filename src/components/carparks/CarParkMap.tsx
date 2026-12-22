"use client";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { carParkTitle } from "@/lib/carparks/describe";
import { pointOf, type Hit, type LatLon } from "@/lib/carparks/data";
import { useOnline } from "@/hooks/useOnline";

/** Fit the closest results on screen; more pins are there when zooming out. */
const FIT = 12;
const MAX_PINS = 150;

const pin = (selected: boolean) =>
  `<span class="p-pin${selected ? " p-pin-on" : ""}" aria-hidden="true">P</span>`;

/** Car parks around the searched point. */
export function CarParkMap({
  origin,
  originLabel,
  hits,
  selected,
  onSelect,
  className,
}: {
  origin: LatLon;
  originLabel: string;
  hits: Hit[];
  selected: string | null;
  onSelect: (id: string) => void;
  className: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const [failed, setFailed] = useState(false);
  const [map, setMap] = useState<{ map: LeafletMap; layer: LayerGroup; L: typeof import("leaflet") } | null>(null);
  const select = useEffectEvent(onSelect);

  useEffect(() => {
    let instance: LeafletMap | null = null;
    let cancelled = false;
    void (async () => {
      const leaflet = await import("leaflet");
      const L = leaflet.default ?? leaflet;
      if (cancelled || !container.current) return;
      instance = L.map(container.current, { zoomControl: !L.Browser.mobile }).setView([3.139, 101.687], 13);
      instance.attributionControl.setPrefix(false);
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
        .addTo(instance);
      setMap({ map: instance, layer: L.layerGroup().addTo(instance), L });
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      instance?.remove();
    };
  }, []);

  // Frame the search point and the closest results whenever the search changes.
  const frame = `${origin.latitude},${origin.longitude}:${hits.slice(0, FIT).map((h) => h.carPark.id).join()}`;
  const fit = useEffectEvent(() => {
    if (!map) return;
    const points: [number, number][] = [
      [origin.latitude, origin.longitude],
      ...hits.slice(0, FIT).map((h) => h.carPark.at),
    ];
    map.map.fitBounds(map.L.latLngBounds(points), { padding: [32, 32], maxZoom: 17, animate: false });
  });
  useEffect(() => fit(), [map, frame]);

  useEffect(() => {
    if (!map) return;
    const { L, layer } = map;
    layer.clearLayers();
    L.circleMarker([origin.latitude, origin.longitude], {
      radius: 9,
      weight: 3,
      fillOpacity: 1,
      className: "map-point",
    })
      .bindTooltip(originLabel)
      .addTo(layer);
    for (const { carPark } of hits.slice(0, MAX_PINS)) {
      const on = carPark.id === selected;
      const { latitude, longitude } = pointOf(carPark);
      L.marker([latitude, longitude], {
        title: carParkTitle(carPark),
        zIndexOffset: on ? 1000 : 0,
        icon: L.divIcon({ className: "car-pin", html: pin(on), iconSize: [44, 44], iconAnchor: [22, 22] }),
      })
        .on("click", () => select(carPark.id))
        .addTo(layer);
    }
  }, [map, origin.latitude, origin.longitude, originLabel, hits, selected]);

  return (
    <div className={`relative isolate overflow-hidden rounded-3xl border border-border-subtle ${className}`}>
      <div ref={container} className="size-full" role="region" aria-label="Map of car parks" />
      {(!online || failed) && (
        <p className="absolute inset-x-2 top-2 z-1000 rounded-xl border border-border bg-elevated/95 px-3 py-2 text-xs font-medium text-text-secondary">
          {online ? "The map couldn't load." : "Map pictures need internet."} The list still works.
        </p>
      )}
    </div>
  );
}
