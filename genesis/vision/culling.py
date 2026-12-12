"""Non-destructive, non-biometric burst grouping and subject-aware quality culling."""

from __future__ import annotations

from datetime import datetime


def hamming_distance(hex_a: str, hex_b: str) -> int:
    if len(hex_a) != len(hex_b):
        return 64
    return (int(hex_a, 16) ^ int(hex_b, 16)).bit_count()


def _parse_exif_dt(value: str | None) -> float | None:
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y:%m:%d %H:%M:%S").timestamp()
    except ValueError:
        return None


def quality_score(metrics: dict) -> float:
    """Weighted center-subject sharpness + exposure headroom + contrast (no biometrics)."""
    lap = float(metrics.get("laplacian", 0.0))
    regional = float(metrics.get("regional", 0.0))
    tenengrad = float(metrics.get("tenengrad", 0.0))
    contrast = float(metrics.get("contrast", 0.0))
    shadow = float(metrics.get("shadow", 0.0))
    highlight = float(metrics.get("highlight", 0.0))

    sharpness = 0.45 * regional + 0.35 * lap + 0.20 * tenengrad
    clip_penalty = 1.0 - min(0.75, (shadow + highlight) * 0.5)
    return round((sharpness * clip_penalty) + (0.25 * contrast), 3)


def group_and_cull(
    assets: list[dict],
    dhash_threshold: int = 10,
    burst_window_seconds: float = 5.0,
) -> list[dict]:
    """Group burst shots by visual similarity + capture window and rank non-destructively.

    Never deletes originals. Returns every asset with burstGroupId, burstRank,
    recommendation ('pick' | 'alternate' | 'review_blur'), and xmpRating (5 | 3 | 1).
    """
    ordered = sorted(
        assets,
        key=lambda a: (
            _parse_exif_dt(a.get("metadata", {}).get("exifDatetimeOriginal")) or 0.0,
            str(a.get("filename", "")),
            str(a.get("assetId", "")),
        ),
    )

    groups: list[list[dict]] = []
    for item in ordered:
        dhash = str(item.get("metrics", {}).get("dhash", ""))
        ts = _parse_exif_dt(item.get("metadata", {}).get("exifDatetimeOriginal"))
        placed = False
        if groups and dhash:
            last_group = groups[-1]
            anchor = last_group[0]
            anchor_hash = str(anchor.get("metrics", {}).get("dhash", ""))
            anchor_ts = _parse_exif_dt(anchor.get("metadata", {}).get("exifDatetimeOriginal"))
            within_time = ts is None or anchor_ts is None or abs(ts - anchor_ts) <= burst_window_seconds
            if within_time and anchor_hash and hamming_distance(dhash, anchor_hash) <= dhash_threshold:
                last_group.append(item)
                placed = True
        if not placed:
            groups.append([item])

    results: list[dict] = []
    for g_idx, group in enumerate(groups, start=1):
        group_id = f"burst-{g_idx:04d}"
        scored = sorted(
            group,
            key=lambda item: (quality_score(item.get("metrics", {})), str(item.get("assetId", ""))),
            reverse=True,
        )
        for rank, item in enumerate(scored, start=1):
            score = quality_score(item.get("metrics", {}))
            lap = float(item.get("metrics", {}).get("laplacian", 0.0))
            if lap < 20.0:
                rec = "review_blur"
                rating = 1
            elif rank == 1:
                rec = "pick"
                rating = 5
            else:
                rec = "alternate"
                rating = 3
            results.append(
                {
                    "assetId": item["assetId"],
                    "filename": item.get("filename"),
                    "burstGroupId": group_id,
                    "burstSize": len(group),
                    "burstRank": rank,
                    "qualityScore": score,
                    "recommendation": rec,
                    "xmpRating": rating,
                }
            )
    return results
