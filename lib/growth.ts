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

/** +450 / −200 / 0 / — */
export function formatDelta(delta: number | null): string {
  if (delta === null) return NA;
  return signed(String(Math.abs(delta)), delta);
}

/** +3.75% / −5.00% / 0.00% / — */
export function formatPct(pct: number | null): string {
  if (pct === null) return NA;
  return `${signed(Math.abs(pct).toFixed(2), pct)}%`;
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
