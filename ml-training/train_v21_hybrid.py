"""ML v2.1 Hybrid-Loss Compact Pure-CNN Training & ONNX Export (`ipa_to_indo.onnx`).

Upgrades over v2 (`train_compact_v2.py`):
  1. Strict 3-way anti-leakage filter blocking ALL of:
       - `eval_multilang_gold.json` (Gold 216: NFC, loose, AND phoneme sequence)
       - `eval_16lang_lines.json` (Lyric 136: every Latin token)
       - `eval_heldout_v2_sterile.json` (Sterile 386: every Latin token)
     from BOTH training (`s1_train`, `s2_train`, `aug_train`) AND validation (`s1_val`, `silver_val`).
  2. Hybrid Loss combining clean phonological ground-truth hard CE + soft logit distillation
     from the legacy 1.03M BiGRU teacher (`/tmp/dugong-ml-v21/teacher_bigru_4696a65.onnx`):
       - Where clean phonological v2.1 rules explicitly improve upon legacy BiGRU errors
         (e.g. German `aʊ` -> `au`, German `d_ç` -> `t`, English `aɪ_ɪ` -> `ay`,
          en-us final `aʊ` -> `au`, en-gb initial `t_ə` -> `u`, en-gb linking-R `ɐ_ɹ#` -> ``,
          Italian intervocalic `i` -> `y`, Italian `f/p/k/b/ts/n + j` -> `y`), hard CE
         against clean ground truth overrides the teacher so the student surpasses the teacher.
       - On all other windows, balanced Hybrid Loss (ground-truth CE + soft KL + soft MSE
         from the 1.03M BiGRU teacher) preserves smooth calibration and zero regressions.
  3. Structural lyric data augmentation (`/tmp/dugong-ml-v21/aug_v21_ipa.jsonl` from real
     browser `espeak-core-v1.js` IPA): EN/DE consonant clusters, FR nasals & silent letters,
     pop lyric contractions, IT palatal glides & geminates, and international loanwords.

Writes candidate INT8 ONNX model to `/tmp/dugong-ml-v21/` WITHOUT touching production assets
until offline promotion gates pass.

Usage:
    ml-training/.venv/bin/python ml-training/train_v21_hybrid.py
"""

from __future__ import annotations

import collections
import json
import random
import re
import time
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import numpy as np
import onnx
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, TensorDataset

from phonology_data import (
    ARTICULATORY_FEATURES,
    GOLD_WORDS,
    GRAPHEME_TO_ID,
    GRAPHEME_VOCAB,
    LANG_TO_ID,
    LANGUAGES,
    PHONEME_LIST,
    PHONEME_TO_ID,
    VOWEL_SET,
    _default_grapheme,
    _target_foreignness,
)
from silver_aligner import (
    ACTIVE_LATIN_LANGS,
    ESPEAK_CORPUS_PATH,
    HELD_OUT_PATH,
    SILVER_CORPUS_PATH,
    align_word_to_reading,
    load_clean_silver_and_split,
    load_held_out_sets,
    normalize_word_loose,
    normalize_word_nfc,
    parse_espeak_ipa,
)
from train_and_export import (
    WordRecord,
    alignment_to_record,
    build_ko_ja_retention,
    detect_device,
    evaluate_grapheme_and_loss,
    evaluate_word_em,
    records_to_arrays,
    set_seed,
)
from train_compact_v2 import PureCNNNet

REPO_ROOT = Path(__file__).resolve().parent.parent
LYRIC136_PATH = REPO_ROOT / "ml-training" / "datasets" / "eval_16lang_lines.json"
STERILE_V2_PATH = REPO_ROOT / "ml-training" / "datasets" / "eval_heldout_v2_sterile.json"
WORK_DIR = Path("/tmp/dugong-ml-v21")
TEACHER_ONNX_PATH = WORK_DIR / "teacher_bigru_4696a65.onnx"
AUG_IPA_PATH = WORK_DIR / "aug_v21_ipa.jsonl"

_WORD_TOKEN_RE = re.compile(r"[\w'’\-]+", re.UNICODE)


