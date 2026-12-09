# AT-8 browser check

> Run on `master@e70a9fb` (before AT-9) with the AT-8 version of the script, which has no glossary step.

Tool: `apps/web/scripts/a11y-check.mjs` · Playwright 1.63.0 · Chromium 158.0.8127.88 · Node v22.23.5
Viewport 360x800 (plus 1024 for screenshots), light and dark via prefers-color-scheme, every <details> open, API mocked.

Result: **PASS** — 58 runs, 0 with failures.

| Scenario | Theme | Width | Page width | Text checked (min ratio) | Borders checked (min ratio) | Tab stops | Scrolling regions | Tabs keys | Result |
|---|---|---|---|---|---|---|---|---|---|
| auth | light | 360 | 360 | 7 (5.95) | 4 (3.52) | 5 | — | — | pass |
| auth | dark | 360 | 360 | 7 (7.61) | 4 (4.24) | 5 | — | — | pass |
| session-loading | light | 360 | 360 | 1 (5.95) | 0 (—) | 0 | — | — | pass |
| session-loading | dark | 360 | 360 | 1 (7.61) | 0 (—) | 0 | — | — | pass |
| session-error | light | 360 | 360 | 7 (5.95) | 2 (3.52) | 3 | — | — | pass |
| session-error | dark | 360 | 360 | 7 (7.61) | 2 (4.67) | 3 | — | — | pass |
| portfolios-loading | light | 360 | 360 | 8 (5.95) | 3 (3.52) | 4 | — | — | pass |
| portfolios-loading | dark | 360 | 360 | 8 (6.92) | 3 (4.24) | 4 | — | — | pass |
| portfolios-empty | light | 360 | 360 | 8 (5.95) | 3 (3.52) | 4 | — | — | pass |
| portfolios-empty | dark | 360 | 360 | 8 (6.92) | 3 (4.24) | 4 | — | — | pass |
| portfolios-error | light | 360 | 360 | 12 (5.95) | 4 (3.52) | 6 | — | — | pass |
| portfolios-error | dark | 360 | 360 | 12 (6.92) | 4 (4.24) | 6 | — | — | pass |
| portfolios-data | light | 360 | 360 | 11 (5.95) | 3 (3.52) | 6 | — | — | pass |
| portfolios-data | dark | 360 | 360 | 11 (6.92) | 3 (4.24) | 6 | — | — | pass |
| summary-loading | light | 360 | 360 | 18 (5.95) | 6 (3.52) | 4 | — | ok | pass |
| summary-loading | dark | 360 | 360 | 18 (6.92) | 6 (4.67) | 4 | — | ok | pass |
| summary-empty | light | 360 | 360 | 32 (5.95) | 6 (3.52) | 7 | — | ok | pass |
| summary-empty | dark | 360 | 360 | 32 (6.92) | 6 (4.67) | 7 | — | ok | pass |
| summary-error | light | 360 | 360 | 30 (5.95) | 8 (3.52) | 8 | — | ok | pass |
| summary-error | dark | 360 | 360 | 30 (6.92) | 8 (4.67) | 8 | — | ok | pass |
| summary-data | light | 360 | 360 | 40 (5.95) | 6 (3.52) | 8 | — | ok | pass |
| summary-data | dark | 360 | 360 | 40 (6.92) | 6 (4.67) | 8 | — | ok | pass |
| positions-loading | light | 360 | 360 | 12 (5.95) | 8 (3.52) | 6 | — | ok | pass |
| positions-loading | dark | 360 | 360 | 12 (6.92) | 8 (4.24) | 6 | — | ok | pass |
| positions-empty | light | 360 | 360 | 14 (5.95) | 8 (3.52) | 6 | — | ok | pass |
| positions-empty | dark | 360 | 360 | 14 (6.92) | 8 (4.24) | 6 | — | ok | pass |
| positions-error | light | 360 | 360 | 16 (5.95) | 9 (3.52) | 8 | — | ok | pass |
| positions-error | dark | 360 | 360 | 16 (6.92) | 9 (4.24) | 8 | — | ok | pass |
| positions-data | light | 360 | 360 | 25 (5.95) | 8 (3.52) | 7 | Positions table | ok | pass |
| positions-data | dark | 360 | 360 | 25 (6.92) | 8 (4.24) | 7 | Positions table | ok | pass |
| exposure-loading | light | 360 | 360 | 13 (5.95) | 9 (3.52) | 7 | — | ok | pass |
| exposure-loading | dark | 360 | 360 | 13 (6.92) | 9 (4.24) | 7 | — | ok | pass |
| exposure-empty | light | 360 | 360 | 20 (5.95) | 9 (3.52) | 7 | — | ok | pass |
| exposure-empty | dark | 360 | 360 | 20 (6.92) | 9 (4.24) | 7 | — | ok | pass |
| exposure-error | light | 360 | 360 | 17 (5.95) | 10 (3.52) | 9 | — | ok | pass |
| exposure-error | dark | 360 | 360 | 17 (6.92) | 10 (4.24) | 9 | — | ok | pass |
| exposure-data | light | 360 | 360 | 109 (5.95) | 9 (3.52) | 9 | Look-through table | ok | pass |
| exposure-data | dark | 360 | 360 | 109 (6.92) | 9 (4.24) | 9 | Look-through table | ok | pass |
| performance-loading | light | 360 | 360 | 10 (5.95) | 6 (3.52) | 4 | — | ok | pass |
| performance-loading | dark | 360 | 360 | 10 (6.92) | 6 (4.67) | 4 | — | ok | pass |
| performance-empty | light | 360 | 360 | 11 (5.95) | 6 (3.52) | 4 | — | ok | pass |
| performance-empty | dark | 360 | 360 | 11 (6.92) | 6 (4.67) | 4 | — | ok | pass |
| performance-error | light | 360 | 360 | 14 (5.95) | 7 (3.52) | 6 | — | ok | pass |
| performance-error | dark | 360 | 360 | 14 (6.92) | 7 (4.67) | 6 | — | ok | pass |
| performance-data | light | 360 | 360 | 87 (5.95) | 6 (3.52) | 9 | — | ok | pass |
| performance-data | dark | 360 | 360 | 87 (6.92) | 6 (4.67) | 9 | — | ok | pass |
| import-upload | light | 360 | 360 | 22 (5.95) | 8 (3.52) | 6 | — | ok | pass |
| import-upload | dark | 360 | 360 | 22 (6.92) | 8 (4.24) | 6 | — | ok | pass |
| import-map-wide | light | 360 | 360 | 52 (5.95) | 16 (3.52) | 15 | CSV preview | ok | pass |
| import-map-wide | dark | 360 | 360 | 52 (6.92) | 16 (4.24) | 15 | CSV preview | ok | pass |
| import-confirm | light | 360 | 360 | 37 (5.95) | 8 (3.52) | 6 | — | ok | pass |
| import-confirm | dark | 360 | 360 | 37 (6.92) | 8 (4.67) | 6 | — | ok | pass |
| import-result | light | 360 | 360 | 38 (5.95) | 7 (3.52) | 6 | — | ok | pass |
| import-result | dark | 360 | 360 | 38 (6.92) | 7 (4.67) | 6 | — | ok | pass |
| import-error | light | 360 | 360 | 42 (5.95) | 8 (3.52) | 7 | — | ok | pass |
| import-error | dark | 360 | 360 | 42 (6.92) | 8 (4.67) | 7 | — | ok | pass |
| summary-data | light | 1024 | 1024 | 40 (5.95) | 6 (3.52) | 8 | — | ok | pass |
| exposure-data | light | 1024 | 1024 | 109 (5.95) | 9 (3.52) | 8 | — | ok | pass |

Disabled controls (exempt from WCAG contrast) skipped: 2 text elements across all runs.

Tabs key sequence checked in every portfolio run: `ArrowLeft→import ArrowRight→summary End→import ArrowRight→summary ArrowLeft→import Home→summary`
