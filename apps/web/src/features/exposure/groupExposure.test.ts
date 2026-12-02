import { describe, expect, it } from 'vitest';
import { barScale, groupExposure, outOfUnitRange, type Slice } from './groupExposure';

const s = (key: string, weight: string, marketValueBase = weight): Slice => ({ key, weight, marketValueBase });
const known = (n: number) => Array.from({ length: n }, (_, i) => s(`K${String(i).padStart(2, '0')}`, `0.0${9 - (i % 9)}`));

describe('groupExposure', () => {
  it('handles no categories', () => {
    expect(groupExposure([])).toEqual({ top: [], others: null, cash: null, unknown: null, all: [] });
  });

  it('one category: one bar, no Others', () => {
    const g = groupExposure([s('Tech', '1')]);
    expect(g.top.map((x) => x.key)).toEqual(['Tech']);
    expect(g.others).toBeNull();
  });

  it('exactly eight known categories: no Others', () => {
    const g = groupExposure(known(8));
    expect(g.top).toHaveLength(8);
    expect(g.others).toBeNull();
  });

  it('nine or more: top 8 by decimal weight and Others is the exact decimal sum of the rest', () => {
    const rows = [
      s('A', '0.1'), s('B', '0.2'), s('C', '0.05'), s('D', '0.15'), s('E', '0.08'),
      s('F', '0.07'), s('G', '0.06'), s('H', '0.09'), s('I', '0.1000000000000000000000000000000001', '10.1'),
      s('J', '0.0000000000000000000000000000000002', '0.2'), s('K', '0.04', '0.3'),
    ];
    const g = groupExposure(rows);
    expect(g.top.map((x) => x.key)).toEqual(['B', 'D', 'I', 'A', 'H', 'E', 'F', 'G']);
    expect(g.others!.members.map((x) => x.key)).toEqual(['C', 'K', 'J']);
    // 0.05 + 0.04 + 2e-34 exactly; with Number this would lose the last digit.
    expect(g.others!.weight).toBe('0.0900000000000000000000000000000002');
    expect(g.others!.marketValueBase).toBe('0.55');
    expect(g.others!.hasNegative).toBe(false);
  });

  it('keeps UNKNOWN out of the top places and out of Others, at the start, the end or the largest', () => {
    for (const pos of ['start', 'end'] as const) {
      const rows = pos === 'start' ? [s('UNKNOWN', '0.9'), ...known(9)] : [...known(9), s('UNKNOWN', '0.9')];
      const g = groupExposure(rows);
      expect(g.unknown).toEqual(s('UNKNOWN', '0.9'));
      expect(g.top.some((x) => x.key === 'UNKNOWN')).toBe(false);
      expect(g.top).toHaveLength(8);
      expect(g.others!.members.some((x) => x.key === 'UNKNOWN')).toBe(false);
      expect(g.others!.members).toHaveLength(1);
      expect(g.all.at(-1)!.key).toBe('UNKNOWN');
    }
  });

  it('keeps an explicit zero UNKNOWN and reports a missing one as missing', () => {
    expect(groupExposure([s('A', '1'), s('UNKNOWN', '0')]).unknown).toEqual(s('UNKNOWN', '0'));
    expect(groupExposure([s('A', '1')]).unknown).toBeNull();
  });

  it('only UNKNOWN', () => {
    const g = groupExposure([s('UNKNOWN', '1')]);
    expect(g.top).toEqual([]);
    expect(g.others).toBeNull();
    expect(g.unknown!.weight).toBe('1');
    expect(g.all).toHaveLength(1);
  });

  it('breaks ties by key in code-unit order, whatever the input order', () => {
    const a = groupExposure([s('b', '0.5'), s('B', '0.5'), s('a', '0.5'), s('A', '0.5')]);
    const b = groupExposure([s('A', '0.5'), s('a', '0.5'), s('B', '0.5'), s('b', '0.5')]);
    expect(a.top.map((x) => x.key)).toEqual(['A', 'B', 'a', 'b']);
    expect(b.top.map((x) => x.key)).toEqual(['A', 'B', 'a', 'b']);
  });

  it('keeps CASH as its own entry (negative too), outside the ranking and Others', () => {
    const g = groupExposure([...known(9), s('CASH', '-0.4')]);
    expect(g.cash).toEqual(s('CASH', '-0.4'));
    expect(g.top.some((x) => x.key === 'CASH')).toBe(false);
    expect(g.others!.members.some((x) => x.key === 'CASH')).toBe(false);
  });

  it('flags a net Others when a grouped weight is negative (currency with negative cash)', () => {
    const g = groupExposure([...known(8), s('USD', '0.3'), s('EUR', '-0.5')]);
    // USD (0.3) takes a top place; the smallest known (K07, 0.02) and EUR (-0.5) are grouped.
    expect(g.others!.members.map((x) => x.key)).toEqual(['K07', 'EUR']);
    expect(g.others!.weight).toBe('-0.48');
    expect(g.others!.hasNegative).toBe(true);
  });

  it('does not mutate the input', () => {
    const rows = [s('UNKNOWN', '0.3'), ...known(10)];
    const snapshot = JSON.parse(JSON.stringify(rows));
    groupExposure(rows);
    expect(rows).toEqual(snapshot);
  });
});

describe('barScale', () => {
  it('scales to the largest value shown, not to 100%', () => {
    const scale = barScale(['0.5', '0.25']);
    expect(scale('0.5')).toEqual({ zero: '0', start: '0', length: '100.000', negative: false });
    expect(scale('0.25').length).toBe('50.000');
  });

  it('draws weights above 100% and negative weights on one signed scale with a zero line', () => {
    const scale = barScale(['1.4', '-0.4']);
    expect(scale('1.4')).toEqual({ zero: '22.222', start: '22.222', length: '77.778', negative: false });
    expect(scale('-0.4')).toEqual({ zero: '22.222', start: '0', length: '22.222', negative: true });
  });

  it('all zero: no bar, no division by zero', () => {
    expect(barScale(['0', '0'])('0')).toEqual({ zero: '0', start: '0', length: '0', negative: false });
  });

  it('outOfUnitRange', () => {
    expect(outOfUnitRange(['0.5', '1'])).toBe(false);
    expect(outOfUnitRange(['1.01'])).toBe(true);
    expect(outOfUnitRange(['-0.01'])).toBe(true);
    expect(outOfUnitRange(['-0'])).toBe(false);
  });
});
