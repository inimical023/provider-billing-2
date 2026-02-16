"""
Parse Medicaid provider spending CSV and output top N providers by sum of total_paid.
Enriches results with provider names from the National NPI Registry (CMS).
Uses streaming CSV read; no extra dependencies beyond standard library.
Columns: BILLING_PROVIDER_NPI_NUM (provider), TOTAL_PAID (amount received).
"""
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = PROJECT_ROOT / "medicaid-provider-spending.csv"
TOP_N = 100
NPI_API_BASE = "https://npiregistry.cms.hhs.gov/api/"
NPI_API_VERSION = "2.1"
REQUEST_DELAY_SEC = 0.35  # polite rate limiting for public API


def fetch_provider_info(npi: str) -> tuple[str, str]:
    """Look up provider name and state from NPPES NPI Registry.
    Returns (name, state); empty strings on failure."""
    url = f"{NPI_API_BASE}?version={NPI_API_VERSION}&number={npi}"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
    except (urllib.error.URLError, urllib.error.HTTPError, OSError, json.JSONDecodeError):
        return ("", "")
    results = data.get("results") or []
    if not results:
        return ("", "")
    rec = results[0]
    basic = rec.get("basic") or {}
    # Organization (NPI-2)
    org_name = basic.get("organization_name")
    if org_name:
        name = (org_name or "").strip()
    else:
        # Individual (NPI-1)
        first = (basic.get("first_name") or "").strip()
        last = (basic.get("last_name") or "").strip()
        credential = (basic.get("credential") or "").strip()
        parts = [p for p in (first, last) if p]
        name = " ".join(parts)
        if credential:
            name = f"{name}, {credential}"
        name = name or ""
    # State: primary practice location is first in addresses (per API docs)
    state = ""
    for addr in rec.get("addresses") or []:
        if addr.get("address_purpose") == "LOCATION":
            state = (addr.get("state") or "").strip()
            break
    if not state and (rec.get("addresses") or []):
        state = (rec["addresses"][0].get("state") or "").strip()
    return (name, state)


def main():
    csv_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_CSV
    if not csv_path.is_file():
        print(f"Error: file not found: {csv_path}", file=sys.stderr)
        sys.exit(1)

    npi_col = "BILLING_PROVIDER_NPI_NUM"
    paid_col = "TOTAL_PAID"

    print(f"Reading {csv_path} (streaming)...", flush=True)
    totals = {}
    rows_read = 0

    with open(csv_path, newline="", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f)
        fieldnames = [c.strip().lstrip("\ufeff") for c in (reader.fieldnames or [])]
        reader.fieldnames = fieldnames
        if npi_col not in fieldnames or paid_col not in fieldnames:
            print("Error: expected columns BILLING_PROVIDER_NPI_NUM and TOTAL_PAID.", file=sys.stderr)
            sys.exit(1)

        for row in reader:
            try:
                npi = row[npi_col]
                paid = float(row[paid_col])
            except (KeyError, ValueError):
                continue
            totals[npi] = totals.get(npi, 0) + paid
            rows_read += 1
            if rows_read % 5_000_000 == 0:
                print(f"  Processed {rows_read:,} rows...", flush=True)

    print(f"  Total rows: {rows_read:,}, unique providers: {len(totals):,}")

    top = sorted(totals.items(), key=lambda x: x[1], reverse=True)[:TOP_N]
    print(f"\nFetching provider names from National NPI Registry (top {TOP_N})...", flush=True)

    rows_out = []
    for i, (npi, total) in enumerate(top, 1):
        name, state = fetch_provider_info(npi)
        if not name:
            name = "(name not found)"
        rows_out.append((npi, name, state, total))
        print(f"  {i:3}. NPI {npi}: {name[:50]}{'...' if len(name) > 50 else ''}  {state or '—'}  ${total:,.2f}", flush=True)
        if i < len(top):
            time.sleep(REQUEST_DELAY_SEC)

    out_path = PROJECT_ROOT / "top_100_providers_by_paid.csv"
    with open(out_path, "w", newline="", encoding="utf-8") as out:
        w = csv.writer(out)
        w.writerow(["rank", npi_col, "provider_name", "state", "SUM_TOTAL_PAID"])
        for rank, (npi, name, state, total) in enumerate(rows_out, 1):
            w.writerow([rank, npi, name, state, total])

    print(f"\nResults saved to {out_path}")


def enrich_existing_csv(csv_path: Path) -> None:
    """Read existing top-100 CSV, add/refresh provider_name and state via NPI lookups, save."""
    npi_col = "BILLING_PROVIDER_NPI_NUM"
    rows_in = []
    with open(csv_path, newline="", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f)
        fieldnames = list(reader.fieldnames or [])
        for row in reader:
            rows_in.append(row)

    if not rows_in:
        print("No rows in CSV.", file=sys.stderr)
        return

    # Ensure state column in output
    out_headers = ["rank", npi_col, "provider_name", "state", "SUM_TOTAL_PAID"]
    npi_key = npi_col if npi_col in (rows_in[0] or {}) else "BILLING_PROVIDER_NPI_NUM"
    sum_key = "SUM_TOTAL_PAID"
    rank_key = "rank"

    print(f"Fetching names and states for {len(rows_in)} providers from NPI Registry...", flush=True)
    rows_out = []
    for i, row in enumerate(rows_in):
        npi = row.get(npi_key, "").strip()
        total = row.get(sum_key, row.get("SUM_TOTAL_PAID", ""))
        name, state = fetch_provider_info(npi)
        if not name:
            name = row.get("provider_name", "(name not found)")
        rank = row.get(rank_key, str(i + 1))
        rows_out.append([rank, npi, name, state, total])
        print(f"  {i+1:3}. NPI {npi}: {name[:50]}{'...' if len(name) > 50 else ''}  {state or '—'}", flush=True)
        if i < len(rows_in) - 1:
            time.sleep(REQUEST_DELAY_SEC)

    with open(csv_path, "w", newline="", encoding="utf-8") as out:
        w = csv.writer(out)
        w.writerow(out_headers)
        w.writerows(rows_out)
    print(f"\nUpdated {csv_path} with provider_name and state.")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--enrich":
        path = Path(args[1]) if len(args) > 1 else PROJECT_ROOT / "top_100_providers_by_paid.csv"
        if not path.is_file():
            print(f"Error: file not found: {path}", file=sys.stderr)
            sys.exit(1)
        enrich_existing_csv(path)
    else:
        main()