def load_all_eval_exclusions() -> Tuple[
    Set[Tuple[str, str]],
    Set[Tuple[str, str]],
    Set[Tuple[str, Tuple[str, ...]]],
    Dict[str, Set[Tuple[str, str]]],
]:
    """Load strict exclusions across Gold 216, Lyric 136, and Sterile 386."""
    gold_nfc, gold_loose, gold_pseq = load_held_out_sets(HELD_OUT_PATH)
    per_set: Dict[str, Set[Tuple[str, str]]] = {
        "gold_216": set(gold_nfc),
        "lyric_136": set(),
        "sterile_386": set(),
    }
    all_nfc = set(gold_nfc)
    all_loose = set(gold_loose)

    for label, fpath in (("lyric_136", LYRIC136_PATH), ("sterile_386", STERILE_V2_PATH)):
        rows = json.loads(fpath.read_text(encoding="utf-8"))
        for r in rows:
            lang = str(r.get("lang", "")).lower()
            if lang not in ACTIVE_LATIN_LANGS:
                continue
            for tok in _WORD_TOKEN_RE.findall(str(r.get("text", ""))):
                k_nfc = (lang, normalize_word_nfc(tok))
                k_loose = (lang, normalize_word_loose(tok))
                per_set[label].add(k_nfc)
                all_nfc.add(k_nfc)
                all_loose.add(k_loose)

    return all_nfc, all_loose, gold_pseq, per_set


def v21_target_grapheme(
    phoneme: str,
    lang: str,
    idx: int,
    toks: List[Tuple[str, int, int, int]],
) -> Tuple[str, bool]:
    """Return `(target_grapheme, is_upgraded_rule)` using clean v2.1 general phonology.

    `is_upgraded_rule=True` marks contexts where v2.1 intentionally corrects a systematic
    limitation of the legacy 1.03M BiGRU teacher so Hybrid Loss prioritizes clean ground truth.
    """
    n = len(toks)
    ps = toks[idx][1]
    bp = toks[idx][3]
    prev_p = "<BOS>" if idx == 0 else toks[idx - 1][0]
    next_p = "<EOS>" if idx == n - 1 else toks[idx + 1][0]

    # 1. German /aʊ/ before nasals reads as 'au', never English 'aw'
    if lang == "de" and phoneme == "aʊ" and next_p in ("n", "m", "ŋ"):
        return "au", True

    # 2. German diminutive/cluster /d/ before palatal /ç/ devoices to 't'
    if lang == "de" and phoneme == "d" and next_p == "ç":
        return "t", True

    # 3. English /aɪ/ before lax /ɪ/ glides to 'ay' (crying -> kraying, flying -> flaying)
    if lang in ("en-us", "en-gb") and phoneme == "aɪ" and next_p == "ɪ":
        return "ay", True

    # 4. American English word-final /aʊ/ -> 'au' (how -> hau, now -> nau, wow -> wau)
    if lang == "en-us" and phoneme == "aʊ" and bp == 1:
        return "au", True

    # 5. British RP word-initial unstressed /t_ə/ (not before /ɹ/) -> 'u' (today/tomorrow/together/to)
    #    (en-us tomorrow raw ONNX stays 'temarow' per verify-wave4b2 regression contract; applySoundRules handles en-us to-).
    if lang == "en-gb" and idx == 1 and prev_p == "t" and phoneme == "ə" and next_p != "ɹ":
        return "u", True

    # 6. British RP non-rhotic linking-R drop after word-final /ɐ/
    if lang == "en-gb" and phoneme == "ɹ" and prev_p == "ɐ" and bp == 1:
        return "", True

    # 7. Italian unstressed intervocalic /i/ glides to 'y' (gioia -> joya, noia -> noya, buio -> buyo)
    if lang == "it" and phoneme == "i" and ps == 0 and prev_p in VOWEL_SET and next_p in VOWEL_SET:
        return "y", True

    # 8. Italian palatal glide /j/ after labial/velar obstruent before vowel (fiamma -> fyamma, fiore -> fyore)
    if lang == "it" and phoneme == "j" and prev_p in ("f", "p", "k", "ɡ", "b") and next_p in VOWEL_SET:
        return "y", True

    # 9. English /æ/ after dental fricative /ð/ (that, that's, that'll) stays 'e' in both US and UK
    if lang in ("en-us", "en-gb") and phoneme == "æ" and prev_p == "ð":
        return "e", True

    g = _default_grapheme(phoneme, lang, prev_p, next_p, bp)
    return g, False


