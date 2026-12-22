import { floorCode } from "@/lib/format";

/** Bigger text for short values, smaller for long ones like "Lower Ground". */
const sizeFor = (value: string) =>
  value.length <= 3 ? "text-6xl" : value.length <= 5 ? "text-5xl" : "text-3xl";

function Tile({ label, value, tone }: { label: string; value: string; tone: "navy" | "accent" }) {
  return (
    <div
      className={`flex min-h-32 min-w-0 flex-col items-center justify-center rounded-3xl px-2 py-4 text-center text-white ${tone === "navy" ? "bg-navy-900" : "bg-accent"}`}
    >
      <span className="text-xs font-bold tracking-[0.18em] text-white/90 uppercase">{label}</span>
      <span className={`mt-1 max-w-full font-extrabold leading-none tracking-tight wrap-break-word ${sizeFor(value)}`}>
        {value}
      </span>
    </div>
  );
}

/** Floor and bay, as large as possible; zone underneath. */
export function SpotTiles({ floor, zone, bay }: { floor: string; zone: string; bay: string }) {
  return (
    <div>
      <div role="group" aria-label="Floor and bay" className="grid grid-cols-2 gap-3">
        <Tile label="Floor" value={floorCode(floor)} tone="navy" />
        <Tile label="Bay" value={bay || "–"} tone="accent" />
      </div>
      {zone && (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-white px-5 py-3 shadow-card">
          <span className="text-xs font-bold tracking-[0.18em] text-muted uppercase">Zone / section</span>
          <span className="text-3xl font-extrabold text-navy-900">{zone}</span>
        </div>
      )}
    </div>
  );
}

/** Floor/bay badges for lists and previews; `large` for the current spot. */
export function SpotBadges({
  floor,
  zone,
  bay,
  large,
  onDark,
}: {
  floor: string;
  zone: string;
  bay: string;
  large?: boolean;
  onDark?: boolean;
}) {
  if (!floor && !zone && !bay) {
    return <span className={`text-sm ${onDark ? "text-navy-100" : "text-muted"}`}>No floor or bay noted</span>;
  }
  const size = large ? "px-2.5 py-1 text-xl leading-tight" : "px-2 py-0.5 text-sm";
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {floor && (
        <span className={`rounded-lg font-extrabold ${onDark ? "bg-white text-navy-900" : "bg-navy-900 text-white"} ${size}`}>
          <span className="sr-only">Floor </span>
          {floorCode(floor)}
        </span>
      )}
      {bay && (
        <span className={`rounded-lg font-extrabold ${large ? "bg-accent text-white" : "bg-accent-50 text-accent-600"} ${size}`}>
          Bay {bay}
        </span>
      )}
      {zone && <span className={`rounded-lg bg-navy-50 font-semibold text-navy-700 ${large ? "px-2 py-1 text-sm" : size}`}>Zone {zone}</span>}
    </span>
  );
}
