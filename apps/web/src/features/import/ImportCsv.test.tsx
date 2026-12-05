// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockApi } from '../../test/mockApi';
import { ImportCsv } from './ImportCsv';

const portfolio = { id: 'p1', name: 'Long term', type: 'taxable', base_currency: 'EUR' };
const CSV = 'symbol,date,qty,price,ccy,notes\nAAPL,2026-02-02,10,220.5,USD,x';
const HEADER = 'symbol,date,qty,price,ccy,notes';
const rowsCsv = (n: number) =>
  [HEADER, ...Array.from({ length: n }, (_, i) => `T${i + 1},2026-02-0${(i % 9) + 1},${i + 1},10,USD,n${i + 1}`)].join('\n');

const mappingValues = (container: HTMLElement) =>
  Object.fromEntries(
    [...container.querySelectorAll('.mapping label')].map((l) => [
      l.firstChild?.textContent,
      (l.querySelector('select') as HTMLSelectElement).value,
    ]),
  );
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const paste = (container: HTMLElement, value: string) =>
  fireEvent.change(container.querySelector('textarea')!, { target: { value } });
const previewCells = (container: HTMLElement) =>
  [...container.querySelectorAll('table.preview tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent));
const currentStep = (container: HTMLElement) => container.querySelector('.steps [aria-current="step"]')?.textContent?.trim();

describe('ImportCsv', () => {
  it('walks Upload → Map → Confirm with an explicit current step and no POST before Confirm', () => {
    const calls = mockApi({});
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={vi.fn()} />);

    expect(currentStep(container)).toBe('1 Upload');
    expect(screen.getByText(/No CSV yet/)).toBeTruthy();
    expect(screen.queryByText(/Detected columns/)).toBeNull();
    expect(button('Next: map columns').disabled).toBe(true);

    paste(container, CSV);
    fireEvent.click(button('Next: map columns'));
    expect(currentStep(container)).toBe('2 Map');
    expect(document.activeElement?.textContent).toBe('2. Map columns');
    expect(screen.getByText('symbol, date, qty, price, ccy, notes')).toBeTruthy();
    expect(mappingValues(container)).toEqual({
      ticker: 'symbol',
      isin: '',
      date: 'date',
      type: '',
      quantity: 'qty',
      price: 'price',
      currency: 'ccy',
      fee: '',
    });
    const options = [...container.querySelectorAll('.mapping label')[0].querySelectorAll('option')].map((o) => o.textContent);
    expect(options).toEqual(['—', 'symbol', 'date', 'qty', 'price', 'ccy', 'notes']);

    fireEvent.click(button('Next: review'));
    expect(currentStep(container)).toBe('3 Confirm');
    expect(screen.getByText(/Import 1 row into/)).toBeTruthy();
    expect(button('Import 1 row')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('previews no rows, every row under five, and exactly the first five of more', () => {
    mockApi({});
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={vi.fn()} />);

    paste(container, HEADER);
    fireEvent.click(button('Next: map columns'));
    expect(screen.getByText(/header but no data rows/)).toBeTruthy();
    expect(container.querySelector('table.preview')).toBeNull();
    expect(button('Next: review').disabled).toBe(true);

    fireEvent.click(button('Back'));
    paste(container, rowsCsv(3));
    fireEvent.click(button('Next: map columns'));
    expect(screen.getByText('All 3 rows.')).toBeTruthy();
    expect(previewCells(container)).toHaveLength(3);

    fireEvent.click(button('Back'));
    paste(container, rowsCsv(5));
    fireEvent.click(button('Next: map columns'));
    expect(previewCells(container)).toHaveLength(5);

    fireEvent.click(button('Back'));
    paste(container, rowsCsv(8));
    fireEvent.click(button('Next: map columns'));
    expect(screen.getByText('First 5 of 8 rows.')).toBeTruthy();
    expect(previewCells(container).map((r) => r[0])).toEqual(['T1', 'T2', 'T3', 'T4', 'T5']);
    expect([...container.querySelectorAll('table.preview th')].map((th) => th.textContent)).toEqual(HEADER.split(','));
  });

  it('keeps quoted fields with commas, quotes and newlines in their own column', () => {
    mockApi({});
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={vi.fn()} />);
    paste(
      container,
      'symbol,"trade, date",qty,price,ccy,notes\r\n' +
        'AAPL,2026-02-02,10,"1,220.5",USD,"said ""hi"", twice"\r\n' +
        'MSFT,2026-02-03,5,400,USD,"two\nlines"\r\n',
    );
    fireEvent.click(button('Next: map columns'));

    expect(screen.getByText('Detected columns (6):', { exact: false })).toBeTruthy();
    expect([...container.querySelectorAll('table.preview th')].map((th) => th.textContent)).toEqual([
      'symbol',
      'trade, date',
      'qty',
      'price',
      'ccy',
      'notes',
    ]);
    expect(previewCells(container)).toEqual([
      ['AAPL', '2026-02-02', '10', '1,220.5', 'USD', 'said "hi", twice'],
      ['MSFT', '2026-02-03', '5', '400', 'USD', 'two\nlines'],
    ]);
    // Not auto-mapped (unusual name), but selectable as one column.
    expect(mappingValues(container).date).toBe('');
    expect(screen.getByText('Still to map: date.')).toBeTruthy();
    expect(button('Next: review').disabled).toBe(true);
    fireEvent.change(container.querySelectorAll('.mapping select')[2], { target: { value: 'trade, date' } });
    expect(button('Next: review').disabled).toBe(false);
  });

  it('keeps the CSV and every manual mapping edit when going back and forward', () => {
    mockApi({});
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={vi.fn()} />);
    paste(container, CSV);
    fireEvent.click(button('Next: map columns'));
    fireEvent.change(container.querySelectorAll('.mapping select')[7], { target: { value: 'notes' } }); // fee
    fireEvent.change(container.querySelectorAll('.mapping select')[4], { target: { value: '' } }); // quantity
    fireEvent.change(container.querySelectorAll('.mapping select')[4], { target: { value: 'qty' } });
    fireEvent.change(container.querySelectorAll('.mapping select')[6], { target: { value: '' } }); // currency
    const edited = mappingValues(container);
    expect(edited.fee).toBe('notes');
    expect(edited.currency).toBe('');

    fireEvent.click(button('Next: review'));
    fireEvent.click(button('Back'));
    expect(currentStep(container)).toBe('2 Map');
    expect(mappingValues(container)).toEqual(edited);

    fireEvent.click(button('Back'));
    expect(currentStep(container)).toBe('1 Upload');
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(CSV);
    // Editing a data row keeps the header, so the manual mapping survives too.
    paste(container, `${CSV}\nMSFT,2026-02-03,5,400,USD,y`);
    fireEvent.click(button('Next: map columns'));
    expect(mappingValues(container)).toEqual(edited);

    // A different header is a different file: auto-map again.
    fireEvent.click(button('Back'));
    paste(container, 'ticker,date,quantity,price\nAAPL,2026-02-02,10,220.5');
    fireEvent.click(button('Next: map columns'));
    expect(mappingValues(container)).toMatchObject({ ticker: 'ticker', quantity: 'quantity', fee: '', currency: '' });
  });

  it('posts the existing contract once on Confirm and lists every skipped row', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls = mockApi({
      'POST /v1/portfolios/p1/import': {
        imported: 1,
        skipped: [
          { line: 3, reason: 'unknown ticker ZZZ' },
          { line: 4, reason: 'unparseable date "2026-13-01" (expected an existing YYYY-MM-DD date)' },
        ],
      },
    });
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const real = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (...args: Parameters<typeof real>) => {
      await gate;
      return real(...args);
    });
    const onDone = vi.fn();
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={onDone} />);
    paste(container, CSV);
    fireEvent.click(button('Next: map columns'));
    fireEvent.change(container.querySelectorAll('.mapping select')[7], { target: { value: 'notes' } });
    fireEvent.click(button('Next: review'));
    expect(calls).toHaveLength(0);

    fireEvent.click(button('Import 1 row'));
    fireEvent.click(button('Import 1 row')); // double click while in flight
    expect(screen.getByText('Importing…')).toBeTruthy();
    expect(button('Import 1 row').disabled).toBe(true);
    expect(button('Back').disabled).toBe(true);
    await act(async () => release());

    expect(await screen.findByText('Imported 1 transaction(s).')).toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toEqual({
      csv: CSV,
      mapping: { ticker: 'symbol', date: 'date', quantity: 'qty', price: 'price', currency: 'ccy', fee: 'notes' },
      defaults: { type: 'buy' },
    });
    expect(screen.getByText('Skipped 2 row(s):')).toBeTruthy();
    expect([...container.querySelectorAll('ul.skipped li')].map((li) => li.textContent)).toEqual([
      'line 3: unknown ticker ZZZ',
      'line 4: unparseable date "2026-13-01" (expected an existing YYYY-MM-DD date)',
    ]);
    // Done: no way back to re-submit the same rows by accident.
    expect(screen.queryByRole('button', { name: /^Import 1 row/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    fireEvent.click(button('View summary →'));
    expect(onDone).toHaveBeenCalled();

    fireEvent.click(button('Import another CSV'));
    expect(currentStep(container)).toBe('1 Upload');
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
  });

  it('shows an API error on Confirm and lets the user retry or go back', async () => {
    let fail = true;
    const calls = mockApi({
      'POST /v1/portfolios/p1/import': () =>
        fail
          ? { status: 400, body: { type: 'x', title: 'Invalid import payload', detail: 'csv too large', status: 400, trace_id: 't' } }
          : { body: { imported: 1, skipped: [] } },
    });
    const { container } = render(<ImportCsv portfolio={portfolio} onDone={vi.fn()} />);
    paste(container, CSV);
    fireEvent.click(button('Next: map columns'));
    fireEvent.click(button('Next: review'));
    fireEvent.click(button('Import 1 row'));

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid import payload — csv too large Trace ID t Copy trace ID');
    expect(button('Back').disabled).toBe(false);
    fail = false;
    fireEvent.click(button('Import 1 row'));
    expect(await screen.findByText('Imported 1 transaction(s).')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Skipped/)).toBeNull();
    expect(calls).toHaveLength(2);
  });
});
