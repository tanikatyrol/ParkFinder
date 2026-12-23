"use client";

import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { carParkTitle } from "@/lib/carparks/describe";
import { pointOf, type Hit, type LatLon } from "@/lib/carparks/data";
import { useOnline } from "@/hooks/useOnline";

/** Fit the closest results on screen; more pins are there when zooming out. */
const FIT = 12;
const MAX_PINS = 150;

/** OpenStreetMap doesn't publish live spaces, so every ring stays grey. */
const pin = (label: string, order: number) =>
  `<span class="p-pin" data-availability="unknown" style="--i:${Math.min(order, 24)}" aria-hidden="true">${label}</span>`;

const PLACE_PIN = `<svg class="pin-drop-in" width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
<path d="M17 43C17 43 2 28 2 17a15 15 0 0 1 30 0C32 28 17 43 17 43Z" style="fill:var(--color-navy);stroke:var(--color-white)" stroke-width="2.5"/>
<circle cx="17" cy="17" r="5.5" style="fill:var(--color-white)"/></svg>`;

type Loaded = { map: LeafletMap; layer: LayerGroup; L: typeof import("leaflet") };

/** Car parks around the searched point. */
export function CarParkMap({
  origin,
  originKind,
  originLabel,
  hits,
  saved,
  selected,
  hovered,
  bottomInset = 0,
  onSelect,
  className,
}: {
  origin: LatLon;
  originKind: "me" | "place";
  originLabel: string;
  hits: Hit[];
  /** Ids of saved car parks, pinned with a star. */
  saved: Set<string>;
  selected: string | null;
  hovered?: string | null;
  /** Space at the bottom covered by the preview, kept clear of the selected pin. */
  bottomInset?: number;
  onSelect: (id: string | null) => void;
  className: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const select = useEffectEvent(onSelect);

  useEffect(() => {
    let instance: LeafletMap | null = null;
    let cancelled = false;
    void (async () => {
      const leaflet = await import("leaflet");
      const L = leaflet.default ?? leaflet;
      if (cancelled || !container.current) return;
      instance = L.map(container.current, { zoomControl: false }).setView([3.139, 101.687], 13);
      if (!L.Browser.mobile) L.control.zoom({ position: "topright" }).addTo(instance);
      instance.attributionControl.setPrefix(false);
      instance.on("click", () => select(null));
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
      setLoaded({ map: instance, layer: L.layerGroup().addTo(instance), L });
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      instance?.remove();
    };
  }, []);

  // Frame the search point and the closest results whenever the search changes.
  const frame = `${origin.latitude},${origin.longitude}:${hits.slice(0, FIT).map((h) => h.carPark.id).join()}`;
  const fit = useEffectEvent(() => {
    if (!loaded) return;
    const points: [number, number][] = [
      [origin.latitude, origin.longitude],
      ...hits.slice(0, FIT).map((h) => h.carPark.at),
    ];
    loaded.map.fitBounds(loaded.L.latLngBounds(points), { padding: [40, 40], maxZoom: 17, animate: false });
  });
  useEffect(() => fit(), [loaded, frame]);

  // Pins drop in when the results change; selecting one only restyles it.
  const starred = [...saved].sort().join();
  const pins = useEffectEvent(() => {
    if (!loaded) return;
    const { L, layer } = loaded;
    layer.clearLayers();
    markers.current.clear();
    const here =
      originKind === "me"
        ? L.divIcon({ className: "car-pin", html: '<span class="me-dot"></span>', iconSize: [44, 44], iconAnchor: [22, 22] })
        : L.divIcon({ className: "car-pin", html: PLACE_PIN, iconSize: [34, 44], iconAnchor: [17, 43] });
    L.marker([origin.latitude, origin.longitude], { icon: here, keyboard: false, zIndexOffset: -10 })
      .bindTooltip(originLabel, { direction: "top", offset: [0, originKind === "me" ? -10 : -40] })
      .addTo(layer);
    hits.slice(0, MAX_PINS).forEach(({ carPark }, order) => {
      const { latitude, longitude } = pointOf(carPark);
      const marker = L.marker([latitude, longitude], {
        title: carParkTitle(carPark),
        icon: L.divIcon({
          className: "car-pin",
          html: pin(saved.has(carPark.id) ? "★" : "P", order),
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
      })
        .on("click", () => select(carPark.id))
        .addTo(layer);
      markers.current.set(carPark.id, marker);
    });
  });
  useEffect(() => pins(), [loaded, origin.latitude, origin.longitude, originKind, originLabel, hits, starred]);

  useEffect(() => {
    for (const [id, marker] of markers.current) {
      const on = id === selected || id === hovered;
      marker.getElement()?.firstElementChild?.classList.toggle("p-pin-on", on);
      marker.setZIndexOffset(on ? 1000 : 0);
    }
  }, [loaded, hits, starred, selected, hovered]);

  // Keep the selected pin clear of the preview over the bottom of the map.
  useEffect(() => {
    const marker = selected ? markers.current.get(selected) : null;
    if (!loaded || !marker) return;
    loaded.map.panInside(marker.getLatLng(), {
      paddingTopLeft: [32, 48],
      paddingBottomRight: [32, bottomInset + 40],
    });
  }, [loaded, selected, bottomInset]);

  return (
    <div className={`relative isolate overflow-hidden rounded-card border border-border shadow-card ${className}`}>
      <div ref={container} className="size-full" role="region" aria-label="Map of car parks" />
      {(!online || failed) && (
        <p className="absolute inset-x-2 top-2 z-1000 rounded-xl border border-border bg-card/95 px-3 py-2 text-xs font-medium text-text-secondary">
          {online ? "The map couldn't load." : "Map pictures need internet."} The list still works.
        </p>
      )}
    </div>
  );
}
