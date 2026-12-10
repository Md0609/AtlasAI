import { useState } from 'react';
import type { ExposureResponse, Portfolio } from '../../api';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { LoadError, useLoad } from '../../components/load';
import { Spinner } from '../../components/Spinner';
import { TableScroll } from '../../components/TableScroll';
import { fromExposure, ProvenanceDetails, type ProvenanceSource } from '../../components/Provenance';
import { Term } from '../../components/Term';
import { formatFixed, formatMoney, formatPct, isZeroDecimal } from '../../components/format';
import { barScale, groupExposure, outOfUnitRange, TOP_N, type BarGeometry, type Slice } from './groupExposure';

/**
 * Exposure (objective.md AT-4): chart first, detail table folded underneath.
 *
 * - Horizontal bars of the chosen dimension: the top 8 known categories by weight, "Others" for the
 *   decimal sum of any known categories left over, CASH as the engine names it, and UNKNOWN always
 *   on its own with its own style and label — never ranked, merged or redistributed. Grouping
 *   policy: groupExposure.ts.
 * - Bars share one scale relative to the largest value shown, with a zero line, so negative cash and
 *   weights above 100 % (ADR-001) are drawn at their real proportion and never clipped. Every bar
 *   carries its exact figures as text; the list is the chart's text alternative.
 * - The table with every row the engine returned, its original values, look-through, concentration
 *   and gaps stay as before.
 * - AT-10: total value, the chart, the UNKNOWN bar and look-through/concentration each carry their own
 *   "Where does this number come from?" (components/Provenance) instead of one line at the bottom.
 * - Each dimension/portfolio request is tagged (components/load), so a late answer for another
 *   selection is never shown under the current one; errors offer a retry.
 */

type Dimension = 'sector' | 'country' | 'currency';

const UNKNOWN_NOTE: Record<Dimension, string> = {
  sector:
    'Value the engine cannot place in a sector: funds without holdings data and names without a sector classification.',
  country:
    'Value the engine cannot place in a country: funds without holdings data and names without a country classification.',
  currency: 'Value the engine cannot place in a currency.',
};

function Bar({
  label,
  slice,
  geometry,
  currency,
  kind,
  note,
  source,
}: {
  label: string;
  slice: Pick<Slice, 'weight' | 'marketValueBase'>;
  geometry: BarGeometry;
  currency: string;
  kind: 'known' | 'others' | 'cash' | 'unknown';
  note?: string;
  /** AT-10: where this bar's figures come from (used for UNKNOWN, which must be answerable on its own). */
  source?: { from: ProvenanceSource; field: string };
}) {
  return (
    <li className={`bar bar-${kind}`}>
      <div className="bar-head">
        <span className="bar-label">
          {label}
          {kind === 'unknown' && <Term k="unknown" />}
        </span>
        <span className="bar-value tnum">
          {formatPct(slice.weight)}
          <span className="muted"> · {formatMoney(slice.marketValueBase, currency)}</span>
        </span>
      </div>
      <div className="bar-track" aria-hidden="true">
        {geometry.zero !== '0' && <span className="bar-zero" style={{ left: `${geometry.zero}%` }} />}
        <span
          className={geometry.negative ? 'bar-fill bar-negative' : 'bar-fill'}
          style={{ left: `${geometry.start}%`, width: `${geometry.length}%` }}
        />
      </div>
      {note && <p className="bar-note">{note}</p>}
      {source && <ProvenanceDetails figure={label} field={source.field} source={source.from} />}
    </li>
  );
}

