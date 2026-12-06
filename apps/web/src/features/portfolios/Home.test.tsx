// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockApi } from '../../test/mockApi';
import { Home } from './Home';

const me = { id: 'u1', email: 'ana@example.com', jurisdiction: 'ES', base_currency: 'EUR' };
const portfolios = [
  { id: 'p1', name: 'Long term', type: 'taxable', base_currency: 'EUR' },
  { id: 'p2', name: 'Pension', type: 'pension', base_currency: 'USD' },
];

describe('Home (portfolios list)', () => {
  it('lists the portfolios returned by the API', async () => {
    mockApi({ 'GET /v1/portfolios': { data: portfolios } });
    render(<Home me={me} onLogout={vi.fn()} />);

    expect(await screen.findByText('Long term')).toBeTruthy();
    expect(screen.getByText('Pension')).toBeTruthy();
    expect(screen.getByText('pension · USD')).toBeTruthy();
    expect(screen.queryByText('No portfolios yet.')).toBeNull();
  });

  it('shows the empty state and creates a portfolio in the user base currency', async () => {
    let list: typeof portfolios = [];
    const calls = mockApi({
      'GET /v1/portfolios': () => ({ body: { data: list } }),
      'POST /v1/portfolios': () => {
        list = [portfolios[0]];
        return { status: 201, body: portfolios[0] };
      },
    });
    render(<Home me={me} onLogout={vi.fn()} />);

    expect(await screen.findByText('No portfolios yet.')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('New portfolio name'), { target: { value: 'Long term' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Long term')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Long term',
      type: 'taxable',
      base_currency: 'EUR',
    });
  });

  it('opens a portfolio on its summary tab and keeps the other views reachable', async () => {
    mockApi({
      'GET /v1/portfolios': { data: portfolios },
      'GET /v1/portfolios/p1/exposure': {
        data: {
          dimension: 'sector', total_value_base: '0', base_currency: 'EUR', slices: [], weights: [], look_through: [],
          concentration: { topN: [], hhi: '0', effectiveN: '0', nominalN: 0 }, cash_weight: '0',
        },
        provenance: { engineVersion: '1', inputHash: 'h', methodology: 'm' },
        gaps: [],
        staleness: { prices_as_of: null, fx_as_of: null, holdings_as_of: null },
      },
      'GET /v1/portfolios/p1/performance': { data: null, gaps: [], staleness: { prices_as_of: null } },
      'GET /v1/portfolios/p1/positions': { data: { positions: [], cash: [] } },
    });
    const { container } = render(<Home me={me} onLogout={vi.fn()} />);
    fireEvent.click(await screen.findByText('Long term'));

    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeTruthy();
    const tabs = () => screen.getAllByRole('tab').map((b) => [b.textContent, b.getAttribute('aria-selected'), b.className]);
    expect(screen.getByRole('tablist', { name: 'Portfolio views' })).toBeTruthy();
    expect(tabs()).toEqual([
      ['summary', 'true', 'tab active'],
      ['positions', 'false', 'tab'],
      ['exposure', 'false', 'tab'],
      ['performance', 'false', 'tab'],
      ['import', 'false', 'tab'],
    ]);
    // The Summary content lives in the panel labelled by the Summary tab.
    expect(screen.getByRole('tabpanel', { name: 'summary' }).contains(screen.getByRole('heading', { name: 'Summary' }))).toBe(true);

    // Positions is still one click away and renders as before.
    fireEvent.click(screen.getByRole('tab', { name: 'positions' }));
    await waitFor(() => expect(screen.getByText('No positions. Import a CSV or add transactions.')).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'positions' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'summary' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tabpanel', { name: 'positions' }).textContent).toContain('No positions.');
    expect(container.querySelector('[aria-pressed]')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Summary' })).toBeNull();
  });

  it('returns to the summary after an import', async () => {
    mockApi({
      'GET /v1/portfolios': { data: portfolios },
      'GET /v1/portfolios/p1/exposure': () => ({ status: 500, body: { type: 'x', title: 'boom', status: 500, trace_id: 't' } }),
      'GET /v1/portfolios/p1/performance': { data: null, gaps: [], staleness: { prices_as_of: null } },
      'POST /v1/portfolios/p1/import': { imported: 1, skipped: [] },
    });
    const { container } = render(<Home me={me} onLogout={vi.fn()} />);
    fireEvent.click(await screen.findByText('Long term'));
    fireEvent.click(screen.getByRole('tab', { name: 'import' }));
    fireEvent.change(container.querySelector('textarea')!, { target: { value: 'ticker,date,quantity,price,currency\nAAPL,2026-02-02,1,1,USD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next: map columns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    fireEvent.click(await screen.findByRole('button', { name: 'View summary →' }));

    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeTruthy();
    const summaryTab = screen.getByRole('tab', { name: 'summary' });
    expect(summaryTab.className).toBe('tab active');
    expect(summaryTab.getAttribute('aria-selected')).toBe('true');
    // The "View summary" button is gone; keyboard focus lands on the Summary tab, not on <body>.
    expect(document.activeElement).toBe(summaryTab);
  });
});

describe('Home states and actions (AT-7)', () => {
  it('never shows "No portfolios yet" when the list failed; Retry loads it', async () => {
    let fail = true;
    mockApi({
      'GET /v1/portfolios': () =>
        fail ? { status: 500, body: { type: 'x', title: 'Internal error', status: 500, trace_id: 'tr-p' } } : { body: { data: portfolios } },
    });
    render(<Home me={me} onLogout={vi.fn()} />);

    expect(screen.getByRole('status').textContent).toBe('Loading portfolios…');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Could not load portfolios: Internal error Trace ID tr-p Copy trace ID Retry portfolios');
    expect(screen.queryByText('No portfolios yet.')).toBeNull();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry portfolios' }));
    expect(await screen.findByText('Long term')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a network failure is an error, not an empty list', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    render(<Home me={me} onLogout={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach the server');
    expect(screen.queryByText('No portfolios yet.')).toBeNull();
  });

  it('creates once on a double click and reports a failed create with its trace id', async () => {
    let fail = true;
    const calls = mockApi({
      'GET /v1/portfolios': { data: [] },
      'POST /v1/portfolios': () =>
        fail
          ? { status: 400, body: { type: 'x', title: 'Invalid portfolio', detail: 'name too long', status: 400, trace_id: 'tr-c' } }
          : { status: 201, body: portfolios[0] },
    });
    render(<Home me={me} onLogout={vi.fn()} />);
    await screen.findByText('No portfolios yet.');
    const create = screen.getByRole('button', { name: 'Create' });
    fireEvent.click(create);
    fireEvent.click(create);
    expect((create as HTMLButtonElement).disabled).toBe(true);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Could not create the portfolio: Invalid portfolio — name too long Trace ID tr-c Copy trace ID');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    expect((create as HTMLButtonElement).disabled).toBe(false);

    fail = false;
    fireEvent.click(create);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2);
  });
});
