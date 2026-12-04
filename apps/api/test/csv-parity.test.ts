/**
 * The web import preview (apps/web/src/features/import/csv.ts) carries a copy of the server's
 * CSV parser so the preview splits rows and columns exactly as the importer does. Pure test,
 * no database.
 */
import { describe, expect, it } from 'vitest';
import { parseCsv as serverParse } from '../src/http.js';
import { parseCsv as webParse } from '../../web/src/features/import/csv.js';

const SAMPLES = [
  '',
  'a,b,c',
  'a,b\n1,2\n',
  'a,b\r\n1,2\r\n\r\n',
  'symbol,"trade, date",notes\nAAPL,2026-02-02,"said ""hi"", twice"\nMSFT,2026-02-03,"two\nlines"',
  'a,,c\n,,\n"",x,""\n',
  '"unterminated,quote\n1,2',
  'x\n\n\ny\n',
];

describe('CSV parser parity (web preview vs importer)', () => {
  for (const s of SAMPLES) {
    it(`parses ${JSON.stringify(s)} identically`, () => {
      expect(webParse(s)).toEqual(serverParse(s));
    });
  }
});
