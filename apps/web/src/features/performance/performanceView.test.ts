import { describe, expect, it } from 'vitest';
import { drawable, gapFor, read } from './performanceView';

describe('read', () => {
  it('tells a value, a real zero, null, an absent field and a non-number apart', () => {
    const data = { twr: '0.05', mwr: '-0', max_drawdown: null, weird: 12, bad: 'abc' };
    expect(read(data, 'twr')).toEqual({ kind: 'value', value: '0.05', zero: false });
    expect(read(data, 'mwr')).toEqual({ kind: 'value', value: '-0', zero: true });
    expect(read(data, 'max_drawdown')).toEqual({ kind: 'null' });
    expect(read(data, 'current_drawdown')).toEqual({ kind: 'absent' });
    expect(read({ twr: undefined }, 'twr')).toEqual({ kind: 'absent' });
    expect(read(data, 'weird').kind).toBe('invalid');
    expect(read(data, 'bad').kind).toBe('invalid');
    expect(read(null, 'twr')).toEqual({ kind: 'absent' });
  });

  it('keeps the decimal string untouched (no Number conversion)', () => {
    const v = '0.1234567890123456789012345';
    expect(read({ twr: v }, 'twr')).toEqual({ kind: 'value', value: v, zero: false });
    expect(read({ twr: '0.0000000000000000000001' }, 'twr')).toMatchObject({ zero: false });
  });
});

describe('gapFor', () => {
  const adr001 = {
    component: 'performance',
    reason: 'TWR and drawdown undefined: positions were held with negative cash (purchases without recorded deposits); record the deposits that funded them (ADR-001)',
  };
  const fx = { component: 'performance', reason: 'no FX path USD→EUR' };

  it('links the engine’s TWR/drawdown gap to those three figures and not to MWR', () => {
    expect(gapFor('twr', [fx, adr001])).toBe(adr001.reason);
    expect(gapFor('max_drawdown', [adr001])).toBe(adr001.reason);
    expect(gapFor('current_drawdown', [adr001])).toBe(adr001.reason);
    expect(gapFor('mwr', [fx, adr001])).toBeNull();
  });

  it('finds an MWR/XIRR gap when the response has one, and invents none otherwise', () => {
    expect(gapFor('mwr', [{ component: 'performance', reason: 'XIRR has no root' }])).toBe('XIRR has no root');
    expect(gapFor('twr', [])).toBeNull();
  });
});

describe('drawable', () => {
  it('only returns measured values, so a missing figure never becomes a zero bar', () => {
    expect(drawable([read({ a: '0' }, 'a'), { kind: 'null' }, { kind: 'absent' }, read({ a: '-0.2' }, 'a')])).toEqual(['0', '-0.2']);
  });
});
