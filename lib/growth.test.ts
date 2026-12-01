import { describe, expect, it } from "vitest";
import {
  type AccountGrowth,
  formatDelta,
  formatNumber,
  formatPct,
  growthBadges,
  shortDate,
  sortAccounts,
  spanLabel,
  trend,
} from "./growth";

// Fixtures mirror what public.account_growth returns for the seed (supabase/seed.sql),
// with fixed dates so the tests are deterministic.
function row(username: string, p: Partial<AccountGrowth> = {}): AccountGrowth {
  return {
    account_id: `id-${username}`,
    username,
    latest_date: null,
    latest_followers: null,
    ref_date: null,
    ref_followers: null,
    delta: null,
    pct: null,
    span_days: null,
    is_stale: null,
    ...p,
  };
}

const T = "2026-12-01";
const growth = row("a_growth", { latest_date: T, latest_followers: 1140, ref_date: "2026-11-24", ref_followers: 1070, delta: 70, pct: 6.54, span_days: 7, is_stale: false });
const decline = row("a_decline", { latest_date: T, latest_followers: 2000, ref_date: "2026-11-24", ref_followers: 2105, delta: -105, pct: -4.99, span_days: 7, is_stale: false });
const flat = row("a_flat", { latest_date: T, latest_followers: 500, ref_date: "2026-11-24", ref_followers: 500, delta: 0, pct: 0, span_days: 7, is_stale: false });
const noStats = row("a_no_stats");
const single = row("a_single", { latest_date: T, latest_followers: 300, is_stale: false });
const gapJ7 = row("a_gap_j7", { latest_date: T, latest_followers: 980, ref_date: "2026-11-23", ref_followers: 900, delta: 80, pct: 8.89, span_days: 8, is_stale: false });
const young = row("a_young", { latest_date: T, latest_followers: 165, is_stale: false });
const zeroRef = row("a_zero_ref", { latest_date: T, latest_followers: 50, ref_date: "2026-11-24", ref_followers: 0, delta: 50, pct: null, span_days: 7, is_stale: false });
const stale = row("a_stale", { latest_date: "2026-11-26", latest_followers: 770, ref_date: "2026-11-19", ref_followers: 700, delta: 70, pct: 10, span_days: 7, is_stale: true });

describe("formatDelta", () => {
  it("positive growth", () => expect(formatDelta(growth.delta)).toBe("+70"));
  it("negative growth uses a typographic minus", () => expect(formatDelta(decline.delta)).toBe("−105"));
  it("zero growth has no sign", () => expect(formatDelta(flat.delta)).toBe("0"));
  it("no stats → —", () => expect(formatDelta(noStats.delta)).toBe("—"));
  it("single stat (no reference) → —", () => expect(formatDelta(single.delta)).toBe("—"));
  it("history < 7 days (no reference) → —", () => expect(formatDelta(young.delta)).toBe("—"));
  it("reference = 0 still shows the delta", () => expect(formatDelta(zeroRef.delta)).toBe("+50"));
  it("examples from the spec", () => {
    expect(formatDelta(450)).toBe("+450");
    expect(formatDelta(-200)).toBe("−200");
  });
});

describe("formatPct", () => {
  it("positive", () => expect(formatPct(6.54)).toBe("+6,54 %"));
  it("negative", () => expect(formatPct(-4.99)).toBe("−4,99 %"));
  it("zero", () => expect(formatPct(flat.pct)).toBe("0,00 %"));
  it("null → —", () => expect(formatPct(null)).toBe("—"));
  it("rounds to 2 decimals with a comma", () => expect(formatPct(3.756)).toBe("+3,76 %"));
  it("reference = 0 → — (pct undefined, not 0 or ∞)", () => expect(formatPct(zeroRef.pct)).toBe("—"));
  it("no stats / single / young → —", () => {
    for (const r of [noStats, single, young]) expect(formatPct(r.pct)).toBe("—");
  });
});

describe("spanLabel", () => {
  it("exactly 7 days → no badge", () => expect(spanLabel(growth.span_days)).toBeNull());
  it("missing J-7, reference at J-8 → sur 8 j", () => expect(spanLabel(gapJ7.span_days)).toBe("sur 8 j"));
  it("J-10 → sur 10 j", () => expect(spanLabel(10)).toBe("sur 10 j"));
  it("no reference → null", () => expect(spanLabel(null)).toBeNull());
});

