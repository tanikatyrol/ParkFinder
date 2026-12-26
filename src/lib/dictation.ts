/**
 * Understands a spoken parking note: "floor B2, bay 128, near the lift lobby".
 * Anything it doesn't recognise stays as a note, so nothing said is lost.
 */

import { LIMITS } from "./config";

export interface DictatedSpot {
  floor?: string;
  zone?: string;
  bay?: string;
  place?: string;
  notes: string;
}

/** Adds dictated words to what's already written, within the notes limit. */
export function appendDictation(current: string, spoken: string): string {
  const text = spoken.trim();
  if (!text) return current;
  const trimmed = current.trimEnd();
  return `${trimmed ? `${trimmed} ` : ""}${text}`.slice(0, LIMITS.notes);
}

// Numbers as people say them. Speech recognisers usually turn "128" into digits,
// but older phones and careful speakers still produce words.
const DIGIT_WORDS = ["zero", "oh", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const SMALL: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};
/** What each digit word is worth when read out one at a time ("one two eight" is 1, 2, 8). */
const DIGIT_VALUE: Record<string, number> = { ...SMALL, o: 0 };
const BIG: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ONE_TO_NINE = "one|two|three|four|five|six|seven|eight|nine";
const TENS = Object.keys(BIG).join("|");
const TEENS = "ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen";
/** One number said in words, e.g. "twenty one", "twelve" or "five". */
const NUMBER_WORD = `(?:(?:${TENS})(?:[ -](?:${ONE_TO_NINE}))?|${TEENS}|${DIGIT_WORDS.join("|")})`;
/** One bay: digits, "B12", "1 2 8", "one two eight", "B twelve" or a lone letter. */
const BAY_VALUE = `(?:[a-z] ?\\d+(?: \\d+)*|\\d+(?: \\d+)*|[a-z] ${NUMBER_WORD}|${NUMBER_WORD}(?:[ -]${NUMBER_WORD})*|[a-z])`;

const letters = (words: string) => words.trim().toLowerCase().split(/[\s-]+/).filter(Boolean);

/** A number said in words: "one two eight" is 128, "twenty one" is 21. */
function wordsNumber(words: string): string {
  const parts = letters(words);
  if (parts.length === 1 && parts[0] in SMALL) return String(SMALL[parts[0]]);
  if (parts.length === 1 && parts[0] in BIG) return String(BIG[parts[0]]);
  if (parts.length === 2 && parts[0] in BIG && /^(one|two|three|four|five|six|seven|eight|nine)$/.test(parts[1])) {
    return String(BIG[parts[0]] + SMALL[parts[1]]);
  }
  if (parts.length && parts.every((p) => DIGIT_WORDS.includes(p))) {
    return parts.map((p) => DIGIT_VALUE[p]).join("");
  }
  return words.trim();
}

/**
 * "one two eight" → "128", "twenty one" → "21", "b 12" → "B12". Digits stay as
 * spoken; words that aren't a number are handed back unchanged.
 */
export function spokenNumber(words: string): string {
  const parts = letters(words);
  // "bay B twelve": one letter said first, then a number.
  if (parts.length === 2 && /^[a-z]$/.test(parts[0]) && !DIGIT_WORDS.includes(parts[0])) {
    const tail = /^[a-z]+$/.test(parts[1]) ? wordsNumber(parts[1]) : parts[1];
    return `${parts[0]}${tail}`;
  }
  return parts.some((p) => /^[a-z]+$/.test(p)) ? wordsNumber(words) : parts.join("");
}

const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
/** Leftover punctuation where a phrase was taken out: "I'm , , beside" → "I'm, beside". */
const tidy = (value: string) =>
  value
    .replace(/\s{2,}/g, " ")
    .replace(/\s*,(?:\s*,)+/g, ",")
    .replace(/^[\s,:;-]+|[\s,;.-]+$/g, "");
const COLOUR = "blue|red|green|yellow|orange|purple|pink|white|black|gold|silver";
const DIRECTION = "north|south|east|west";

/** Splits what was said into the fields it names, and the rest. */
export function parseDictation(spoken: string): DictatedSpot {
  let rest = ` ${spoken.trim().replace(/\s+/g, " ")} `;
  const found: DictatedSpot = { notes: "" };

  /** Finds a phrase of whole words, records what it says and takes it out of the sentence. */
  const take = (pattern: RegExp, apply: (value: string, match: RegExpExecArray) => void) => {
    const match = pattern.exec(rest);
    if (!match) return;
    apply(match[1] ?? "", match);
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
  };
  /** `lead` comes first, then `pattern`, ending on a word boundary. */
  const phrase = (lead: string, pattern: string) => new RegExp(`(?:^|[\\s,;])(?:${lead})(?:${pattern})(?![\\w])`, "i");
  const say = (words: string) => phrase("", words);

  // Floors: "basement two", "B 2", "level 3", "floor three", "ground floor", "roof".
  take(say("ground floor"), () => {
    found.floor = "Ground Floor";
  });
  take(phrase("(?:on )?basement ", `(\\d{1,2}|one|two|three|four|five)(?:st|nd|rd|th)?`), (n) => {
    found.floor = `B${spokenNumber(n)}`;
  });
  take(phrase("(?:on )?(?:floor|level) ", "([a-z] ?\\d{1,2})"), (value) => {
    found.floor = value.replace(/\s+/g, "").toUpperCase();
  });
  take(phrase("(?:on )?(?:floor|level) ", `(\\d{1,2}(?:st|nd|rd|th)?|${ONE_TO_NINE}|ten)`), (value) => {
    found.floor = `Level ${spokenNumber(value.replace(/(st|nd|rd|th)$/i, ""))}`;
  });
  take(say("roof(?: top)?"), () => {
    if (!found.floor) found.floor = "Roof";
  });

  // Zones: "zone C", "zone blue", "zone two", "orange zone".
  take(phrase("zone (?:number |letter )?", `([a-z]|\\d{1,2}|${COLOUR}|${DIRECTION})`), (value) => {
    found.zone = value.length <= 2 ? value.toUpperCase() : capital(value);
  });
  take(say(`(${COLOUR}|${DIRECTION}) zone`), (value) => {
    if (!found.zone) found.zone = capital(value);
  });

  // Bays: "bay 128", "bay one two eight", "bay number 21", "bay B twelve", "lot 7".
  take(phrase("(?:bay|lot) (?:number )?", `(${BAY_VALUE})`), (value) => {
    const bay = spokenNumber(value);
    if (/\d/.test(bay)) found.bay = bay.toUpperCase();
  });

  // Places: "at Pavilion KL mall", "in the Mid Valley car park".
  take(
    /(?:^|[\s,;])(?:at|in)\s+(?:the\s+)?(.+?)\s+(car\s?park|parking(?: lot)?|mall|plaza|centre|center|tower|garage)(?![\w])/i,
    (name, match) => {
      if (!name || /^(the|my|a)$/i.test(name)) return;
      const kind = match[2].toLowerCase().replace(/\s+/g, " ");
      found.place = `${name} ${kind === "parking lot" || /^car ?park$/.test(kind) ? "car park" : kind}`;
    },
  );

  found.notes = tidy(rest);
  return found;
}
