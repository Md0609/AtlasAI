import type { ReactNode } from 'react';
import type { PerformanceResponse, Portfolio } from '../../api';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadError, useLoad } from '../../components/load';
import { Spinner } from '../../components/Spinner';
import { TableScroll } from '../../components/TableScroll';
import { Term } from '../../components/Term';
import type { GlossaryKey } from '../../components/glossary';
import { formatDate, formatPct } from '../../components/format';
import { barScale, outOfUnitRange, type BarGeometry } from '../exposure/groupExposure';
import { drawable, gapFor, read, type MetricKey, type Reading } from './performanceView';

/**
 * Performance (objective.md AT-5): figures first, then charts of those same figures, then the folded
 * table. Everything shown is a field of `PerformanceResponse`, only formatted (objective.md §6):
 *
 * - TWR, MWR, max and current drawdown as four figures, each with a one-line meaning and its source.
 * - Bars of the same four figures (returns and drawdowns on separate scales) and of local vs FX
 *   return per pricing currency. There is no time axis: the API sends no series (objective.md §5).
 *   Local and FX return are two separate bars per currency, told apart by their text label and their
 *   pattern, never stacked or added: the engine does not claim they sum to anything.
 * - A figure the engine could not compute (`null`) or that is not in the response is said so in
 *   words, with the gap reason when the response gives one, and gets no bar — a zero-length bar would
 *   look like a measured 0 % (ADR-001: TWR/drawdown can be null while the decomposition is known).
 * - Loading, error with trace id and Retry come from components/load, which drops a late answer for
 *   another portfolio or an earlier attempt, so old figures never show under the current selection.
 */

const METRICS: Array<{ key: MetricKey; label: string; meaning: string; term?: GlossaryKey }> = [
  {
    key: 'twr',
    term: 'twr',
    label: 'Time-weighted return (TWR)',
    meaning:
      'How the investments themselves did over the whole window, whatever the timing of your deposits and withdrawals. Not annualised.',
  },
  {
    key: 'mwr',
    term: 'mwr',
    label: 'Money-weighted return (MWR / XIRR)',
    meaning:
      'Your own result per year (annualised), taking into account when and how much money you put in or took out.',
  },
  {
    key: 'max_drawdown',
    label: 'Max drawdown',
    meaning: 'The largest fall from a previous high in portfolio value during the window.',
  },
  {
    key: 'current_drawdown',
    label: 'Current drawdown',
    meaning: 'How far the latest value sits below the highest value reached in the window.',
  },
];

const RETURN_KEYS: MetricKey[] = ['twr', 'mwr'];
const DRAWDOWN_KEYS: MetricKey[] = ['max_drawdown', 'current_drawdown'];

type Data = NonNullable<PerformanceResponse['data']>;

/** The engine's date, or "not reported" — never a made-up date. */
const asOf = (v: string | null | undefined) => (v ? formatDate(v) : 'not reported');

/** What to say instead of a figure that was not measured. */
function missingText(r: Reading, gap: string | null): { short: string; why: string } {
  if (r.kind === 'absent') return { short: 'Not in this response', why: 'The API did not include this figure.' };
  if (r.kind === 'invalid') return { short: 'Not available', why: 'The API sent a value that is not a number.' };
  return { short: 'Not available', why: gap ?? 'The engine returned no value for it.' };
}

function Provenance({ resp, field }: { resp: PerformanceResponse; field?: string }) {
  const p = resp.provenance;
  const d = resp.data;
  if (!p) return <p className="provenance">This response carries no provenance.</p>;
  return (
    <p className="provenance">
      {field ? <>field <code>{field}</code> · </> : <>Provenance<Term k="provenance" /> · </>}
      engine {p.engineVersion} · {p.methodology} · input hash <code className="hash">{p.inputHash}</code>
      {d?.window && <> · window {formatDate(d.window.from)} → {formatDate(d.window.to)}</>} · prices as of{' '}
      {asOf(resp.staleness.prices_as_of)} · FX as of {asOf(resp.staleness.fx_as_of)}
    </p>
  );
}

