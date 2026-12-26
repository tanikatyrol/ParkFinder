/**
 * Looks up a message and fills in its {placeholders}.
 *
 * Plurals use two keys: "minute.one" and "minute.other". Languages with more
 * forms (or none) still only need these two; the pair is picked by the count.
 */
export type Vars = Record<string, string | number>;

export function translate(messages: Record<string, string>, key: string, vars?: Vars): string {
  const template: string = messages[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Picks "<key>.one" for 1 and "<key>.other" for everything else, and fills the count in as {n}. */
export function plural(messages: Record<string, string>, key: string, n: number, vars?: Vars): string {
  const form = n === 1 ? `${key}.one` : `${key}.other`;
  return translate(messages, form, { n, ...vars });
}

/**
 * For sentences with emphasis in them: each [[piece]] in the message is handed
 * to `mark` (say, to make it bold), and the text around it stays as plain text.
 * Returns the pieces in order, so the language decides where the emphasis goes.
 */
export function markup<V>(messages: Record<string, string>, key: string, mark: (text: string) => V): (string | V)[] {
  const template = messages[key] ?? key;
  const out: (string | V)[] = [];
  let last = 0;
  for (const match of template.matchAll(/\[\[(.+?)\]\]/g)) {
    if (match.index! > last) out.push(template.slice(last, match.index));
    out.push(mark(match[1]));
    last = match.index! + match[0].length;
  }
  if (last < template.length) out.push(template.slice(last));
  return out;
}
