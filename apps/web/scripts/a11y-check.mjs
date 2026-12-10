#!/usr/bin/env node
/**
 * AT-8 browser check: 360 px, keyboard and contrast on the real built web app.
 *
 *   npm run a11y -w apps/web                      # build, serve, check, exit 1 on any failure
 *   npm run a11y -w apps/web -- --report out.md   # also write a Markdown report
 *   npm run a11y -w apps/web -- --screenshots docs/screenshots --prefix at8-after
 *
 * Needs Playwright with Chromium (not a project dependency: `npm i -g playwright@1.63.0 &&
 * npx playwright install chromium`, or any install resolvable by `require('playwright')`).
 *
 * The API is mocked with page.route so every state (loading / empty / error / data) of every
 * surface is reproducible without Postgres. For each scenario, in the light and the dark theme
 * (via prefers-color-scheme), at 360x800 with every <details> opened, it checks:
 *
 * 1. Width: the page has no horizontal scroll (documentElement.scrollWidth <= innerWidth).
 *    Horizontal scrolling inside a named region (`role=region` + aria-label) is allowed.
 * 2. Text contrast (WCAG 1.4.3): every visible text element against the first opaque background
 *    behind it, >= 4.5:1 (>= 3:1 for large text). Placeholders included. Disabled controls are
 *    exempt by WCAG and reported apart. Text over a gradient is reported as not measurable.
 * 3. Non-text contrast (WCAG 1.4.11): borders of inputs, selects, textareas and outline-style
 *    buttons/tabs against the background behind them, >= 3:1.
 * 4. Keyboard: Tab from the top of the page through every stop. Each stop must have a visible
 *    focus indicator (outline >= 2px, >= 3:1 against the background behind it) and be fully inside
 *    the viewport horizontally (not clipped). Every enabled interactive element must be reachable
 *    by Tab, except non-selected tabs, which are reached with the arrow keys (checked separately).
 * 5. Tabs (portfolio scenarios): ArrowRight / ArrowLeft wrap, Home / End jump, focus follows the
 *    selection, and only one tab is in the Tab order.
 * 6. Glossary (AT-9; Summary, Exposure and Performance with data): for every "Explain …" button
 *    (components/Term), with a keyboard, a mouse and a touchscreen: focus opens its tooltip and
 *    Escape closes it keeping the focus; Enter and Space toggle it; Tab away closes it; hover opens
 *    it, moving onto the definition keeps it open, leaving closes it; a tap opens it, a second tap
 *    or a tap elsewhere closes it. While open, the definition must be inside the viewport, the page
 *    must not scroll sideways, its text must be >= 4.5:1, it must hold no focusable element, and it
 *    must be the element named by the button's aria-describedby (ids unique on the page).
 * 7. Provenance (AT-10; same scenarios): every "Where does this number come from?" disclosure has a
 *    contextual name and no `title`; Enter opens it, Space closes it, a tap opens it and a second tap
 *    closes it; while open, the full hash and its copy button stay inside the viewport and the page
 *    does not scroll sideways.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const reportPath = opt('--report');
const shotsDir = opt('--screenshots');
const shotPrefix = opt('--prefix') ?? 'at8';
const only = opt('--only');
const skipBuild = args.includes('--no-build');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. See the header of apps/web/scripts/a11y-check.mjs.');
  process.exit(2);
}
const pwVersion = require('playwright/package.json').version;
const { build, preview } = await import('vite');

// ---------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------
const me = { id: 'u1', email: 'someone.with.a.rather.long.address@example.com', jurisdiction: 'ES', base_currency: 'EUR' };
const portfolio = { id: 'p1', name: 'Retirement portfolio with a deliberately long name', type: 'taxable', base_currency: 'EUR' };
const portfolios = [portfolio, { id: 'p2', name: 'Pension', type: 'pension', base_currency: 'USD' }];
const problem = (title, trace) => ({ type: 'about:blank', title, status: 500, trace_id: trace });
const LONG_TRACE = '01JDZK4Q8M3T7V9X2B6N5C1R0Y-4b7e9c2a1f3d5e8b0a6c4f2e1d9b7a5c3';

const exposure = (dimension, empty = false) => ({
  data: {
    dimension,
    total_value_base: empty ? '0' : '125430.55',
    base_currency: 'EUR',
    slices: empty
      ? []
      : [
          { key: 'Information Technology and Communication Services', weight: '0.31', marketValueBase: '38883.47' },
          { key: 'Financials', weight: '0.14', marketValueBase: '17560.28' },
          { key: 'Health Care', weight: '0.11', marketValueBase: '13797.36' },
          { key: 'Industrials', weight: '0.09', marketValueBase: '11288.75' },
          { key: 'Consumer Discretionary', weight: '0.07', marketValueBase: '8780.14' },
          { key: 'Energy', weight: '0.05', marketValueBase: '6271.53' },
          { key: 'Materials', weight: '0.04', marketValueBase: '5017.22' },
          { key: 'Utilities', weight: '0.03', marketValueBase: '3762.92' },
          { key: 'Real Estate', weight: '0.02', marketValueBase: '2508.61' },
          { key: 'CASH', weight: '0.04', marketValueBase: '5017.22' },
          { key: 'UNKNOWN', weight: '0.10', marketValueBase: '12543.05' },
        ],
    weights: [],
    look_through: empty
      ? []
      : [
          { securityId: 's1', label: 'VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING', weight: '0.4', viaDirect: '0.1', viaFunds: '0.3' },
          { securityId: 's2', label: 'Apple Inc.', weight: '0.12', viaDirect: '0.08', viaFunds: '0.04' },
          { securityId: null, label: 'Unknown', weight: '0.10', viaDirect: '0', viaFunds: '0.10' },
        ],
    concentration: { topN: [], hhi: '0.1834', effectiveN: '5.4526', nominalN: 12 },
    cash_weight: '0.04',
  },
  provenance: { engineVersion: '1.2.3', inputHash: 'sha256:9f2c4e7a1b3d5f8e0a6c4b2d1e9f7a5c3b1d0e8f6a4c2b0d9e7f5a3c1b', methodology: 'look-through-v1' },
  gaps: empty ? [] : [{ component: 'holdings', reason: 'Fund VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING has no holdings breakdown' }],
  staleness: { prices_as_of: '2026-11-10', fx_as_of: '2026-11-09', holdings_as_of: null },
});
const performance = (empty = false) =>
  empty
    ? { data: null, gaps: [], staleness: { prices_as_of: null } }
    : {
        data: {
          window: { from: '2026-01-02', to: '2026-11-10' },
          twr: '0.08765',
          mwr: '0.0712',
          max_drawdown: '0.1234',
          current_drawdown: '0.02',
          currency_decomposition: [
            { currency: 'USD', localReturn: '0.12', fxReturn: '-0.034' },
            { currency: 'EUR', localReturn: '0.05', fxReturn: '0' },
          ],
        },
        provenance: {
          engineVersion: '1.1.0',
          inputHash: 'sha256:abcdef0123456789abcdef0123456789abcdef0123456789',
          methodology: 'performance.v1',
          inputs: { pricesAsOf: '2026-11-10', fxAsOf: '2026-11-09', holdingsAsOf: null },
        },
        gaps: [],
        staleness: { prices_as_of: '2026-11-10', fx_as_of: '2026-11-09', holdings_as_of: null },
      };
const positions = (empty = false) => ({
  data: empty
    ? { positions: [], cash: [] }
    : {
        positions: [
          { security_id: 's1', name: 'VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING', pricing_currency: 'USD', quantity: '1234.5678', avg_cost: '98765.4321', cost_currency: 'USD' },
          { security_id: 's2', name: 'Apple Inc.', pricing_currency: 'USD', quantity: '12', avg_cost: '150.25', cost_currency: 'USD' },
        ],
        cash: [{ currency: 'EUR', amount: '5017.22' }, { currency: 'USD', amount: '-120.5' }],
      },
});

const WIDE_CSV = [
  'ticker,date,quantity,price,currency,broker_reference_identifier,notes_from_the_broker_statement',
  'AAPL,2026-02-02,10,150.25,USD,REF-000000000000000001,Bought through the monthly savings plan',
  'MSFT,2026-02-03,5,410.10,USD,REF-000000000000000002,Rebalancing',
].join('\n');

const HANG = Symbol('hang');
const PATH_P = '/v1/portfolios/p1';

function baseRoutes() {
  return {
    'GET /v1/me': { status: 200, body: me },
    'GET /v1/portfolios': { status: 200, body: { data: portfolios } },
    [`GET ${PATH_P}/exposure`]: (url) => ({ status: 200, body: exposure(url.searchParams.get('dimension') ?? 'sector') }),
    [`GET ${PATH_P}/performance`]: { status: 200, body: performance() },
    [`GET ${PATH_P}/positions`]: { status: 200, body: positions() },
    [`POST ${PATH_P}/import`]: { status: 200, body: { imported: 1, skipped: [{ row: 3, reason: 'Unknown ticker MSFTX — check the symbol or add it to the security master first' }] } },
  };
}

const err = (title) => ({ status: 500, body: problem(title, LONG_TRACE) });

// Opening a portfolio and choosing a tab, as a user would (works before and after AT-8).
async function openTab(page, name) {
  await page.getByText(portfolio.name, { exact: true }).click();
  if (name !== 'summary') await page.locator(`[role=tab], nav.tabs button`).filter({ hasText: new RegExp(`^${name}$`) }).click();
}

const STATES = {
  loading: (key) => ({ [key]: HANG }),
  empty: (key, body) => ({ [key]: { status: 200, body } }),
  error: (key) => ({ [key]: err('Internal error') }),
};

const scenarios = [
  { name: 'auth', routes: { 'GET /v1/me': { status: 401, body: { ...problem('Unauthenticated', 't'), status: 401 } } }, ready: 'button:has-text("Log in")' },
  { name: 'session-loading', routes: { 'GET /v1/me': HANG }, ready: '[role=status]' },
  { name: 'session-error', routes: { 'GET /v1/me': err('Internal error') }, ready: '[role=alert]' },
  { name: 'portfolios-loading', routes: { 'GET /v1/portfolios': HANG }, ready: '[role=status]' },
  { name: 'portfolios-empty', routes: { 'GET /v1/portfolios': { status: 200, body: { data: [] } } }, ready: 'text=No portfolios yet.' },
  { name: 'portfolios-error', routes: { 'GET /v1/portfolios': err('Internal error') }, ready: '[role=alert]' },
  { name: 'portfolios-data', routes: {}, ready: `text=${portfolio.name}` },
];

const TAB_DATA = {
  summary: { keys: [`GET ${PATH_P}/exposure`, `GET ${PATH_P}/performance`], empty: [exposure('sector', true), performance(true)], ready: '.kpis, [role=status], [role=alert]' },
  positions: { keys: [`GET ${PATH_P}/positions`], empty: [positions(true)], ready: 'h3:has-text("Cash"), [role=status], [role=alert]' },
  exposure: { keys: [`GET ${PATH_P}/exposure`], empty: [exposure('sector', true)], ready: '.bars, .empty-state, [role=status], [role=alert]' },
  performance: { keys: [`GET ${PATH_P}/performance`], empty: [performance(true)], ready: '.kpis, .empty-state, [role=status], [role=alert]' },
};
// AT-9: the glossary terms each data view must explain, and the one opened in its screenshot.
const GLOSSARY = {
  summary: { terms: ['Explain TWR', 'Explain look-through', 'Explain unknown', 'Explain provenance'], shot: 'Explain unknown' },
  exposure: { terms: ['Explain look-through', 'Explain HHI', 'Explain effective N', 'Explain unknown', 'Explain provenance'], shot: 'Explain HHI' },
  performance: { terms: ['Explain TWR', 'Explain MWR', 'Explain provenance'], shot: 'Explain MWR' },
};
for (const [tab, def] of Object.entries(TAB_DATA)) {
  for (const state of ['loading', 'empty', 'error', 'data']) {
    const routes = {};
    if (state !== 'data') def.keys.forEach((k, i) => Object.assign(routes, STATES[state](k, def.empty[i])));
    const glossary = state === 'data' ? GLOSSARY[tab] : undefined;
    scenarios.push({ name: `${tab}-${state}`, routes, portfolio: true, go: (p) => openTab(p, tab), ready: def.ready, glossary });
  }
}
scenarios.push(
  { name: 'import-upload', routes: {}, portfolio: true, go: (p) => openTab(p, 'import'), ready: 'textarea' },
  {
    name: 'import-map-wide',
    routes: {},
    portfolio: true,
    go: async (p) => {
      await openTab(p, 'import');
      await p.locator('textarea').fill(WIDE_CSV);
      await p.getByRole('button', { name: 'Next: map columns' }).click();
    },
    ready: 'table.preview',
  },
  {
    name: 'import-confirm',
    routes: {},
    portfolio: true,
    go: async (p) => {
      await openTab(p, 'import');
      await p.locator('textarea').fill(WIDE_CSV);
      await p.getByRole('button', { name: 'Next: map columns' }).click();
      await p.getByRole('button', { name: 'Next: review' }).click();
    },
    ready: 'button:has-text("Import 2")',
  },
  {
    name: 'import-result',
    routes: {},
    portfolio: true,
    go: async (p) => {
      await openTab(p, 'import');
      await p.locator('textarea').fill(WIDE_CSV);
      await p.getByRole('button', { name: 'Next: map columns' }).click();
      await p.getByRole('button', { name: 'Next: review' }).click();
      await p.getByRole('button', { name: /^Import 2/ }).click();
    },
    ready: 'text=View summary',
  },
  {
    name: 'import-error',
    routes: { [`POST ${PATH_P}/import`]: { status: 400, body: { ...problem('Invalid CSV', LONG_TRACE), status: 400, detail: 'row 2: quantity must be a decimal number' } } },
    portfolio: true,
    go: async (p) => {
      await openTab(p, 'import');
      await p.locator('textarea').fill(WIDE_CSV);
      await p.getByRole('button', { name: 'Next: map columns' }).click();
      await p.getByRole('button', { name: 'Next: review' }).click();
      await p.getByRole('button', { name: /^Import 2/ }).click();
    },
    ready: '[role=alert]',
  },
);

// ---------------------------------------------------------------------------------------------
// In-page measurements (serialised into the page)
// ---------------------------------------------------------------------------------------------
function measurePage() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  // First opaque background behind an element (walking up); null if a gradient/image is in the way.
  const bgOf = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 1) break;
      }
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
    return base;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden]');
  };
  const isDisabled = (el) => !!el.closest(':disabled, [aria-disabled=true]');
  const effOpacity = (el) => {
    let o = 1;
    for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return o;
  };
  const describe = (el) => {
    const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ');
    return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} "${t.slice(0, 50)}"`;
  };

  // A named region that really scrolls sideways (overflow-x auto/scroll), e.g. components/TableScroll.
  const isScroller = (el) => el.getAttribute('role') === 'region' && /auto|scroll/.test(getComputedStyle(el).overflowX);
  const inScroller = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement) if (isScroller(n)) return true;
    return false;
  };

  const doc = document.documentElement;
  const out = {
    width: { scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, ok: doc.scrollWidth <= window.innerWidth },
    text: [],
    textFail: [],
    exempt: 0,
    unmeasurable: [],
    nonText: [],
    nonTextFail: [],
    regions: [],
    offenders: [],
  };
  if (!out.width.ok) {
    // The innermost elements that stick out of the viewport, outside any scrolling region.
    for (const el of document.body.querySelectorAll('*')) {
      if (inScroller(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= window.innerWidth + 0.5) continue;
      if ([...el.children].some((c) => c.getBoundingClientRect().right > window.innerWidth + 0.5)) continue;
      out.offenders.push(`${describe(el)} right=${Math.round(r.right)}`);
    }
    // Text that overflows its own (narrower) box, e.g. a long unbroken word.
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.textContent.trim() || inScroller(t.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const r = range.getBoundingClientRect();
      if (r.right > window.innerWidth + 0.5) out.offenders.push(`text in ${describe(t.parentElement)} right=${Math.round(r.right)}`);
    }
  }

  // Text contrast: elements with their own non-empty text nodes.
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || !visible(el)) continue;
    if (el.closest('.visually-hidden')) continue;
    seen.add(el);
    if (isDisabled(el)) { out.exempt++; continue; }
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    const bg = bgOf(el);
    if (!bg) { out.unmeasurable.push(describe(el)); continue; }
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const op = effOpacity(el);
    const fgEff = blend({ ...fg, a: fg.a * op }, bg);
    const r = ratio(fgEff, bg);
    out.text.push(r);
    if (r < need) out.textFail.push(`${describe(el)}: ${r.toFixed(2)} < ${need}`);
  }
  // Placeholders of empty fields.
  for (const el of document.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!visible(el) || el.value || isDisabled(el)) continue;
    const fg = parse(getComputedStyle(el, '::placeholder').color);
    const bg = bgOf(el);
    if (!fg || !bg) continue;
    const r = ratio(blend(fg, bg), bg);
    out.text.push(r);
    if (r < 4.5) out.textFail.push(`${describe(el)} placeholder: ${r.toFixed(2)} < 4.5`);
  }
  // Non-text contrast: control borders against what is behind the control.
  for (const el of document.querySelectorAll('input, select, textarea, button')) {
    if (!visible(el) || isDisabled(el)) continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.borderTopWidth) === 0 || cs.borderTopStyle === 'none') continue;
    const border = parse(cs.borderTopColor);
    const fill = parse(cs.backgroundColor);
    const behind = bgOf(el.parentElement);
    if (!border || !behind) continue;
    // A filled control whose fill already contrasts with the page is identified by its fill.
    const fillR = fill && fill.a > 0 ? ratio(blend(fill, behind), behind) : 0;
    const r = Math.max(ratio(blend(border, behind), behind), fillR);
    out.nonText.push(r);
    if (r < 3) out.nonTextFail.push(`${describe(el)} border: ${r.toFixed(2)} < 3`);
  }
  for (const el of document.querySelectorAll('[role=region]')) {
    if (!visible(el)) continue;
    if (!isScroller(el)) continue;
    out.regions.push({ name: el.getAttribute('aria-label'), scrolls: el.scrollWidth > el.clientWidth + 1, focusable: el.tabIndex >= 0 });
  }
  return out;
}

// Moves the sequential-focus starting point to the top of the page (a blur alone keeps it where
// the last click happened). The anchor has tabindex=-1, so it is not a Tab stop itself.
function startFromTop() {
  document.activeElement?.blur?.();
  let a = document.getElementById('a11y-check-start');
  if (!a) {
    a = document.createElement('div');
    a.id = 'a11y-check-start';
    a.tabIndex = -1;
    document.body.prepend(a);
  }
  a.focus();
  window.scrollTo(0, 0);
}

function focusInfo() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const cs = getComputedStyle(el);
  const width = parseFloat(cs.outlineWidth);
  const offset = parseFloat(cs.outlineOffset);
  // An inset ring sits on the element's own background, an outset one on its parent's.
  let bgEl = offset < 0 ? el : el.parentElement;
  let bg = null;
  for (let n = bgEl; n; n = n.parentElement) {
    const c = parse(getComputedStyle(n).backgroundColor);
    if (c && c.a >= 1) { bg = c; break; }
  }
  bg = bg ?? { r: 255, g: 255, b: 255, a: 1 };
  const color = parse(cs.outlineColor);
  const r = el.getBoundingClientRect();
  const ext = offset < 0 ? 0 : width + offset;
  const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return {
    id: `${el.tagName.toLowerCase()}|${el.getAttribute('role') ?? ''}|${label}`,
    role: el.getAttribute('role'),
    visible: cs.outlineStyle !== 'none' && width >= 2 && !!color && ratio(color, bg) >= 3,
    ringRatio: color ? ratio(color, bg) : 0,
    inside: r.left - ext >= -0.5 && r.right + ext <= window.innerWidth + 0.5,
  };
}

function interactiveIds() {
  const els = document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]');
  const out = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || el.closest('[hidden], :disabled') || el.disabled) continue;
    if (el.tabIndex < 0 && el.getAttribute('role') !== 'tab') continue;
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    out.push({ id: `${el.tagName.toLowerCase()}|${el.getAttribute('role') ?? ''}|${label}`, rovingTab: el.getAttribute('role') === 'tab' && el.tabIndex < 0 });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------------------------
async function setupRoutes(page, overrides) {
  const routes = { ...baseRoutes(), ...overrides };
  await page.route('**/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const handler = routes[`${req.method()} ${url.pathname}`];
    if (handler === HANG) return; // never answers: the loading state stays on screen
    if (!handler) return route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify(problem(`Unmocked ${url.pathname}`, 't')) });
    const { status, body } = typeof handler === 'function' ? handler(url) : handler;
    await route.fulfill({ status, contentType: status >= 400 ? 'application/problem+json' : 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  });
}

