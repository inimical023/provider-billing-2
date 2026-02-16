import express from "express";
import cors from "cors";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import initSqlJs from "sql.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const dbPath = join(root, "data", "medicaid.db");

const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

const app = express();
app.use(cors({ origin: process.env.NODE_ENV === "production" ? frontendUrl : true }));
app.use(express.json());

// API only — redirect to frontend
app.get("/", (req, res) => {
  res.redirect(frontendUrl);
});
app.get("/api", (req, res) => {
  res.json({
    message: "Medicaid Provider API",
    endpoints: ["/api/providers", "/api/stats", "/api/states"],
  });
});

let db = null;

async function getDb() {
  if (db) return db;
  if (!existsSync(dbPath)) {
    throw new Error(`Database not found at ${dbPath}. Run: npm run seed`);
  }
  const SQL = await initSqlJs();
  const fileBuffer = readFileSync(dbPath);
  db = new SQL.Database(fileBuffer);
  return db;
}

function runQuery(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

function runGet(db, sql, params = []) {
  const rows = runQuery(db, sql, params);
  return rows[0] ?? null;
}

// GET /api/providers
app.get("/api/providers", async (req, res) => {
  const state = (req.query.state || "").trim().toUpperCase();
  const yearRaw = req.query.year;
  const year =
    yearRaw != null && yearRaw !== "" && !Number.isNaN(parseInt(yearRaw, 10))
      ? parseInt(yearRaw, 10)
      : null;
  const sort = ["total_paid", "provider_name", "state", "npi"].includes(req.query.sort)
    ? req.query.sort
    : "total_paid";
  const order = req.query.order === "asc" ? "ASC" : "DESC";
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 100));

  try {
    const database = await getDb();
    const orderCol =
      sort === "provider_name"
        ? "p.provider_name"
        : sort === "state"
          ? "p.state"
          : sort === "npi"
            ? "p.npi"
            : "COALESCE(SUM(s.total_paid), 0)";
    const havingClause = state ? " HAVING p.state = ?" : "";
    const params = [];
    if (year) params.push(year);   // first ? is s.year in JOIN
    if (state) params.push(state); // second ? is p.state in HAVING
    params.push(limit);

    const sql = `
      SELECT p.npi, p.provider_name, p.state,
             COALESCE(SUM(s.total_paid), 0) AS total_paid,
             COALESCE(SUM(s.claim_count), 0) AS claim_count
      FROM providers p
      LEFT JOIN spending s ON p.npi = s.npi ${year ? " AND s.year = ?" : ""}
      GROUP BY p.npi
      ${havingClause}
      ORDER BY ${orderCol} ${order}
      LIMIT ?
    `;
    const rows = runQuery(database, sql, params);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/stats
app.get("/api/stats", async (req, res) => {
  try {
    const database = await getDb();
    const byYear = runQuery(
      database,
      "SELECT year, SUM(total_paid) AS total_paid, SUM(claim_count) AS claim_count FROM spending GROUP BY year ORDER BY year"
    );
    const byState = runQuery(
      database,
      `SELECT p.state, SUM(s.total_paid) AS total_paid
       FROM providers p
       JOIN spending s ON p.npi = s.npi
       WHERE p.state IS NOT NULL AND p.state != ''
       GROUP BY p.state
       ORDER BY total_paid DESC`
    );
    const totals = runGet(
      database,
      "SELECT SUM(total_paid) AS total_paid, SUM(claim_count) AS claim_count FROM spending"
    );
    const yearsRows = runQuery(database, "SELECT DISTINCT year FROM spending ORDER BY year");
    res.json({
      byYear,
      byState,
      totals: totals || { total_paid: 0, claim_count: 0 },
      years: yearsRows.map((r) => r.year),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/states
app.get("/api/states", async (req, res) => {
  try {
    const database = await getDb();
    const rows = runQuery(
      database,
      "SELECT DISTINCT state FROM providers WHERE state IS NOT NULL AND state != '' ORDER BY state"
    );
    res.json(rows.map((r) => r.state));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`API running at http://localhost:${PORT}`);
});
