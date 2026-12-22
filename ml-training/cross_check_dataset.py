"""Dual-Source Cross-Check Consensus Engine & Drift Report Generator.

Evaluates aligned Video OCR vs Specialist Synthetic Teacher pairs, separates clean
human Easy Lyrics into gold_verified.json (>=0.75), borderline cases into
review_queue.json (0.45-0.74), and noise/watermarks into rejected_log.json (<0.45),
builds teacher_drift_report.md, exports public/models/ja_kanji_lexicon.json, and
harvests broad LRCLIB seed songs into ml-training/.cache/lrclib/.
"""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

from ocr_harvest_align import ALIGNED_CACHE_DIR, normalize_for_matching
from teachers import (
    CACHE_DIR,
    REPO_ROOT,
    build_ja_kanji_lexicon,
    fetch_lrclib_synced,
)

BASE_DIR = Path(__file__).resolve().parent
DATASETS_DIR = BASE_DIR / "datasets"
SEED_SONGS_PATH = BASE_DIR / "seed_songs.json"

NOISE_PATTERNS = re.compile(
    r"(@\w+|https?://|lemonade|easy\s*lyrics|color\s*coded|subscribe|lyrics\s*video|"
    r"all\s*rights\s*reserved|sub\s*indo|rom/han|han/rom)",
    re.I,
)


def _count_syllable_approx(text: str) -> int:
    groups = re.findall(r"[aeiouy]+", text.lower())
    return max(1, len(groups))


def normalize_to_dugong_indo(ocr_text: str) -> str:
    """Normalize minor English-audience Easy Lyrics quirks into Indonesian Dugong spelling."""
    s = re.sub(r"[|~^*_•●■◆▶◀►◄]+", " ", ocr_text)
    s = re.sub(r"\s+", " ", s).strip()
    # Gentle normalization keeping human rhythm intact
    s = re.sub(r"\bsh", "sy", s, flags=re.I)
    s = re.sub(r"sh", "sy", s, flags=re.I)
    s = re.sub(r"ch", "c", s, flags=re.I)
    s = re.sub(r"\s+([,.!?])", r"\1", s)
    return s


def compute_consensus_score(
    ocr_line: str,
    teacher_line: str,
    ocr_conf: float,
) -> Tuple[float, Dict[str, Any]]:
    if not ocr_line.strip() or not teacher_line.strip():
        return 0.0, {"reason": "empty_line"}

    if NOISE_PATTERNS.search(ocr_line):
        return 0.10, {"reason": "watermark_or_banner_pattern"}

    na = normalize_for_matching(ocr_line)
    nb = normalize_for_matching(teacher_line)
    if not na or not nb:
        return 0.0, {"reason": "non_latin_or_empty_after_norm"}

    phon_sim = SequenceMatcher(None, na, nb).ratio()

    syll_a = _count_syllable_approx(ocr_line)
    syll_b = _count_syllable_approx(teacher_line)
    syll_ratio = min(syll_a, syll_b) / max(syll_a, syll_b)

    len_ratio = min(len(na), len(nb)) / max(len(na), len(nb))
    score = 0.62 * phon_sim + 0.23 * syll_ratio + 0.15 * float(ocr_conf)

    reason = "aligned"
    if len_ratio < 0.35:
        score *= 0.45
        reason = "severe_length_mismatch"

    return round(min(1.0, max(0.0, score)), 4), {
        "phon_sim": round(phon_sim, 4),
        "syll_ratio": round(syll_ratio, 4),
        "len_ratio": round(len_ratio, 4),
        "reason": reason,
    }


def _generate_drift_report(
    gold_items: List[Dict[str, Any]],
    review_items: List[Dict[str, Any]],
    out_path: Path,
) -> None:
    substitutions: Counter[Tuple[str, str]] = Counter()
    examples: Dict[Tuple[str, str], Tuple[str, str, str]] = {}

    for row in gold_items + review_items:
        o_words = re.findall(r"[a-z]+", row["ocr_normalized"].lower())
        t_words = re.findall(r"[a-z]+", row["teacher"].lower())
        if len(o_words) == len(t_words):
            for ow, tw in zip(o_words, t_words):
                if ow != tw and SequenceMatcher(None, ow, tw).ratio() >= 0.45:
                    pair = (tw, ow)
                    substitutions[pair] += 1
                    examples.setdefault(pair, (row["original"], tw, ow))

    lines = [
        "# Synthetic Teacher vs Human Easy Lyrics Drift Report",
        "",
        f"- Verified Gold pairs analyzed: **{len(gold_items)}**",
        f"- Borderline Review pairs analyzed: **{len(review_items)}**",
        "",
        "## Most Frequent Teacher-vs-Human Divergences",
        "",
        "| Count | Synthetic Teacher | Human Easy Lyrics (OCR) | Sample Line |",
        "| ---: | --- | --- | --- |",
    ]
    for (tw, ow), cnt in substitutions.most_common(25):
        orig, _, _ = examples[(tw, ow)]
        orig_clean = orig.replace("|", "/")[:48]
        lines.append(f"| {cnt} | `{tw}` | `{ow}` | {orig_clean} |")

    if not substitutions:
        lines.append("| 0 | - | - | No recurring word divergences observed |")

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def harvest_seed_songs(limit: int) -> List[str]:
    """Fetch & cache multi-genre LRCLIB lyrics locally and return harvested Japanese lines."""
    if limit <= 0 or not SEED_SONGS_PATH.exists():
        return []
    seeds: List[Dict[str, str]] = json.loads(SEED_SONGS_PATH.read_text(encoding="utf-8"))
    ja_lines: List[str] = []
    fetched = 0
    for item in seeds[:limit]:
        res = fetch_lrclib_synced(
            item["song"],
            artist=item.get("artist", ""),
            title=item.get("title", ""),
        )
        if res:
            fetched += 1
            if item.get("language") == "ja":
                if res["synced_lines"]:
                    ja_lines.extend(t for _, t in res["synced_lines"])
                elif res["plain_lines"]:
                    ja_lines.extend(res["plain_lines"])
    print(f"[cross_check] Harvested/cached {fetched}/{min(limit, len(seeds))} LRCLIB seed songs.")
    return ja_lines


