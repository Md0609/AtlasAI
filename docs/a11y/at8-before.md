# AT-8 browser check

Run against `master` @ `a968444` (before AT-8) with the AT-8 version of the script copied in; screenshots `docs/screenshots/at8-before-*.png`.

Tool: `apps/web/scripts/a11y-check.mjs` · Playwright 1.63.0 · Chromium 158.0.8127.88 · Node v22.23.5
Viewport 360x800 (plus 1024 for screenshots), light and dark via prefers-color-scheme, every <details> open, API mocked.

Result: **FAIL** — 58 runs, 48 with failures.

| Scenario | Theme | Width | Page width | Text checked (min ratio) | Borders checked (min ratio) | Tab stops | Scrolling regions | Tabs keys | Result |
|---|---|---|---|---|---|---|---|---|---|
| auth | light | 360 | 360 | 7 (5.95) | 4 (3.52) | 5 | — | — | pass |
| auth | dark | 360 | 360 | 7 (7.61) | 4 (4.24) | 5 | — | — | pass |
| session-loading | light | 360 | 360 | 1 (5.95) | 0 (—) | 0 | — | — | pass |
| session-loading | dark | 360 | 360 | 1 (7.61) | 0 (—) | 0 | — | — | pass |
| session-error | light | 360 | 360 | 7 (5.95) | 2 (3.52) | 3 | — | — | pass |
| session-error | dark | 360 | 360 | 7 (7.61) | 2 (4.67) | 3 | — | — | pass |
| portfolios-loading | light | 360 | 360 | 8 (4.61) | 3 (3.52) | 4 | — | — | pass |
| portfolios-loading | dark | 360 | 360 | 8 (3.65) | 3 (4.24) | 4 | — | — | FAIL |
| portfolios-empty | light | 360 | 360 | 8 (4.61) | 3 (3.52) | 4 | — | — | pass |
| portfolios-empty | dark | 360 | 360 | 8 (3.65) | 3 (4.24) | 4 | — | — | FAIL |
| portfolios-error | light | 360 | 360 | 12 (4.61) | 4 (3.52) | 6 | — | — | pass |
| portfolios-error | dark | 360 | 360 | 12 (3.65) | 4 (4.24) | 6 | — | — | FAIL |
| portfolios-data | light | 360 | 360 | 11 (4.61) | 3 (3.52) | 6 | — | — | pass |
| portfolios-data | dark | 360 | 360 | 11 (3.65) | 3 (4.24) | 6 | — | — | FAIL |
| summary-loading | light | 360 | 360 | 18 (5.95) | 6 (3.52) | 7 | — | FAIL | FAIL |
| summary-loading | dark | 360 | 360 | 18 (6.92) | 6 (4.67) | 7 | — | FAIL | FAIL |
| summary-empty | light | 360 | 360 | 32 (5.95) | 6 (3.52) | 10 | — | FAIL | FAIL |
| summary-empty | dark | 360 | 360 | 32 (6.92) | 6 (4.67) | 10 | — | FAIL | FAIL |
| summary-error | light | 360 | 360 | 30 (5.95) | 8 (3.52) | 11 | — | FAIL | FAIL |
| summary-error | dark | 360 | 360 | 30 (6.92) | 8 (4.67) | 11 | — | FAIL | FAIL |
| summary-data | light | 360 | 499 | 40 (5.95) | 6 (3.52) | 11 | — | FAIL | FAIL |
| summary-data | dark | 360 | 499 | 40 (6.92) | 6 (4.67) | 11 | — | FAIL | FAIL |
| positions-loading | light | 360 | 360 | 12 (5.95) | 8 (3.52) | 9 | — | FAIL | FAIL |
| positions-loading | dark | 360 | 360 | 12 (6.92) | 8 (4.24) | 9 | — | FAIL | FAIL |
| positions-empty | light | 360 | 360 | 14 (5.95) | 8 (3.52) | 9 | — | FAIL | FAIL |
| positions-empty | dark | 360 | 360 | 14 (6.92) | 8 (4.24) | 9 | — | FAIL | FAIL |
| positions-error | light | 360 | 360 | 16 (5.95) | 9 (3.52) | 11 | — | FAIL | FAIL |
| positions-error | dark | 360 | 360 | 16 (6.92) | 9 (4.24) | 11 | — | FAIL | FAIL |
| positions-data | light | 360 | 671 | 25 (5.95) | 8 (3.52) | 9 | — | FAIL | FAIL |
| positions-data | dark | 360 | 671 | 25 (6.92) | 8 (4.24) | 9 | — | FAIL | FAIL |
| exposure-loading | light | 360 | 360 | 13 (5.95) | 9 (3.52) | 10 | — | FAIL | FAIL |
| exposure-loading | dark | 360 | 360 | 13 (6.92) | 9 (4.24) | 10 | — | FAIL | FAIL |
| exposure-empty | light | 360 | 360 | 20 (5.95) | 9 (3.52) | 10 | — | FAIL | FAIL |
| exposure-empty | dark | 360 | 360 | 20 (6.92) | 9 (4.24) | 10 | — | FAIL | FAIL |
| exposure-error | light | 360 | 360 | 17 (5.95) | 10 (3.52) | 12 | — | FAIL | FAIL |
| exposure-error | dark | 360 | 360 | 17 (6.92) | 10 (4.24) | 12 | — | FAIL | FAIL |
| exposure-data | light | 360 | 699 | 109 (5.95) | 9 (3.52) | 11 | — | FAIL | FAIL |
| exposure-data | dark | 360 | 699 | 109 (6.92) | 9 (4.24) | 11 | — | FAIL | FAIL |
| performance-loading | light | 360 | 360 | 10 (5.95) | 6 (3.52) | 7 | — | FAIL | FAIL |
| performance-loading | dark | 360 | 360 | 10 (6.92) | 6 (4.67) | 7 | — | FAIL | FAIL |
| performance-empty | light | 360 | 360 | 11 (5.95) | 6 (3.52) | 7 | — | FAIL | FAIL |
| performance-empty | dark | 360 | 360 | 11 (6.92) | 6 (4.67) | 7 | — | FAIL | FAIL |
| performance-error | light | 360 | 360 | 14 (5.95) | 7 (3.52) | 9 | — | FAIL | FAIL |
| performance-error | dark | 360 | 360 | 14 (6.92) | 7 (4.67) | 9 | — | FAIL | FAIL |
| performance-data | light | 360 | 360 | 87 (5.95) | 6 (3.52) | 12 | — | FAIL | FAIL |
| performance-data | dark | 360 | 360 | 87 (6.92) | 6 (4.67) | 12 | — | FAIL | FAIL |
| import-upload | light | 360 | 360 | 22 (4.61) | 8 (3.52) | 9 | — | FAIL | FAIL |
| import-upload | dark | 360 | 360 | 22 (3.65) | 8 (4.24) | 9 | — | FAIL | FAIL |
| import-map-wide | light | 360 | 360 | 52 (5.95) | 16 (3.52) | 18 | CSV preview | FAIL | FAIL |
| import-map-wide | dark | 360 | 360 | 52 (6.92) | 16 (4.24) | 18 | CSV preview | FAIL | FAIL |
| import-confirm | light | 360 | 360 | 37 (5.95) | 8 (3.52) | 9 | — | FAIL | FAIL |
| import-confirm | dark | 360 | 360 | 37 (6.92) | 8 (4.67) | 9 | — | FAIL | FAIL |
| import-result | light | 360 | 360 | 38 (5.95) | 7 (3.52) | 9 | — | FAIL | FAIL |
| import-result | dark | 360 | 360 | 38 (6.92) | 7 (4.67) | 9 | — | FAIL | FAIL |
| import-error | light | 360 | 360 | 42 (5.95) | 8 (3.52) | 10 | — | FAIL | FAIL |
| import-error | dark | 360 | 360 | 42 (6.92) | 8 (4.67) | 10 | — | FAIL | FAIL |
| summary-data | light | 1024 | 1024 | 40 (5.95) | 6 (3.52) | 11 | — | FAIL | FAIL |
| exposure-data | light | 1024 | 1024 | 109 (5.95) | 9 (3.52) | 11 | — | FAIL | FAIL |

