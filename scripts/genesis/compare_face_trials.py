"""Compare offline, consented verification trials without loading images or models."""

import argparse
import csv
import json
import math
from collections import defaultdict


def compare(rows):
    labels = {}
    groups = defaultdict(dict)
    thresholds = {}
    for row in rows:
        model = (row["model_id"].strip(), row["model_version"].strip())
        trial = row["pair_id"].strip()
        if not all(model) or not trial or row["consented"] != "yes":
            raise ValueError("Require pseudonymous pair ID, consent, model ID and revision")
        if row["same"] not in ("0", "1"):
            raise ValueError("Use binary pair labels")
        label = row["same"] == "1"
        if labels.setdefault(trial, label) != label or trial in groups[model]:
            raise ValueError("Inconsistent labels or duplicate trial")
        threshold = float(row["threshold"])
        if not -1 <= threshold <= 1 or thresholds.setdefault(model, threshold) != threshold:
            raise ValueError("Freeze a single cosine threshold per model before testing")
        score = float(row["score"]) if row["score"] else None
        if score is not None and not -1 <= score <= 1:
            raise ValueError("Invalid similarity")
        latency = float(row["elapsed_ms"])
        if not math.isfinite(latency) or latency < 0:
            raise ValueError("Invalid elapsed time")
        groups[model][trial] = (score, latency)

    positives = sum(labels.values())
    negatives = len(labels) - positives
    if not positives or not negatives:
        raise ValueError("Include both genuine and different-person pairs")
    reports = []
    for model, trials in sorted(groups.items()):
        if trials.keys() != labels.keys():
            raise ValueError("Use identical labelled pairs for every model, including misses")
        accepted = {key for key, (score, _) in trials.items()
                    if score is not None and score >= thresholds[model]}
        latencies = sorted(ms for _, ms in trials.values())
        reports.append({
            "model_id": model[0], "model_version": model[1], "threshold": thresholds[model],
            "genuine_pairs": positives, "different_pairs": negatives,
            "coverage": sum(score is not None for score, _ in trials.values()) / len(labels),
            "false_accept_rate": sum(not labels[key] for key in accepted) / negatives,
            "false_reject_rate": sum(labels[key] for key in labels.keys() - accepted) / positives,
            "p95_ms": latencies[math.ceil(.95 * len(latencies)) - 1],
        })
    return reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trials", type=argparse.FileType("r", encoding="utf-8"))
    with parser.parse_args().trials as source:
        print(json.dumps(compare(csv.DictReader(source)), indent=2, allow_nan=False))