function Bars({ resp, dimension }: { resp: ExposureResponse; dimension: Dimension }) {
  const d = resp.data;
  const source = fromExposure(resp);
  const g = groupExposure(d.slices);
  const shown: Array<Pick<Slice, 'weight'>> = [...g.top, ...(g.others ? [g.others] : []), ...(g.cash ? [g.cash] : []), ...(g.unknown ? [g.unknown] : [])];
  const weights = shown.map((s) => s.weight);
  const scale = barScale(weights);
  const titleId = `exposure-chart-${dimension}`;

  return (
    <section aria-labelledby={titleId}>
      <h3 id={titleId} className="exposure-title">Exposure by {dimension}</h3>
      <p className="muted bar-caption">
        {g.others
          ? `Largest ${TOP_N} categories, then the other ${g.others.members.length} grouped as Others.`
          : 'Every category the engine returned.'}{' '}
        Bar length is relative to the largest value shown
        {outOfUnitRange(weights) ? ', not to 100%: some values are negative or above 100%. Negative values extend left of the zero line.' : '.'}
      </p>
      <ul className="bars">
        {g.top.map((s) => (
          <Bar key={s.key} label={s.key} slice={s} geometry={scale(s.weight)} currency={d.base_currency} kind="known" />
        ))}
        {g.others && (
          <Bar
            label={`Others (${g.others.members.length} categories)`}
            slice={g.others}
            geometry={scale(g.others.weight)}
            currency={d.base_currency}
            kind="others"
            note={
              `Sum of ${g.others.members.map((m) => m.key).join(', ')}.` +
              (g.others.hasNegative ? ' Includes negative values, so this is a net figure; see the table.' : '')
            }
          />
        )}
        {g.cash && (
          <Bar label="CASH" slice={g.cash} geometry={scale(g.cash.weight)} currency={d.base_currency} kind="cash" />
        )}
        {g.unknown && (
          <Bar
            label="UNKNOWN"
            slice={g.unknown}
            geometry={scale(g.unknown.weight)}
            currency={d.base_currency}
            kind="unknown"
            note={UNKNOWN_NOTE[dimension]}
            source={{ from: source, field: 'slices[key = UNKNOWN]' }}
          />
        )}
      </ul>
      {!g.unknown && (
        <p className="muted bar-caption">
          This response has no UNKNOWN row for {dimension}.
          {dimension === 'currency' && ' Currency is measured on direct positions and cash, not on fund holdings.'}
        </p>
      )}
      <ProvenanceDetails
        figure={`Exposure by ${dimension}`}
        field="slices"
        source={source}
        question="Where do these numbers come from?"
      />
      <details className="exposure-detail">
        <summary>
          Show all {g.all.length} {g.all.length === 1 ? 'category' : 'categories'} as a table
        </summary>
        <TableScroll label={`Exposure by ${d.dimension} table`}>
          <table>
            <thead>
              <tr><th>{d.dimension}</th><th>Weight</th><th>Value</th></tr>
            </thead>
            <tbody>
              {g.all.map((s) => (
                <tr key={s.key} className={s.key === 'UNKNOWN' ? 'unknown' : ''}>
                  <td>{s.key}</td>
                  <td className="tnum">{formatPct(s.weight)}</td>
                  <td className="tnum">{formatMoney(s.marketValueBase, d.base_currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </details>
    </section>
  );
}

function Details({ resp }: { resp: ExposureResponse }) {
  const d = resp.data;
  return (
    <>
      <h4>Look-through (single names)<Term k="lookThrough" /></h4>
      {d.look_through.length === 0 ? (
        <EmptyState title="The engine returned no look-through rows." />
      ) : (
        <TableScroll label="Look-through table">
          <table>
            <thead><tr><th>Name</th><th>Total</th><th>Direct</th><th>Via funds</th></tr></thead>
            <tbody>
              {d.look_through.map((r) => (
                <tr key={r.securityId ?? 'unknown'} className={r.securityId === null ? 'unknown' : ''}>
                  <td>{r.label}</td><td>{formatPct(r.weight)}</td><td>{formatPct(r.viaDirect)}</td><td>{formatPct(r.viaFunds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      <p className="muted">
        Concentration: HHI<Term k="hhi" /> {formatFixed(d.concentration.hhi, 3)} · effective N
        <Term k="effectiveN" /> {formatFixed(d.concentration.effectiveN, 2)} of {d.concentration.nominalN} names
      </p>
      <ProvenanceDetails
        figure="Look-through and concentration"
        field="look_through, concentration"
        source={fromExposure(resp)}
        question="Where do these numbers come from?"
      />
    </>
  );
}

export function Exposure({ portfolio }: { portfolio: Portfolio }) {
  const [dimension, setDimension] = useState<Dimension>('sector');
  const { state, retry } = useLoad<ExposureResponse>(`/v1/portfolios/${portfolio.id}/exposure?dimension=${dimension}`);
  const resp = state.status === 'ok' ? state.data : null;
  const d = resp?.data;

  return (
    <div className="card">
      <div className="inline">
        {(['sector', 'country', 'currency'] as const).map((x) => (
          <button key={x} className={dimension === x ? 'tab active' : 'tab'} aria-pressed={dimension === x} onClick={() => setDimension(x)}>
            {x}
          </button>
        ))}
      </div>
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <LoadError what="exposure" state={state} onRetry={retry} />}
      {resp && d && (
        <>
          <p>
            Total value: <strong className="tnum">{formatMoney(d.total_value_base, d.base_currency)}</strong> · cash{' '}
            {formatPct(d.cash_weight)}
          </p>
          <ProvenanceDetails
            figure="Total value and cash"
            field="total_value_base, cash_weight"
            source={fromExposure(resp)}
            question="Where do these numbers come from?"
          />
          {d.slices.length > 0 ? (
            <Bars resp={resp} dimension={dimension} />
          ) : isZeroDecimal(d.total_value_base) !== false ? (
            <EmptyState title={`No ${dimension} breakdown: the net value is ${formatMoney(d.total_value_base, d.base_currency)}, so the engine reports no shares of it.`}>
              That does not mean nothing is held — check Positions and the data gaps below.
            </EmptyState>
          ) : (
            <EmptyState title={`The engine returned no ${dimension} categories.`} />
          )}
          <Details resp={resp} />
          {resp.gaps.length > 0 && (
            <div className="gaps">
              {resp.gaps.map((g, i) => <div key={i}><Badge tone="warning">Data gap</Badge> {g.reason}</div>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
