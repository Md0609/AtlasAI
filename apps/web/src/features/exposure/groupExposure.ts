import { Dec, dec, str, ZERO } from '@atlas/domain/decimal';

/**
 * Presentation grouping for the exposure bars (objective.md AT-4). This is the one place where the
 * web adds numbers, and only to *group* what the engine already computed (objective.md §6):
 * "Others" is the decimal sum of the known categories that are not drawn as their own bar. Nothing
 * else is recomputed, normalised or redistributed, and every weight goes through `@atlas/domain`'s
 * Decimal — never `Number`.
 *
 * Policy (tested in groupExposure.test.ts):
 * - `UNKNOWN` is pulled out first. It never takes one of the top places, never goes into Others and
 *   is kept even when it is the largest slice or exactly zero. Its absence is reported as absence
 *   (`unknown: null`), never turned into a 0 % row.
 * - `CASH` keeps the identity the engine gives it: it is shown as its own bar, outside the ranking
 *   and outside Others, so a cash balance (negative ones included, ADR-001) is never merged away.
 * - The other (known) categories are ordered by decimal weight, largest first. Ties are broken by
 *   the key in plain code-unit order, which does not depend on the viewer's locale or on the order
 *   of the input, so the bars read the same in every browser.
 * - The first `top` (8) known categories get a bar. Others appears only when at least one known
 *   category is left over; its weight and market value are the exact decimal sums of those rows.
 * - The input array and its objects are never mutated; the original decimal strings are passed
 *   through untouched for display.
 */

export interface Slice {
  key: string;
  weight: string;
  marketValueBase: string;
}

export interface OthersGroup {
  weight: string;
  marketValueBase: string;
  /** The grouped rows, in display order. */
  members: Slice[];
  /** True when at least one grouped weight is below zero, so the sum is a net figure. */
  hasNegative: boolean;
}

export interface GroupedExposure {
  top: Slice[];
  others: OthersGroup | null;
  cash: Slice | null;
  unknown: Slice | null;
  /** All the engine's rows in display order (ranked known, then CASH, then UNKNOWN) for the detail table. */
  all: Slice[];
}

export const UNKNOWN_KEY = 'UNKNOWN';
export const CASH_KEY = 'CASH';
export const TOP_N = 8;

const byKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function groupExposure(slices: readonly Slice[], top = TOP_N): GroupedExposure {
  const unknown = slices.find((s) => s.key === UNKNOWN_KEY) ?? null;
  const cash = slices.find((s) => s.key === CASH_KEY) ?? null;
  const ranked = slices
    .filter((s) => s.key !== UNKNOWN_KEY && s.key !== CASH_KEY)
    .map((s) => ({ s, w: dec(s.weight) }))
    .sort((a, b) => b.w.cmp(a.w) || byKey(a.s.key, b.s.key));

  const shown = ranked.slice(0, top);
  const rest = ranked.slice(top);
  let others: OthersGroup | null = null;
  if (rest.length > 0) {
    let w: Dec = ZERO;
    let mv: Dec = ZERO;
    for (const r of rest) {
      w = w.plus(r.w);
      mv = mv.plus(dec(r.s.marketValueBase));
    }
    others = {
      weight: str(w),
      marketValueBase: str(mv),
      members: rest.map((r) => r.s),
      hasNegative: rest.some((r) => r.w.isNegative() && !r.w.isZero()),
    };
  }

  const all = [...ranked.map((r) => r.s), ...(cash ? [cash] : []), ...(unknown ? [unknown] : [])];
  return { top: shown.map((r) => r.s), others, cash, unknown, all };
}

export interface BarGeometry {
  /** Where zero sits on the track, as a CSS percentage string ("0" exactly when nothing is negative). */
  zero: string;
  /** Start of the bar along the track, CSS percentage string. */
  start: string;
  /** Length of the bar, CSS percentage string. */
  length: string;
  negative: boolean;
}

/**
 * Bar geometry on one shared, linear scale that runs from the most negative value shown (or 0) to
 * the largest value shown (or 0). Bars are therefore relative to the largest value on screen, not
 * to 100 %: weights above 100 % and negative weights (ADR-001 leverage) are drawn at their true
 * proportion, with negatives to the left of a zero line, and nothing is clipped. Computed in
 * decimal; only the final CSS length is a string with 3 decimals.
 */
export function barScale(weights: readonly string[]): (weight: string) => BarGeometry {
  let max: Dec = ZERO;
  let min: Dec = ZERO;
  for (const w of weights) {
    const d = dec(w);
    if (d.gt(max)) max = d;
    if (d.lt(min)) min = d;
  }
  const span = max.minus(min);
  const pct = (d: Dec) => (span.isZero() || d.isZero() ? '0' : d.div(span).times(100).toFixed(3));
  const zero = pct(min.abs());
  return (weight: string) => {
    const d = dec(weight);
    const negative = d.isNegative() && !d.isZero();
    const length = pct(d.abs());
    const start = negative ? pct(min.abs().minus(d.abs())) : zero;
    return { zero, start, length, negative };
  };
}

/** Whether the bars shown are on a scale other than 0–100 % (some weight < 0 or > 1). */
export function outOfUnitRange(weights: readonly string[]): boolean {
  return weights.some((w) => {
    const d = dec(w);
    return (d.isNegative() && !d.isZero()) || d.gt(1);
  });
}
