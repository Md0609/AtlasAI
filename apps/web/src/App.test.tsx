// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { mockApi } from './test/mockApi';

/** The error alert (the toast region is also an always-mounted, empty role="alert"). */
const errorAlert = () => waitFor(() => {
  const el = document.querySelector<HTMLElement>('.error[role="alert"]');
  if (!el) throw new Error('no error alert');
  return el;
});

const me = { id: 'u1', email: 'ana@example.com', jurisdiction: 'ES', base_currency: 'EUR' };

describe('App session check (AT-7)', () => {
  it('shows the login form only for an explicit 401', async () => {
    mockApi({ 'GET /v1/me': () => ({ status: 401, body: { type: 'x', title: 'Authentication required', status: 401, trace_id: 't' } }) });
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(document.querySelector('.error')).toBeNull();
  });

  it('keeps a recoverable error on a 5xx instead of the login form, and Retry recovers', async () => {
    let fail = true;
    mockApi({
      'GET /v1/me': () =>
        fail ? { status: 500, body: { type: 'x', title: 'Internal error', status: 500, trace_id: 'tr-me' } } : { body: me },
      'GET /v1/portfolios': { data: [] },
    });
    render(<App />);
    const alert = await errorAlert();
    expect(alert.textContent).toBe('Could not load your session: Internal error Trace ID tr-me Copy trace ID Retry your session');
    expect(screen.queryByRole('button', { name: 'Log in' })).toBeNull();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry your session' }));
    expect(await screen.findByText('No portfolios yet.')).toBeTruthy();
    expect(screen.getByText(/ana@example\.com/)).toBeTruthy();
  });

  it('treats a network failure as temporary, not as signed out', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    render(<App />);
    expect((await errorAlert()).textContent).toContain('Could not reach the server');
    expect(screen.queryByRole('button', { name: 'Log in' })).toBeNull();
  });

  it('logs out back to the login form; a failed logout keeps the session and reports it', async () => {
    let logoutFails = true;
    const calls = mockApi({
      'GET /v1/me': me,
      'GET /v1/portfolios': { data: [] },
      'POST /v1/auth/logout': () =>
        logoutFails ? { status: 503, body: { type: 'x', title: 'Service unavailable', status: 503, trace_id: 'tr-out' } } : { status: 204 },
    });
    render(<App />);
    const logout = await screen.findByRole('button', { name: 'Log out' });
    fireEvent.click(logout);
    fireEvent.click(logout);
    expect((await errorAlert()).textContent).toBe('Could not log out: Service unavailable Trace ID tr-out Copy trace ID');
    expect(calls.filter((c) => c.path === '/v1/auth/logout')).toHaveLength(1);

    logoutFails = false;
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy();
  });
});
