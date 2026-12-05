import { useState } from 'react';
import { api, type Me } from '../../api';
import { Button } from '../../components/Button';
import { ErrorAlert, useAction } from '../../components/errors';
import { Spinner } from '../../components/Spinner';
import { ThemeToggle } from '../../components/ThemeToggle';

export function Auth({ onAuthed }: { onAuthed: (me: Me) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [jurisdiction, setJurisdiction] = useState('ES');
  const [baseCurrency, setBaseCurrency] = useState('EUR');
  const { run, pending, error, clearError } = useAction();

  const submit = async () => {
    const res = await run(async () => {
      if (mode === 'register') {
        await api.post('/v1/auth/register', {
          email,
          password,
          jurisdiction,
          base_currency: baseCurrency,
        });
      } else {
        await api.post('/v1/auth/login', { email, password });
      }
      return api.get<Me>('/v1/me');
    });
    if (res.ok) onAuthed(res.value);
  };

  return (
    <div className="shell narrow">
      <header>
        <h1>Atlas</h1>
        <ThemeToggle />
      </header>
      <p className="muted">Clarity about what you own.</p>
      <div className="card">
        <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" /></label>
        <label>Password<input value={password} onChange={(e) => setPassword(e.target.value)} type="password" /></label>
        {mode === 'register' && (
          <>
            <label>Jurisdiction
              <select value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)}>
                {['ES', 'DE', 'FR', 'IE', 'NL', 'IT', 'PT', 'AT', 'BE', 'US', 'GB'].map((j) => (
                  <option key={j}>{j}</option>
                ))}
              </select>
            </label>
            <label>Base currency
              <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)}>
                {['EUR', 'USD', 'GBP', 'CHF'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </>
        )}
        {error && <ErrorAlert error={error} />}
        {pending && <Spinner label={mode === 'login' ? 'Logging in…' : 'Creating account…'} />}
        <Button onClick={submit} disabled={pending}>{mode === 'login' ? 'Log in' : 'Create account'}</Button>
        <Button
          variant="link"
          disabled={pending}
          onClick={() => {
            clearError();
            setMode(mode === 'login' ? 'register' : 'login');
          }}
        >
          {mode === 'login' ? 'Need an account? Register' : 'Have an account? Log in'}
        </Button>
      </div>
    </div>
  );
}
