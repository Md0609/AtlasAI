import type { ReactNode } from 'react';
import type { ExposureResponse, PerformanceResponse } from '../api';
import { Button } from './Button';
import { useCopy } from './copy';
import { formatDate } from './format';
import { Term } from './Term';

/**
 * "Where does this number come from?" (objective.md AT-10, §6 "provenance stays reachable from every
 * figure"). The one presentation of provenance for Summary, Exposure and Performance.
 *
 * - A native `<details>/<summary>`: opens with mouse, touch, Enter and Space, has a visible focus
 *   ring (styles.css) and never depends on hover or `title`. Its accessible name keeps the visible
 *   question and adds the figure it belongs to ("… — Total value (EUR)").
 * - It shows only what the response carries: engine version, methodology, the FULL input hash
 *   (selectable, with a copy button whose result is announced in a `role="status"`), the window
 *   when the response has one and each date the endpoint reports. A missing date reads
 *   "not reported" — never a made-up date and never "current".
 * - Honest granularity: the API gives provenance per response, not per field. The detail says so and
 *   names the response and the field the figure was read from; it never mixes responses.
 * - Gaps and staleness warnings are not moved in here: each view keeps them visible next to its data.
 */

export interface ProvenanceSource {
  /** Which response the figure was read from, e.g. "exposure response (by sector)". */
  response: string;
  provenance?: { engineVersion: string; inputHash: string; methodology: string };
  window?: { from: string; to: string };
  dates: Array<{ label: string; value: string | null | undefined }>;
}

/** The engine's date, or "not reported" — never a made-up date. */
export const asOf = (v: string | null | undefined): string => (v ? formatDate(v) : 'not reported');

export function fromExposure(resp: ExposureResponse): ProvenanceSource {
  return {
    response: `exposure response (by ${resp.data.dimension})`,
    provenance: resp.provenance,
    dates: [
      { label: 'Prices as of', value: resp.staleness.prices_as_of },
      { label: 'FX rates as of', value: resp.staleness.fx_as_of },
      { label: 'Fund holdings as of', value: resp.staleness.holdings_as_of },
    ],
  };
}

/**
 * Fund holdings are not an input of performance (the API sends `holdings_as_of: null` and
 * `provenance.inputs.holdingsAsOf: null`), so only the price and FX dates are listed.
 */
export function fromPerformance(resp: PerformanceResponse): ProvenanceSource {
  return {
    response: 'performance response',
    provenance: resp.provenance,
    window: resp.data?.window,
    dates: [
      { label: 'Prices as of', value: resp.staleness.prices_as_of },
      { label: 'FX rates as of', value: resp.staleness.fx_as_of },
    ],
  };
}

function InputHash({ hash }: { hash: string }) {
  const { ref, state, copy } = useCopy<HTMLElement>(hash);
  return (
    <>
      <code ref={ref} className="hash">{hash}</code>{' '}
      <Button variant="link" className="hash-copy" onClick={copy}>Copy input hash</Button>
      <span className="copy-feedback" role="status">
        {state === 'copied'
          ? 'Input hash copied.'
          : state === 'manual'
            ? 'Copy is not available here: the input hash is selected, copy it with your keyboard.'
            : ''}
      </span>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="provenance-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ProvenanceDetails({
  figure,
  field,
  source,
  question = 'Where does this number come from?',
}: {
  /** The figure's label, used in the accessible name. */
  figure: string;
  /** The response field(s) the figure is read from, as the API names them. */
  field?: string;
  source: ProvenanceSource;
  question?: string;
}) {
  const p = source.provenance;
  return (
    <details className="provenance-details">
      <summary>
        {question}
        <span className="visually-hidden"> — {figure}</span>
      </summary>
      <div className="provenance">
        <p className="provenance-scope">
          Provenance<Term k="provenance" /> of the whole {source.response}
          {field && <>; this figure is its field <code>{field}</code></>}. The engine reports it per response,
          not per figure.
        </p>
        {!p && (
          <p>This response carries no provenance: engine version, methodology and input hash were not reported.</p>
        )}
        <dl className="provenance-list">
          {p && (
            <>
              <Row label="Engine version">{p.engineVersion}</Row>
              <Row label="Methodology">{p.methodology}</Row>
              <Row label="Input hash"><InputHash hash={p.inputHash} /></Row>
            </>
          )}
          {source.window && (
            <Row label="Window">{formatDate(source.window.from)} → {formatDate(source.window.to)}</Row>
          )}
          {source.dates.map((d) => (
            <Row key={d.label} label={d.label}>{asOf(d.value)}</Row>
          ))}
        </dl>
      </div>
    </details>
  );
}
