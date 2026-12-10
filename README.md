# Atlas — Phase 1 (Ground truth)

Implementation of **Design blueprint §B1 Phase 1** for Atlas AI, plus the
minimal Phase-0 scaffolding it structurally requires. Scope, decisions and
deliberate deferrals: [`docs/adr/ADR-000-phase1-interpretation.md`](docs/adr/ADR-000-phase1-interpretation.md).
Purchases without a recorded deposit (negative cash, TWR/drawdown gaps):
[`docs/adr/ADR-001-unfunded-purchases.md`](docs/adr/ADR-001-unfunded-purchases.md).

## Layout

```
packages/contracts       shared types: canonical records, events, signal values
packages/domain          decimal money (34-digit, banker's rounding), dates, canonical hashing
packages/schema          SQL migrations + migration runner (identity, security master, market data, portfolio)
services/ingest          vendor adapter boundary, mock vendor with injected defects, pipeline, quality checks
services/signal-engine   deterministic Signal Engine v1 + golden/adversarial/property tests
apps/api                 Fastify API: auth (Argon2id, jurisdiction gate), portfolios, transactions,
                         CSV import with mapping, exposure & performance endpoints (problem+json, trace_id)
apps/web                 React UI: auth, portfolios, positions, exposure (unknown slice + provenance),
                         performance (TWR/MWR, local vs FX), CSV import mapping UI
ops                      quality dashboard v0 (CLI report)
```

## Prerequisites

- Node 22+, npm 10+
- PostgreSQL 16 with a role/database. Default connection string:
  `postgres://atlas:atlas@127.0.0.1:5432/atlas` (override with `ATLAS_DATABASE_URL`).
  Tests use `ATLAS_TEST_DATABASE_URL` (default `.../atlas_test`) and **reset that database**.

In this container Postgres is already provisioned; start it with:

```sh
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /var/lib/postgresql/16/main \
  -o '-c config_file=/etc/postgresql/16/main/postgresql.conf' -l /tmp/pg.log -w start"
```

## Run

```sh
npm install
npm run build          # tsc project references + web bundle
npm run migrate        # apply SQL migrations
npm run ingest         # mock-vendor EOD snapshot 2026-01-02 → 2026-06-30 + quality report
npm run quality-report # render ops/reports/quality-latest.json
npm run api            # API on :3000
npm run dev -w @atlas/web   # web on :5173 (proxies /v1 to :3000)
```

## Tests

```sh
npm test
```

- `services/signal-engine/golden` — golden datasets (hand-computed expected
  values), adversarial fixtures (§48.2), seeded property tests, byte-identical
  reproducibility (FR-5.6). Release gate for the engine.
- `services/ingest/test` — pipeline against a real Postgres: split-adjustment
  continuity, ticker-change identity, every injected defect caught by quality
  checks, append-only audit trigger, §27.2 architecture rule (no user FKs on
  the security master).
- `apps/api/test` — jurisdiction gate, portfolio cap, transactions→derived
  positions in one DB transaction, CSV import resolving a historical ticker,
  exposure/performance endpoints with provenance + explicit unknown slice.
- `apps/web/src/features/*/*.test.tsx` — render tests (Testing Library on jsdom,
  API mocked at `fetch`) for auth, portfolios, positions, exposure (unknown row
  stays visible), performance and the CSV column mapping. No database needed.

## Loading, empty and error states (web)

