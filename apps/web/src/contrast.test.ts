import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * AT-8: WCAG 2.2 AA contrast of the design tokens in styles.css, in both themes. Text pairs need
 * >= 4.5:1 (1.4.3); control borders, the focus ring and chart marks against what they sit on need
 * >= 3:1 (1.4.11). Pairs listed here are the ones the stylesheet actually combines. The browser check
 * (`npm run a11y -w apps/web`) measures the rendered pages on top of this.
 */
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

const light = tokens(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))));
const darkStart = css.indexOf(":root[data-theme='dark'] {");
const dark = tokens(css.slice(darkStart, css.indexOf('}', darkStart)));
// The OS-dark block must stay identical to the explicit dark theme.
const osDarkStart = css.indexOf(":root:not([data-theme='light']) {");
const osDark = tokens(css.slice(osDarkStart, css.indexOf('}', osDarkStart)));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT: Array<[fg: string, bg: string, where: string]> = [
  ['text', 'bg', 'body text'],
  ['text', 'surface', 'card text, inputs, tabs'],
  ['text-muted', 'bg', 'muted text on the page'],
  ['text-muted', 'surface', 'muted text in cards, provenance, trace label'],
  ['accent', 'surface', 'links, secondary buttons, <summary> toggles'],
  ['accent', 'bg', 'links on the page (← Portfolios, Log out)'],
  ['on-accent', 'accent', 'primary buttons, selected tab, active import step'],
  ['warn-text', 'warn-bg', 'UNKNOWN rows and bars, gaps, warning badge'],
  ['danger', 'surface', 'error text in cards'],
  ['danger', 'bg', 'error text on the page'],
  ['danger', 'danger-bg', 'danger badge'],
  ['success', 'success-bg', 'success badge'],
  ['text', 'neutral-bg', 'neutral badge'],
];

const NON_TEXT: Array<[fg: string, bg: string, where: string]> = [
  ['control-border', 'surface', 'input/select/tab borders in cards'],
  ['control-border', 'bg', 'tab and theme-select borders on the page'],
  ['focus', 'surface', 'focus ring on cards'],
  ['focus', 'bg', 'focus ring on the page'],
  // The ring is drawn 2px outside every control (outline-offset), or inset 3px inside panels and
  // table regions, so it always sits on --bg or --surface, never on the accent fill itself.
  ['accent', 'neutral-bg', 'exposure/performance bar fill on its track'],
  ['control-border', 'neutral-bg', 'cash and drawdown bar fill on its track'],
  ['danger', 'neutral-bg', 'negative bar outline on its track'],
  ['warn-text', 'surface', 'UNKNOWN bar fill on its track'],
  ['text', 'neutral-bg', 'zero line on a bar track'],
];

describe('design tokens meet WCAG AA contrast (AT-8)', () => {
  it('parses both themes and keeps the OS-dark and explicit dark themes identical', () => {
    expect(Object.keys(light).length).toBeGreaterThanOrEqual(16);
    expect(dark).toEqual(osDark);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });

  it('matches known WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    it.each(TEXT)(`${name}: text --%s on --%s >= 4.5:1 (%s)`, (fg, bg) => {
      expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5);
    });
    it.each(NON_TEXT)(`${name}: --%s against --%s >= 3:1 (%s)`, (fg, bg) => {
      expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(3);
    });
  }
});
