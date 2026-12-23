import { floorCode } from "@/lib/format";
import { Badge } from "../ui/Badge";

/** Bigger text for short values, smaller for long ones like "Lower Ground". */
const sizeFor = (value: string) => (value.length <= 3 ? "text-6xl" : value.length <= 5 ? "text-5xl" : "text-3xl");

function Tile({ label, value, tone }: { label: string; value: string; tone: "white" | "blue" }) {
  return (
    <div
      className={`flex min-h-32 min-w-0 flex-col items-center justify-center rounded-2xl px-2 py-4 text-center ${tone === "blue" ? "bg-primary text-white" : "bg-tile text-tile-ink"}`}
    >
      <span className={`text-xs font-bold tracking-[0.18em] uppercase ${tone === "blue" ? "" : "text-text-secondary"}`}>{label}</span>
      <span className={`mt-1 max-w-full leading-none font-extrabold tracking-tight wrap-break-word ${sizeFor(value)}`}>{value}</span>
    </div>
  );
}

/** Floor and bay, as large as possible; zone underneath. Drawn for a navy background. */
export function SpotTiles({ floor, zone, bay }: { floor: string; zone: string; bay: string }) {
  return (
    <div>
      <div role="group" aria-label="Floor and bay" className="grid grid-cols-2 gap-3">
        <Tile label="Floor" value={floorCode(floor)} tone="white" />
        <Tile label="Bay" value={bay || "–"} tone="blue" />
      </div>
      {zone && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-5 py-3">
          <span className="text-xs font-bold tracking-[0.18em] text-navy-muted uppercase">Zone / section</span>
          <span className="min-w-0 text-3xl font-extrabold wrap-break-word">{zone}</span>
        </div>
      )}
    </div>
  );
}

/** Floor/bay badges for lists and previews. */
export function SpotBadges({ floor, zone, bay }: { floor: string; zone: string; bay: string }) {
  if (!floor && !zone && !bay) {
    return <span className="text-sm text-text-secondary">No floor or bay noted</span>;
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {floor && (
        <Badge tone="navy" className="text-[0.8rem]! font-extrabold!">
          <span className="sr-only">Floor </span>
          {floorCode(floor)}
        </Badge>
      )}
      {bay && (
        <Badge tone="blue" className="text-[0.8rem]! font-extrabold!">
          Bay {bay}
        </Badge>
      )}
      {zone && <Badge>Zone {zone}</Badge>}
    </span>
  );
}
