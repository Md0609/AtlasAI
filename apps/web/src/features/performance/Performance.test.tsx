// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PerformanceResponse } from '../../api';
import { mockApi } from '../../test/mockApi';
import { Performance } from './Performance';
import { provenanceRows, textOf } from '../../test/text';
import { expectTerms } from '../../test/glossary';

const portfolio = { id: 'p1', name: 'Long term', type: 'taxable', base_currency: 'EUR' };

const ADR001 =
  'TWR and drawdown undefined: positions were held with negative cash (purchases without recorded deposits); record the deposits that funded them (ADR-001)';

function response(data: Partial<NonNullable<PerformanceResponse['data']>> = {}, gaps: PerformanceResponse['gaps'] = []): PerformanceResponse {
  return {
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
      ...data,
    },
    provenance: {
      engineVersion: '1.1.0',
      inputHash: 'abcdef0123456789abcdef',
      methodology: 'performance.v1',
      inputs: { pricesAsOf: '2026-11-10', fxAsOf: '2026-11-09', holdingsAsOf: null },
    },
    gaps,
    staleness: { prices_as_of: '2026-11-10', fx_as_of: '2026-11-09', holdings_as_of: null },
  };
}

const figure = (label: string) => screen.getByRole('heading', { name: label, level: 3 }).closest('li')!;
const figureValue = (label: string) => figure(label).querySelector('.kpi-value')!.textContent;
const chart = (name: string) => screen.getByRole('region', { name });
const barItems = (el: HTMLElement) => [...el.querySelectorAll('.bars > li')] as HTMLElement[];
const barText = (li: HTMLElement) => `${li.querySelector('.bar-label')!.textContent}=${li.querySelector('.bar-value')!.textContent}`;

