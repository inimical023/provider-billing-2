import initSqlJs from "sql.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "../..");
const dbPath = join(root, "data", "medicaid.db");
const providersPath = join(root, "top_100_providers_by_paid.csv");
const spendingPath = join(root, "spending_by_year.csv");

function parseCsvSimple(path) {
  const text = readFileSync(path, "utf-8");
  const lines = text.trim().split(/\r?\n/);
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = [];
    let field = "";
    let inQuotes = false;
    const line = lines[i];
    for (let k = 0; k < line.length; k++) {
      const c = line[k];
      if (c === '"') inQuotes = !inQuotes;
      else if (c === "," && !inQuotes) {
        values.push(field.trim());
        field = "";
      } else field += c;
    }
    values.push(field.trim());
    const row = {};
    headers.forEach((h, idx) => (row[h] = (values[idx] ?? "").trim()));
    rows.push(row);
  }
  return rows;
}

async function main() {
  const dataDir = join(root, "data");
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

  const SQL = await initSqlJs();
  const db = new SQL.Database();

  const schema = readFileSync(join(__dirname, "../db/schema.sql"), "utf-8");
  db.run(schema);

  if (!existsSync(providersPath)) {
    console.error("Missing top_100_providers_by_paid.csv in project root.");
    process.exit(1);
  }

  const providerRows = parseCsvSimple(providersPath);
  const npiCol = "BILLING_PROVIDER_NPI_NUM";
  const nameCol = "provider_name";
  const stateCol = "state";
  const paidCol = "SUM_TOTAL_PAID";

  for (const row of providerRows) {
    const npi = row[npiCol] || row["npi"];
    const name = row[nameCol] ?? "";
    const state = row[stateCol] ?? "";
    const totalPaid = parseFloat(row[paidCol] ?? 0) || 0;
    if (!npi) continue;
    db.run(
      "INSERT OR REPLACE INTO providers (npi, provider_name, state) VALUES (?, ?, ?)",
      [npi, name, state]
    );
    db.run(
      "INSERT OR REPLACE INTO spending (npi, year, total_paid, claim_count) VALUES (?, ?, ?, ?)",
      [npi, 2024, totalPaid, 0]
    );
  }

  if (existsSync(spendingPath)) {
    const spendingRows = parseCsvSimple(spendingPath);
    db.run("DELETE FROM spending");
    for (const row of spendingRows) {
      const npi = row["npi"];
      const year = parseInt(row["year"], 10);
      const total = parseFloat(row["total_paid"]) || 0;
      const count = parseInt(row["claim_count"], 10) || 0;
      if (!npi || !year) continue;
      db.run("INSERT OR IGNORE INTO providers (npi, provider_name, state) VALUES (?, NULL, NULL)", [
        npi,
      ]);
      db.run(
        "INSERT OR REPLACE INTO spending (npi, year, total_paid, claim_count) VALUES (?, ?, ?, ?)",
        [npi, year, total, count]
      );
    }
    console.log("Loaded spending_by_year.csv into spending table.");
  } else {
    console.log("No spending_by_year.csv; used top_100 totals as 2024 spending.");
  }

  const data = db.export();
  writeFileSync(dbPath, Buffer.from(data));
  db.close();

  console.log(`Seeded ${providerRows.length} providers. DB: ${dbPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
