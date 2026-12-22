import { floorCode } from "@/lib/format";

/** Bigger text for short values, smaller for long ones like "Lower Ground". */
const sizeFor = (value: string) =>
  value.length <= 3 ? "text-6xl" : value.length <= 5 ? "text-5xl" : "text-3xl";

function Tile({ label, value, tone }: { label: string; value: string; tone: "plain" | "primary" }) {
  const primary = tone === "primary";
  return (
    <div
      className={`flex min-h-32 min-w-0 flex-col items-center justify-center rounded-3xl border px-2 py-4 text-center ${primary ? "border-primary bg-primary text-on-primary" : "border-border bg-elevated"}`}
    >
      <span className={`text-xs font-bold tracking-[0.18em] uppercase ${primary ? "" : "text-text-secondary"}`}>{label}</span>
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
        <Tile label="Floor" value={floorCode(floor)} tone="plain" />
        <Tile label="Bay" value={bay || "–"} tone="primary" />
      </div>
      {zone && (
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-border-subtle bg-card px-5 py-3">
          <span className="text-xs font-bold tracking-[0.18em] text-text-secondary uppercase">Zone / section</span>
          <span className="text-3xl font-extrabold">{zone}</span>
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
}: {
  floor: string;
  zone: string;
  bay: string;
  large?: boolean;
}) {
  if (!floor && !zone && !bay) {
    return <span className="text-sm text-text-secondary">No floor or bay noted</span>;
  }
  const size = large ? "px-2.5 py-1 text-xl leading-tight" : "px-2 py-0.5 text-sm";
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {floor && (
        <span className={`rounded-lg bg-text font-extrabold text-background ${size}`}>
          <span className="sr-only">Floor </span>
          {floorCode(floor)}
        </span>
      )}
      {bay && (
        <span className={`rounded-lg font-extrabold ${large ? "bg-primary text-on-primary" : "bg-primary/15 text-primary"} ${size}`}>
          Bay {bay}
        </span>
      )}
      {zone && <span className={`rounded-lg bg-elevated font-semibold text-text-secondary ${large ? "px-2 py-1 text-sm" : size}`}>Zone {zone}</span>}
    </span>
  );
}