describe("stale flag (computed by SQL, carried through)", () => {
  it("stale account keeps its growth but is flagged", () => {
    expect(stale.is_stale).toBe(true);
    expect(formatPct(stale.pct)).toBe("+10,00 %");
  });
  it("no stats → is_stale is null, not false", () => expect(noStats.is_stale).toBeNull());
});

describe("sortAccounts", () => {
  it("sorts the seed: pct desc, then null pct (by delta desc, nulls last), then username", () => {
    const all = [noStats, young, flat, stale, decline, single, zeroRef, gapJ7, growth];
    expect(sortAccounts(all).map((r) => r.username)).toEqual([
      "a_stale", // 10.00
      "a_gap_j7", // 8.89
      "a_growth", // 6.54
      "a_flat", // 0.00
      "a_decline", // -4.99
      "a_zero_ref", // pct null, delta 50
      "a_no_stats", // pct null, delta null → username
      "a_single",
      "a_young",
    ]);
  });

  it("ties on pct are broken by delta desc", () => {
    const a = row("a", { pct: 5, delta: 10 });
    const b = row("b", { pct: 5, delta: 50 });
    expect(sortAccounts([a, b]).map((r) => r.username)).toEqual(["b", "a"]);
  });

  it("ties on pct and delta are broken by username asc", () => {
    const z = row("zed", { pct: 5, delta: 10 });
    const m = row("mia", { pct: 5, delta: 10 });
    expect(sortAccounts([z, m]).map((r) => r.username)).toEqual(["mia", "zed"]);
  });

  it("a negative pct still ranks above a null pct", () => {
    expect(sortAccounts([zeroRef, decline]).map((r) => r.username)).toEqual(["a_decline", "a_zero_ref"]);
  });

  it("does not mutate the input", () => {
    const input = [young, growth];
    sortAccounts(input);
    expect(input).toEqual([young, growth]);
  });

  it("empty list", () => expect(sortAccounts([])).toEqual([]));
});

describe("fr-FR numbers", () => {
  const NNBSP = " "; // fr-FR group separator
  it("formatNumber groups thousands", () => expect(formatNumber(12450)).toBe(`12${NNBSP}450`));
  it("formatNumber null → —", () => expect(formatNumber(null)).toBe("—"));
  it("formatDelta groups thousands and keeps the sign", () => {
    expect(formatDelta(12450)).toBe(`+12${NNBSP}450`);
    expect(formatDelta(-1200)).toBe(`−1${NNBSP}200`);
  });
});

describe("trend", () => {
  it("positive / negative / neutral", () => {
    expect(trend(3)).toBe("positive");
    expect(trend(-0.5)).toBe("negative");
    expect(trend(0)).toBe("neutral");
    expect(trend(null)).toBe("neutral");
  });
});

describe("growthBadges", () => {
  it("normal 7-day row → no badge", () => expect(growthBadges(growth)).toEqual([]));
  it("J-8 reference → sur 8 j", () => expect(growthBadges(gapJ7)).toEqual([{ label: "sur 8 j", title: "La stat J-7 manque ; comparaison avec J-8." }]));
  it("stale → données anciennes with JJ/MM", () =>
    expect(growthBadges(stale)).toEqual([{ label: "données anciennes (dernière stat : 26/11)", title: "La dernière stat date de plus de 2 jours." }]));
  it("single stat / young → historique insuffisant", () => {
    expect(growthBadges(single)).toEqual([{ label: "historique insuffisant", title: "Moins de 7 jours d'historique." }]);
    expect(growthBadges(young).map((b) => b.label)).toEqual(["historique insuffisant"]);
  });
  it("no stats → aucune donnée only", () => expect(growthBadges(noStats)).toEqual([{ label: "aucune donnée", title: "Aucune statistique pour ce compte." }]));
  it("ref = 0 has a reference → no insufficient-history badge", () => expect(growthBadges(zeroRef)).toEqual([]));
  it("shortDate", () => expect(shortDate("2026-01-05")).toBe("05/01"));
});
