import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLOSSARY, GLOSSARY_KEYS } from './glossary';

/** AT-9: the single source of glossary definitions — complete, non-empty and semantically right. */
const def = (k: keyof typeof GLOSSARY) => GLOSSARY[k].definition;

describe('glossary', () => {
  it('defines exactly the AT-9 terms, each with a name and a non-empty definition', () => {
    expect([...GLOSSARY_KEYS].sort()).toEqual(['effectiveN', 'hhi', 'lookThrough', 'mwr', 'provenance', 'twr', 'unknown']);
    for (const k of GLOSSARY_KEYS) {
      expect(GLOSSARY[k].term.trim()).not.toBe('');
      expect(GLOSSARY[k].definition.trim().length).toBeGreaterThan(80);
    }
    const terms = GLOSSARY_KEYS.map((k) => GLOSSARY[k].term);
    expect(new Set(terms).size).toBe(terms.length);
  });

  it('keeps TWR and MWR apart: TWR removes the flows and is not annualised, MWR weighs them and is', () => {
    expect(def('twr')).toMatch(/deposits and withdrawals removed/);
    expect(def('twr')).toMatch(/not annualised/);
    expect(def('twr')).toMatch(/window/);
    expect(def('twr')).not.toMatch(/XIRR|money-weighted/i);
    expect(def('mwr')).toMatch(/XIRR/);
    expect(def('mwr')).toMatch(/when and how much money/);
    expect(def('mwr')).toMatch(/annualised/);
    expect(def('mwr')).not.toMatch(/not annualised/);
  });

  it('keeps HHI and effective N apart, as the engine reports them, without asking the client to compute', () => {
    expect(def('hhi')).toMatch(/not a percentage/);
    expect(def('hhi')).toMatch(/Higher means more concentrated/);
    expect(def('effectiveN')).toMatch(/equally weighted/);
    expect(def('effectiveN')).toMatch(/engine reports it/);
    expect(def('effectiveN')).toMatch(/not the number of names you hold/);
  });

  it('tells the two meanings of unknown apart and never presents unknown as zero or redistributed', () => {
    const u = def('unknown');
    expect(u).toMatch(/never spread across other names/);
    expect(u).toMatch(/not zero/);
    expect(u).toMatch(/funds without holdings data/);
    expect(u).toMatch(/UNKNOWN category is different/);
    expect(u).toMatch(/without that classification/);
    expect(def('lookThrough')).toMatch(/unknown share/);
  });

  it('describes provenance as version, methodology, input hash and data dates, not just a date', () => {
    for (const part of [/engine version/, /methodology/, /hash of the exact inputs/, /prices/, /exchange rates/, /fund holdings/]) {
      expect(def('provenance')).toMatch(part);
    }
  });

  it('is the only place the definitions are written: no view carries its own copy', () => {
    const src = join(__dirname, '..');
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !p.endsWith(join('components', 'glossary.ts'))) files.push(p);
      }
    };
    walk(src);
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const k of GLOSSARY_KEYS) {
        // A distinctive slice of each definition (past its opening words) must not appear elsewhere.
        const slice = def(k).slice(20, 70);
        expect(text.includes(slice), `${f} copies the ${k} definition`).toBe(false);
      }
    }
  });
});