function Gaps({ gaps }: { gaps: PerformanceResponse['gaps'] }) {
  if (gaps.length === 0) return null;
  return (
    <div className="gaps" aria-label="Data gaps">
      {gaps.map((g, i) => <div key={i}><Badge tone="warning">Data gap</Badge> {g.reason}</div>)}
    </div>
  );
}

function Figure({ resp, metric }: { resp: PerformanceResponse; metric: (typeof METRICS)[number] }) {
  const r = read(resp.data, metric.key);
  const missing = r.kind === 'value' ? null : missingText(r, gapFor(metric.key, resp.gaps));
  return (
    <li className="kpi">
      <div className="kpi-head">
        <h3 className="kpi-label">{metric.label}</h3>
        {metric.term && <Term k={metric.term} />}
      </div>
      <div className="kpi-value tnum">{r.kind === 'value' ? formatPct(r.value, 2) : missing!.short}</div>
      <div className="kpi-note">
        <span className="muted">{metric.meaning}</span>
        {missing && r.kind !== 'absent' ? (
          <div><Badge tone="warning">Data gap</Badge> {missing.why}</div>
        ) : missing ? (
          <span className="muted">{missing.why}</span>
        ) : null}
      </div>
      <details className="kpi-source">
        <summary>Source<span className="visually-hidden"> of {metric.label}</span></summary>
        <Provenance resp={resp} field={metric.key} />
      </details>
    </li>
  );
}

function Bar({
  label,
  reading,
  geometry,
  kind,
  gap,
}: {
  label: ReactNode;
  reading: Reading;
  geometry: (v: string) => BarGeometry;
  kind: string;
  gap?: string | null;
}) {
  if (reading.kind !== 'value') {
    const m = missingText(reading, gap ?? null);
    return (
      <li className={`bar bar-${kind} bar-missing`}>
        <div className="bar-head">
          <span className="bar-label">{label}</span>
          <span className="bar-value">{m.short}</span>
        </div>
        <p className="bar-note">
          No bar: {reading.kind === 'null' && gap ? 'the engine could not compute it; the reason is in the data gaps below.' : m.why}
        </p>
      </li>
    );
  }
  const g = geometry(reading.value);
  return (
    <li className={`bar bar-${kind}`}>
      <div className="bar-head">
        <span className="bar-label">{label}</span>
        <span className="bar-value tnum">{formatPct(reading.value, 2)}</span>
      </div>
      <div className="bar-track" aria-hidden="true">
        {g.zero !== '0' && <span className="bar-zero" style={{ left: `${g.zero}%` }} />}
        <span className={g.negative ? 'bar-fill bar-negative' : 'bar-fill'} style={{ left: `${g.start}%`, width: `${g.length}%` }} />
      </div>
    </li>
  );
}

function scaleNote(values: string[]): string {
  return outOfUnitRange(values)
    ? 'Bar length is relative to the largest value shown, not to 100%; negative values extend left of the zero line.'
    : 'Bar length is relative to the largest value shown.';
}

function MetricBars({ resp, keys, title, id, caption }: { resp: PerformanceResponse; keys: MetricKey[]; title: string; id: string; caption: string }) {
  const readings = keys.map((k) => read(resp.data, k));
  const values = drawable(readings);
  const scale = barScale(values);
  return (
    <section aria-labelledby={id} className="perf-chart">
      <h3 id={id} className="exposure-title">{title}</h3>
      <p className="muted bar-caption">{caption} {values.length > 0 && scaleNote(values)}</p>
      <ul className="bars">
        {keys.map((k, i) => (
          <Bar
            key={k}
            label={METRICS.find((m) => m.key === k)!.label}
            reading={readings[i]}
            geometry={scale}
            kind={DRAWDOWN_KEYS.includes(k) ? 'drawdown' : 'return'}
            gap={gapFor(k, resp.gaps)}
          />
        ))}
      </ul>
    </section>
  );
}

