import { useState } from 'react';
import { api, type Me, type Portfolio } from '../../api';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorAlert, useAction } from '../../components/errors';
import { LoadError, useLoad } from '../../components/load';
import { Spinner } from '../../components/Spinner';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PortfolioView } from './PortfolioView';

/**
 * The portfolios list. Loading, error with Retry, real empty list and data are mutually exclusive:
 * "No portfolios yet" only follows a successful empty answer (AT-7). Create and Log out run one
 * request at a time and report failures with their trace id.
 */
export function Home({ me, onLogout }: { me: Me; onLogout: () => Promise<void> }) {
  const { state, retry } = useLoad<{ data: Portfolio[] }>('/v1/portfolios');
  const [selected, setSelected] = useState<Portfolio | null>(null);
  const [name, setName] = useState('');
  const creating = useAction();
  const loggingOut = useAction();

  const create = async () => {
    const res = await creating.run(() =>
      api.post('/v1/portfolios', { name: name || 'My portfolio', type: 'taxable', base_currency: me.base_currency }),
    );
    if (res.ok) {
      setName('');
      retry();
    }
  };

  if (selected) {
    return <PortfolioView portfolio={selected} onBack={() => { setSelected(null); retry(); }} />;
  }

  return (
    <div className="shell">
      <header>
        <h1>Atlas</h1>
        <div className="muted">
          {me.email} · {me.jurisdiction}{' '}
          <Button variant="link" onClick={() => loggingOut.run(onLogout)} disabled={loggingOut.pending}>
            {loggingOut.pending ? 'Logging out…' : 'Log out'}
          </Button>
        </div>
        <ThemeToggle />
      </header>
      {loggingOut.error && <ErrorAlert error={loggingOut.error} prefix="Could not log out: " />}
      <h2>Portfolios</h2>
      <div className="card">
        {state.status === 'loading' && <Spinner label="Loading portfolios…" />}
        {state.status === 'error' && <LoadError what="portfolios" state={state} onRetry={retry} />}
        {state.status === 'ok' && state.data.data.length === 0 && <EmptyState title="No portfolios yet." />}
        {state.status === 'ok' && state.data.data.length > 0 && (
          <ul className="plain">
            {state.data.data.map((p) => (
              <li key={p.id}>
                <button className="row" onClick={() => setSelected(p)}>
                  <strong>{p.name}</strong> <span className="muted">{p.type} · {p.base_currency}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="inline">
          <input aria-label="New portfolio name" placeholder="New portfolio name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button onClick={create} disabled={creating.pending}>Create</Button>
        </div>
        {creating.pending && <Spinner label="Creating portfolio…" />}
        {creating.error && <ErrorAlert error={creating.error} prefix="Could not create the portfolio: " />}
      </div>
    </div>
  );
}
