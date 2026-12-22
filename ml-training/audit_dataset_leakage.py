"""Hard Anti-Leakage Dataset Audit for ML v2.1 Training.

Verifies strictly ZERO intersection between every training and tuning validation split
(`s1_train`, `s1_val`, `silver_train`, `silver_val`, `aug_train`, `upgraded_train`)
and ALL THREE evaluation benchmarks:
  1. Gold 216 (`ml-training/datasets/eval_multilang_gold.json`)
  2. Lyric 136 (`ml-training/datasets/eval_16lang_lines.json`)
  3. Sterile 386 (`ml-training/datasets/eval_heldout_v2_sterile.json`)

Checks NFC-normalized `(lang, word)`, accent-stripped loose `(lang, word)`, AND
exact `(lang, phoneme_tuple)` for Gold 216. Exits non-zero if any overlap exists.

Usage:
    ml-training/.venv/bin/python ml-training/audit_dataset_leakage.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from silver_aligner import normalize_word_loose, normalize_word_nfc
from train_v21_hybrid import (
    AUG_IPA_PATH,
    build_v21_datasets,
    load_all_eval_exclusions,
)


def main() -> None:
    if not AUG_IPA_PATH.exists():
        print(f"ERROR: Missing {AUG_IPA_PATH}. Run `node ml-training/export_aug_v21_ipa.mjs` first.", file=sys.stderr)
        sys.exit(2)

    all_nfc_ho, all_loose_ho, gold_pseq_ho, per_set = load_all_eval_exclusions()
    s1_train, s1_val, silver_train, silver_val, aug_train, upgraded_train, stats = build_v21_datasets(seed=42)

    splits = {
        "s1_train": s1_train,
        "s1_val": s1_val,
        "silver_train": silver_train,
        "silver_val": silver_val,
        "aug_train": aug_train,
        "upgraded_train": upgraded_train,
    }

    report = {
        "eval_benchmark_keys": {k: len(v) for k, v in per_set.items()},
        "total_blocked_nfc_keys": len(all_nfc_ho),
        "total_blocked_loose_keys": len(all_loose_ho),
        "total_blocked_gold_pseqs": len(gold_pseq_ho),
        "dataset_stats": stats,
        "intersections": {},
    }

    total_leaks = 0
    for split_name, recs in splits.items():
        nfc_leaks = 0
        loose_leaks = 0
        pseq_leaks = 0
        for lang, wkey, items in recs:
            pseq = (lang, tuple(it[0] for it in items))
            if pseq in gold_pseq_ho:
                pseq_leaks += 1
            if wkey.startswith("gold_") or wkey.startswith("syn_"):
                continue
            if (lang, normalize_word_nfc(wkey)) in all_nfc_ho:
                nfc_leaks += 1
            if (lang, normalize_word_loose(wkey)) in all_loose_ho:
                loose_leaks += 1
        report["intersections"][split_name] = {
            "records": len(recs),
            "nfc_leaks": nfc_leaks,
            "loose_leaks": loose_leaks,
            "gold_pseq_leaks": pseq_leaks,
        }
        total_leaks += nfc_leaks + loose_leaks + pseq_leaks

    # Also verify train vs val disjointness
    s1_train_keys = {(l, normalize_word_nfc(w)) for l, w, _ in s1_train if not w.startswith(("gold_", "syn_"))}
    s1_val_keys = {(l, normalize_word_nfc(w)) for l, w, _ in s1_val}
    silver_val_keys = {(l, normalize_word_nfc(w)) for l, w, _ in silver_val}
    train_val_overlap = len(s1_train_keys & s1_val_keys) + len(s1_train_keys & silver_val_keys)
    report["train_val_overlap"] = train_val_overlap
    total_leaks += train_val_overlap

    print(json.dumps(report, indent=2))
    if total_leaks > 0:
        print(f"AUDIT FAILED: {total_leaks} leakage violations found!", file=sys.stderr)
        sys.exit(1)
    print("DATASET ANTI-LEAKAGE AUDIT PASSED: 0 intersections across Gold 216, Lyric 136, and Sterile 386.")


if __name__ == "__main__":
    main()
