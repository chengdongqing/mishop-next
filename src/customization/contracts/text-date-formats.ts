/** Native supported numeric date formats, shared by import, controls and preview. */
export const TEXT_DATE_FORMATS = [
  "MM/DD/YYYY",
  "DD/MM/YYYY",
  "YYYY-MM-DD",
  "YYYY/MM/DD",
  "MM-DD-YYYY",
  "DD-MM-YYYY",
  "YYYY.MM.DD",
  "MM.DD.YYYY",
  "DD.MM.YYYY",
  "YYYY",
] as const;
export type TextDateFormat = (typeof TEXT_DATE_FORMATS)[number];
export function normalizeTextDateFormat(value: unknown): TextDateFormat | undefined {
  if (typeof value !== "string") return;
  const format = value.trim().toUpperCase();
  return TEXT_DATE_FORMATS.find((v) => v === format);
}
function strictIso(y: string, m: string, d: string) {
  if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d) || Number(y) < 1) return;
  const iso = y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0");
  const date = new Date(iso);
  if (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() + 1 === Number(m) &&
    date.getUTCDate() === Number(d)
  )
    return iso;
}
export function isStrictIsoDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return !!m && strictIso(m[1], m[2], m[3]) === value;
}
/** A complete literal date only; never fabricate a month/day for a year. */
export function parseSourceTextDate(value: unknown, declared?: TextDateFormat) {
  if (typeof value !== "string") return;
  const text = value.trim();
  const token = /^(\d{1,4})([-/.])(\d{1,2})\2(\d{1,4})$/.exec(text);
  if (!token) return;
  const [, a, sep, b, c] = token;
  const formats = TEXT_DATE_FORMATS.filter((f) => f !== "YYYY" && f.includes(sep));
  const matches: { iso: string; format: TextDateFormat }[] = [];
  for (const format of formats) {
    const fields = format.split(sep);
    const x = Object.fromEntries(fields.map((f, i) => [f, [a, b, c][i]]));
    const iso = strictIso(x.YYYY, x.MM, x.DD);
    if (iso) matches.push({ iso, format });
  }
  if (declared && declared !== "YYYY") {
    const selected = matches.find((m) => m.format === declared);
    // A source may supply canonical ISO input but explicitly request a
    // different display format. Preserve declared rendering faithfully.
    const iso = selected?.iso || (isStrictIsoDate(text) ? text : undefined);
    if (iso) return { iso, format: declared };
    return;
  }
  if (matches.length === 1) return matches[0];
  // Ambiguous locale dates are never guessed.
}
