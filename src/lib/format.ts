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
/** "just now", "5 minutes ago": when something happened, for speaking. */
export function howLongAgo(iso: string, now: number): string {
  const elapsed = now - new Date(iso).getTime();
  return elapsed < MINUTE ? "just now" : `${spokenDuration(elapsed)} ago`;
}

export function parkedAgoSentence(parkedAt: string, now: number, { own = true, several = false } = {}): string {
  const ago = howLongAgo(parkedAt, now);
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
    ? `Your car is at ${sessionTitle(session)}.`
    : "Your car's parking spot is saved.";
  const parts = [where];
  const floor = spokenFloor(session.floor);
  if (floor) parts.push(`Floor ${floor}.`);
  if (session.parkingZone.trim()) parts.push(`Zone ${session.parkingZone.trim()}.`);
  if (session.parkingBay.trim()) parts.push(`Bay ${session.parkingBay.trim()}.`);
  if (!floor && !session.parkingZone.trim() && !session.parkingBay.trim()) parts.push("No floor or bay was noted.");
  parts.push(`${own ? "You" : "It"} parked ${howLongAgo(session.parkedAt, now)}.`);
  if (session.notes.trim()) parts.push(`Note: ${session.notes.trim().replace(/[.!?]+$/, "")}.`);
  parts.push(session.latitude !== null && session.longitude !== null ? "A map position was saved." : "No map position was saved.");
  if (session.remindAt && Date.parse(session.remindAt) > now) parts.push(`Your reminder is at ${formatTime(session.remindAt)}.`);
  return parts.join(" ");
}