function Decomposition({ data }: { data: Data }) {
  const rows = data.currency_decomposition;
  const title = <h3 id="perf-decomposition" className="exposure-title">Local vs FX return by currency</h3>;
  if (rows === undefined) {
    return (
      <section aria-labelledby="perf-decomposition" className="perf-chart">
        {title}
        <EmptyState title="The currency breakdown is not in this response." />
      </section>
    );
  }
  if (rows.length === 0) {
    return (
      <section aria-labelledby="perf-decomposition" className="perf-chart">
        {title}
        <EmptyState title="The engine returned no currency breakdown for this window." />
      </section>
    );
  }
  const readings = rows.map((c) => ({ c, local: read(c, 'localReturn'), fx: read(c, 'fxReturn') }));
  const values = drawable(readings.flatMap((r) => [r.local, r.fx]));
  const scale = barScale(values);
  return (
    <section aria-labelledby="perf-decomposition" className="perf-chart">
      {title}
      <p className="muted bar-caption">
        For each pricing currency, two separate measurements: <strong>Local return</strong> is the price change of
        the positions in their own currency; <strong>FX return</strong> is the change of that currency’s exchange
        rate against the base currency. They are percentages, not amounts, and are not added together or into the
        TWR. {values.length > 0 && scaleNote(values)}
      </p>
      <ul className="decomp">
        {readings.map(({ c, local, fx }) => (
          <li key={c.currency} className="decomp-group">
            <h4 className="decomp-currency">{c.currency}</h4>
            <ul className="bars">
              <Bar label="Local return" reading={local} geometry={scale} kind="local" />
              <Bar label="FX return" reading={fx} geometry={scale} kind="fx" />
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function cell(r: Reading): string {
  if (r.kind === 'value') return formatPct(r.value, 3);
  if (r.kind === 'absent') return 'not in response';
  return 'not available';
}

function DetailTable({ data }: { data: Data }) {
  const rows = data.currency_decomposition ?? [];
  return (
    <details className="exposure-detail">
      <summary>Show all figures as a table</summary>
      <TableScroll label="Performance figures table">
        <table>
          <caption className="visually-hidden">Performance figures</caption>
          <thead><tr><th>Figure</th><th>Value</th></tr></thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m.key}><td>{m.label}</td><td className="tnum">{cell(read(data, m.key))}</td></tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      {rows.length > 0 && (
        <TableScroll label="Local and FX return table">
          <table>
            <caption className="visually-hidden">Local and FX return by currency</caption>
            <thead><tr><th>Currency</th><th>Local return</th><th>FX return</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.currency}>
                  <td>{c.currency}</td>
                  <td className="tnum">{cell(read(c, 'localReturn'))}</td>
                  <td className="tnum">{cell(read(c, 'fxReturn'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </details>
  );
}

export function Performance({ portfolio }: { portfolio: Portfolio }) {
  const { state, retry } = useLoad<PerformanceResponse>(`/v1/portfolios/${portfolio.id}/performance?method=both`);

  if (state.status === 'loading') return <div className="card"><Spinner /></div>;
  if (state.status === 'error') {
    return <div className="card"><LoadError what="performance" state={state} onRetry={retry} /></div>;
  }
  const resp = state.data;
  const d = resp.data;
  if (!d) {
    return (
      <section className="card" aria-labelledby="perf-title">
        <h2 id="perf-title" className="summary-title">Performance</h2>
        <EmptyState title="Not enough history yet." />
        <Gaps gaps={resp.gaps} />
        {resp.provenance && <Provenance resp={resp} />}
      </section>
    );
  }
  return (
    <section className="card performance" aria-labelledby="perf-title">
      <h2 id="perf-title" className="summary-title">Performance</h2>
      <p className="muted">
        {d.window ? <>Window {formatDate(d.window.from)} → {formatDate(d.window.to)}</> : 'The response gives no window.'}
      </p>
      <ul className="kpis">
        {METRICS.map((m) => <Figure key={m.key} resp={resp} metric={m} />)}
      </ul>
      <MetricBars
        resp={resp}
        keys={RETURN_KEYS}
        id="perf-returns"
        title="Returns over the window"
        caption="TWR covers the whole window; MWR is per year, so the two can differ."
      />
      <MetricBars
        resp={resp}
        keys={DRAWDOWN_KEYS}
        id="perf-drawdowns"
        title="Drawdown"
        caption="Falls from the highest value in the window, shown with the sign the API sends."
      />
      <Decomposition data={d} />
      <DetailTable data={d} />
      <Gaps gaps={resp.gaps} />
      <Provenance resp={resp} />
    </section>
  );
}
