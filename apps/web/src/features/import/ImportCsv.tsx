import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type Portfolio } from '../../api';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Spinner } from '../../components/Spinner';
import { parseCsv } from './csv';

// ---------------------------------------------------------------------------
// CSV import in three steps (objective AT-6): Upload → Map → Confirm.
// Nothing is written until the final "Import" on Confirm; Back keeps the CSV and the mapping.
// The preview is local; per-row errors stay the importer's (`skipped`) after confirming.
// ---------------------------------------------------------------------------

const FIELDS = ['ticker', 'isin', 'date', 'type', 'quantity', 'price', 'currency', 'fee'] as const;
type Field = (typeof FIELDS)[number];
type Mapping = Partial<Record<Field, string>>;
type Step = 'upload' | 'map' | 'confirm';
interface ImportResult {
  imported: number;
  skipped: Array<{ line: number; reason: string }>;
}

const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'upload', label: 'Upload' },
  { id: 'map', label: 'Map' },
  { id: 'confirm', label: 'Confirm' },
];
export const PREVIEW_ROWS = 5;

/** Pre-select obvious column names; the user can change any of them. */
function autoMap(header: string[]): Mapping {
  const auto: Mapping = {};
  for (const h of header) {
    const l = h.toLowerCase();
    if (['ticker', 'symbol'].includes(l)) auto.ticker = h;
    if (l === 'isin') auto.isin = h;
    if (['date', 'trade_date', 'tradedate'].includes(l)) auto.date = h;
    if (['type', 'side', 'action'].includes(l)) auto.type = h;
    if (['quantity', 'qty', 'shares'].includes(l)) auto.quantity = h;
    if (['price', 'unit_price'].includes(l)) auto.price = h;
    if (['currency', 'ccy'].includes(l)) auto.currency = h;
    if (['fee', 'fees', 'commission'].includes(l)) auto.fee = h;
  }
  return auto;
}

/** Same rule the importer enforces (apps/api/src/portfolios.ts), checked before Confirm. */
function missingFields(m: Mapping): string[] {
  const missing: string[] = [];
  if (!m.ticker && !m.isin) missing.push('ticker or isin');
  for (const f of ['date', 'quantity', 'price'] as const) if (!m[f]) missing.push(f);
  return missing;
}

