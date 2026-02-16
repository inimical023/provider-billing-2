-- Providers: NPI, name, state (from NPI Registry / top_100)
CREATE TABLE IF NOT EXISTS providers (
  npi TEXT PRIMARY KEY,
  provider_name TEXT,
  state TEXT
);

-- Spending by provider and year (from claims aggregation)
CREATE TABLE IF NOT EXISTS spending (
  npi TEXT NOT NULL,
  year INTEGER NOT NULL,
  total_paid REAL NOT NULL,
  claim_count INTEGER NOT NULL,
  PRIMARY KEY (npi, year),
  FOREIGN KEY (npi) REFERENCES providers(npi)
);

CREATE INDEX IF NOT EXISTS idx_spending_year ON spending(year);
CREATE INDEX IF NOT EXISTS idx_spending_total_paid ON spending(total_paid DESC);
CREATE INDEX IF NOT EXISTS idx_providers_state ON providers(state);