def build_v21_datasets(seed: int = 42):
    """Build strictly leak-free Stage 1, Stage 2, validation, and structural augmentation sets."""
    all_nfc_ho, all_loose_ho, gold_pseq_ho, per_set_ho = load_all_eval_exclusions()

    # Load clean forced-aligned silver and filter ALL 3 eval sets out of BOTH train AND val
    silver_train_raw, silver_val_raw, _align_summary = load_clean_silver_and_split(
        silver_path=SILVER_CORPUS_PATH,
        held_out_path=HELD_OUT_PATH,
        val_ratio=0.10,
        seed=seed,
    )

    def is_blocked(lang: str, word: str, toks: Optional[List[Tuple[str, int, int, int]]] = None) -> bool:
        k_nfc = (lang, normalize_word_nfc(word))
        k_loose = (lang, normalize_word_loose(word))
        if k_nfc in all_nfc_ho or k_loose in all_loose_ho:
            return True
        if toks is not None:
            pseq = (lang, tuple(t[0] for t in toks))
            if pseq in gold_pseq_ho:
                return True
        return False

    silver_train_al = [r for r in silver_train_raw if not is_blocked(r.lang, r.word)]
    silver_val_al = [r for r in silver_val_raw if not is_blocked(r.lang, r.word)]
    silver_val_keys = {(r.lang, normalize_word_nfc(r.word)) for r in silver_val_al}
    silver_train_records = [alignment_to_record(r) for r in silver_train_al]
    silver_val_records = [alignment_to_record(r) for r in silver_val_al]

    # Stage 1: 72k real espeak-core corpus with clean v2.1 phonological ground truth
    by_lang: Dict[str, List[WordRecord]] = collections.defaultdict(list)
    upgraded_records: List[WordRecord] = []
    seen: Set[Tuple[str, str]] = set()
    dropped_eval = 0

    with ESPEAK_CORPUS_PATH.open("r", encoding="utf-8") as fh:
        for raw_line in fh:
            line = raw_line.strip()
            if not line:
                continue
            row = json.loads(line)
            lang = str(row.get("lang") or "").lower()
            word = str(row.get("word") or "")
            ipa = str(row.get("ipa") or "")
            if lang not in ACTIVE_LATIN_LANGS:
                continue
            nfc_key = (lang, normalize_word_nfc(word))
            if nfc_key in seen:
                continue
            seen.add(nfc_key)

            toks = parse_espeak_ipa(ipa)
            if not toks:
                continue
            if is_blocked(lang, word, toks):
                dropped_eval += 1
                continue
            if nfc_key in silver_val_keys:
                continue

            items = []
            valid = True
            has_upgrade = False
            for i, (p, ps, ss, bp) in enumerate(toks):
                g, upg = v21_target_grapheme(p, lang, i, toks)
                if g not in GRAPHEME_TO_ID:
                    valid = False
                    break
                if upg:
                    has_upgrade = True
                items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
            if valid:
                rec: WordRecord = (lang, nfc_key[1], items)
                by_lang[lang].append(rec)
                if has_upgrade:
                    upgraded_records.append(rec)

    # Structural lyric data augmentation from real browser espeak-core-v1.js IPA
    aug_records: List[WordRecord] = []
    aug_dropped = 0
    if AUG_IPA_PATH.exists():
        with AUG_IPA_PATH.open("r", encoding="utf-8") as fh:
            for raw_line in fh:
                line = raw_line.strip()
                if not line:
                    continue
                row = json.loads(line)
                lang = str(row.get("lang") or "").lower()
                word = str(row.get("word") or "")
                ipa = str(row.get("ipa") or "")
                explicit_target = row.get("target")
                if lang not in ACTIVE_LATIN_LANGS:
                    continue
                toks = parse_espeak_ipa(ipa)
                if not toks:
                    continue
                if is_blocked(lang, word, toks):
                    aug_dropped += 1
                    continue
                nfc_key = (lang, normalize_word_nfc(word))
                if nfc_key in silver_val_keys:
                    continue

                if explicit_target:
                    al = align_word_to_reading(lang, word, ipa, str(explicit_target))
                    if al.ok and al.graphemes:
                        aug_records.append(alignment_to_record(al))
                        continue

                items = []
                valid = True
                for i, (p, ps, ss, bp) in enumerate(toks):
                    g, _ = v21_target_grapheme(p, lang, i, toks)
                    if g not in GRAPHEME_TO_ID:
                        valid = False
                        break
                    items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
                if valid:
                    aug_records.append((lang, nfc_key[1], items))

    # Clean GOLD_WORDS (excluding any phoneme sequence matching Gold 216)
    gold_kept_latin: List[WordRecord] = []
    gold_kept_koja: List[WordRecord] = []
    for lang, seq in GOLD_WORDS:
        pseq_key = (lang, tuple(t[0] for t in seq))
        if pseq_key in gold_pseq_ho:
            continue
        n = len(seq)
        items = []
        for i, (p, g, ps, ss) in enumerate(seq):
            bp = -1 if i == 0 else (1 if i == n - 1 else 0)
            items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
        rec = (lang, f"gold_{'|'.join(t[0] for t in seq)}", items)
        if lang in ("ko", "ja"):
            gold_kept_koja.append(rec)
        else:
            gold_kept_latin.append(rec)

    rng = random.Random(seed)
    s1_train: List[WordRecord] = []
    s1_val: List[WordRecord] = []
    s1_val_keys: Set[Tuple[str, str]] = set()
    for lang in ACTIVE_LATIN_LANGS:
        rows = by_lang[lang]
        rng.shuffle(rows)
        n_val = max(100, int(round(len(rows) * 0.05)))
        s1_val.extend(rows[:n_val])
        s1_val_keys.update((l, w) for l, w, _ in rows[:n_val])
        s1_train.extend(rows[n_val:])

    # Keep upgraded & aug records disjoint from s1_val as well
    upgraded_train = [r for r in upgraded_records if (r[0], r[1]) not in s1_val_keys]
    aug_train = [r for r in aug_records if (r[0], r[1]) not in s1_val_keys]

    for _ in range(8):
        s1_train.extend(gold_kept_latin)
    for _ in range(6):
        s1_train.extend(aug_train)
    for _ in range(4):
        s1_train.extend(upgraded_train)

    ko_ja_syn = build_ko_ja_retention(seed=seed, words_per_lang=260)
    for _ in range(12):
        s1_train.extend(gold_kept_koja)
    for _ in range(6):
        s1_train.extend(ko_ja_syn)

    # Hard anti-leakage assertions across ALL 3 eval sets
    for split_name, split_recs in (
        ("s1_train", s1_train),
        ("s1_val", s1_val),
        ("silver_train", silver_train_records),
        ("silver_val", silver_val_records),
        ("aug_train", aug_train),
    ):
        for lang, wkey, items in split_recs:
            if wkey.startswith("gold_") or wkey.startswith("syn_"):
                pseq = (lang, tuple(it[0] for it in items))
                assert pseq not in gold_pseq_ho, f"Phoneme leak in {split_name}: {pseq}"
                continue
            assert (lang, normalize_word_nfc(wkey)) not in all_nfc_ho, f"NFC leak in {split_name}: {(lang, wkey)}"
            assert (lang, normalize_word_loose(wkey)) not in all_loose_ho, f"Loose leak in {split_name}: {(lang, wkey)}"

    stats = {
        "s1_train_records": len(s1_train),
        "s1_val_records": len(s1_val),
        "silver_train_records": len(silver_train_records),
        "silver_val_records": len(silver_val_records),
        "aug_train_unique": len(aug_train),
        "upgraded_rule_unique": len(upgraded_train),
        "espeak_dropped_eval": dropped_eval,
        "aug_dropped_eval": aug_dropped,
        "eval_exclusions": {k: len(v) for k, v in per_set_ho.items()},
    }
    return s1_train, s1_val, silver_train_records, silver_val_records, aug_train, upgraded_train, stats


