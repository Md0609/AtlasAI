// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExposureResponse, PerformanceResponse } from '../api';
import '../test/mockApi';
import { provenanceRows, textOf } from '../test/text';
import { fromExposure, fromPerformance, ProvenanceDetails, type ProvenanceSource } from './Provenance';

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

afterEach(() => {
  setClipboard(undefined);
  delete (document as { execCommand?: unknown }).execCommand;
});

const LONG_HASH = 'f'.repeat(32) + '0123456789abcdef'.repeat(2);

const full: ProvenanceSource = {
  response: 'performance response',
  provenance: { engineVersion: '1.1.0', inputHash: LONG_HASH, methodology: 'performance.v1' },
  window: { from: '2026-01-02', to: '2026-11-10' },
  dates: [
    { label: 'Prices as of', value: '2026-11-10' },
    { label: 'FX rates as of', value: null },
  ],
};

const details = () => screen.getByText('Where does this number come from?').closest('details')!;

describe('ProvenanceDetails (AT-10)', () => {
  it('is a closed native disclosure with the visible question and a contextual accessible name', () => {
    render(<ProvenanceDetails figure="Total value (EUR)" field="total_value_base" source={full} />);
    const d = details();
    expect(d.tagName).toBe('DETAILS');
    expect(d.open).toBe(false);
    const summary = d.querySelector('summary')!;
    // Visible text is the question; the figure is added for assistive tech (label in name, WCAG 2.5.3).
    expect(summary.textContent).toBe('Where does this number come from? — Total value (EUR)');
    expect(summary.querySelector('.visually-hidden')!.textContent).toBe(' — Total value (EUR)');
    expect(summary.getAttribute('title')).toBeNull();
    fireEvent.click(summary);
    expect(d.open).toBe(true);
    fireEvent.click(summary);
    expect(d.open).toBe(false);
  });

  it('shows exactly the fields present, the full hash, the window and "not reported" for a missing date', () => {
    render(<ProvenanceDetails figure="TWR" field="twr" source={full} />);
    expect(provenanceRows(details())).toEqual([
      'Engine version: 1.1.0',
      'Methodology: performance.v1',
      `Input hash: ${LONG_HASH}`,
      'Window: 2 Jan 2026 → 10 Nov 2026',
      'Prices as of: 10 Nov 2026',
      'FX rates as of: not reported',
    ]);
    const hash = details().querySelector('code.hash')!;
    expect(hash.textContent).toBe(LONG_HASH);
    expect(hash.textContent).not.toContain('…');
    // Honest granularity: provenance of the response, read from one field.
    expect(textOf(details().querySelector('.provenance-scope'))).toBe(
      'Provenance of the whole performance response; this figure is its field twr. The engine reports it per response, not per figure.',
    );
    // The glossary explains the term; the copy control is not inside its tooltip.
    const tip = details().querySelector('[role="tooltip"]')!;
    expect(tip.querySelector('button')).toBeNull();
  });

  it('omits the window when the response has none and never invents provenance', () => {
    render(<ProvenanceDetails figure="X" source={{ response: 'performance response', dates: [{ label: 'Prices as of', value: undefined }] }} />);
    expect(provenanceRows(details())).toEqual(['Prices as of: not reported']);
    expect(details().textContent).toContain('This response carries no provenance');
    expect(details().querySelector('code.hash')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy input hash' })).toBeNull();
  });

  it('copies the full hash with the Clipboard API and announces it', async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard({ writeText });
    render(<ProvenanceDetails figure="TWR" source={full} />);
    fireEvent.click(within(details()).getByRole('button', { name: 'Copy input hash' }));
    await waitFor(() => expect(within(details()).getByRole('status').textContent).toBe('Input hash copied.'));
    expect(writeText).toHaveBeenCalledWith(LONG_HASH);
  });

  it('falls back to the copy command when the Clipboard API refuses', async () => {
    setClipboard({ writeText: vi.fn(async () => { throw new Error('denied'); }) });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    render(<ProvenanceDetails figure="TWR" source={full} />);
    fireEvent.click(within(details()).getByRole('button', { name: 'Copy input hash' }));
    await waitFor(() => expect(within(details()).getByRole('status').textContent).toBe('Input hash copied.'));
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(window.getSelection()?.toString()).toBe(LONG_HASH);
  });

  it('selects the hash and says so honestly when no copy mechanism exists', async () => {
    render(<ProvenanceDetails figure="TWR" source={full} />);
    fireEvent.click(within(details()).getByRole('button', { name: 'Copy input hash' }));
    await waitFor(() =>
      expect(within(details()).getByRole('status').textContent).toBe(
        'Copy is not available here: the input hash is selected, copy it with your keyboard.',
      ),
    );
    expect(window.getSelection()?.toString()).toBe(LONG_HASH);
  });
});

describe('provenance sources', () => {
  it('reads exposure provenance and all three exposure dates from the exposure response only', () => {
    const resp = {
      data: { dimension: 'country' },
      provenance: { engineVersion: '2', inputHash: 'h', methodology: 'm' },
      staleness: { prices_as_of: '2026-11-10', fx_as_of: '2026-11-09', holdings_as_of: null },
    } as unknown as ExposureResponse;
    expect(fromExposure(resp)).toEqual({
      response: 'exposure response (by country)',
      provenance: resp.provenance,
      dates: [
        { label: 'Prices as of', value: '2026-11-10' },
        { label: 'FX rates as of', value: '2026-11-09' },
        { label: 'Fund holdings as of', value: null },
      ],
    });
  });

  it('reads performance provenance, its window and its price/FX dates; no provenance stays absent', () => {
    const resp: PerformanceResponse = {
      data: { window: { from: '2026-01-02', to: '2026-11-10' } },
      provenance: { engineVersion: '1', inputHash: 'h', methodology: 'p' },
      gaps: [],
      staleness: { prices_as_of: null },
    };
    expect(fromPerformance(resp)).toEqual({
      response: 'performance response',
      provenance: resp.provenance,
      window: { from: '2026-01-02', to: '2026-11-10' },
      dates: [
        { label: 'Prices as of', value: null },
        { label: 'FX rates as of', value: undefined },
      ],
    });
    expect(fromPerformance({ data: null, gaps: [], staleness: { prices_as_of: null } }).provenance).toBeUndefined();
  });
});
