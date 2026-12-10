// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ExposureResponse } from '../../api';
import { mockApi } from '../../test/mockApi';
import { Exposure } from './Exposure';
import { provenanceRows, textOf } from '../../test/text';
import { expectTerms } from '../../test/glossary';

const portfolio = { id: 'p1', name: 'Long term', type: 'taxable', base_currency: 'EUR' };

type Slices = ExposureResponse['data']['slices'];

const response = (dimension: string, slices?: Slices, extra: Partial<ExposureResponse['data']> = {}): ExposureResponse => ({
  data: {
    dimension,
    total_value_base: '1000',
    base_currency: 'EUR',
    slices: slices ?? [
      { key: 'Technology', weight: '0.6', marketValueBase: '600' },
      { key: 'UNKNOWN', weight: '0.25', marketValueBase: '250' },
      { key: 'CASH', weight: '0.15', marketValueBase: '150' },
    ],
    weights: [],
    look_through: [
      { securityId: 's1', label: 'Apple Inc.', weight: '0.6', viaDirect: '0.5', viaFunds: '0.1' },
      { securityId: null, label: 'Unknown', weight: '0.25', viaDirect: '0', viaFunds: '0.25' },
    ],
    concentration: { topN: [], hhi: '0.4225', effectiveN: '2.3669', nominalN: 2 },
    cash_weight: '0.15',
    ...extra,
  },
  provenance: { engineVersion: '1.2.3', inputHash: 'abcdef0123456789', methodology: 'look-through-v1' },
  gaps: [{ component: 'holdings', reason: 'Fund XYZ has no holdings breakdown' }],
  staleness: { prices_as_of: '2026-11-10', fx_as_of: null, holdings_as_of: null },
});

const dim = (path: string) => new URL(path, 'http://x').searchParams.get('dimension')!;

/** Ten known sectors (0.10 … 0.01) plus UNKNOWN larger than all of them. */
const many: Slices = [
  { key: 'UNKNOWN', weight: '0.30', marketValueBase: '300' },
  ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map((k, i) => ({
    key: k,
    weight: `0.${String(10 - i).padStart(2, '0')}`,
    marketValueBase: `${(10 - i) * 10}`,
  })),
];

const bars = (c: HTMLElement) => [...c.querySelectorAll('.bars > li')] as HTMLElement[];
const label = (li: HTMLElement) => textOf(li.querySelector('.bar-label'));

