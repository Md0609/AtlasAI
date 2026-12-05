// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../test/mockApi';
import { Button } from './Button';
import { ErrorAlert, useAction } from './errors';

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

afterEach(() => {
  setClipboard(undefined);
  // jsdom has no execCommand; tests that need one install it.
  delete (document as { execCommand?: unknown }).execCommand;
});

describe('ErrorAlert and the copyable trace id (AT-7)', () => {
  it('shows title, detail and the exact trace id as an alert', () => {
    render(<ErrorAlert error={{ title: 'Invalid input', detail: 'name is required', traceId: 'abc-123' }} prefix="Could not save: " />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Could not save: Invalid input — name is required Trace ID abc-123 Copy trace ID');
    expect(alert.querySelector('code.trace-id')?.textContent).toBe('abc-123');
  });

  it('offers no copy button without a real trace id', () => {
    render(<ErrorAlert error={{ title: 'Could not reach the server' }} />);
    expect(screen.queryByRole('button', { name: 'Copy trace ID' })).toBeNull();
  });

  it('copies with the Clipboard API and confirms it', async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard({ writeText });
    render(<ErrorAlert error={{ title: 'Boom', traceId: 'tr-9' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy trace ID' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Trace ID copied.'));
    expect(writeText).toHaveBeenCalledWith('tr-9');
  });

  it('falls back to the copy command when the Clipboard API is missing or refused', async () => {
    setClipboard({ writeText: vi.fn(async () => { throw new Error('denied'); }) });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    render(<ErrorAlert error={{ title: 'Boom', traceId: 'tr-10' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy trace ID' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Trace ID copied.'));
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(window.getSelection()?.toString()).toBe('tr-10');
  });

  it('selects the id and says so when no copy mechanism exists', async () => {
    render(<ErrorAlert error={{ title: 'Boom', traceId: 'tr-11' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy trace ID' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/selected, copy it with your keyboard/));
    expect(window.getSelection()?.toString()).toBe('tr-11');
  });
});

describe('useAction', () => {
  function Harness({ fn }: { fn: () => Promise<unknown> }) {
    const { run, pending, error } = useAction();
    return (
      <>
        <Button onClick={() => run(fn)}>Go</Button>
        {pending && <span>pending</span>}
        {error && <ErrorAlert error={error} />}
      </>
    );
  }

  it('runs once per double click, reports the error and clears it on the next try', async () => {
    let release!: () => void;
    let calls = 0;
    const fn = vi.fn(() => {
      calls += 1;
      return calls === 1
        ? new Promise<never>((_r, reject) => { release = () => reject(new TypeError('net')); })
        : Promise.resolve('ok');
    });
    render(<Harness fn={fn} />);
    const go = screen.getByRole('button', { name: 'Go' });
    fireEvent.click(go);
    fireEvent.click(go);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(screen.getByText('pending')).toBeTruthy();

    await act(async () => release());
    expect(screen.getByRole('alert').textContent).toContain('Could not reach the server');

    fireEvent.click(go);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
