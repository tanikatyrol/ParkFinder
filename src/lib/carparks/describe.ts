/** Plain-language labels for car park facts. Unknown stays unknown. */
import type { CarPark } from "./types";

const TYPES: Record<string, string> = {
  surface: "Surface car park",
  "multi-storey": "Multi-storey car park",
  underground: "Underground car park",
  street_side: "Roadside parking",
  lane: "Roadside parking",
  shoulder: "Roadside parking",
  layby: "Lay-by parking",
  rooftop: "Rooftop car park",
  sheds: "Covered car park",
  carports: "Covered car park",
  garage_boxes: "Garages",
  motorcycle: "Motorcycle parking",
};

export const carParkType = (c: CarPark) => TYPES[c.type ?? ""] ?? "Car park";

/** Most car parks have no name, so describe them by what's next to them. */
export function carParkTitle(c: CarPark): string {
  if (c.name) return c.name;
  if (c.near) return `${carParkType(c)} near ${c.near}`;
  return c.area ? `${carParkType(c)}, ${c.area}` : carParkType(c);
}

export function carParkSubtitle(c: CarPark): string {
  const parts = c.name ? [carParkType(c), c.near ? `near ${c.near}` : c.area] : [c.area];
  return parts.filter(Boolean).join(" · ");
}

/** Mappers write prices every way ("5 MYR", "RM 2.00"); show them the local way. */
function tidyCharge(value: string): string {
  if (/^\d+(\.\d+)?$/.test(value)) return `Listed as ${value}`;
  return value
    .replace(/(\d+(?:\.\d+)?)\s*(?:MYR|RM)\b/g, "RM$1")
    .replace(/\bRM\s+(?=\d)/g, "RM")
    .replace(/(\d+(?:\.\d+)?)\s*SGD\b/g, "S$$$1");
}

export function priceText(c: CarPark): string {
  if (c.fee === "no") return "Free";
  if (c.charge) return tidyCharge(c.charge);
  return c.fee === "yes" ? "Paid, price not recorded" : "Price not recorded";
}

const DAYS: Record<string, string> = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "public holidays" };

/** OpenStreetMap opening hours in plainer words. Unusual values pass through. */
export function hoursText(c: CarPark): string | null {
  const hours = c.hours;
  if (!hours) return null;
  if (hours === "24/7") return "Open 24 hours";
  return hours
    .replace(/^Mo-Su(,\s*PH)?\s+/, "Daily ")
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (day) => DAYS[day])
    .replace(/\s*-\s*/g, "–")
    .replace(/^sunrise–sunset$/, "Sunrise to sunset")
    .replace(/^off$/, "Closed");
}

/** How long you may stay, or null if that isn't meaningfully recorded. */
export function maxStayText(c: CarPark): string | null {
  const value = c.maxstay;
  if (!value || value === "0") return null;
  if (value === "no" || value === "unlimited") return "No limit";
  if (value === "load-unload") return "Loading and unloading only";
  // A bare number is in minutes.
  if (/^\d+$/.test(value)) return Number(value) % 60 ? `${value} minutes` : `${Number(value) / 60} hours`;
  return value;
}

const ACCESS: Record<string, string> = {
  customers: "Customers only",
  permit: "Permit holders only",
  destination: "Visitors to this place only",
  permissive: "Open to the public",
  public: "Open to the public",
  yes: "Open to the public",
};

export const accessText = (c: CarPark) => (c.access ? (ACCESS[c.access] ?? c.access) : null);

/** Restrictions worth seeing before driving there. */
export const restricted = (c: CarPark) => c.access === "customers" || c.access === "permit" || c.access === "destination";

export const isCovered = (c: CarPark) =>
  c.covered === true || ["multi-storey", "underground", "sheds", "carports", "garage_boxes"].includes(c.type ?? "");

export function formatDistance(metres: number): string {
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toFixed(metres < 9950 ? 1 : 0)} km`;
}

/** "2026-12-21" as "21 Dec 2026", whatever the phone's time zone. */
export const formatDay = (day: string) =>
  new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Straight-line distance, so allow for going round things. */
export const walkMinutes = (metres: number) => Math.max(1, Math.round(metres / 70));