export function ImportCsv({ portfolio, onDone }: { portfolio: Portfolio; onDone: () => void }) {
  const [step, setStep] = useState<Step>('upload');
  const [csv, setCsv] = useState('');
  const [mapping, setMapping] = useState<Mapping>({});
  // The header the current mapping was built for: a new header re-maps, the same one keeps edits.
  const [mappedHeader, setMappedHeader] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const rows = useMemo(() => parseCsv(csv), [csv]);
  const header = useMemo(() => (rows[0] ?? []).map((h) => h.trim()), [rows]);
  const dataRows = rows.slice(1);
  const preview = dataRows.slice(0, PREVIEW_ROWS);
  const missing = missingFields(mapping);

  // Keyboard and screen-reader users land on the new step's heading.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const onFile = (f: File | null) => {
    if (!f) return;
    setError(null);
    f.text().then(setCsv, (e) => setError(`Could not read the file — ${String(e)}`));
  };

  const toMap = () => {
    const key = JSON.stringify(header);
    if (key !== mappedHeader) {
      setMapping(autoMap(header));
      setMappedHeader(key);
    }
    setError(null);
    setStep('map');
  };

  const submit = async () => {
    if (inFlight.current) return; // one POST per confirmation, even on a double click
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post<ImportResult>(`/v1/portfolios/${portfolio.id}/import`, {
        csv,
        mapping,
        defaults: { type: 'buy' },
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.problem.title}${e.problem.detail ? ` — ${e.problem.detail}` : ''}` : String(e));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const restart = () => {
    setCsv('');
    setMapping({});
    setMappedHeader(null);
    setResult(null);
    setError(null);
    setStep('upload');
  };

  const current = STEPS.findIndex((s) => s.id === step);
  const rowCount = `${dataRows.length} row${dataRows.length === 1 ? '' : 's'}`;

  return (
    <div className="card import">
      <h3>Import transactions from CSV</h3>
      <ol className="steps" aria-label="Import steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className={i === current ? 'active' : i < current ? 'done' : undefined} aria-current={i === current ? 'step' : undefined}>
            <span className="step-n" aria-hidden="true">{i + 1}</span> {s.label}
          </li>
        ))}
      </ol>

      {step === 'upload' && (
        <section aria-labelledby="import-step">
          <h4 id="import-step" ref={headingRef} tabIndex={-1}>1. Upload</h4>
          <p className="muted">Header row required. Dates as YYYY-MM-DD. Buy/sell at Phase 1.</p>
          <label>
            CSV file
            <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
          </label>
          <label>
            Or paste the CSV
            <textarea
              rows={6}
              placeholder={'ticker,date,quantity,price,currency\nAAPL,2026-02-02,10,220.5,USD'}
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
            />
          </label>
          {header.length === 0 && <EmptyState title="No CSV yet. Choose a file or paste its contents to continue." />}
          {error && <div className="error" role="alert">{error}</div>}
          <div className="step-actions">
            <Button onClick={toMap} disabled={header.length === 0}>Next: map columns</Button>
          </div>
        </section>
      )}

      {step === 'map' && (
        <section aria-labelledby="import-step">
          <h4 id="import-step" ref={headingRef} tabIndex={-1}>2. Map columns</h4>
          <p>
            Detected columns ({header.length}): <span className="detected">{header.join(', ')}</span>
          </p>
          <div className="mapping">
            {FIELDS.map((f) => (
              <label key={f}>
                {f}
                <select value={mapping[f] ?? ''} onChange={(e) => setMapping({ ...mapping, [f]: e.target.value || undefined })}>
                  <option value="">—</option>
                  {header.map((h, i) => <option key={`${i}-${h}`}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          {missing.length > 0 && <p className="gaps">Still to map: {missing.join(', ')}.</p>}

          <h4>Preview</h4>
          {preview.length === 0 ? (
            <EmptyState title="The CSV has a header but no data rows. Go back and add at least one row." />
          ) : (
            <>
              <p className="muted">
                {dataRows.length > PREVIEW_ROWS ? `First ${PREVIEW_ROWS} of ${rowCount}.` : `All ${rowCount}.`}
              </p>
              <div className="table-scroll" role="region" aria-label="CSV preview" tabIndex={0}>
                <table className="preview">
                  <thead>
                    <tr>{header.map((h, i) => <th key={`${i}-${h}`} scope="col">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {preview.map((r, ri) => (
                      <tr key={ri}>{header.map((_, ci) => <td key={ci}>{r[ci] ?? ''}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="step-actions">
            <Button variant="secondary" onClick={() => setStep('upload')}>Back</Button>
            <Button onClick={() => setStep('confirm')} disabled={missing.length > 0 || dataRows.length === 0}>
              Next: review
            </Button>
          </div>
        </section>
      )}

      {step === 'confirm' && (
        <section aria-labelledby="import-step">
          <h4 id="import-step" ref={headingRef} tabIndex={-1}>3. Confirm</h4>
          {!result && (
            <p>
              Import {rowCount} into <strong>{portfolio.name}</strong>. Rows without a type are imported as buys.
            </p>
          )}
          <dl className="mapping-summary">
            {FIELDS.map((f) => (
              <div key={f}>
                <dt>{f}</dt>
                <dd>{mapping[f] ?? <span className="muted">not mapped</span>}</dd>
              </div>
            ))}
          </dl>
          {submitting && <Spinner label="Importing…" />}
          {error && <div className="error" role="alert">{error}</div>}
          {result ? (
            <div role="status">
              <p>Imported {result.imported} transaction(s).</p>
              {result.skipped.length > 0 && (
                <>
                  <p className="error">Skipped {result.skipped.length} row(s):</p>
                  <ul className="plain skipped">
                    {result.skipped.map((s, i) => (
                      <li key={`${i}-${s.line}`} className="error">line {s.line}: {s.reason}</li>
                    ))}
                  </ul>
                </>
              )}
              <div className="step-actions">
                <Button variant="link" onClick={onDone}>View summary →</Button>
                <Button variant="secondary" onClick={restart}>Import another CSV</Button>
              </div>
            </div>
          ) : (
            <div className="step-actions">
              <Button variant="secondary" onClick={() => setStep('map')} disabled={submitting}>Back</Button>
              <Button onClick={submit} disabled={submitting}>Import {rowCount}</Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
