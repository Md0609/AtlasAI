import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Button } from './Button';

/**
 * Loading a view's data with loading / error / retry states (AT-3, reused by AT-4). Shared so every
 * view handles a late or failed response the same way.
 */

export type Load<T> =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; title: string; traceId?: string }
  | { key: string; status: 'ok'; data: T };

/**
 * Fetches `path` and keeps the answer tagged with it. A response that arrives after the path
 * changed (another portfolio, dimension or retry) is dropped (the effect is cancelled), and state tagged with another path reads as loading,
 * so figures of one portfolio never show under another.
 */
export function useLoad<T>(path: string): { state: Load<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${path}#${attempt}`;
  const [state, setState] = useState<Load<T>>({ key, status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ key, status: 'loading' });
    api
      .get<T>(path)
      .then((data) => active && setState({ key, status: 'ok', data }))
      .catch((e: unknown) => {
        if (!active) return;
        if (e instanceof ApiError) setState({ key, status: 'error', title: e.problem.title, traceId: e.problem.trace_id });
        else setState({ key, status: 'error', title: 'Could not reach the server' });
      });
    return () => {
      active = false;
    };
  }, [key]);

  return { state: state.key === key ? state : { key, status: 'loading' }, retry: () => setAttempt((n) => n + 1) };
}

/** A recoverable load error: human title, trace id when the API gave one, and a retry button. */
export function LoadError({ what, state, onRetry }: { what: string; state: { title: string; traceId?: string }; onRetry: () => void }) {
  return (
    <div className="error" role="alert">
      Could not load {what}: {state.title}
      {state.traceId && <span className="muted"> (trace {state.traceId})</span>}{' '}
      <Button variant="secondary" onClick={onRetry}>Retry {what}</Button>
    </div>
  );
}
