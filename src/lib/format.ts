import { intlNow, pluralNow, tNow } from "./i18n/store";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 hours and 15 minutes" in the current language. */
export function spokenDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < MINUTE) return tNow("format.lessThanMinute");
  if (safe < HOUR) return pluralNow("format.minute", Math.floor(safe / MINUTE));
  if (safe < DAY) {
    const hours = Math.floor(safe / HOUR);
    const minutes = Math.floor((safe % HOUR) / MINUTE);
    return minutes
      ? `${pluralNow("format.hour", hours)}${tNow("format.and")}${pluralNow("format.minute", minutes)}`
      : pluralNow("format.hour", hours);
  }
  const days = Math.floor(safe / DAY);
  const hours = Math.floor((safe % DAY) / HOUR);
  if (days >= 7 || !hours) return pluralNow("format.day", days);
  return `${pluralNow("format.day", days)}${tNow("format.and")}${pluralNow("format.hour", hours)}`;
}

/** "2h 15m": compact form for badges. */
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
/** "just now", "5 minutes ago": when something happened, for speaking. */
export function howLongAgo(iso: string, now: number): string {
  const elapsed = now - new Date(iso).getTime();
  return elapsed < MINUTE ? tNow("format.justNow") : tNow("format.ago", { duration: spokenDuration(elapsed) });
}

export function parkedAgoSentence(parkedAt: string, now: number, { own = true, several = false } = {}): string {
  const ago = howLongAgo(parkedAt, now);
  if (!own) return tNow("format.parkedAgo", { ago });
  return several ? tNow("format.youParkedAgo", { ago }) : tNow("format.youParkedCarAgo", { ago });
}

/** Day label relative to today: "Today", "Yesterday", or null. */
function relativeDay(date: Date, now: number, lower: boolean): string | null {
  if (date.toDateString() === new Date(now).toDateString()) return tNow(lower ? "format.todayLower" : "format.today");
  if (date.toDateString() === new Date(now - DAY).toDateString()) {
    return tNow(lower ? "format.yesterdayLower" : "format.yesterday");
  }
  return null;
}

export function formatDate(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const relative = relativeDay(date, now, false);
  if (relative) return relative;
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(intlNow(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(intlNow(), { hour: "numeric", minute: "2-digit" });
}

export function formatDateTime(iso: string, now = Date.now()): string {
  return `${formatDate(iso, now)}, ${formatTime(iso)}`;
}

/** A date and time for the middle of a sentence: "today, 3:05 pm", "12 Dec, 9:00 am". */
export function formatWhen(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const relative = relativeDay(date, now, true);
  if (relative) return `${relative}, ${formatTime(iso)}`;
  return formatDateTime(iso, now);
}

export function monthHeading(iso: string): string {
  return new Date(iso).toLocaleDateString(intlNow(), { month: "long", year: "numeric" });
}

/** Value for <input type="datetime-local"> in the device's time zone. */
export function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function greetingFor(hour: number): string {
  if (hour < 5) return tNow("format.evening");
  if (hour < 12) return tNow("format.morning");
  if (hour < 18) return tNow("format.afternoon");
  return tNow("format.evening");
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
    s.floor && (/^(b\d+|l\d+|lg|p\d+)$/i.test(s.floor) ? tNow("format.floor", { floor: s.floor.toUpperCase() }) : s.floor),
    s.parkingZone && tNow("format.zone", { zone: s.parkingZone }),
    s.parkingBay && tNow("format.bay", { bay: s.parkingBay }),
  ].filter(Boolean);
  return parts.join(" · ");
}

export function sessionTitle(s: { parkingLocation: string }): string {
  return s.parkingLocation.trim() || tNow("format.mySpot");
}

/** A floor as it should be read aloud: "B2" → "B 2", "Level 3" stays. */
export function spokenFloor(floor: string): string {
  const value = floor.trim();
  if (!value) return "";
  const code = /^([a-z])(\d+)$/i.exec(value);
  if (code) return `${code[1].toUpperCase()} ${code[2]}`;
  return value.replace(/^(b\d+|l\d+|lg|p\d+)$/i, (v) => v.toUpperCase());
}

export interface SpeakableSpot {
  parkingLocation: string;
  floor: string;
  parkingZone: string;
  parkingBay: string;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  remindAt: string | null;
  parkedAt: string;
}

/**
 * Everything known about a spot as sentences, for reading aloud: "Your car is
 * at Pavilion KL. Floor B 2. Bay 128. …"
 */
export function spokenSpot(session: SpeakableSpot, { now = Date.now(), own = true } = {}): string {
  const where = session.parkingLocation.trim()
    ? tNow("format.spokenPlace", { place: sessionTitle(session) })
    : tNow("format.spokenNoPlace");
  const parts = [where];
  const floor = spokenFloor(session.floor);
  if (floor) parts.push(tNow("format.spokenFloor", { floor }));
  if (session.parkingZone.trim()) parts.push(tNow("format.spokenZone", { zone: session.parkingZone.trim() }));
  if (session.parkingBay.trim()) parts.push(tNow("format.spokenBay", { bay: session.parkingBay.trim() }));
  if (!floor && !session.parkingZone.trim() && !session.parkingBay.trim()) parts.push(tNow("format.spokenNoFloorOrBay"));
  const ago = howLongAgo(session.parkedAt, now);
  parts.push(own ? tNow("format.youParkedAgo", { ago }) : tNow("format.itParkedAgo", { ago }));
  if (session.notes.trim()) {
    parts.push(tNow("format.spokenNote", { note: session.notes.trim().replace(/[.!?]+$/, "") }));
  }
  parts.push(
    session.latitude !== null && session.longitude !== null
      ? tNow("format.spokenMapSaved")
      : tNow("format.spokenMapMissing"),
  );
  if (session.remindAt && Date.parse(session.remindAt) > now) {
    parts.push(tNow("format.spokenReminder", { time: formatTime(session.remindAt) }));
  }
  return parts.join(" ");
}
