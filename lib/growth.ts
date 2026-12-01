// Pure formatting + sorting for the account_growth view. No I/O, no Supabase imports.

/** One row of public.account_growth. Dates are ISO strings (YYYY-MM-DD) as returned by PostgREST. */
export type AccountGrowth = {
  account_id: string;
  username: string;
  latest_date: string | null;
  latest_followers: number | null;
  ref_date: string | null;
  ref_followers: number | null;
  delta: number | null;
  pct: number | null;
  span_days: number | null;
  is_stale: boolean | null;
};

const NA = "—";
const MINUS = "−"; // typographic minus, matches "+" width

function signed(abs: string, value: number): string {
  if (value > 0) return `+${abs}`;
  if (value < 0) return `${MINUS}${abs}`;
  return abs;
}

const frInt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** fr-FR grouping: 12 450 (narrow no-break space, U+202F) / — */
export function formatNumber(n: number | null): string {
  return n === null ? NA : frInt.format(n);
}

/** +450 / −200 / 0 / — ; large values grouped fr-FR: +12 450 */
export function formatDelta(delta: number | null): string {
  if (delta === null) return NA;
  return signed(frInt.format(Math.abs(delta)), delta);
}

/** "positive" | "negative" | "neutral" (zero or null) — drives the green/red/neutral colour. */
export function trend(value: number | null): "positive" | "negative" | "neutral" {
  if (value === null || value === 0) return "neutral";
  return value > 0 ? "positive" : "negative";
}

/** "2026-11-26" → "26/11" (string-based, no timezone shift). */
export function shortDate(isoDate: string): string {
  const [, m, d] = isoDate.split("-");
  return `${d}/${m}`;
}

export type Badge = { label: string; title: string };

/** Status badges for a row, in display order; title is the native tooltip. */
export function growthBadges(r: AccountGrowth): Badge[] {
  if (r.latest_date === null) {
    return [{ label: "aucune donnée", title: "Aucune statistique pour ce compte." }];
  }
  const badges: Badge[] = [];
  const span = spanLabel(r.span_days);
  if (span) badges.push({ label: span, title: `La stat J-7 manque ; comparaison avec J-${r.span_days}.` });
  if (r.ref_date === null) {
    badges.push({ label: "historique insuffisant", title: "Moins de 7 jours d'historique." });
  }
  if (r.is_stale) {
    badges.push({
      label: `données anciennes (dernière stat : ${shortDate(r.latest_date)})`,
      title: "La dernière stat date de plus de 2 jours.",
    });
  }
  return badges;
}

const frPct = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** French format: +6,54 % / −4,99 % / 0,00 % / — (narrow no-break space before %). */
export function formatPct(pct: number | null): string {
  if (pct === null) return NA;
  return `${signed(frPct.format(Math.abs(pct)), pct)} %`;
}

/** "sur N j" when the reference is older than 7 days, otherwise null. */
export function spanLabel(spanDays: number | null): string | null {
  return spanDays !== null && spanDays > 7 ? `sur ${spanDays} j` : null;
}

/** Nulls last, otherwise descending. */
function compareDescNullsLast(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

/** pct desc, then delta desc, then username asc; null pct (and null delta) last. Does not mutate. */
export function sortAccounts<T extends AccountGrowth>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      compareDescNullsLast(a.pct, b.pct) ||
      compareDescNullsLast(a.delta, b.delta) ||
      (a.username < b.username ? -1 : a.username > b.username ? 1 : 0),
  );
}
