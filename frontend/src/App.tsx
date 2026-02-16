import { useEffect, useState, useCallback } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "") || ""; // in prod set VITE_API_URL to your API origin, e.g. https://your-api.onrender.com
const API_BASE = API ? `${API}/api` : "/api";

type ProviderRow = {
  npi: string;
  provider_name: string | null;
  state: string | null;
  total_paid: number;
  claim_count: number;
};

type Stats = {
  byYear: { year: number; total_paid: number; claim_count: number }[];
  byState: { state: string; total_paid: number }[];
  totals: { total_paid: number; claim_count: number };
  years: number[];
};

const CHART_COLORS = [
  "#0d9488",
  "#0f766e",
  "#14b8a6",
  "#2dd4bf",
  "#5eead4",
  "#99f6e4",
  "#2d4a5e",
  "#475569",
];

function formatMoney(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

export default function App() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("");
  const [sort, setSort] = useState<"total_paid" | "provider_name" | "state">("total_paid");
  const [order, setOrder] = useState<"desc" | "asc">("desc");

  const fetchStats = useCallback(async () => {
    const res = await fetch(`${API_BASE}/stats`);
    if (!res.ok) throw new Error("Failed to load stats");
    return res.json() as Promise<Stats>;
  }, []);

  const fetchProviders = useCallback(async () => {
    const params = new URLSearchParams();
    if (stateFilter) params.set("state", stateFilter);
    if (yearFilter) params.set("year", yearFilter);
    params.set("sort", sort);
    params.set("order", order);
    params.set("limit", "100");
    const res = await fetch(`${API_BASE}/providers?${params}`);
    if (!res.ok) throw new Error("Failed to load providers");
    return res.json() as Promise<ProviderRow[]>;
  }, [stateFilter, yearFilter, sort, order]);

  const fetchStates = useCallback(async () => {
    const res = await fetch(`${API_BASE}/states`);
    if (!res.ok) return [];
    return res.json() as Promise<string[]>;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchStats(), fetchStates()])
      .then(([s, st]) => {
        if (!cancelled) {
          setStats(s);
          setStates(st);
          if (s.years.length && !yearFilter) setYearFilter(String(s.years[0]));
        }
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [fetchStats, fetchStates]);

  useEffect(() => {
    if (!stats) return;
    setYearFilter((y) => (stats.years.includes(Number(y)) ? y : String(stats.years[0] ?? "")));
  }, [stats]);

  useEffect(() => {
    let cancelled = false;
    fetchProviders()
      .then((p) => !cancelled && setProviders(p))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [fetchProviders]);

  const toggleSort = (col: "total_paid" | "provider_name" | "state") => {
    if (sort === col) setOrder((o) => (o === "desc" ? "asc" : "desc"));
    else {
      setSort(col);
      setOrder(col === "total_paid" ? "desc" : "asc");
    }
  };

  if (loading && !stats) {
    return (
      <div className="app">
        <p className="loading">Loading…</p>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="app">
        <p className="error">{error}</p>
      </div>
    );
  }

  const byYear = stats?.byYear ?? [];
  const byState = stats?.byState ?? [];
  const totals = stats?.totals ?? { total_paid: 0, claim_count: 0 };
  const years = stats?.years ?? [];

  const SortIcon = ({ col }: { col: typeof sort }) =>
    sort === col ? (
      <span className="sort-icon" aria-hidden>{order === "desc" ? "↓" : "↑"}</span>
    ) : (
      <span className="sort-icon">↕</span>
    );

  return (
    <div className="app">
      <header className="app-header">
        <h1>Medicaid Provider Spending</h1>
        <p className="tagline">Explore paid claims by provider, state, and year</p>
      </header>

      <section className="app-intro">
        <p className="subtitle">
          View top providers by total paid claims. Filter by state and year, and use the table headers to sort.
        </p>
      </section>

      <div className="filters">
        <label>
          State
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
          >
            <option value="">All states</option>
            {states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Year
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
          >
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="cards">
        <div className="card">
          <h3>Total paid (all time)</h3>
          <div className="value accent">{formatMoney(totals.total_paid)}</div>
        </div>
        <div className="card">
          <h3>Total claims</h3>
          <div className="value">{Number(totals.claim_count).toLocaleString()}</div>
        </div>
        <div className="card">
          <h3>Providers in view</h3>
          <div className="value">{providers.length}</div>
        </div>
      </div>

      <div className="charts-grid">
        <div className="chart-section">
          <h2>Spending by year</h2>
          {byYear.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byYear} margin={{ top: 12, right: 12, left: 8, bottom: 8 }}>
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis tickFormatter={(v) => `${(v / 1e9).toFixed(1)}B`} width={48} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  formatter={(v: number) => [formatMoney(v), "Total paid"]}
                  contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0" }}
                />
                <Bar dataKey="total_paid" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="loading">No data</p>
          )}
        </div>
        <div className="chart-section">
          <h2>Spending by state (top 8)</h2>
          {byState.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={byState.slice(0, 8)}
                  dataKey="total_paid"
                  nameKey="state"
                  cx="50%"
                  cy="50%"
                  outerRadius={92}
                  label={({ state }) => state}
                >
                  {byState.slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => formatMoney(v)}
                  contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0" }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="loading">No data</p>
          )}
        </div>
      </div>

      <div className="chart-section">
        <h2>Top providers by paid claims</h2>
        <ResponsiveContainer width="100%" height={340}>
          <BarChart
            data={providers.slice(0, 15)}
            layout="vertical"
            margin={{ left: 8, right: 56 }}
          >
            <XAxis type="number" tickFormatter={(v) => `${(v / 1e9).toFixed(1)}B`} width={50} tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis
              type="category"
              dataKey="provider_name"
              width={200}
              tick={{ fontSize: 11, fill: "#334155" }}
              tickFormatter={(v) => (v && v.length > 32 ? v.slice(0, 31) + "…" : v)}
            />
            <Tooltip
              formatter={(v: number) => [formatMoney(v), "Total paid"]}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.provider_name ?? ""}
              contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0" }}
            />
            <Bar dataKey="total_paid" fill="#0d9488" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>NPI</th>
              <th className={`sortable ${sort === "provider_name" ? "active" : ""}`} onClick={() => toggleSort("provider_name")}>
                Provider name <SortIcon col="provider_name" />
              </th>
              <th className={`sortable ${sort === "state" ? "active" : ""}`} onClick={() => toggleSort("state")}>
                State <SortIcon col="state" />
              </th>
              <th className={`sortable num ${sort === "total_paid" ? "active" : ""}`} onClick={() => toggleSort("total_paid")}>
                Total paid <SortIcon col="total_paid" />
              </th>
              <th className="num">Claims</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((row) => (
              <tr key={row.npi}>
                <td>{row.npi}</td>
                <td>{row.provider_name ?? "—"}</td>
                <td>{row.state ?? "—"}</td>
                <td className="num money">{formatMoney(row.total_paid)}</td>
                <td className="num">{Number(row.claim_count).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
