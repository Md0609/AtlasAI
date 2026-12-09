/**
 * Glossary (objective.md AT-9): the single source of the plain-language definitions shown next to
 * technical terms in Summary, Exposure and Performance. Views refer to a term by its key and render
 * it with `components/Term.tsx`; no view writes its own copy of a definition.
 *
 * The definitions describe what the engine reports; they never ask the client to compute anything
 * (objective.md §6). Where the engine has a specific method, the wording follows it:
 * - HHI / effective N: services/signal-engine/src/concentration.ts (concentration.v1) — over the
 *   look-through single names whose identity is known, re-scaled to sum to 1; effective N = 1 / HHI.
 * - Unknown share: the look-through row with `securityId: null` (funds without holdings data); the
 *   sector/country `UNKNOWN` bucket also holds names without that classification.
 * - Provenance: packages/contracts `Provenance` (engine version, methodology, input hash, as-of dates).
 */

export type GlossaryKey = 'twr' | 'mwr' | 'hhi' | 'effectiveN' | 'lookThrough' | 'unknown' | 'provenance';

export interface GlossaryEntry {
  /** Short name used in the trigger's accessible name: "Explain <term>". */
  term: string;
  /** The definition, in the interface's language (English). Plain text, no markup. */
  definition: string;
}

export const GLOSSARY: Readonly<Record<GlossaryKey, GlossaryEntry>> = {
  twr: {
    term: 'TWR',
    definition:
      'Time-weighted return: how the investments themselves did over the window shown, with the effect of the timing and size of your deposits and withdrawals removed. It covers the whole window and is not annualised. It is not your personal result — that is the MWR.',
  },
  mwr: {
    term: 'MWR',
    definition:
      'Money-weighted return (XIRR): your own result, which counts when and how much money you put in or took out. It is annualised — a rate per year — so it can differ from the TWR, which covers the whole window.',
  },
  hhi: {
    term: 'HHI',
    definition:
      'Herfindahl–Hirschman index: a concentration score, not a percentage of the portfolio. The engine squares the weight of each single name whose holdings are known and adds them up. Higher means more concentrated; 1 would be a single name.',
  },
  effectiveN: {
    term: 'effective N',
    definition:
      'Effective N: how many equally weighted names would give the same concentration (the engine reports it as 1 ÷ HHI). It is not the number of names you hold, which is shown next to it; the further below it, the more uneven the weights.',
  },
  lookThrough: {
    term: 'look-through',
    definition:
      'Look-through: each fund is broken down into the single names it holds, using its holdings data, and added to what you hold directly. A name’s weight is its direct share plus its share via funds. Funds without holdings data are not guessed: they go to the unknown share.',
  },
  unknown: {
    term: 'unknown',
    definition:
      'Unknown is value whose breakdown we do not know. It is never spread across other names and is not zero. The unknown share is value held in funds without holdings data. A sector or country UNKNOWN category is different: it also counts names without that classification, so it can be larger.',
  },
  provenance: {
    term: 'provenance',
    definition:
      'Provenance says where a figure comes from: the engine version that computed it, the methodology, a hash of the exact inputs (same inputs and version give the same hash and the same figure) and the dates of the prices, exchange rates and fund holdings used.',
  },
};

export const GLOSSARY_KEYS = Object.keys(GLOSSARY) as GlossaryKey[];
