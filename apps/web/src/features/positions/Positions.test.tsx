// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockApi } from '../../test/mockApi';
import { Positions } from './Positions';

const portfolio = { id: 'p1', name: 'Long term', type: 'taxable', base_currency: 'EUR' };

describe('Positions', () => {
  it('renders positions and cash from the API without recomputing them', async () => {
    mockApi({
      'GET /v1/portfolios/p1/positions': {
        data: {
          positions: [
            { security_id: 's1', name: 'Apple Inc.', type: 'equity', pricing_currency: 'USD', quantity: '10.5', avg_cost: '180.25', cost_currency: 'USD' },
            { security_id: 's2', name: 'Mystery Co', type: 'equity', pricing_currency: 'EUR', quantity: '3', avg_cost: null, cost_currency: null },
          ],
          cash: [{ currency: 'EUR', amount: '1234.5' }],
        },
      },
    });
    const { container } = render(<Positions portfolio={portfolio} />);

    expect(await screen.findByText('Apple Inc.')).toBeTruthy();
    const rows = [...container.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => td.textContent),
    );
    expect(rows).toEqual([
      ['Apple Inc. USD', '10.5', '180.25 USD'],
      ['Mystery Co EUR', '3', '—'],
    ]);
    // Shared money formatter: fixed locale, the currency's minor unit (2 for EUR).
    expect(screen.getByText('1,234.50 EUR')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deposit EUR' })).toBeTruthy();
  });

  it('shows the empty states', async () => {
    mockApi({ 'GET /v1/portfolios/p1/positions': { data: { positions: [], cash: [] } } });
    render(<Positions portfolio={portfolio} />);

    expect(await screen.findByText('No positions. Import a CSV or add transactions.')).toBeTruthy();
    expect(screen.getByText('No cash recorded.')).toBeTruthy();
  });
});

describe('Positions states and deposit (AT-7)', () => {
  it('a failed load shows one error with Retry and no false empty states', async () => {
    let fail = true;
    mockApi({
      'GET /v1/portfolios/p1/positions': () =>
        fail
          ? { status: 500, body: { type: 'x', title: 'Internal error', status: 500, trace_id: 'tr-pos' } }
          : { body: { data: { positions: [], cash: [{ currency: 'EUR', amount: '5' }] } } },
    });
    render(<Positions portfolio={portfolio} />);

    expect(screen.getByRole('status').textContent).toBe('Loading positions…');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Could not load positions: Internal error Trace ID tr-pos Copy trace ID Retry positions');
    expect(screen.queryByText('No positions. Import a CSV or add transactions.')).toBeNull();
    expect(screen.queryByText('No cash recorded.')).toBeNull();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry positions' }));
    expect(await screen.findByText('5.00 EUR')).toBeTruthy();
    expect(screen.getByText('No positions. Import a CSV or add transactions.')).toBeTruthy();
  });

  it('deposits once on a double click, reloads, and reports a failed deposit with its trace id', async () => {
    let fail = true;
    let cash: Array<{ currency: string; amount: string }> = [];
    const calls = mockApi({
      'GET /v1/portfolios/p1/positions': () => ({ body: { data: { positions: [], cash } } }),
      'POST /v1/portfolios/p1/transactions': () => {
        if (fail) return { status: 422, body: { type: 'x', title: 'Invalid amount', status: 422, trace_id: 'tr-dep' } };
        cash = [{ currency: 'EUR', amount: '10000' }];
        return { status: 201, body: { id: 't1' } };
      },
    });
    render(<Positions portfolio={portfolio} />);
    await screen.findByText('No cash recorded.');
    const deposit = screen.getByRole('button', { name: 'Deposit EUR' });
    fireEvent.click(deposit);
    fireEvent.click(deposit);

    expect((await screen.findByRole('alert')).textContent).toBe('Could not record the deposit: Invalid amount Trace ID tr-dep Copy trace ID');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);

    fail = false;
    fireEvent.click(deposit);
    expect(await screen.findByText('10,000.00 EUR')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2);
  });

  it('drops a late answer for the previous portfolio', async () => {
    const pending = new Map<string, (r: Response) => void>();
    vi.stubGlobal('fetch', vi.fn((path: string) => new Promise<Response>((resolve) => pending.set(path, resolve))));
    const other = { id: 'p2', name: 'Pension', type: 'pension', base_currency: 'USD' };
    const { rerender } = render(<Positions portfolio={portfolio} />);
    rerender(<Positions portfolio={other} />);

    const body = (cash: string, ccy: string) =>
      new Response(JSON.stringify({ data: { positions: [], cash: [{ currency: ccy, amount: cash }] } }), { status: 200 });
    await act(async () => pending.get('/v1/portfolios/p2/positions')!(body('2', 'USD')));
    await act(async () => pending.get('/v1/portfolios/p1/positions')!(body('1', 'EUR')));

    expect(screen.getByText('2.00 USD')).toBeTruthy();
    expect(screen.queryByText('1.00 EUR')).toBeNull();
  });
});