describe('Performance', () => {
  it('shows the four figures with their meaning, then bars of the same figures, then a folded table', async () => {
    const calls = mockApi({ 'GET /v1/portfolios/p1/performance': response() });
    const { container } = render(<Performance portfolio={portfolio} />);

    expect(await screen.findByText('Window 2 Jan 2026 → 10 Nov 2026')).toBeTruthy();
    expect(calls[0].path).toBe('/v1/portfolios/p1/performance?method=both');
    expect(figureValue('Time-weighted return (TWR)')).toBe('8.77%');
    expect(figureValue('Money-weighted return (MWR / XIRR)')).toBe('7.12%');
    expect(figureValue('Max drawdown')).toBe('12.34%');
    expect(figureValue('Current drawdown')).toBe('2.00%');
    // One line each: TWR ignores flow timing over the window, MWR is per year and weighs the flows.
    expect(figure('Time-weighted return (TWR)').textContent).toContain('whatever the timing of your deposits and withdrawals');
    expect(figure('Money-weighted return (MWR / XIRR)').textContent).toContain('per year (annualised)');

    const returns = chart('Returns over the window');
    expect(barItems(returns).map(barText)).toEqual(['Time-weighted return (TWR)=8.77%', 'Money-weighted return (MWR / XIRR)=7.12%']);
    // The largest shown fills the track; tracks are decoration, the text is the alternative.
    const twrTrack = barItems(returns)[0].querySelector('.bar-track')!;
    expect(twrTrack.getAttribute('aria-hidden')).toBe('true');
    expect((twrTrack.querySelector('.bar-fill') as HTMLElement).style.width).toBe('100%');
    expect(barItems(chart('Drawdown')).map(barText)).toEqual(['Max drawdown=12.34%', 'Current drawdown=2.00%']);

    // Local and FX are separate, labelled bars per currency — never one stacked/added bar.
    const decomp = chart('Local vs FX return by currency');
    const usd = within(decomp).getByRole('heading', { name: 'USD' }).closest('li')!;
    expect(barItems(usd).map(barText)).toEqual(['Local return=12.00%', 'FX return=-3.40%']);
    expect(barItems(usd)[1].className).toBe('bar bar-fx');
    expect(barItems(usd)[1].querySelector('.bar-fill')!.className).toBe('bar-fill bar-negative');
    expect(decomp.textContent).toContain('not added together or into the TWR');
    expect(decomp.textContent).not.toMatch(/total|contribution/i);
    // A real 0 % FX return (base currency) is a measurement: drawn as a value, not as missing.
    const eur = within(decomp).getByRole('heading', { name: 'EUR' }).closest('li')!;
    expect(barItems(eur).map(barText)).toEqual(['Local return=5.00%', 'FX return=0.00%']);
    expect(barItems(eur)[1].querySelector('.bar-track')).not.toBeNull();

    // Folded detail with every value at 3 decimals.
    const toggle = screen.getByText('Show all figures as a table');
    const details = toggle.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(toggle);
    const rows = within(details).getAllByRole('row').map((r) => r.textContent);
    expect(rows).toEqual([
      'FigureValue',
      'Time-weighted return (TWR)8.765%',
      'Money-weighted return (MWR / XIRR)7.120%',
      'Max drawdown12.340%',
      'Current drawdown2.000%',
      'CurrencyLocal returnFX return',
      'USD12.000%-3.400%',
      'EUR5.000%0.000%',
    ]);

    // Provenance (AT-10): behind each figure and the decomposition, one shared presentation with the
    // full hash, methodology, version, window and the performance dates — no global footer line.
    expect(container.querySelector('.performance > .provenance')).toBeNull();
    for (const m of ['Time-weighted return (TWR)', 'Money-weighted return (MWR / XIRR)', 'Max drawdown', 'Current drawdown']) {
      const source = within(figure(m)).getByText('Where does this number come from?').closest('details')!;
      expect(source.querySelector('summary')!.textContent).toBe(`Where does this number come from? — ${m}`);
      expect(source.open).toBe(false);
    }
    const source = within(figure('Max drawdown')).getByText('Where does this number come from?').closest('details')!;
    expect(provenanceRows(source)).toEqual([
      'Engine version: 1.1.0',
      'Methodology: performance.v1',
      'Input hash: abcdef0123456789abcdef',
      'Window: 2 Jan 2026 → 10 Nov 2026',
      'Prices as of: 10 Nov 2026',
      'FX rates as of: 9 Nov 2026',
    ]);
    expect(textOf(source.querySelector('.provenance-scope'))).toContain('performance response; this figure is its field max_drawdown');
    const decompSource = within(decomp).getByText('Where do these numbers come from?').closest('details')!;
    expect(textOf(decompSource.querySelector('.provenance-scope'))).toContain('field currency_decomposition');
    expect(container.querySelector('.gaps')).toBeNull();
  });

  it('keeps negatives, large magnitudes and an exact zero as the API sent them', async () => {
    mockApi({
      'GET /v1/portfolios/p1/performance': response({
        twr: '-0.5',
        mwr: '12.3456',
        max_drawdown: '0',
        current_drawdown: '-0.0001',
        currency_decomposition: [{ currency: 'JPY', localReturn: '1234.5', fxReturn: '-0.9999' }],
      }),
    });
    render(<Performance portfolio={portfolio} />);
    await screen.findByText(/^Window \d/);

    expect(figureValue('Time-weighted return (TWR)')).toBe('-50.00%');
    expect(figureValue('Money-weighted return (MWR / XIRR)')).toBe('1,234.56%');
    expect(figureValue('Max drawdown')).toBe('0.00%');
    expect(figureValue('Current drawdown')).toBe('-0.01%');

    const returns = chart('Returns over the window');
    expect(returns.textContent).toContain('not to 100%');
    const [twr, mwr] = barItems(returns);
    expect(twr.querySelector('.bar-fill')!.className).toBe('bar-fill bar-negative');
    expect(twr.querySelector('.bar-zero')).not.toBeNull();
    expect((mwr.querySelector('.bar-fill') as HTMLElement).style.width).toMatch(/^9\d\.\d{3}%$/);
    // Zero has a track and a 0-length bar, and its text says 0.00 %.
    const max = barItems(chart('Drawdown'))[0];
    expect(barText(max)).toBe('Max drawdown=0.00%');
    expect(max.className).not.toContain('bar-missing');
    expect(barItems(chart('Local vs FX return by currency')).map(barText)).toEqual(['Local return=123,450.00%', 'FX return=-99.99%']);
  });

  it('ADR-001: TWR and drawdown null keep no bar and show the engine’s gap; MWR and decomposition stay', async () => {
    mockApi({
      'GET /v1/portfolios/p1/performance': response(
        { twr: null, max_drawdown: null, current_drawdown: null, mwr: '0.04' },
        [{ component: 'performance', reason: ADR001 }],
      ),
    });
    const { container } = render(<Performance portfolio={portfolio} />);
    await screen.findByText(/^Window \d/);

    expect(figureValue('Time-weighted return (TWR)')).toBe('Not available');
    expect(figure('Time-weighted return (TWR)').textContent).toContain(ADR001);
    expect(figureValue('Money-weighted return (MWR / XIRR)')).toBe('4.00%');
    expect(figure('Money-weighted return (MWR / XIRR)').textContent).not.toContain(ADR001);

    const [twr, mwr] = barItems(chart('Returns over the window'));
    expect(twr.className).toContain('bar-missing');
    expect(twr.querySelector('.bar-track')).toBeNull();
    expect(twr.textContent).toContain('No bar: the engine could not compute it; the reason is in the data gaps below.');
    expect((mwr.querySelector('.bar-fill') as HTMLElement).style.width).toBe('100%');
    for (const li of barItems(chart('Drawdown'))) {
      expect(li.querySelector('.bar-track')).toBeNull();
      expect(li.querySelector('.bar-value')!.textContent).toBe('Not available');
    }
    expect(barItems(chart('Local vs FX return by currency'))).toHaveLength(4);
    expect(container.querySelector('.gaps')!.textContent).toBe(`Data gap ${ADR001}`);
    fireEvent.click(screen.getByText('Show all figures as a table'));
    expect(screen.getByRole('cell', { name: 'Time-weighted return (TWR)' }).nextElementSibling!.textContent).toBe('not available');
  });

  it('tells null (not computed) apart from a field absent from the response', async () => {
    const data = response({ mwr: null, currency_decomposition: [{ currency: 'GBP', localReturn: null, fxReturn: '0.01' }] });
    delete (data.data as Record<string, unknown>).current_drawdown;
    mockApi({ 'GET /v1/portfolios/p1/performance': data });
    render(<Performance portfolio={portfolio} />);
    await screen.findByText(/^Window \d/);

    // MWR null with no MWR gap in the response: no reason is invented.
    expect(figureValue('Money-weighted return (MWR / XIRR)')).toBe('Not available');
    expect(figure('Money-weighted return (MWR / XIRR)').textContent).toContain('The engine returned no value for it.');
    expect(figureValue('Current drawdown')).toBe('Not in this response');
    expect(figure('Current drawdown').querySelector('.badge')).toBeNull();

    const gbp = barItems(chart('Local vs FX return by currency'));
    expect(gbp.map(barText)).toEqual(['Local return=Not available', 'FX return=1.00%']);
    expect(gbp[0].querySelector('.bar-track')).toBeNull();
    fireEvent.click(screen.getByText('Show all figures as a table'));
    expect(screen.getByRole('cell', { name: 'GBP' }).closest('tr')!.textContent).toBe('GBPnot available1.000%');
    expect(screen.getByRole('cell', { name: 'Current drawdown' }).nextElementSibling!.textContent).toBe('not in response');
  });

  it('says so when the currency breakdown is empty or not in the response', async () => {
    mockApi({ 'GET /v1/portfolios/p1/performance': response({ currency_decomposition: [] }) });
    const { unmount } = render(<Performance portfolio={portfolio} />);
    expect(await within(await screen.findByRole('region', { name: 'Local vs FX return by currency' })).findByText(
      'The engine returned no currency breakdown for this window.',
    )).toBeTruthy();
    unmount();

    const absent = response();
    delete (absent.data as Record<string, unknown>).currency_decomposition;
    mockApi({ 'GET /v1/portfolios/p1/performance': absent });
    render(<Performance portfolio={portfolio} />);
    expect(await screen.findByText('The currency breakdown is not in this response.')).toBeTruthy();
  });

  it('shows the not-enough-history state with its gaps and no invented provenance', async () => {
    mockApi({
      'GET /v1/portfolios/p1/performance': {
        data: null,
        gaps: [{ component: 'performance', reason: 'insufficient history: need transactions and at least 2 daily valuations' }],
        staleness: { prices_as_of: null, fx_as_of: null, holdings_as_of: null },
      },
    });
    const { container } = render(<Performance portfolio={portfolio} />);

    expect(await screen.findByText('Not enough history yet.')).toBeTruthy();
    expect(container.querySelector('.gaps')?.textContent).toBe(
      'Data gap insufficient history: need transactions and at least 2 daily valuations',
    );
    expect(container.querySelector('.provenance')).toBeNull();
    expect(container.querySelector('.bars')).toBeNull();
  });

  it('keeps provenance reachable in the not-enough-history state when the response carries it (AT-10)', async () => {
    mockApi({
      'GET /v1/portfolios/p1/performance': {
        data: null,
        provenance: { engineVersion: '1.1.0', inputHash: 'abcdef0123456789abcdef', methodology: 'performance.v1' },
        gaps: [{ component: 'performance', reason: 'insufficient history' }],
        staleness: { prices_as_of: null, fx_as_of: null, holdings_as_of: null },
      },
    });
    const { container } = render(<Performance portfolio={portfolio} />);
    expect(await screen.findByText('Not enough history yet.')).toBeTruthy();
    const source = screen.getByText('Where does this answer come from?').closest('details')!;
    expect(provenanceRows(source)).toEqual([
      'Engine version: 1.1.0',
      'Methodology: performance.v1',
      'Input hash: abcdef0123456789abcdef',
      'Prices as of: not reported',
      'FX rates as of: not reported',
    ]);
    // The gap stays visible, outside the disclosure.
    expect(container.querySelector('.gaps')?.closest('details')).toBeNull();
  });

  it('reports staleness honestly when the API has no date', async () => {
    const r = response();
    r.staleness = { prices_as_of: '2026-11-10', fx_as_of: null };
    mockApi({ 'GET /v1/portfolios/p1/performance': r });
    render(<Performance portfolio={portfolio} />);
    await screen.findByText(/^Window \d/);
    const source = within(figure('Time-weighted return (TWR)')).getByText('Where does this number come from?').closest('details')!;
    expect(provenanceRows(source)).toContain('FX rates as of: not reported');
    expect(provenanceRows(source)).toContain('Prices as of: 10 Nov 2026');
  });

  it('shows a human error with trace id and a working Retry', async () => {
    let fail = true;
    mockApi({
      'GET /v1/portfolios/p1/performance': () =>
        fail
          ? { status: 500, body: { type: 'about:blank', title: 'Internal error', status: 500, trace_id: 'tr-7' } }
          : { body: response() },
    });
    render(<Performance portfolio={portfolio} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Could not load performance: Internal error Trace ID tr-7 Copy trace ID Retry performance');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry performance' }));
    await waitFor(() => expect(figureValue('Time-weighted return (TWR)')).toBe('8.77%'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a network failure is an error with Retry, not an endless spinner', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    render(<Performance portfolio={portfolio} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach the server');
  });

  it('never shows portfolio A’s late answer under portfolio B', async () => {
    const pending: Record<string, (r: Response) => void> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string) => new Promise<Response>((resolve) => { pending[input.split('/')[3]] = resolve; })),
    );
    const { rerender } = render(<Performance portfolio={portfolio} />);
    rerender(<Performance portfolio={{ ...portfolio, id: 'p2' }} />);

    // B answers first, then A's stale answer arrives.
    await act(async () => pending.p2(new Response(JSON.stringify(response({ twr: '0.22' })))));
    await waitFor(() => expect(figureValue('Time-weighted return (TWR)')).toBe('22.00%'));
    await act(async () => pending.p1(new Response(JSON.stringify(response({ twr: '0.11' })))));
    expect(figureValue('Time-weighted return (TWR)')).toBe('22.00%');
  });

  it('links TWR, MWR and provenance to the central glossary without changing the figures (AT-9)', async () => {
    mockApi({ 'GET /v1/portfolios/p1/performance': response() });
    const { container } = render(<Performance portfolio={portfolio} />);
    await waitFor(() => expect(figureValue('Time-weighted return (TWR)')).toBe('8.77%'));
    expectTerms(container, ['twr', 'mwr', 'provenance']);
    expect(within(figure('Time-weighted return (TWR)')).getByRole('button', { name: 'Explain TWR' })).toBeTruthy();
    expect(within(figure('Money-weighted return (MWR / XIRR)')).getByRole('button', { name: 'Explain MWR' })).toBeTruthy();
    expect(within(figure('Max drawdown')).queryByRole('button', { name: /^Explain (TWR|MWR)$/ })).toBeNull();
    expect(figureValue('Money-weighted return (MWR / XIRR)')).toBe('7.12%');
  });
});
