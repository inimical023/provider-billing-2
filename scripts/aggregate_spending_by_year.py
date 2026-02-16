"""
Stream the Medicaid claims CSV and aggregate TOTAL_PAID by BILLING_PROVIDER_NPI_NUM and year.
Writes spending_by_year.csv (npi, year, total_paid, claim_count) for DB import.
Optionally limit rows for a quick sample (e.g. --max-rows 5000000).
"""
import csv
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = PROJECT_ROOT / "medicaid-provider-spending.csv"
OUT_CSV = PROJECT_ROOT / "spending_by_year.csv"
NPI_COL = "BILLING_PROVIDER_NPI_NUM"
PAID_COL = "TOTAL_PAID"
MONTH_COL = "CLAIM_FROM_MONTH"
YEAR_RE = re.compile(r"^(\d{4})")


def main():
    max_rows = None
    for i, a in enumerate(sys.argv):
        if a == "--max-rows" and i + 1 < len(sys.argv):
            max_rows = int(sys.argv[i + 1])
            break
    # CSV path: first non-flag arg, or default
    pos_args = [a for a in sys.argv[1:] if not a.startswith("--")]
    csv_path = Path(pos_args[0]) if pos_args else DEFAULT_CSV
    if not csv_path.is_file():
        print(f"Error: file not found: {csv_path}", file=sys.stderr)
        sys.exit(1)

    print(f"Reading {csv_path} (streaming)...", flush=True)
    # (npi, year) -> (total_paid, count)
    agg = {}
    rows_read = 0

    with open(csv_path, newline="", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f)
        fieldnames = [c.strip().lstrip("\ufeff") for c in (reader.fieldnames or [])]
        reader.fieldnames = fieldnames
        if NPI_COL not in fieldnames or PAID_COL not in fieldnames or MONTH_COL not in fieldnames:
            print("Error: expected BILLING_PROVIDER_NPI_NUM, TOTAL_PAID, CLAIM_FROM_MONTH", file=sys.stderr)
            sys.exit(1)

        for row in reader:
            try:
                npi = row[NPI_COL].strip()
                paid = float(row[PAID_COL])
                month = row[MONTH_COL].strip()
                m = YEAR_RE.match(month)
                year = int(m.group(1)) if m else None
                if not npi or year is None:
                    continue
                key = (npi, year)
                prev_paid, prev_cnt = agg.get(key, (0, 0))
                agg[key] = (prev_paid + paid, prev_cnt + 1)
            except (KeyError, ValueError):
                continue
            rows_read += 1
            if max_rows and rows_read >= max_rows:
                break
            if rows_read % 2_000_000 == 0:
                print(f"  Processed {rows_read:,} rows...", flush=True)

    print(f"  Total rows: {rows_read:,}, unique (npi,year): {len(agg):,}")

    print(f"Writing {OUT_CSV}...", flush=True)
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as out:
        w = csv.writer(out)
        w.writerow(["npi", "year", "total_paid", "claim_count"])
        for (npi, year), (total_paid, claim_count) in sorted(agg.items(), key=lambda x: (-x[1][0], x[0])):
            w.writerow([npi, year, round(total_paid, 2), claim_count])

    print(f"Done. Output: {OUT_CSV}")


if __name__ == "__main__":
    main()