def run_cross_check(harvest_seeds_limit: int = 35) -> None:
    DATASETS_DIR.mkdir(parents=True, exist_ok=True)
    gold_path = DATASETS_DIR / "gold_verified.json"
    review_path = DATASETS_DIR / "review_queue.json"
    rejected_path = DATASETS_DIR / "rejected_log.json"
    drift_path = DATASETS_DIR / "teacher_drift_report.md"

    # Preserve manually approved review items across runs
    approved_keys: Set[Tuple[str, str]] = set()
    if review_path.exists():
        try:
            prev_review = json.loads(review_path.read_text(encoding="utf-8"))
            for r in prev_review:
                if r.get("approved") is True:
                    approved_keys.add((r.get("source_id", ""), r.get("original", "")))
        except Exception:
            pass

    gold_verified: List[Dict[str, Any]] = []
    review_queue: List[Dict[str, Any]] = []
    rejected_log: List[Dict[str, Any]] = []

    aligned_files = sorted(ALIGNED_CACHE_DIR.glob("*.json")) if ALIGNED_CACHE_DIR.exists() else []
    for fpath in aligned_files:
        doc = json.loads(fpath.read_text(encoding="utf-8"))
        sid = doc["source_id"]
        lang = doc.get("language", "ko")
        song = doc.get("song", sid)

        for pair in doc.get("aligned_pairs", []):
            ocr_raw = pair.get("ocr", "")
            teacher = pair.get("teacher", "")
            orig = pair.get("original", "")
            conf = float(pair.get("ocr_conf", 0.0))

            if not ocr_raw:
                rejected_log.append(
                    {
                        "source_id": sid,
                        "song": song,
                        "timestamp_sec": pair.get("lrc_time_sec"),
                        "original": orig,
                        "ocr": "",
                        "teacher": teacher,
                        "score": 0.0,
                        "reason": "no_matching_ocr_in_window",
                    }
                )
                continue

            score, diag = compute_consensus_score(ocr_raw, teacher, conf)
            ocr_norm = normalize_to_dugong_indo(ocr_raw)
            record = {
                "source_id": sid,
                "song": song,
                "language": lang,
                "timestamp_sec": pair.get("lrc_time_sec"),
                "original": orig,
                "ocr": ocr_raw,
                "ocr_normalized": ocr_norm,
                "teacher": teacher,
                "ocr_conf": conf,
                "score": score,
                "diagnostics": diag,
            }

            if score >= 0.75:
                gold_verified.append(record)
            elif score >= 0.45:
                review_queue.append(
                    {
                        "source_id": sid,
                        "song": song,
                        "language": lang,
                        "timestamp_sec": pair.get("lrc_time_sec"),
                        "original": orig,
                        "ocr": ocr_raw,
                        "ocr_normalized": ocr_norm,
                        "teacher": teacher,
                        "score": score,
                        "approved": (sid, orig) in approved_keys,
                    }
                )
            else:
                rejected_log.append({**record, "reason": diag.get("reason", "low_consensus")})

        for noise in doc.get("unmatched_ocr", []):
            rejected_log.append(
                {
                    "source_id": sid,
                    "song": song,
                    "timestamp_sec": noise.get("timestamp_sec"),
                    "original": "",
                    "ocr": noise.get("text", ""),
                    "teacher": "",
                    "score": 0.0,
                    "reason": "unmatched_watermark_member_or_banner",
                }
            )

    gold_path.write_text(json.dumps(gold_verified, ensure_ascii=False, indent=2), encoding="utf-8")
    review_path.write_text(json.dumps(review_queue, ensure_ascii=False, indent=2), encoding="utf-8")
    rejected_path.write_text(json.dumps(rejected_log, ensure_ascii=False, indent=2), encoding="utf-8")
    _generate_drift_report(gold_verified, review_queue, drift_path)

    print(
        f"[cross_check] Buckets: gold_verified={len(gold_verified)}, "
        f"review_queue={len(review_queue)}, rejected_log={len(rejected_log)}"
    )

    ja_lines = harvest_seed_songs(harvest_seeds_limit)
    lex_out = REPO_ROOT / "apps" / "dugonginaja" / "public" / "models" / "ja_kanji_lexicon.json"
    build_ja_kanji_lexicon(lex_out, extra_ja_lines=ja_lines, max_entries=4200)


def main() -> None:
    parser = argparse.ArgumentParser(description="Cross-check Video OCR vs Synthetic Teachers")
    parser.add_argument("--harvest-seeds", type=int, default=35, help="Max LRCLIB seed songs to harvest/cache")
    args = parser.parse_args()
    run_cross_check(harvest_seeds_limit=args.harvest_seeds)


if __name__ == "__main__":
    main()