Every view that fetches (session, portfolios, positions, summary, exposure,
performance) goes through `components/load.tsx` (`useLoad`), so its states are
mutually exclusive: **loading** (announced `Spinner`) → **error** (with Retry)
or **data**. An empty state ("No portfolios yet", "No positions", "No cash
recorded") only follows a *successful* empty answer; a failed request is never
shown as "nothing there". A late answer for another portfolio, dimension or an
earlier attempt is dropped.

- Errors are normalised once (`components/errors.tsx`): the API's
  problem+json `title` (plus `detail` when present) is the message; a network
  failure reads "Could not reach the server". Error bodies that are empty, HTML
  or not a problem become a generic message that keeps the HTTP status — the
  raw body is never rendered, nor is `String(error)`.
- Errors render in a `role="alert"` with the exact `trace_id`, selectable and
  with a **Copy trace ID** button (Clipboard API, then the legacy copy command,
  else the id is selected for manual copy). Placeholder ids (`n/a`, `unknown`)
  are not offered.
- Only a **401** from `GET /v1/me` shows the login form; network errors and 5xx
  keep a recoverable error screen.
- Actions (log in / register, create portfolio, deposit, import, log out) run
  one request at a time (`useAction`): the button is disabled with a progress
  message, a double click sends one request, and a failure shows the error with
  its trace id and can simply be tried again.

## Accessibility and 360 px (web, AT-8)

- **Tabs.** The five portfolio views are a WAI-ARIA tabs pattern (`components/Tabs.tsx`): a named
  `tablist`, `tab`s with `aria-selected`/`aria-controls`, `tabpanel`s with `aria-labelledby`. Only
  the selected tab is in the Tab order; ArrowLeft/ArrowRight move with wrap-around, Home/End jump to
  the ends and the selection follows the focus. After an import, focus returns to the Summary tab.
- **Wide tables** scroll inside a named region (`components/TableScroll.tsx`), never the page. The
  region joins the Tab order and shows a border only while it actually overflows.
- **Contrast.** `apps/web/src/contrast.test.ts` (part of `npm test`) computes WCAG ratios of every
  token pair the stylesheet combines, in both themes: text >= 4.5:1, borders, focus ring and chart
  marks >= 3:1.
- **Browser check.** `npm run a11y -w apps/web` builds the web, serves it with a mocked API and, in
  Chromium at 360x800 in the light and dark theme, goes through the sign-in screen, session and
  portfolio list states and every portfolio view in loading/empty/error/data plus the three import
  steps and an import error (28 scenarios × 2 themes). It fails on page-level horizontal scroll,
  text below 4.5:1 (placeholders included), control borders below 3:1, Tab stops without a visible
  (>= 2px, >= 3:1) or fully on-screen focus ring, enabled controls not reachable by Tab, scrolling
  regions that cannot be focused, and any break in the tabs keyboard model. It needs Playwright with
  Chromium, which is not a project dependency (see the script header). Options: `--report <file>`,
  `--screenshots <dir> --prefix <name>`, `--only <scenario>`, `--no-build`.
- Observed results: `docs/a11y/at8-before.md` (master before AT-8: 48 of 58 runs failed) and
  `docs/a11y/at8-after.md` (all pass); screenshots `docs/screenshots/at8-{before,after}-*.png`.

## Glossary (web, AT-9)

- **One source.** `apps/web/src/components/glossary.ts` holds the plain-language definitions of TWR,
  MWR/XIRR, HHI, effective N, look-through, unknown (the unknown share vs a sector/country `UNKNOWN`
  category) and provenance. Views never write their own copy (`glossary.test.ts` checks it); the
  definitions describe what the engine reports and never ask the web to compute anything.
- **One component.** `<Term k="hhi" />` (`components/Term.tsx`) renders a 24 px "?" button named
  "Explain HHI" whose `aria-describedby` points at a `role="tooltip"` holding the definition (text
  only, no controls). It opens on mouse hover (the pointer can move onto the text), on keyboard
  focus and on tap; Enter/Space or a second tap toggle it; Escape, Tab away, the mouse leaving or a
  tap elsewhere close it without moving the focus. It never uses `title`, stays inside the viewport
  at 360 px (shifted sideways, opened above when there is no room below) and never makes the page
  scroll horizontally.
- **Where.** Summary: TWR, look-through, unknown, provenance (in each provenance detail). Exposure: UNKNOWN,
  look-through, HHI, effective N, provenance. Performance: TWR, MWR, provenance.
- **Checked** by unit/render tests and by `npm run a11y -w apps/web`, which in the data views of
  Summary, Exposure and Performance drives every "Explain …" button with keyboard, mouse and touch in
  both themes at 360 px. Results: `docs/a11y/at9-{before,after}.md`; screenshots
  `docs/screenshots/at9-{before,after}-*.png` (`*-glossary-*` show one definition open).

## Readable provenance (web, AT-10)

- **One component.** `apps/web/src/components/Provenance.tsx` is the only presentation of
  provenance. Every figure (Summary's four KPI; Exposure's total value and cash, chart, UNKNOWN bar
  and look-through/concentration; Performance's four figures and the local/FX decomposition) has a
  native `<details>` "Where does this number come from?" whose accessible name adds the figure
  ("… — Total value (EUR)"). Mouse, tap, Enter and Space open it; no hover, no `title`.
- **Only what the response carries.** Engine version, methodology, the full input hash (selectable,
  "Copy input hash" announced in a `role="status"`; Clipboard API → legacy copy → the hash is
  selected and the user is told to copy it by hand), the window when there is one and each date the
  endpoint reports (exposure: prices, FX, fund holdings; performance: prices, FX). A missing date
  reads "not reported". The detail says the provenance describes the whole response, names the
  response and field the figure was read from and never mixes exposure and performance.
- Gaps, staleness and UNKNOWN stay visible next to the data, outside the disclosure.
- **Checked** by `components/Provenance.test.tsx`, the view tests and `npm run a11y -w apps/web`
  (check 7: contextual name, Enter/Space, tap, hash and copy button inside the viewport, no page
  scroll at 360 px in both themes). Result: `docs/a11y/at10-after.md`; screenshots
  `docs/screenshots/at10-{before,after}-*.png` (`*-provenance-*` show one detail opened by keyboard).

## Honesty surface (what to look at)

`GET /v1/portfolios/:id/exposure` returns `data` + `provenance`
(engine version, input hash, methodology) + `gaps` + `staleness`. The UNKNOWN
slice from partial fund holdings is rendered in the UI with its own row — it
is never redistributed.