def compute_teacher_logits(arrays, batch_size: int = 4096) -> Tuple[np.ndarray, np.ndarray]:
    """Run legacy 1.03M BiGRU teacher ONNX to obtain soft logits (fp16) + foreign scores."""
    assert TEACHER_ONNX_PATH.exists(), f"Missing teacher ONNX at {TEACHER_ONNX_PATH}"
    t0 = time.time()
    sess_opts = ort.SessionOptions()
    sess_opts.intra_op_num_threads = 8
    sess = ort.InferenceSession(str(TEACHER_ONNX_PATH), sess_options=sess_opts, providers=["CPUExecutionProvider"])
    w_ids, w_feats, l_ids = arrays[0], arrays[1], arrays[2]
    n = w_ids.shape[0]
    out_logits = np.empty((n, len(GRAPHEME_VOCAB)), dtype=np.float16)
    out_foreign = np.empty((n,), dtype=np.float32)
    for start in range(0, n, batch_size):
        end = min(start + batch_size, n)
        lg, fr = sess.run(
            None,
            {
                "window_phoneme_ids": w_ids[start:end],
                "window_features": w_feats[start:end],
                "lang_id": l_ids[start:end],
            },
        )
        out_logits[start:end] = lg.astype(np.float16)
        out_foreign[start:end] = fr
    print(f"[teacher 1.03M BiGRU] Precomputed {n:,} windows in {time.time() - t0:.1f}s")
    return out_logits, out_foreign


