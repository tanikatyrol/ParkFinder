const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "2 hours and 15 minutes" — used in "You parked your car … ago." */
export function spokenDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < MINUTE) return "less than a minute";
  if (safe < HOUR) return plural(Math.floor(safe / MINUTE), "minute");
  if (safe < DAY) {
    const hours = Math.floor(safe / HOUR);
    const minutes = Math.floor((safe % HOUR) / MINUTE);
    return minutes ? `${plural(hours, "hour")} and ${plural(minutes, "minute")}` : plural(hours, "hour");
  }
  const days = Math.floor(safe / DAY);
  const hours = Math.floor((safe % DAY) / HOUR);
  if (days >= 7 || !hours) return plural(days, "day");
  return `${plural(days, "day")} and ${plural(hours, "hour")}`;
}

/** "2h 15m" — compact form for badges. */
export function shortDuration(ms: number): string {
  const safe = Math.max(0, ms);
  const days = Math.floor(safe / DAY);
  const hours = Math.floor((safe % DAY) / HOUR);
  const minutes = Math.floor((safe % HOUR) / MINUTE);
  if (days) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

/**
 * "You parked your car 5 minutes ago." It doesn't claim you parked a shared
 * car that someone else saved, or call it a car when you have several vehicles.
 */
export function parkedAgoSentence(parkedAt: string, now: number, { own = true, several = false } = {}): string {
  const elapsed = now - new Date(parkedAt).getTime();
  const ago = elapsed < MINUTE ? "just now" : `${spokenDuration(elapsed)} ago`;
  if (!own) return `Parked ${ago}.`;
  return several ? `You parked ${ago}.` : `You parked your car ${ago}.`;
}

export function formatDate(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const today = new Date(now).toDateString();
  const yesterday = new Date(now - DAY).toDateString();
  if (date.toDateString() === today) return "Today";
  if (date.toDateString() === yesterday) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function formatDateTime(iso: string, now = Date.now()): string {
  return `${formatDate(iso, now)}, ${formatTime(iso)}`;
}

/** A date and time for the middle of a sentence: "today, 3:05 pm", "12 Dec, 9:00 am". */
export function formatWhen(iso: string, now = Date.now()): string {
  return formatDateTime(iso, now).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase());
}

export function monthHeading(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** Value for <input type="datetime-local"> in the device's time zone. */
export function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function greetingFor(hour: number): string {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Big, glanceable floor label: "Level 3" → "L3", "Ground Floor" → "G". */
export function floorCode(floor: string): string {
  const value = floor.trim();
  if (!value) return "–";
  if (/^ground( floor)?$/i.test(value)) return "G";
  if (/^lower ground$/i.test(value)) return "LG";
  if (/^roof(top)?$/i.test(value)) return "RF";
  const level = value.match(/^(?:level|floor|lvl)\s*(\d+)$/i);
  if (level) return `L${level[1]}`;
  const basement = value.match(/^basement\s*(\d+)$/i);
  if (basement) return `B${basement[1]}`;
  return value.length <= 4 ? value.toUpperCase() : value;
}

/** "Floor B2 · Zone C · Bay 128", skipping anything not recorded. */
export function spotSummary(s: { floor: string; parkingZone: string; parkingBay: string }): string {
  const parts = [
    s.floor && (/^(b\d+|l\d+|lg|p\d+)$/i.test(s.floor) ? `Floor ${s.floor.toUpperCase()}` : s.floor),
    s.parkingZone && `Zone ${s.parkingZone}`,
    s.parkingBay && `Bay ${s.parkingBay}`,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function sessionTitle(s: { parkingLocation: string }): string {
  return s.parkingLocation.trim() || "My parking spot";
}
