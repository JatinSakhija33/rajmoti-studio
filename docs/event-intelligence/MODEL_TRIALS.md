# Offline comparison of labelled pairs

Keep matching disabled. The harness consumes scores from independently authorized local evaluations. It loads no model or photograph and writes no embeddings. Use opaque pair IDs without names or paths. Keep customer data and the score CSV out of Git. Consent, licensing and deletion review must precede collecting any real scores. Keep SFace beta-only pending legal review. Exclude InsightFace non-commercial weights from commercial use.

Use two distinct shoots for calibration and evaluation with disjoint subjects. Freeze a cosine threshold per revision on calibration data. On the held-out shoot label genuine and different-person pairs independently of the model. Include difficult lighting, groups and blur. Record missed detections as blank scores and include their latency. Use the same hardware and identical pairs for every candidate.

Synthetic example

```csv
pair_id,same,consented,model_id,model_version,threshold,score,elapsed_ms
A,1,yes,synthetic,1,0.7,0.9,20
B,0,yes,synthetic,1,0.7,0.1,30
A,1,yes,synthetic,2,0.8,,12
B,0,yes,synthetic,2,0.8,0.2,14
```

Run `python scripts/genesis/compare_face_trials.py /private/trials.csv`. Compare coverage, false accepts, false rejects and p95 milliseconds side by side. Missing scores reject the pair. A small pair experiment gives no event-scale identification guarantee or authorization to release a model.
