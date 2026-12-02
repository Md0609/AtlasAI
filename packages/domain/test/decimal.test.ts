import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as root from '@atlas/domain';
import * as decimal from '@atlas/domain/decimal';

describe('@atlas/domain/decimal (browser-safe entry)', () => {
  it('re-exports the very same Decimal as the root entry', () => {
    expect(decimal.Dec).toBe(root.Dec);
    expect(decimal.dec).toBe(root.dec);
    expect(decimal.ZERO).toBe(root.ZERO);
    expect(decimal.ONE).toBe(root.ONE);
    expect(decimal.str).toBe(root.str);
    expect(decimal.fixed).toBe(root.fixed);
  });

  it('keeps precision 34 and banker\'s rounding', () => {
    expect(decimal.Dec.precision).toBe(34);
    expect(decimal.Dec.rounding).toBe(decimal.Dec.ROUND_HALF_EVEN);
    expect(decimal.fixed(decimal.dec('0.125'), 2)).toBe('0.12');
    expect(decimal.str(decimal.dec('0.1').plus('0.2'))).toBe('0.3');
  });

  it('imports no Node built-in', () => {
    const src = readFileSync(new URL('../src/decimal.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/from\s+['"]node:/);
    expect(src).not.toMatch(/require\(/);
  });
});
