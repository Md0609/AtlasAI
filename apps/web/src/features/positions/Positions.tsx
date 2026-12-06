import { useState } from 'react';
import { api, type Portfolio, type PositionRow } from '../../api';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorAlert, useAction } from '../../components/errors';
import { formatMoney, formatNumber } from '../../components/format';
import { LoadError, useLoad } from '../../components/load';
import { Spinner } from '../../components/Spinner';
import { TableScroll } from '../../components/TableScroll';

type PositionsResponse = { data: { positions: PositionRow[]; cash: Array<{ currency: string; amount: string }> } };

/**
 * Positions and cash. "No positions" / "No cash recorded" only follow a successful answer; a failed
 * load shows one error with Retry instead (AT-7). A response for another portfolio or an earlier
 * attempt is dropped by useLoad.
 */
export function Positions({ portfolio }: { portfolio: Portfolio }) {
  const { state, retry } = useLoad<PositionsResponse>(`/v1/portfolios/${portfolio.id}/positions`);
  const [amount, setAmount] = useState('10000');
  const depositing = useAction();

  const deposit = async () => {
    const res = await depositing.run(() =>
      api.post(`/v1/portfolios/${portfolio.id}/transactions`, {
        type: 'deposit',
        trade_date: new Date().toISOString().slice(0, 10),
        amount,
        currency: portfolio.base_currency,
      }),
    );
    if (res.ok) retry();
  };

  const rows = state.status === 'ok' ? state.data.data.positions : [];
  const cash = state.status === 'ok' ? state.data.data.cash : [];

  return (
    <div className="card">
      <h3>Positions</h3>
      {state.status === 'loading' && <Spinner label="Loading positions…" />}
      {state.status === 'error' && <LoadError what="positions" state={state} onRetry={retry} />}
      {state.status === 'ok' && (
        <>
          {rows.length === 0 ? (
            <EmptyState title="No positions. Import a CSV or add transactions." />
          ) : (
            <TableScroll label="Positions table">
              <table>
                <thead><tr><th>Security</th><th>Qty</th><th>Avg cost</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.security_id}>
                      <td>{r.name} <span className="muted">{r.pricing_currency}</span></td>
                      <td>{formatNumber(r.quantity, 4)}</td>
                      <td>{formatMoney(r.avg_cost, r.cost_currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
          <h3>Cash</h3>
          {cash.length === 0 ? <EmptyState title="No cash recorded." /> : (
            <ul className="plain">
              {cash.map((c) => <li key={c.currency} className="tnum">{formatMoney(c.amount, c.currency)}</li>)}
            </ul>
          )}
        </>
      )}
      <div className="inline">
        <input aria-label={`Deposit amount (${portfolio.base_currency})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Button onClick={deposit} disabled={depositing.pending}>Deposit {portfolio.base_currency}</Button>
      </div>
      {depositing.pending && <Spinner label="Saving deposit…" />}
      {depositing.error && <ErrorAlert error={depositing.error} prefix="Could not record the deposit: " />}
    </div>
  );
}
