# Medicaid Provider Spending

This project parses Medicaid/Medicare provider claims data, identifies top providers by paid claims, enriches with names and state from the National NPI Registry, and provides a React dashboard to explore the data.

## Data

- **medicaid-provider-spending.csv** – Raw claims (columns: `BILLING_PROVIDER_NPI_NUM`, `TOTAL_PAID`, `CLAIM_FROM_MONTH`, etc.)
- **top_100_providers_by_paid.csv** – Top 100 providers with `provider_name` and `state` (from NPI Registry)
- **data/medicaid.db** – SQLite database (created by seed) used by the API

## Scripts (Python)

- **scripts/top_providers_by_paid.py** – Compute top N providers by total paid; optionally enrich with names and state from the NPI Registry.
  - `python scripts/top_providers_by_paid.py` – Full run (reads full CSV, writes top 100 + names + state to CSV).
  - `python scripts/top_providers_by_paid.py --enrich top_100_providers_by_paid.csv` – Add/refresh names and state on an existing CSV.
- **scripts/aggregate_spending_by_year.py** – Aggregate claims by NPI and year; writes **spending_by_year.csv** for DB import.
  - `python scripts/aggregate_spending_by_year.py` – Full file (slow for large CSV).
  - `python scripts/aggregate_spending_by_year.py --max-rows 5000000` – Sample for quicker run.

## Backend (Node.js)

- **backend/** – Express API + SQLite (via sql.js).

```powershell
cd backend
npm install
npm run seed    # Creates data/medicaid.db from top_100_providers_by_paid.csv (and spending_by_year.csv if present)
npm start       # API at http://localhost:3001
```

On PowerShell use `;` instead of `&&` if chaining: `cd backend; npm run seed`

To fill in missing provider names from the NPI Registry (run with API stopped):
```powershell
cd backend
npm run enrich-names:500
```
Or `npm run enrich-names` to process all (slow). Then restart the API.

## Frontend (React + Vite)

- **frontend/** – React app with Recharts infographics, filters (state, year), and sortable provider table.

```powershell
cd frontend
npm install
npm run dev     # Dev server at http://localhost:5173 (proxies /api to backend)
```

## Website Features

- **Summary cards** – Total paid, total claims, provider count.
- **Charts** – Spending by year (bar), spending by state (pie, top 8), top 15 providers (horizontal bar).
- **Filters** – State dropdown, year dropdown.
- **Table** – Sortable by provider name, state, or total paid (asc/desc).

## Publishing online

To put the app on the internet (frontend + API + DB), see **[DEPLOYMENT.md](DEPLOYMENT.md)**. It walks through hosting the API on **Render** and the React app on **Vercel**, with env vars and CORS already wired for production.

## Year filter (2018-2024)

To have multiple years in the dashboard (and use the “Year” filter meaningfully):

1. Generate **spending_by_year.csv** (e.g. with a sample for speed):
   ```bash
   python scripts/aggregate_spending_by_year.py --max-rows 5000000
   ```
2. Re-seed the database:
   ```powershell
   cd backend; npm run seed
   ```
3. Restart the API and refresh the frontend.
