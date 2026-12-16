# Retail Analytics & Forecasting

> 🇻🇳 Full documentation is in Vietnamese: [README.md](README.md) · [docs/](docs/)

End-to-end analytics and forecasting project for a Vietnamese fashion e-commerce business:
13 raw tables, about 3 million rows, 646,945 orders, covering 4 July 2012 – 31 December 2022.

![Forecast page of the dashboard: monthly history and forecast, daily forecast with an 80% prediction interval](docs/images/dashboard-forecast.png)

## What it does

| Part | Summary |
|---|---|
| Business analytics | 13 raw tables → 40 analytical marts across revenue, customers, products, marketing and operations (pandas) |
| Applied analyses | Customer priority (RFM rank-sum deciles, Fader, Hardie & Lee 2005; back-tested 2016–2022 against random, recency-only and BG/NBD + Gamma–Gamma) and SKU priority (ABC by revenue plus weekly demand pattern, Syntetos, Boylan & Croston 2005; back-tested 2013–2022) |
| SQL cross-check | The eight main questions rewritten in plain SQL (CTEs, window functions, a recursive CTE); every result must match the pandas mart to floating-point precision |
| Forecasting | Daily `Revenue` and `COGS` for 548 days (1 Jan 2023 – 1 Jul 2024): an ensemble of Ridge, LightGBM and a seasonal regression on 80 calendar-only features |
| Evaluation | Three time-ordered folds, a seasonal-naive baseline, leave-one-fold-out scoring of the ensemble, empirical prediction intervals with measured coverage, grouped SHAP attribution |
| Dashboard | Twelve-page static report in vanilla HTML/CSS/JS with hand-written SVG charts, including three working tools (a revenue and purchasing planner, a forecast from the user's own daily revenue CSV, and a customer ranking from the user's own order file that verifies itself on the file's last 12 months, all computed in the browser): sidebar navigation, search (Ctrl K, accent-insensitive), a glossary, show/hide series, table view and CSV export for every chart, light/dark themes; no CDN, opens from the file system |
| Engineering | Installable `src/` package with a CLI, 123 automated tests (the 85 that need no raw data run in CI), GitHub Actions for lint + tests and for deploying the dashboard to GitHub Pages |

## Key findings

| Finding | Figure |
|---|---|
| Revenue broke once in 2019 and has been flat since | 2.10 bn (2016 peak) → 1.17 bn (2022); −38.6% in 2019 alone |
| Promotions erase the margin | Gross margin ≈ 20% without promotion vs 1.5% with (average of yearly margins); the 50%-off campaign lost 230.5 m gross profit over five editions |
| Promotions are recorded twice in the data | Unit prices are already 18.8% below list price and the order-level discount is deducted again: customers pay 30.0% below list |
| The business lives on returning customers | First-time buyers: 24,407 (2013) → 1,328 (2022) |
| Traffic grows, orders do not | Sessions +62.7%; orders per 100 sessions 1.13 → 0.33 |
| 2023 outlook | Revenue ≈ 1.14 bn, essentially flat on 2022 (−2.8%) |
| Model vs a naive baseline | MAE 17–26% below "same day last year" on all three folds (revenue MAE 542–644 k per day, R² 0.73–0.80) |
| Prediction intervals | The 80% interval contains 77–82% of actual days and the 95% interval 91–97%, measured on held-out folds |
| Which customers first | Ranked with data up to the previous year-end, the top 10% bring 30.1–34.1% of next year's revenue from existing customers in all 7 test years (recency alone: 19.7–21.6%); 64.8% of decile 1 bought again in 2022 vs 5.9% of decile 10 |
| Which SKUs first | 131 A-class SKUs (18.0%) make 80% of 2022 revenue; last year's A class keeps 66.6–75.0% of next year's revenue over 9 test years; A-class SKUs were out of stock 13.2 days a year, 2.8× the C class |

The currency unit is not stated in the source data; figures are reported as recorded.

## Run it

Python 3.10+ from the project root. The raw source tables (`data/raw/`) are not redistributed in
this repository. Derived data is included: aggregated tables, the names of 369 products (and 2022 revenue of the 727 SKUs sold that year), and daily
revenue and COGS actuals for 2020–2022 (the backtest file holds the 2021–2022 actuals and the "same
day last year" baseline, which repeats the 2020 values; the dashboard keeps only 2021–2022, rounded
to whole units); [data/README.md](data/README.md) lists what is where. Every result, the executed
notebook and the dashboard are in the repository, and 85 of the 123 tests run without the raw data.
Only the `python -m retail_forecasting` commands (including `sql`) and re-executing the notebook
need it.

To view the dashboard, open `web/index.html` in a browser; no server or build step is needed.

To re-run the pipeline (Windows PowerShell):

```powershell
python -m pip install -r requirements.txt
```

```powershell
$env:PYTHONPATH = "src"; python -m retail_forecasting run
```

On macOS or Linux the second command is `PYTHONPATH=src python -m retail_forecasting run`. After
`python -m pip install -e .`, the bare `python -m retail_forecasting …` (or `retail-forecast …`)
works on any OS without setting `PYTHONPATH`.

Other commands: `validate`, `analytics`, `forecast`, `dashboard`, and `sql` (runs the queries in
[sql/](sql/README.md) on an in-memory SQLite database). Tests: `python -m pytest`.

## Honest limitations

- The model uses calendar features only. It captures the seasonal shape but cannot know whether next
  year is a recovery or a decline year: in the backtest it under-predicted total 2022 revenue by 12%.
- The forecast assumes the promotion calendar repeats.
- The three validation folds overlap and all sit in 2021–2022; interval coverage is verified for a
  12-month horizon only.
- The ensemble beats LightGBM alone on 2 of 3 folds for revenue and 3 of 3 for COGS — a real but
  small gain compared with the gap to the baseline.

## Repository map

```text
src/retail_forecasting/   package: data, features, models, evaluation, analytics, sql, reporting, cli
sql/                      eight analytical queries with their own README
web/                      static dashboard
notebooks/                executed report notebook
tests/                    123 tests (the 38 data-dependent ones skip when data/raw is absent)
docs/                     problem, data, architecture, forecasting method, results, dashboard design
.github/workflows/        CI and GitHub Pages deployment
```


## Modern web interface · Retail Analytics

The `redesign/modern-retail-dashboard` branch refreshes the presentation layer of `web/index.html` while keeping the generated pipeline data and existing chart builders intact. The goal is a calm daily working tool: quick to scan on a large screen, comfortable on mobile, and explicit enough to audit every number.

### Visual system

- **Canvas and surfaces:** a pale blue-gray canvas with a quiet dot-grid texture, translucent white cards, fine borders and soft shadows. The navigation rail uses deep ink navy to keep the information hierarchy clear.
- **Action color:** light mode uses blue `#246BCE`, while dark mode uses mint `#5EE7D4` for the active route, links and primary actions. Blue, orange, yellow and violet chart colors remain tied to data entities rather than changing with rank.
- **Hierarchy:** every route starts with an editorial page title, a business context lead, top-line KPIs and chart cards with generous spacing. Glass treatment is limited to the top bar, search and floating layers so charts stay readable.
- **Type:** Be Vietnam Pro with system fallbacks. Titles use a restrained negative tracking, labels use compact uppercase styling, and values are sized for fast scanning.

### Routes and deep links

The dashboard continues to use hash routing so a page or an individual chart can be shared directly:

| Page | Hash | What it contains |
| --- | --- | --- |
| Summary | `#summary` | Executive picture, KPIs, trends and key observations |
| Revenue | `#revenue` | Revenue, COGS, gross margin, seasonality and category mix |
| Customers | `#customers` | RFM, new/returning customers, cohorts and order value |
| Products | `#products` | Categories, margin, returns and product ranking |
| Marketing | `#marketing` | Promotions, campaigns, conversion and traffic sources |
| Operations | `#operations` | Delivery, regions, stock flags and stockout impact |
| Forecast | `#forecast` | Targets, intervals, backtests and monthly/daily forecasts |
| Priority customers | `#priority` | Ranking validation, repeat buyers and retention plan |
| Assortment | `#assortment` | A-list persistence, stockouts, forecastability and matrix views |
| Planner | `#plan` | Plan revenue and purchasing budget |
| Own-data forecast | `#own-data` | Forecast from your daily revenue file |
| Customer ranking | `#customer-tool` | Rank customers from your order file |

Each chart has a stable identifier, for example `#revenue/chart-revenue-monthly` or `#forecast/chart-forecast-backtest`. These links are suitable for reports, issues and meeting notes.

### Motion and accessibility

- Cards, KPIs and page headings enter with a short lift under half a second. Hover lifts a card by a few pixels and changes its shadow, providing feedback without distracting from the data.
- The top bar stays visible while scrolling and uses a light blur layer. Tooltips and search results use a floating surface with a defined border.
- Below 960px, the sidebar becomes a drawer and KPIs use two columns; below 820px, charts switch to one column; below 600px, area cards and the pager switch to one column while KPIs stay in two compact columns, with data tables remaining horizontally scrollable when needed.
- `prefers-reduced-motion: reduce` disables transitions, hover animation and smooth scrolling. Focus rings, the skip link, chart labels and contrast tokens continue to work with keyboard and screen-reader use.
- Light/dark mode still uses `localStorage` under `rf-theme`; text and chart colors have separate dark-surface tokens.

### Quick verification

Open `web/index.html` to check hash navigation and the bundled sample data. For source-level checks:

```bash
python -m ruff check .
python -m pytest
```

To view the interface without installing Python dependencies, run a static HTTP server from `web/`:

```bash
python -m http.server 8000 --directory web
```

Then open `http://localhost:8000/#summary`.