async function runScenario(browser, base, sc, theme, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: !!sc.glossary });
  const page = await ctx.newPage();
  await setupRoutes(page, sc.routes);
  await page.goto(base);
  if (sc.go) await sc.go(page);
  await page.waitForSelector(sc.ready, { timeout: 10_000 });
  await page.waitForTimeout(150);
  // Measure with every folded section open: hidden tables must fit too.
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await page.waitForTimeout(100);
  const m = await page.evaluate(measurePage);

  // Keyboard: Tab from the top through every stop (stops when focus wraps around).
  await page.evaluate(startFromTop);
  const stops = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(focusInfo);
    if (!f) break;
    if (stops.length && f.id === stops[0].id) break;
    stops.push(f);
  }
  const expected = await page.evaluate(interactiveIds);
  const reached = new Set(stops.map((s) => s.id));
  const unreachable = expected.filter((e) => !e.rovingTab && !reached.has(e.id)).map((e) => e.id);
  const focusFail = stops.filter((s) => !s.visible || !s.inside).map((s) => `${s.id} ${!s.visible ? `ring ${s.ringRatio.toFixed(2)}` : 'clipped'}`);

  const glossary = sc.glossary ? await checkGlossary(page, sc.glossary) : null;
  const provenance = sc.glossary ? await checkProvenance(page) : null;

  let shot = null;
  if (shotsDir && SHOTS.has(sc.name)) {
    // Show the focus ring on the selected tab (or the first stop) in the screenshot.
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = d.classList.contains('exposure-detail'))));
    await page.evaluate(startFromTop);
    const sel = page.locator('[role=tab][aria-selected=true]');
    if (await sel.count()) await sel.focus();
    else await page.keyboard.press('Tab');
    if (sc.portfolio && (await page.locator('[role=tab]').count()) === 0) {
      // Before AT-8: same keyboard step, so the before/after pair is comparable.
      await page.evaluate(() => document.activeElement?.blur());
      await page.locator('nav.tabs button.active').focus();
    }
    shot = join(shotsDir, `${shotPrefix}-${sc.name}-${theme}-${width}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    if (sc.glossary && (await page.locator('.term-trigger').count()) > 0) {
      // The same view with one definition opened from the keyboard.
      const t = page.getByRole('button', { name: sc.glossary.shot, exact: true }).first();
      await t.scrollIntoViewIfNeeded();
      await t.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await page.screenshot({ path: join(shotsDir, `${shotPrefix}-${sc.name}-glossary-${theme}-${width}.png`), fullPage: true });
    }
    if (sc.glossary && (await page.locator('details.provenance-details').count()) > 0) {
      // AT-10: the same view with the first "Where does this number come from?" opened from the keyboard.
      await page.evaluate(() => document.activeElement?.blur());
      const s = page.locator('details.provenance-details > summary').first();
      await s.scrollIntoViewIfNeeded();
      await s.focus();
      await page.keyboard.press('Enter');
      await page.screenshot({ path: join(shotsDir, `${shotPrefix}-${sc.name}-provenance-${theme}-${width}.png`), fullPage: true });
    }
  }

  // Tabs keyboard model (only where tabs exist).
  let tabs = null;
  if (sc.portfolio) {
    tabs = (await page.locator('[role=tablist] [role=tab]').count()) > 0
      ? await checkTabs(page)
      : { failures: ['tabs: the portfolio views are not a tablist/tab/tabpanel pattern'], summary: null };
  }

  await ctx.close();
  const failures = [
    ...(!m.width.ok ? [`page scrolls horizontally: ${m.width.scrollWidth}px > ${m.width.innerWidth}px; sticking out: ${m.offenders.slice(0, 5).join('; ') || 'n/a'}`] : []),
    ...m.textFail.map((f) => `text contrast ${f}`),
    ...m.nonTextFail.map((f) => `non-text contrast ${f}`),
    ...focusFail.map((f) => `focus ${f}`),
    ...unreachable.map((u) => `not reachable by Tab: ${u}`),
    ...m.regions.filter((r) => r.scrolls && !r.focusable).map((r) => `scrolling region "${r.name}" is not focusable`),
    ...(tabs?.failures ?? []),
    ...(glossary?.failures ?? []),
    ...(provenance?.failures ?? []),
  ];
  return {
    scenario: sc.name,
    theme,
    width,
    pageWidth: m.width.scrollWidth,
    textChecked: m.text.length,
    minText: m.text.length ? Math.min(...m.text) : null,
    nonTextChecked: m.nonText.length,
    minNonText: m.nonText.length ? Math.min(...m.nonText) : null,
    exempt: m.exempt,
    unmeasurable: m.unmeasurable,
    tabStops: stops.length,
    scrollingRegions: m.regions.filter((r) => r.scrolls).map((r) => r.name),
    tabs: tabs?.summary ?? null,
    glossary: glossary ? glossary.checked : null,
    provenance: provenance ? provenance.checked : null,
    shot,
    failures,
  };
}

/**
 * AT-10: every "Where does this number come from?" disclosure (components/Provenance) is a native
 * details/summary with a contextual accessible name and no `title`; Enter opens it and Space closes
 * it with the keyboard, a tap opens and a second tap closes it; while open, its full hash and copy
 * button are inside the viewport and the page does not scroll sideways.
 */
async function checkProvenance(page) {
  const failures = [];
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = false)));
  const summaries = page.locator('details.provenance-details > summary');
  const n = await summaries.count();
  if (n === 0) return { checked: 0, failures: ['provenance: no "Where does this number come from?" disclosure'] };
  const state = (i) =>
    page.evaluate((i) => {
      const d = document.querySelectorAll('details.provenance-details')[i];
      const s = d.querySelector('summary');
      const vw = document.documentElement.clientWidth;
      const inside = (el) => {
        if (!el) return true;
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= vw + 0.5;
      };
      return {
        open: d.open,
        name: s.textContent.trim().replace(/\s+/g, ' '),
        title: s.hasAttribute('title') || d.hasAttribute('title'),
        hashInside: inside(d.querySelector('code.hash')),
        copyInside: inside(d.querySelector('.hash-copy')),
        pageOk: document.documentElement.scrollWidth <= window.innerWidth,
      };
    }, i);
  for (let i = 0; i < n; i++) {
    const s = summaries.nth(i);
    await s.scrollIntoViewIfNeeded();
    const st0 = await state(i);
    const name = st0.name;
    if (!/^Where (does|do) this (number|answer)|^Where do these numbers/.test(name) || !/ — \S/.test(name)) {
      failures.push(`provenance: "${name}" is not a contextual "Where does this number come from?" name`);
    }
    if (st0.title) failures.push(`provenance: ${name}: relies on a title attribute`);
    if (st0.open) failures.push(`provenance: ${name}: open before being asked`);
    await s.focus();
    await page.keyboard.press('Enter');
    const st1 = await state(i);
    if (!st1.open) failures.push(`provenance: ${name}: Enter did not open it`);
    if (!st1.hashInside || !st1.copyInside) failures.push(`provenance: ${name}: hash or copy button outside the viewport`);
    if (!st1.pageOk) failures.push(`provenance: ${name}: page scrolls horizontally while open`);
    await page.keyboard.press('Space');
    if ((await state(i)).open) failures.push(`provenance: ${name}: Space did not close it`);
    await s.tap();
    if (!(await state(i)).open) failures.push(`provenance: ${name}: a tap did not open it`);
    await s.tap();
    if ((await state(i)).open) failures.push(`provenance: ${name}: a second tap did not close it`);
  }
  return { checked: n, failures };
}

async function checkTabs(page) {
  const failures = [];
  const state = () =>
    page.evaluate(() => ({
      selected: [...document.querySelectorAll('[role=tab]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent),
      focused: document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement.textContent : null,
      inOrder: [...document.querySelectorAll('[role=tab]')].filter((t) => t.tabIndex >= 0).length,
      panelOk: (() => {
        const t = document.querySelector('[role=tab][aria-selected=true]');
        const p = t && document.getElementById(t.getAttribute('aria-controls'));
        return !!p && p.getAttribute('role') === 'tabpanel' && !p.hidden && p.getAttribute('aria-labelledby') === t.id;
      })(),
    }));
  const names = await page.locator('[role=tab]').allTextContents();
  const start = (await state()).selected[0];
  await page.locator('[role=tab][aria-selected=true]').focus();
  const seq = [];
  const expect = async (key, want) => {
    await page.keyboard.press(key);
    const s = await state();
    seq.push(`${key}→${s.selected[0]}`);
    if (s.selected.length !== 1 || s.selected[0] !== want) failures.push(`tabs: ${key} selected ${s.selected.join(',')} instead of ${want}`);
    if (s.focused !== want) failures.push(`tabs: after ${key} focus is on ${s.focused} instead of ${want}`);
    if (s.inOrder !== 1) failures.push(`tabs: ${s.inOrder} tabs in the Tab order after ${key}`);
    if (!s.panelOk) failures.push(`tabs: visible panel not linked to the selected tab after ${key}`);
  };
  const i = names.indexOf(start);
  await expect('ArrowLeft', names[(i - 1 + names.length) % names.length]);
  await expect('ArrowRight', names[i]);
  await expect('End', names[names.length - 1]);
  await expect('ArrowRight', names[0]); // wraps
  await expect('ArrowLeft', names[names.length - 1]); // wraps back
  await expect('Home', names[0]);
  return { failures, summary: seq.join(' ') };
}

// In-page state of one glossary button and its definition.
function termState(i) {
  const b = document.querySelectorAll('.term-trigger')[i];
  const tip = document.getElementById(b.getAttribute('aria-describedby'));
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2] };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const open = !!tip && !tip.hidden && tip.getBoundingClientRect().width > 0;
  const r = tip?.getBoundingClientRect();
  const cs = tip && getComputedStyle(tip);
  const [x, y] = open ? [lum(parse(cs.color)), lum(parse(cs.backgroundColor))].sort((p, q) => q - p) : [0, 0];
  const ids = [...document.querySelectorAll('.term-trigger')].map((t) => t.getAttribute('aria-describedby'));
  return {
    name: b.getAttribute('aria-label'),
    open,
    expanded: b.getAttribute('aria-expanded'),
    focused: document.activeElement === b,
    role: tip?.getAttribute('role'),
    uniqueIds: new Set(ids).size === ids.length && ids.every((id) => document.querySelectorAll(`[id="${id}"]`).length === 1),
    focusables: tip ? tip.querySelectorAll('a[href], button, input, select, textarea, [tabindex]').length : -1,
    inside: open ? r.left >= -0.5 && r.right <= window.innerWidth + 0.5 : null,
    pageOk: document.documentElement.scrollWidth <= window.innerWidth,
    contrast: open ? (x + 0.05) / (y + 0.05) : null,
    rect: open ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null,
  };
}

async function checkGlossary(page, def) {
  const failures = [];
  const triggers = page.locator('.term-trigger');
  const n = await triggers.count();
  const names = new Set();
  for (let i = 0; i < n; i++) names.add(await triggers.nth(i).getAttribute('aria-label'));
  for (const want of def.terms) if (!names.has(want)) failures.push(`glossary: no "${want}" button`);
  const st = () => page.evaluate(termState, i);
  let i = 0;
  const expectOpen = (s, want, step) => {
    if (s.open !== want) failures.push(`glossary: ${s.name} ${step}: definition ${s.open ? 'open' : 'closed'}, expected ${want ? 'open' : 'closed'}`);
    if (s.expanded !== String(s.open)) failures.push(`glossary: ${s.name} ${step}: aria-expanded=${s.expanded} while ${s.open ? 'open' : 'closed'}`);
    if (s.open) {
      if (!s.inside) failures.push(`glossary: ${s.name} ${step}: definition outside the viewport`);
      if (s.contrast < 4.5) failures.push(`glossary: ${s.name} ${step}: definition text ${s.contrast.toFixed(2)} < 4.5`);
    }
    if (!s.pageOk) failures.push(`glossary: ${s.name} ${step}: page scrolls horizontally`);
  };
  for (i = 0; i < n; i++) {
    const t = triggers.nth(i);
    await t.scrollIntoViewIfNeeded();
    // Keyboard: arrive by Tab (so it is a keyboard focus), then Escape / Enter / Space / Tab away.
    await t.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    let s = await st();
    if (!s.focused) failures.push(`glossary: ${s.name}: not reached by Tab`);
    if (s.role !== 'tooltip') failures.push(`glossary: ${s.name}: aria-describedby does not name a role=tooltip`);
    if (!s.uniqueIds) failures.push('glossary: definition ids are not unique');
    if (s.focusables !== 0) failures.push(`glossary: ${s.name}: definition holds ${s.focusables} focusable elements`);
    expectOpen(s, true, 'on keyboard focus');
    await page.keyboard.press('Escape');
    s = await st();
    expectOpen(s, false, 'after Escape');
    if (!s.focused) failures.push(`glossary: ${s.name}: Escape moved the focus`);
    await page.keyboard.press('Enter');
    expectOpen(await st(), true, 'after Enter');
    await page.keyboard.press('Enter');
    expectOpen(await st(), false, 'after a second Enter');
    await page.keyboard.press('Space');
    expectOpen(await st(), true, 'after Space');
    await page.keyboard.press('Space');
    expectOpen(await st(), false, 'after a second Space');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    expectOpen(await st(), false, 'after Tab away');
    // Mouse: hover opens, moving onto the definition keeps it, leaving closes.
    await page.evaluate(() => document.activeElement?.blur?.());
    const box = await t.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    s = await st();
    expectOpen(s, true, 'on hover');
    if (s.rect) {
      // Straight across the gap (below or above the button) onto the definition's text.
      const x = Math.min(Math.max(box.x + box.width / 2, s.rect.left + 4), s.rect.right - 4);
      const below = s.rect.top >= box.y + box.height;
      await page.mouse.move(x, below ? s.rect.top + 6 : s.rect.bottom - 6, { steps: 4 });
      expectOpen(await st(), true, 'with the mouse on the definition');
    }
    await page.mouse.move(1, 1, { steps: 3 });
    expectOpen(await st(), false, 'after the mouse leaves');
    // Touch: tap opens, a second tap closes, a tap elsewhere closes.
    await t.tap();
    expectOpen(await st(), true, 'after a tap');
    await t.tap();
    expectOpen(await st(), false, 'after a second tap');
    await t.tap();
    await page.touchscreen.tap(2, 2);
    expectOpen(await st(), false, 'after a tap elsewhere');
    await page.evaluate(() => document.activeElement?.blur?.());
  }
  return { failures, checked: n };
}

const SHOTS = new Set(['portfolios-data', 'summary-data', 'positions-data', 'exposure-data', 'performance-data', 'import-map-wide']);

if (!skipBuild) {
  execSync('npx vite build --logLevel warn', { cwd: webDir, stdio: 'inherit' });
}
const server = await preview({ root: webDir, logLevel: 'warn', preview: { port: 4179, strictPort: false, host: '127.0.0.1' } });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const results = [];
try {
  for (const sc of scenarios.filter((s) => !only || s.name.includes(only))) {
    for (const theme of ['light', 'dark']) {
      try {
        results.push(await runScenario(browser, base, sc, theme, 360));
      } catch (e) {
        results.push({ scenario: sc.name, theme, width: 360, failures: [`could not run: ${String(e.message).split('\n')[0]}`] });
      }
    }
  }
  if (shotsDir) {
    for (const name of ['summary-data', 'exposure-data', 'performance-data']) {
      const sc = scenarios.find((s) => s.name === name);
      try {
        results.push(await runScenario(browser, base, sc, 'light', 1024));
      } catch (e) {
        results.push({ scenario: sc.name, theme: 'light', width: 1024, failures: [`could not run: ${String(e.message).split('\n')[0]}`] });
      }
    }
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

// ---------------------------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------------------------
const failed = results.filter((r) => r.failures.length);
const fmt = (v) => (v == null ? '—' : v.toFixed(2));
const lines = [
  `# AT-8 / AT-9 / AT-10 browser check`,
  '',
  `Tool: \`apps/web/scripts/a11y-check.mjs\` · Playwright ${pwVersion} · Chromium ${browser.version()} · Node ${process.version}`,
  `Viewport 360x800 (plus 1024 for screenshots), light and dark via prefers-color-scheme, every <details> open, API mocked.`,
  '',
  `Result: **${failed.length === 0 ? 'PASS' : 'FAIL'}** — ${results.length} runs, ${failed.length} with failures.`,
  '',
  '| Scenario | Theme | Width | Page width | Text checked (min ratio) | Borders checked (min ratio) | Tab stops | Scrolling regions | Tabs keys | Glossary buttons | Provenance disclosures | Result |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...results.map(
    (r) =>
      `| ${r.scenario} | ${r.theme} | ${r.width} | ${r.pageWidth ?? '—'} | ${r.textChecked ?? '—'} (${fmt(r.minText)}) | ${r.nonTextChecked ?? '—'} (${fmt(r.minNonText)}) | ${r.tabStops ?? '—'} | ${(r.scrollingRegions ?? []).join(', ') || '—'} | ${r.tabs ? 'ok' : r.failures.some((f) => f.startsWith('tabs:')) ? 'FAIL' : '—'} | ${r.glossary == null ? '—' : `${r.glossary}${r.failures.some((f) => f.startsWith('glossary:')) ? ' FAIL' : ' ok'}`} | ${r.provenance == null ? '—' : `${r.provenance}${r.failures.some((f) => f.startsWith('provenance:')) ? ' FAIL' : ' ok'}`} | ${r.failures.length ? 'FAIL' : 'pass'} |`,
  ),
];
const unmeasurable = [...new Set(results.flatMap((r) => r.unmeasurable ?? []))];
if (unmeasurable.length) lines.push('', 'Text over a gradient (not measured automatically):', ...unmeasurable.map((u) => `- ${u}`));
const exempt = results.reduce((n, r) => n + (r.exempt ?? 0), 0);
lines.push('', `Disabled controls (exempt from WCAG contrast) skipped: ${exempt} text elements across all runs.`);
const tabSeq = results.find((r) => r.tabs)?.tabs;
if (tabSeq) lines.push('', `Tabs key sequence checked in every portfolio run: \`${tabSeq}\``);
if (failed.length) {
  lines.push('', '## Failures');
  for (const r of failed) lines.push('', `### ${r.scenario} · ${r.theme} · ${r.width}`, ...r.failures.map((f) => `- ${f}`));
}
const report = lines.join('\n') + '\n';
console.log(report);
if (reportPath) writeFileSync(reportPath, report);
process.exit(failed.length ? 1 : 0);
