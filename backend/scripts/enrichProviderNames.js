/**
 * Fetch provider names and state from the NPI Registry for any provider
 * in the DB that has NULL or empty provider_name. Updates the database in place.
 * Run with the API stopped so the DB file can be written.
 *
 * Usage: node scripts/enrichProviderNames.js [--limit N]
 * Default: process all providers missing names. Use --limit to cap (e.g. 500).
 */

import initSqlJs from "sql.js";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "../..");
const dbPath = join(root, "data", "medicaid.db");
const NPI_API = "https://npiregistry.cms.hhs.gov/api/?version=2.1&number=";
const DELAY_MS = 350;

function parseNpiResponse(data) {
  const results = data?.results ?? [];
  if (!results.length) return { name: "", state: "" };
  const rec = results[0];
  const basic = rec?.basic ?? {};
  let name = (basic.organization_name ?? "").trim();
  if (!name) {
    const first = (basic.first_name ?? "").trim();
    const last = (basic.last_name ?? "").trim();
    const cred = (basic.credential ?? "").trim();
    name = [first, last].filter(Boolean).join(" ");
    if (cred) name += ", " + cred;
    name = name.trim();
  }
  let state = "";
  const addrs = rec?.addresses ?? [];
  for (const a of addrs) {
    if (a?.address_purpose === "LOCATION") {
      state = (a.state ?? "").trim();
      break;
    }
  }
  if (!state && addrs.length) state = (addrs[0].state ?? "").trim();
  return { name, state };
}

async function fetchNpi(npi) {
  try {
    const res = await fetch(NPI_API + encodeURIComponent(npi), {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return { name: "", state: "" };
    const data = await res.json();
    return parseNpiResponse(data);
  } catch {
    return { name: "", state: "" };
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  let limit = null;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--limit" && args[i + 1]) {
      limit = parseInt(args[i + 1], 10);
      break;
    }
  }

  if (!existsSync(dbPath)) {
    console.error("Database not found at", dbPath);
    process.exit(1);
  }

  const SQL = await initSqlJs();
  const buf = readFileSync(dbPath);
  const db = new SQL.Database(buf);

  // Order by total spending so the providers you see first (top of table) get names first
  const rows = db.exec(`
    SELECT p.npi FROM providers p
    LEFT JOIN (SELECT npi, SUM(total_paid) AS tot FROM spending GROUP BY npi) s ON p.npi = s.npi
    WHERE p.provider_name IS NULL OR p.provider_name = ''
    ORDER BY s.tot DESC
  `);
  const npis = (rows[0]?.values ?? []).map((r) => r[0]);
  const toProcess = limit ? npis.slice(0, limit) : npis;

  if (!toProcess.length) {
    console.log("No providers with missing names.");
    db.close();
    return;
  }

  console.log(
    `Found ${npis.length} provider(s) with missing names. Processing ${toProcess.length}...`
  );

  const update = db.prepare(
    "UPDATE providers SET provider_name = ?, state = ? WHERE npi = ?"
  );

  for (let i = 0; i < toProcess.length; i++) {
    const npi = toProcess[i];
    const { name, state } = await fetchNpi(npi);
    const displayName = name || "(not found)";
    update.run([name || null, state || null, npi]);
    console.log(
      `  ${i + 1}/${toProcess.length}  NPI ${npi}: ${displayName.slice(0, 50)}${displayName.length > 50 ? "..." : ""}  ${state || "—"}`
    );
    if (i < toProcess.length - 1) await sleep(DELAY_MS);
  }

  update.free();

  const data = db.export();
  writeFileSync(dbPath, Buffer.from(data));
  db.close();

  console.log(`\nUpdated database. Restart the API to see names.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
