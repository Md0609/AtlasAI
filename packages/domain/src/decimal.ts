/**
 * @atlas/domain/decimal — the decimal arithmetic on its own, with no Node built-ins, so a browser
 * bundle (apps/web) can use exactly the same Decimal as the engine without pulling in `node:crypto`
 * (which the root entry needs for `inputHash`). The root entry re-exports everything here, so the
 * engine and the web share one constructor, one precision and one rounding mode.
 *
 * P4 / §27.3.2: money and quantities are decimals carried as strings, never IEEE floats.
 * FR-5.6: fixed precision (34 significant digits) and fixed rounding (banker's).
 */
import { Decimal as DecimalLib } from 'decimal.js';
import type { DecimalString } from '@atlas/contracts';

// A dedicated, frozen Decimal constructor so no other import can mutate
// global precision/rounding out from under the engine (FR-5.6).
export const Dec = DecimalLib.clone({
  precision: 34,
  rounding: DecimalLib.ROUND_HALF_EVEN,
  toExpNeg: -34,
  toExpPos: 34,
});
export type Dec = InstanceType<typeof Dec>;

export const dec = (v: DecimalString | number | Dec): Dec => new Dec(v as never);
export const ZERO = dec(0);
export const ONE = dec(1);

/** Render a Decimal to its canonical string form. */
export const str = (d: Dec): DecimalString => d.toString();

/** Fixed-scale render for user-facing values (never used for internal math). */
export const fixed = (d: Dec, dp: number): DecimalString => d.toFixed(dp);
