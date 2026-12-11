"""Validate native disposable PostgreSQL benchmark JSON lines and retain real plans."""
import argparse
import json
from pathlib import Path


def nodes(plan):
    yield plan
    for child in plan.get("Plans", []):
        yield from nodes(child)


def check(path):
    rows = [json.loads(line) for line in Path(path).read_text().splitlines() if line.startswith("{")]
    queries = [row for row in rows if row.get("stage") == "query"]
    if [row["photos"] for row in queries] != [10000, 100000, 1000000]:
        raise ValueError("All three actual benchmark scales are required")
    for row in queries:
        if row["associations"] != row["photos"] * 2:
            raise ValueError("Association density differs")
        if not row["engine"].startswith("PostgreSQL 17."):
            raise ValueError("Native PostgreSQL17 receipt is required")
        for direction in ["forward", "reverse"]:
            plan = row[direction]["explain"]["Plan"]
            used = [node for node in nodes(plan) if node.get("Index Name", "").startswith("event_collection_assets")]
            if not used:
                raise ValueError("Association index was not used")
            if plan["Actual Rows"] > 25:
                raise ValueError("Cursor page exceeded its bound")
    return {"classification": "REAL_NATIVE_POSTGRES_SYNTHETIC_WARM_SQL", "receipts": rows, "limits": ["Warm local SQL timings exclude network and API overhead", "No real customer photographs or provider API requests", "Relation bytes omit originals, provider/location/derivative/job metadata and backups", "Native CI test does not establish existing Supabase free-tier capacity"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = check(args.receipt)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2))
    for row in result["receipts"]:
        if row.get("stage") == "query":
            print(json.dumps({"photos": row["photos"], "associations": row["associations"], "forwardMedianSqlMs": row["forward"]["medianSqlMs"], "reverseMedianSqlMs": row["reverse"]["medianSqlMs"], "totalMetadataBytes": sum(relation["totalBytes"] for relation in row["relations"]), "fullDatabaseBytes": row.get("fullDatabaseBytes"), "processingJobCount": row.get("processingJobCount"), "processingJobBytes": row.get("processingJobBytes")}))


if __name__ == "__main__":
    main()