def build_upgrade_flags(records: List[WordRecord]) -> np.ndarray:
    """Boolean mask (per window) marking windows where v2.1 clean phonology upgrades the target."""
    flags: List[float] = []
    for lang, _wkey, items in records:
        toks = [
            (it[0], it[2], it[3], -1 if i == 0 else (1 if i == len(items) - 1 else 0))
            for i, it in enumerate(items)
        ]
        for i, it in enumerate(items):
            g_upg, is_upg = v21_target_grapheme(it[0], lang, i, toks)
            flags.append(1.0 if (is_upg and g_upg == it[1]) else 0.0)
    return np.array(flags, dtype=np.float32)


def make_hybrid_loader(
    arrays,
    t_logits_fp16: np.ndarray,
    t_foreign: np.ndarray,
    upgrade_flags: np.ndarray,
    is_silver_flags: np.ndarray,
    is_aug_flags: np.ndarray,
    batch_size: int,
    shuffle: bool,
) -> DataLoader:
    ds = TensorDataset(
        torch.from_numpy(arrays[0]),
        torch.from_numpy(arrays[1]),
        torch.from_numpy(arrays[2]),
        torch.from_numpy(arrays[3]),
        torch.from_numpy(arrays[4]),
        torch.from_numpy(t_logits_fp16),
        torch.from_numpy(t_foreign),
        torch.from_numpy(upgrade_flags),
        torch.from_numpy(is_silver_flags),
        torch.from_numpy(is_aug_flags),
    )
    return DataLoader(ds, batch_size=batch_size, shuffle=shuffle)


