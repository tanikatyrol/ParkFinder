/** Plain-language labels for car park facts. Unknown stays unknown. */
import { intlNow, pluralNow, tNow } from "../i18n/store";
import type { MessageKey } from "../i18n/messages";
import type { CarPark } from "./types";

const TYPES: Record<string, MessageKey> = {
  surface: "carpark.type.surface",
  "multi-storey": "carpark.type.multistorey",
  underground: "carpark.type.underground",
  street_side: "carpark.type.roadside",
  lane: "carpark.type.roadside",
  shoulder: "carpark.type.roadside",
  layby: "carpark.type.layby",
  rooftop: "carpark.type.rooftop",
  sheds: "carpark.type.covered",
  carports: "carpark.type.covered",
  garage_boxes: "carpark.type.garages",
  motorcycle: "carpark.type.motorcycle",
};

export const carParkType = (c: CarPark) => tNow(TYPES[c.type ?? ""] ?? "carpark.type.generic");

/** Most car parks have no name, so describe them by what's next to them. */
export function carParkTitle(c: CarPark): string {
  if (c.name) return c.name;
  if (c.near) return tNow("carpark.titleNear", { type: carParkType(c), near: c.near });
  return c.area ? tNow("carpark.titleArea", { type: carParkType(c), area: c.area }) : carParkType(c);
}

export function carParkSubtitle(c: CarPark): string {
  const parts = c.name ? [carParkType(c), c.near ? tNow("carpark.near", { near: c.near }) : c.area] : [c.area];
  return parts.filter(Boolean).join(" · ");
}

/** Mappers write prices every way ("5 MYR", "RM 2.00"); show them the local way. */
function tidyCharge(value: string): string {
  if (/^\d+(\.\d+)?$/.test(value)) return tNow("carpark.listed", { value });
  return value
    .replace(/(\d+(?:\.\d+)?)\s*(?:MYR|RM)\b/g, "RM$1")
    .replace(/\bRM\s+(?=\d)/g, "RM")
    .replace(/(\d+(?:\.\d+)?)\s*SGD\b/g, "S$$$1");
}

export function priceText(c: CarPark): string {
  if (c.fee === "no") return tNow("carpark.free");
  if (c.charge) return tidyCharge(c.charge);
  return tNow(c.fee === "yes" ? "carpark.paidUnknown" : "carpark.priceUnknown");
}

const DAYS: Record<string, MessageKey> = {
  Mo: "carpark.day.Mo",
  Tu: "carpark.day.Tu",
  We: "carpark.day.We",
  Th: "carpark.day.Th",
  Fr: "carpark.day.Fr",
  Sa: "carpark.day.Sa",
  Su: "carpark.day.Su",
  PH: "carpark.day.PH",
};

/** OpenStreetMap opening hours in plainer words. Unusual values pass through. */
export function hoursText(c: CarPark): string | null {
  const hours = c.hours;
  if (!hours) return null;
  if (hours === "24/7") return tNow("carpark.open24");
  return hours
    .replace(/^Mo-Su(,\s*PH)?\s+/, `${tNow("carpark.daily")} `)
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (day) => tNow(DAYS[day]))
    .replace(/\s*-\s*/g, "–")
    .replace(/^sunrise–sunset$/, tNow("carpark.sunrise"))
    .replace(/^off$/, tNow("carpark.closed"));
}

/** How long you may stay, or null if that isn't meaningfully recorded. */
export function maxStayText(c: CarPark): string | null {
  const value = c.maxstay;
  if (!value || value === "0") return null;
  if (value === "no" || value === "unlimited") return tNow("carpark.noLimit");
  if (value === "load-unload") return tNow("carpark.loadingOnly");
  // A bare number is in minutes.
  if (/^\d+$/.test(value)) {
    return Number(value) % 60 ? pluralNow("format.minute", Number(value)) : pluralNow("format.hour", Number(value) / 60);
  }
  return value;
}

const ACCESS: Record<string, MessageKey> = {
  customers: "carpark.access.customers",
  permit: "carpark.access.permit",
  destination: "carpark.access.destination",
  permissive: "carpark.access.public",
  public: "carpark.access.public",
  yes: "carpark.access.public",
};

export const accessText = (c: CarPark) => (c.access ? (ACCESS[c.access] ? tNow(ACCESS[c.access]) : c.access) : null);

/** Restrictions worth seeing before driving there. */
export const restricted = (c: CarPark) => c.access === "customers" || c.access === "permit" || c.access === "destination";

export const isCovered = (c: CarPark) =>
  c.covered === true || ["multi-storey", "underground", "sheds", "carports", "garage_boxes"].includes(c.type ?? "");

export function formatDistance(metres: number): string {
  if (metres < 995) return tNow("format.metres", { n: Math.max(10, Math.round(metres / 10) * 10) });
  return tNow("format.kilometres", { n: (metres / 1000).toFixed(metres < 9950 ? 1 : 0) });
}

/** "2026-12-21" as "21 Dec 2026", whatever the phone's time zone. */
export const formatDay = (day: string) =>
  new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString(intlNow(), { day: "numeric", month: "short", year: "numeric" });

/** Straight-line distance, so allow for going round things. */
export const walkMinutes = (metres: number) => Math.max(1, Math.round(metres / 70));
