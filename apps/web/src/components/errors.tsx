import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, realTraceId } from '../api';
import { Button } from './Button';

/**
 * One error model for every view (AT-7): a human title, an optional safe detail from the API and
 * the trace id support needs. Network failures and unexpected exceptions never surface as
 * `String(error)`.
 */
export interface UiError {
  title: string;
  detail?: string;
  traceId?: string;
  /** HTTP status when the server answered; undefined for network failures. */
  httpStatus?: number;
}

export function toUiError(e: unknown): UiError {
  if (e instanceof ApiError) {
    const { title, detail, status } = e.problem;
    return { title, ...(detail ? { detail } : {}), traceId: realTraceId(e.problem), httpStatus: status };
  }
  return { title: 'Could not reach the server', detail: 'Check your connection and try again.' };
}

/** Only an explicit 401 means "not signed in"; network errors and 5xx are temporary failures. */
export function isUnauthenticated(e: Pick<UiError, 'httpStatus'>): boolean {
  return e.httpStatus === 401;
}

type CopyState = 'idle' | 'copied' | 'manual';

/**
 * A trace id shown verbatim, selectable, with a "Copy trace ID" button. Uses the Clipboard API when
 * there is one; otherwise selects the id and tries the legacy copy command; if that is unavailable
 * too, the id stays selected and the user is told to copy it by hand.
 */
export function TraceId({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<CopyState>('idle');

  const selectId = (): boolean => {
    const el = ref.current;
    const sel = typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (!el || !sel || typeof document.createRange !== 'function') return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  };

  const legacyCopy = (): boolean => {
    if (!selectId()) return false;
    try {
      return typeof document.execCommand === 'function' && document.execCommand('copy');
    } catch {
      return false;
    }
  };

  const copy = async () => {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        await clipboard.writeText(id);
        setState('copied');
        return;
      } catch {
        // Permission denied or insecure context: fall through to the legacy path.
      }
    }
    setState(legacyCopy() ? 'copied' : 'manual');
  };

  return (
    <span className="trace">
      Trace ID <code ref={ref} className="trace-id">{id}</code>{' '}
      <Button variant="link" className="trace-copy" onClick={copy}>Copy trace ID</Button>
      <span className="trace-feedback" role="status">
        {state === 'copied' ? 'Trace ID copied.' : state === 'manual' ? 'Copy is not available here: the trace ID is selected, copy it with your keyboard.' : ''}
      </span>
    </span>
  );
}

/**
 * An accessible error message: `role="alert"`, a human title (prefixed with what failed), the API's
 * detail when it gave one, the copyable trace id when there is a real one, and an optional retry.
 */
export function ErrorAlert({
  error,
  prefix,
  onRetry,
  retryLabel = 'Retry',
  children,
}: {
  error: UiError;
  prefix?: string;
  onRetry?: () => void;
  retryLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="error" role="alert">
      <span className="error-title">{prefix}{error.title}</span>
      {error.detail && <span className="error-detail"> — {error.detail}</span>}
      {error.traceId && <> <TraceId id={error.traceId} /></>}
      {children}
      {onRetry && <> <Button variant="secondary" onClick={onRetry}>{retryLabel}</Button></>}
    </div>
  );
}

export type ActionResult<T> = { ok: true; value: T } | { ok: false };

/**
 * State of a user action (login, create, deposit, logout…): one request at a time (a double click
 * runs it once), `pending` to disable the control and show progress, and the normalised error,
 * cleared when the action is tried again. Never leaves a rejected promise behind.
 */
export function useAction() {
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<UiError | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<ActionResult<T>> => {
    if (inFlight.current) return { ok: false };
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      if (mounted.current) setError(toUiError(e));
      return { ok: false };
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);
  return { run, pending, error, clearError };
}