Disabled controls (exempt from WCAG contrast) skipped: 2 text elements across all runs.

## Failures

### portfolios-loading · dark · 360
- text contrast input "New portfolio name" placeholder: 3.65 < 4.5

### portfolios-empty · dark · 360
- text contrast input "New portfolio name" placeholder: 3.65 < 4.5

### portfolios-error · dark · 360
- text contrast input "New portfolio name" placeholder: 3.65 < 4.5

### portfolios-data · dark · 360
- text contrast input "New portfolio name" placeholder: 3.65 < 4.5

### summary-loading · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-loading · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-empty · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-empty · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-error · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-error · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-data · light · 360
- page scrolls horizontally: 499px > 360px; sticking out: text in div "Data gap Fund VANGUARDFTSEALLWORLDUCITSETFUSDACCUM" right=499
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-data · dark · 360
- page scrolls horizontally: 499px > 360px; sticking out: text in div "Data gap Fund VANGUARDFTSEALLWORLDUCITSETFUSDACCUM" right=499
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-loading · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-loading · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-empty · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-empty · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-error · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-error · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-data · light · 360
- page scrolls horizontally: 671px > 360px; sticking out: th "Security" right=503; th "Qty" right=591; th "Avg cost" right=671; td "VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING USD" right=503; td "1,234.5678" right=591
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### positions-data · dark · 360
- page scrolls horizontally: 671px > 360px; sticking out: th "Security" right=503; th "Qty" right=591; th "Avg cost" right=671; td "VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING USD" right=503; td "1,234.5678" right=591
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-loading · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-loading · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-empty · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-empty · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-error · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-error · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-data · light · 360
- page scrolls horizontally: 699px > 360px; sticking out: th "Name" right=503; th "Total" right=568; th "Direct" right=634; th "Via funds" right=699; td "VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING" right=503
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-data · dark · 360
- page scrolls horizontally: 699px > 360px; sticking out: th "Name" right=503; th "Total" right=568; th "Direct" right=634; th "Via funds" right=699; td "VANGUARDFTSEALLWORLDUCITSETFUSDACCUMULATING" right=503
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-loading · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-loading · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-empty · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-empty · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-error · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-error · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-data · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### performance-data · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-upload · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-upload · dark · 360
- text contrast textarea "ticker,date,quantity,price,currency AAPL,2026-02-0" placeholder: 3.65 < 4.5
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-map-wide · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-map-wide · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-confirm · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-confirm · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-result · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-result · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-error · light · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### import-error · dark · 360
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### summary-data · light · 1024
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern

### exposure-data · light · 1024
- tabs: the portfolio views are not a tablist/tab/tabpanel pattern