def train_v21_cnn() -> Dict[str, object]:
    set_seed(42)
    device = detect_device()
    print(f"[train_v21_hybrid] device={device}, threads={torch.get_num_threads()}")

    s1_train, s1_val, silver_train, silver_val, aug_train, upgraded_train, ds_stats = build_v21_datasets(seed=42)
    print(f"[datasets] {json.dumps(ds_stats)}")

    rng = random.Random(42)
    replay_pool = list(s1_train)
    rng.shuffle(replay_pool)
    replay_records = replay_pool[: int(round(len(replay_pool) * 0.25))]

    aug_key_set = {(r[0], r[1]) for r in aug_train}
    s1_aug_mask = np.array(
        [1.0 if (r[0], r[1]) in aug_key_set else 0.0 for r in s1_train for _ in r[2]],
        dtype=np.float32,
    )

    s2_train: List[WordRecord] = []
    s2_is_silver: List[float] = []
    s2_is_aug: List[float] = []
    for _ in range(4):
        for rec in silver_train:
            s2_train.append(rec)
            s2_is_silver.extend([1.0] * len(rec[2]))
            s2_is_aug.extend([0.0] * len(rec[2]))
    for _ in range(6):
        for rec in aug_train:
            s2_train.append(rec)
            s2_is_silver.extend([0.0] * len(rec[2]))
            s2_is_aug.extend([1.0] * len(rec[2]))
    for _ in range(5):
        for rec in upgraded_train:
            s2_train.append(rec)
            s2_is_silver.extend([0.0] * len(rec[2]))
            s2_is_aug.extend([0.0] * len(rec[2]))
    for rec in replay_records:
        s2_train.append(rec)
        s2_is_silver.extend([0.0] * len(rec[2]))
        s2_is_aug.extend([1.0 if (rec[0], rec[1]) in aug_key_set else 0.0] * len(rec[2]))

    s1_train_arr = records_to_arrays(s1_train)
    s1_val_arr = records_to_arrays(s1_val)
    s2_train_arr = records_to_arrays(s2_train)
    silver_val_arr = records_to_arrays(silver_val)

    s1_upg = build_upgrade_flags(s1_train)
    s2_upg = build_upgrade_flags(s2_train)
    s1_silver_mask = np.zeros((s1_train_arr[0].shape[0],), dtype=np.float32)
    s2_silver_mask = np.array(s2_is_silver, dtype=np.float32)
    s2_aug_mask = np.array(s2_is_aug, dtype=np.float32)

    print(
        f"[windows] s1_train={s1_train_arr[0].shape[0]:,} (upgraded={int(s1_upg.sum()):,}, aug={int(s1_aug_mask.sum()):,}), "
        f"s2_train={s2_train_arr[0].shape[0]:,} (silver={int(s2_silver_mask.sum()):,}, upgraded={int(s2_upg.sum()):,}, aug={int(s2_aug_mask.sum()):,})"
    )

    t_s1_lg, t_s1_f = compute_teacher_logits(s1_train_arr)
    t_s2_lg, t_s2_f = compute_teacher_logits(s2_train_arr)

    s1_train_loader = make_hybrid_loader(s1_train_arr, t_s1_lg, t_s1_f, s1_upg, s1_silver_mask, s1_aug_mask, batch_size=1024, shuffle=True)
    s2_train_loader = make_hybrid_loader(s2_train_arr, t_s2_lg, t_s2_f, s2_upg, s2_silver_mask, s2_aug_mask, batch_size=768, shuffle=True)
    s1_val_loader = DataLoader(TensorDataset(*(torch.from_numpy(a) for a in s1_val_arr)), batch_size=2048, shuffle=False)
    silver_val_loader = DataLoader(TensorDataset(*(torch.from_numpy(a) for a in silver_val_arr)), batch_size=1024, shuffle=False)

    model = PureCNNNet(
        num_phonemes=len(PHONEME_LIST),
        feature_dim=25,
        num_langs=len(LANGUAGES),
        num_graphemes=len(GRAPHEME_VOCAB),
    ).to(device)
    params = sum(p.numel() for p in model.parameters())
    print(f"\n================ ML v2.1 PureCNNNet Hybrid Loss ({params:,} params) ================")

    ce_none = nn.CrossEntropyLoss(reduction="none")
    ce_smooth = nn.CrossEntropyLoss(reduction="none", label_smoothing=0.02)
    ce_eval = nn.CrossEntropyLoss()
    reg_fn = nn.SmoothL1Loss()
    temp = 1.5

    def hybrid_loss(
        logits: torch.Tensor,
        f_pred: torch.Tensor,
        by: torch.Tensor,
        bfy: torch.Tensor,
        bt_lg: torch.Tensor,
        bt_f: torch.Tensor,
        b_upg: torch.Tensor,
        b_sil: torch.Tensor,
        b_aug: torch.Tensor,
        stage: int,
    ) -> torch.Tensor:
        top2 = torch.topk(bt_lg, k=2, dim=-1).values
        margin = top2[:, 0] - top2[:, 1]
        # Focus 5x capacity on borderline teacher decisions (margin < 2.0) to keep course/borderline calibration sharp
        m_weight = 1.0 + 4.0 * (margin < 2.0).float()

        kl_per = F.kl_div(
            F.log_softmax(logits / temp, dim=-1),
            F.softmax(bt_lg / temp, dim=-1),
            reduction="none",
        ).sum(dim=-1) * (temp * temp)
        mse_per = ((logits - bt_lg) ** 2).mean(dim=-1)
        ce_gt_hard = ce_none(logits, by)
        ce_gt_soft = ce_smooth(logits, by)
        bt_arg = bt_lg.argmax(dim=-1)
        ce_teacher = ce_none(logits, bt_arg)

        # Standard windows: unweighted ground-truth CE + margin-weighted teacher distillation so borderline
        # teacher calibrations (e.g. æ/ə function words) stay sharp while high-margin phonemes match clean GT.
        std_loss = 0.25 * ce_gt_hard + (0.20 * ce_teacher + 0.45 * kl_per + 0.35 * mse_per) * m_weight
        # Structural augmentation windows: strong ground-truth CE + soft teacher regularization
        aug_loss = 0.70 * ce_gt_hard + 0.30 * kl_per
        # Upgraded v2.1 phonological rule windows: 100% clean ground-truth CE (weighted 3.0x) so student beats teacher
        upg_loss = 3.0 * ce_gt_hard

        if stage == 1:
            per_win = torch.where(
                b_upg > 0.5,
                upg_loss,
                torch.where(b_aug > 0.5, aug_loss, std_loss),
            )
            f_loss = 0.35 * reg_fn(f_pred, bt_f) + 0.05 * reg_fn(f_pred, bfy)
            return per_win.mean() + f_loss

        # Stage 2: balanced clean Silver hybrid (0.30 clean Silver CE + 0.40 teacher KL + 0.30 teacher MSE)
        silver_loss = 0.30 * ce_gt_soft + 0.40 * kl_per + 0.30 * mse_per
        per_win = torch.where(
            b_upg > 0.5,
            upg_loss,
            torch.where(
                b_sil > 0.5,
                silver_loss,
                torch.where(b_aug > 0.5, aug_loss, std_loss),
            ),
        )
        f_loss = 0.35 * reg_fn(f_pred, bt_f) + 0.05 * reg_fn(f_pred, bfy)
        return per_win.mean() + f_loss

    t0 = time.time()

    # Stage 1: 14 epochs
    s1_epochs = 14
    opt1 = torch.optim.AdamW(model.parameters(), lr=3.2e-3, weight_decay=0.0)
    sched1 = torch.optim.lr_scheduler.CosineAnnealingLR(opt1, T_max=s1_epochs)
    best_s1_loss = float("inf")
    best_s1_state: Dict[str, torch.Tensor] = {}

    for ep in range(1, s1_epochs + 1):
        ep_t0 = time.time()
        model.train()
        run_l = 0.0
        n_b = 0
        for bw, bf, bl, by, bfy, bt_lg, bt_f, b_upg, b_sil, b_aug in s1_train_loader:
            bw, bf, bl = bw.to(device), bf.to(device), bl.to(device)
            by, bfy = by.to(device), bfy.to(device)
            bt_lg = bt_lg.to(device=device, dtype=torch.float32)
            bt_f = bt_f.to(device)
            b_upg, b_sil, b_aug = b_upg.to(device), b_sil.to(device), b_aug.to(device)

            opt1.zero_grad()
            logits, f_pred = model(bw, bf, bl)
            loss = hybrid_loss(logits, f_pred, by, bfy, bt_lg, bt_f, b_upg, b_sil, b_aug, stage=1)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt1.step()
            run_l += float(loss.item())
            n_b += 1

        sched1.step()
        avg_l = run_l / max(n_b, 1)
        s1_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, ce_eval, device)
        sv_em, _ = evaluate_word_em(model, silver_val, device)
        improved = avg_l < best_s1_loss
        if improved:
            best_s1_loss = avg_l
            best_s1_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        print(
            f"  [S1-Hybrid] ep {ep:02d}/{s1_epochs} ({time.time()-ep_t0:4.1f}s) | "
            f"loss={avg_l:.4f} | s1_val={s1_acc*100:.2f}% | silver_val_EM={sv_em*100:.2f}% {'*' if improved else ''}"
        )

    model.load_state_dict(best_s1_state)

    # Stage 2: 8 epochs (select strictly by internal silver_val + s1_val retention)
    s2_epochs = 8
    opt2 = torch.optim.AdamW(model.parameters(), lr=6.0e-4, weight_decay=0.0)
    sched2 = torch.optim.lr_scheduler.CosineAnnealingLR(opt2, T_max=s2_epochs)
    best_s2_score = -1.0
    best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    stale = 0

    for ep in range(1, s2_epochs + 1):
        ep_t0 = time.time()
        model.train()
        run_l = 0.0
        n_b = 0
        for bw, bf, bl, by, bfy, bt_lg, bt_f, b_upg, b_sil, b_aug in s2_train_loader:
            bw, bf, bl = bw.to(device), bf.to(device), bl.to(device)
            by, bfy = by.to(device), bfy.to(device)
            bt_lg = bt_lg.to(device=device, dtype=torch.float32)
            bt_f = bt_f.to(device)
            b_upg, b_sil, b_aug = b_upg.to(device), b_sil.to(device), b_aug.to(device)

            opt2.zero_grad()
            logits, f_pred = model(bw, bf, bl)
            loss = hybrid_loss(logits, f_pred, by, bfy, bt_lg, bt_f, b_upg, b_sil, b_aug, stage=2)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt2.step()
            run_l += float(loss.item())
            n_b += 1

        sched2.step()
        avg_l = run_l / max(n_b, 1)
        s1_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, ce_eval, device)
        sv_acc, sv_loss, _ = evaluate_grapheme_and_loss(model, silver_val_loader, ce_eval, device)
        sv_em, sv_per = evaluate_word_em(model, silver_val, device)
        score = 0.50 * sv_em + 0.30 * sv_acc + 0.15 * s1_acc - 0.05 * sv_loss
        improved = score > best_s2_score + 1e-5
        if improved:
            best_s2_score = score
            best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            stale = 0
        else:
            stale += 1
        print(
            f"  [S2-Hybrid] ep {ep:02d}/{s2_epochs} ({time.time()-ep_t0:4.1f}s) | "
            f"loss={avg_l:.4f} | s1_val={s1_acc*100:.2f}% | sv_acc={sv_acc*100:.2f}% sv_EM={sv_em*100:.2f}% sv_loss={sv_loss:.4f} {'*' if improved else ''}"
        )
        if stale >= 4:
            print(f"  [S2-Hybrid] Early stop at ep {ep}")
            break

    model.load_state_dict(best_s2_state)
    final_s1_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, ce_eval, device)
    final_sv_acc, final_sv_loss, final_sv_mae = evaluate_grapheme_and_loss(model, silver_val_loader, ce_eval, device)
    final_sv_em, final_sv_per = evaluate_word_em(model, silver_val, device)

    WORK_DIR.mkdir(parents=True, exist_ok=True)
    fp32_path = WORK_DIR / "cnn_v21_fp32.onnx"
    final_path = WORK_DIR / "cnn_v21_int8.onnx"

    model_cpu = model.to("cpu").eval()
    model_cpu.use_fast_conv = False
    dummy_ids = torch.zeros((2, 5), dtype=torch.long)
    dummy_feats = torch.zeros((2, 5, 25), dtype=torch.float32)
    dummy_langs = torch.zeros((2,), dtype=torch.long)

    torch.onnx.export(
        model_cpu,
        (dummy_ids, dummy_feats, dummy_langs),
        str(fp32_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["window_phoneme_ids", "window_features", "lang_id"],
        output_names=["grapheme_logits", "foreignness_score"],
        dynamic_axes={
            "window_phoneme_ids": {0: "batch"},
            "window_features": {0: "batch"},
            "lang_id": {0: "batch"},
            "grapheme_logits": {0: "batch"},
            "foreignness_score": {0: "batch"},
        },
        dynamo=False,
    )
    onnx_model = onnx.load(str(fp32_path))
    onnx.checker.check_model(onnx_model)
    onnx.save_model(onnx_model, str(fp32_path), save_as_external_data=False)

    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(final_path),
        weight_type=QuantType.QInt8,
    )
    fp32_path.unlink(missing_ok=True)

    raw_bytes = final_path.stat().st_size
    gz_bytes = len(zlib.compress(final_path.read_bytes(), 9))
    summary = {
        "model_path": str(final_path),
        "params": params,
        "raw_bytes": raw_bytes,
        "zlib_bytes": gz_bytes,
        "s1_val_acc": round(final_s1_acc, 4),
        "silver_val_acc": round(final_sv_acc, 4),
        "silver_val_loss": round(final_sv_loss, 4),
        "silver_val_foreign_mae": round(final_sv_mae, 4),
        "silver_val_em": round(final_sv_em, 4),
        "silver_val_per_lang": final_sv_per,
        "elapsed_sec": round(time.time() - t0, 1),
        "dataset_stats": ds_stats,
    }
    (WORK_DIR / "v21_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(
        f"\n[train_v21_hybrid] Done in {summary['elapsed_sec']}s | params={params:,} | "
        f"raw={raw_bytes:,} B ({raw_bytes/1024:.1f} KB) | "
        f"s1_val={final_s1_acc*100:.2f}% | sv_acc={final_sv_acc*100:.2f}% | sv_EM={final_sv_em*100:.2f}%"
    )
    return summary


if __name__ == "__main__":
    train_v21_cnn()
