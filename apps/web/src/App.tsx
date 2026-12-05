import { useState } from 'react';
import { api, type Me } from './api';
import { isUnauthenticated } from './components/errors';
import { LoadError, useLoad } from './components/load';
import { Spinner } from './components/Spinner';
import { ThemeToggle } from './components/ThemeToggle';
import { ToastProvider } from './components/Toast';
import { Auth } from './features/auth/Auth';
import { Home } from './features/portfolios/Home';

/**
 * Composition root: session check, then the auth screen or the portfolios home. Only an explicit
 * 401 from `/v1/me` means "not signed in"; a network error or 5xx shows a recoverable error instead
 * of the login form (AT-7).
 */
export default function App() {
  const session = useLoad<Me>('/v1/me');
  // What login / logout decided in this tab; overrides the initial check once set.
  const [local, setLocal] = useState<{ me: Me | null } | null>(null);

  let content;
  if (local) {
    content = local.me ? <Home me={local.me} onLogout={logout} /> : <Auth onAuthed={(me) => setLocal({ me })} />;
  } else if (session.state.status === 'loading') {
    content = <div className="shell"><Spinner label="Checking your session…" /></div>;
  } else if (session.state.status === 'ok') {
    content = <Home me={session.state.data} onLogout={logout} />;
  } else if (isUnauthenticated(session.state)) {
    content = <Auth onAuthed={(me) => setLocal({ me })} />;
  } else {
    content = (
      <div className="shell narrow">
        <header>
          <h1>Atlas</h1>
          <ThemeToggle />
        </header>
        <LoadError what="your session" state={session.state} onRetry={session.retry} />
      </div>
    );
  }

  async function logout() {
    await api.post('/v1/auth/logout');
    setLocal({ me: null });
  }

  return <ToastProvider>{content}</ToastProvider>;
}
