import type { PerformanceResponse } from '../../api';
import { isZeroDecimal } from '../../components/format';

/**
 * Presentation logic for Performance (objective.md AT-5). It only *reads* the engine's response:
 * nothing here computes a return, a drawdown or a sum (objective.md §6). Its job is to tell apart the
 * states a figure can be in, so the view never draws a zero bar for something that was not measured:
 *
 * - `value`   — the API sent a decimal string (zero included: "0" is a measurement).
 * - `null`    — the API sent the field as `null`: the engine could not compute it. The view shows
 *               "Not available" with the gap reason the response gives, if any.
 * - `absent`  — the field is not in the response at all (e.g. `method=mwr` leaves TWR out). The view
 *               says it is not part of this response; it is never shown as zero or as a gap.
 * - `invalid` — a non-decimal string. Shown as missing; never drawn.
 *
 * Policy tested in performanceView.test.ts.
 */

export type Reading =
  | { kind: 'value'; value: string; zero: boolean }
  | { kind: 'null' }
  | { kind: 'absent' }
  | { kind: 'invalid'; raw: unknown };

export function read(container: object | null | undefined, field: string): Reading {
  if (!container || !Object.prototype.hasOwnProperty.call(container, field)) return { kind: 'absent' };
  const v = (container as Record<string, unknown>)[field];
  if (v === undefined) return { kind: 'absent' };
  if (v === null) return { kind: 'null' };
  if (typeof v !== 'string') return { kind: 'invalid', raw: v };
  const zero = isZeroDecimal(v);
  return zero === null ? { kind: 'invalid', raw: v } : { kind: 'value', value: v, zero };
}

export type MetricKey = 'twr' | 'mwr' | 'max_drawdown' | 'current_drawdown';

/**
 * Which response gap explains a missing metric. The engine writes one gap for TWR and drawdown
 * together ("TWR and drawdown undefined: …", ADR-001); MWR/XIRR has no gap of its own today, so
 * none is invented — the view then says the engine returned no value.
 */
const GAP_PATTERN: Record<MetricKey, RegExp> = {
  twr: /\bTWR\b/,
  max_drawdown: /drawdown/i,
  current_drawdown: /drawdown/i,
  mwr: /\b(MWR|XIRR|IRR)\b/i,
};

export function gapFor(metric: MetricKey, gaps: PerformanceResponse['gaps']): string | null {
  return gaps.find((g) => GAP_PATTERN[metric].test(g.reason))?.reason ?? null;
}

/** The decimal strings among `readings` that can be drawn (value readings only). */
export function drawable(readings: readonly Reading[]): string[] {
  return readings.flatMap((r) => (r.kind === 'value' ? [r.value] : []));
}