describe('Exposure', () => {
  it('shows bars first, keeps UNKNOWN and CASH as their own entries and the full table folded', async () => {
    mockApi({ 'GET /v1/portfolios/p1/exposure': ({ path }) => ({ body: response(dim(path)) }) });
    const { container } = render(<Exposure portfolio={portfolio} />);

    const chart = await screen.findByRole('region', { name: 'Exposure by sector' });
    const items = bars(container);
    expect(items.map(label)).toEqual(['Technology', 'CASH', 'UNKNOWN']);
    expect(items[0].querySelector('.bar-value')!.textContent).toBe('60.00% · 600.00 EUR');
    const unknownBar = items[2];
    expect(unknownBar.className).toBe('bar bar-unknown');
    expect(unknownBar.textContent).toContain('25.00% · 250.00 EUR');
    expect(unknownBar.textContent).toContain('funds without holdings data and names without a sector classification');
    // Bars are decoration; the list text is the alternative.
    expect(unknownBar.querySelector('.bar-track')!.getAttribute('aria-hidden')).toBe('true');

    // Folded table: native <details>, every engine row with its original figures.
    const toggle = within(chart).getByText('Show all 3 categories as a table');
    const details = toggle.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(toggle);
    expect(details.open).toBe(true);
    const rows = within(details).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(['Technology60.00%600.00 EUR', 'CASH15.00%150.00 EUR', 'UNKNOWN25.00%250.00 EUR']);
    expect(rows[2].className).toBe('unknown');

    // Look-through unknown is a separate row with its own label.
    const unknownLook = screen.getByText('Unknown').closest('tr')!;
    expect(unknownLook.className).toBe('unknown');
    expect(unknownLook.textContent).toBe('Unknown25.00%0.00%25.00%');

    expect(container.textContent).toContain('cash 15.00%');
    expect(container.querySelector('.gaps')?.textContent).toBe('Data gap Fund XYZ has no holdings breakdown');
    // Provenance (AT-10): reachable from total value, the chart, the UNKNOWN bar and look-through /
    // concentration — not one line at the bottom — with the full hash and every exposure date.
    const sources = [...container.querySelectorAll('details.provenance-details')] as HTMLDetailsElement[];
    expect(sources.map((d) => d.querySelector('summary')!.textContent)).toEqual([
      'Where do these numbers come from? — Total value and cash',
      'Where does this number come from? — UNKNOWN',
      'Where do these numbers come from? — Exposure by sector',
      'Where do these numbers come from? — Look-through and concentration',
    ]);
    for (const d of sources) {
      expect(d.open).toBe(false);
      expect(provenanceRows(d)).toEqual([
        'Engine version: 1.2.3',
        'Methodology: look-through-v1',
        'Input hash: abcdef0123456789',
        'Prices as of: 10 Nov 2026',
        'FX rates as of: not reported',
        'Fund holdings as of: not reported',
      ]);
    }
    expect(textOf(unknownBar.querySelector('.provenance-scope'))).toBe(
      'Provenance of the whole exposure response (by sector); this figure is its field slices[key = UNKNOWN]. The engine reports it per response, not per figure.',
    );
    // Not a footer line any more.
    expect(container.querySelector('.card > .provenance')).toBeNull();
    expect(container.textContent).toContain('Total value: 1,000.00 EUR');
    expect(textOf(container)).toContain('HHI 0.423 · effective N 2.37 of 2 names');
    expect(container.textContent).not.toContain('no UNKNOWN row');
  });

  it('draws the top 8 known, Others as their exact sum and UNKNOWN apart even when it is the largest', async () => {
    mockApi({ 'GET /v1/portfolios/p1/exposure': ({ path }) => ({ body: response(dim(path), many) }) });
    const { container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByRole('region', { name: 'Exposure by sector' });

    const items = bars(container);
    expect(items.map(label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Others (2 categories)', 'UNKNOWN']);
    const others = items[8];
    expect(others.className).toBe('bar bar-others');
    expect(others.querySelector('.bar-value')!.textContent).toBe('3.00% · 30.00 EUR');
    expect(others.textContent).toContain('Sum of I, J.');
    expect(container.textContent).toContain('Largest 8 categories, then the other 2 grouped as Others.');
    // UNKNOWN is the longest bar (scale = largest value shown), still outside the ranking.
    expect((items[9].querySelector('.bar-fill') as HTMLElement).style.width).toBe('100%');
    expect((items[0].querySelector('.bar-fill') as HTMLElement).style.width).toBe('33.333%');
    // The table keeps all 11 rows, not the grouped view.
    expect(screen.getByText('Show all 11 categories as a table')).toBeTruthy();
    expect(within(container.querySelector('details.exposure-detail')!).getAllByRole('row')).toHaveLength(12);
  });

  it('works for country and currency, and never infers full coverage when UNKNOWN is absent', async () => {
    const calls = mockApi({
      'GET /v1/portfolios/p1/exposure': ({ path }) => {
        const d = dim(path);
        if (d === 'currency') {
          return { body: response(d, [{ key: 'USD', weight: '0.7', marketValueBase: '700' }, { key: 'EUR', weight: '0.3', marketValueBase: '300' }]) };
        }
        return { body: response(d) };
      },
    });
    const { container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByRole('region', { name: 'Exposure by sector' });

    fireEvent.click(screen.getByRole('button', { name: 'country' }));
    await screen.findByRole('region', { name: 'Exposure by country' });
    expect(screen.getByRole('button', { name: 'country' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('columnheader', { name: 'country' })).toBeTruthy();
    expect(container.textContent).toContain('names without a country classification');

    fireEvent.click(screen.getByRole('button', { name: 'currency' }));
    await screen.findByRole('region', { name: 'Exposure by currency' });
    expect(bars(container).map(label)).toEqual(['USD', 'EUR']);
    expect(container.textContent).toContain('This response has no UNKNOWN row for currency.');
    expect(container.textContent).not.toMatch(/fully known|all funds are known|0\.00% unknown/i);
    expect(calls.map((c) => c.path)).toEqual([
      '/v1/portfolios/p1/exposure?dimension=sector',
      '/v1/portfolios/p1/exposure?dimension=country',
      '/v1/portfolios/p1/exposure?dimension=currency',
    ]);
  });

  it('shows negative cash and weights above 100% on a signed scale with their exact figures (ADR-001)', async () => {
    const leveraged = response('sector', [
      { key: 'Technology', weight: '1.4', marketValueBase: '1400' },
      { key: 'CASH', weight: '-0.4', marketValueBase: '-400' },
    ], { cash_weight: '-0.4' });
    leveraged.gaps = [{ component: 'valuation', reason: 'negative net cash balance: purchases without a recorded deposit are treated as borrowed' }];
    mockApi({ 'GET /v1/portfolios/p1/exposure': leveraged });
    const { container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByRole('region', { name: 'Exposure by sector' });

    const [tech, cash] = bars(container);
    expect(tech.querySelector('.bar-value')!.textContent).toBe('140.00% · 1,400.00 EUR');
    expect(cash.querySelector('.bar-value')!.textContent).toBe('-40.00% · -400.00 EUR');
    const cashFill = cash.querySelector('.bar-fill') as HTMLElement;
    expect(cashFill.className).toBe('bar-fill bar-negative');
    expect(cashFill.style.width).toBe('22.222%');
    expect((tech.querySelector('.bar-fill') as HTMLElement).style.width).toBe('77.778%');
    expect(cash.querySelector('.bar-zero')).toBeTruthy();
    expect(container.textContent).toContain('not to 100%: some values are negative or above 100%');
    expect(container.textContent).toContain('cash -40.00%');
    expect(container.querySelector('.gaps')!.textContent).toContain('negative net cash balance');
  });

  it('a zero net value with something valued is not shown as an empty portfolio', async () => {
    mockApi({
      'GET /v1/portfolios/p1/exposure': response('sector', [], { total_value_base: '0', cash_weight: '0', look_through: [] }),
    });
    const { container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByText(/No sector breakdown: the net value is 0.00 EUR/);
    expect(container.textContent).toContain('That does not mean nothing is held');
    expect(container.querySelector('.bars')).toBeNull();
    expect(container.textContent).toContain('Data gap Fund XYZ');
  });

  it('shows a recoverable error instead of an endless spinner, and retries', async () => {
    let fail = true;
    const calls = mockApi({
      'GET /v1/portfolios/p1/exposure': ({ path }) =>
        fail
          ? { status: 500, body: { type: 'x', title: 'Internal error', status: 500, trace_id: 'tr-1' } }
          : { body: response(dim(path)) },
    });
    const { container } = render(<Exposure portfolio={portfolio} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not load exposure: Internal error');
    expect(alert.textContent).toContain('Trace ID tr-1 Copy trace ID');
    expect(container.querySelector('.spinner')).toBeNull();
    // The dimension switch stays usable during an error.
    expect(screen.getByRole('button', { name: 'country' })).toBeTruthy();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry exposure' }));
    await screen.findByRole('region', { name: 'Exposure by sector' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('never shows a late answer for an earlier dimension under the current one', async () => {
    const pending: Record<string, (r: Response) => void> = {};
    const { vi } = await import('vitest');
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string) => new Promise<Response>((resolve) => { pending[dim(input)] = resolve; })),
    );
    render(<Exposure portfolio={portfolio} />);
    fireEvent.click(screen.getByRole('button', { name: 'country' }));
    await waitFor(() => expect(Object.keys(pending).sort()).toEqual(['country', 'sector']));

    const reply = (d: string) => new Response(JSON.stringify(response(d, [{ key: `${d}-only`, weight: '1', marketValueBase: '1000' }])));
    await act(async () => pending.country(reply('country')));
    await screen.findByText('country-only', { selector: '.bar-label' });
    await act(async () => pending.sector(reply('sector')));
    expect(screen.queryByText('sector-only')).toBeNull();
    expect(screen.getByRole('region', { name: 'Exposure by country' })).toBeTruthy();
  });

  it('does not show one portfolio\'s exposure under another while the new one loads', async () => {
    let release: (r: Response) => void = () => {};
    const { vi } = await import('vitest');
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string) =>
        input.includes('/p1/')
          ? Promise.resolve(new Response(JSON.stringify(response('sector', [{ key: 'P1-sector', weight: '1', marketValueBase: '1' }]))))
          : new Promise<Response>((resolve) => { release = resolve; }),
      ),
    );
    const { rerender, container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByText('P1-sector', { selector: '.bar-label' });
    rerender(<Exposure portfolio={{ ...portfolio, id: 'p2' }} />);
    expect(screen.queryByText('P1-sector')).toBeNull();
    expect(container.querySelector('.spinner')).toBeTruthy();
    await act(async () => release(new Response(JSON.stringify(response('sector', [{ key: 'P2-sector', weight: '1', marketValueBase: '1' }])))));
    await screen.findByText('P2-sector', { selector: '.bar-label' });
  });

  it('links look-through, HHI, effective N, UNKNOWN and provenance to the central glossary, figures unchanged (AT-9)', async () => {
    mockApi({ 'GET /v1/portfolios/p1/exposure': ({ path }) => ({ body: response(dim(path)) }) });
    const { container } = render(<Exposure portfolio={portfolio} />);
    await screen.findByRole('region', { name: 'Exposure by sector' });
    expectTerms(container, ['lookThrough', 'hhi', 'effectiveN', 'unknown', 'provenance']);
    const unknownBar = bars(container).find((li) => label(li) === 'UNKNOWN')!;
    expect(within(unknownBar).getByRole('button', { name: 'Explain unknown' })).toBeTruthy();
    expect(within(unknownBar).queryByRole('button', { name: 'Explain HHI' })).toBeNull();
    expect(textOf(container)).toContain('HHI 0.423 · effective N 2.37 of 2 names');
    expect(unknownBar.querySelector('.bar-value')!.textContent).toBe('25.00% · 250.00 EUR');
  });
});
