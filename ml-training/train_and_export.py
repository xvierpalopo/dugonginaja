"""Two-Stage Zero-Skew + Gemini Silver Training & ONNX Export for `ipa_to_indo.onnx` (Wave 4B-2).

Stage 1 (Zero-Skew Pretraining):
    Trains `PhonologicalSequenceNet` on the real browser `espeak-ng.js` 72k-word corpus
    (`ml-training/datasets/espeak_ipa_corpus.jsonl`, strictly stripped of held-out
    `eval_multilang_gold.json` and internal `silver_val` words), plus clean `GOLD_WORDS`
    and light `ko`/`ja` retention so 92-95% of training windows cover the 6 active Latin
    languages while keeping all 8 language IDs alive.

Stage 2 (Real-World Gemini Silver Fine-Tuning):
    Resumes from the best Stage 1 checkpoint at ~0.24x LR with mild label smoothing (0.04),
    upsampled forced-aligned `gemini_silver_corpus.jsonl` (8x), and ~20% Stage 1 replay
    to prevent catastrophic forgetting. Early stopping & checkpoint selection use ONLY
    the stratified internal `silver_val` split (~10% of clean silver).

Exports candidate FP32 and INT8 ONNX models (`public/models/ipa_to_indo_fp32.onnx` and
`public/models/ipa_to_indo_int8.onnx`) WITHOUT touching `public/models/ipa_to_indo.onnx`,
`public/models/entity_ner.onnx`, or `public/models/acronym_clf.onnx`. Promotion happens
only after the Wave 4B-2 WASM & held-out promotion gate passes.

Usage:
    ml-training/.venv/bin/python ml-training/train_and_export.py
"""

from __future__ import annotations

import collections
import json
import os
import random
import time
from pathlib import Path
from typing import Dict, List, Set, Tuple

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
    FEATURE_NAMES,
    FOREIGN_SOUND_METADATA,
    GOLD_WORDS,
    GRAPHEME_TO_ID,
    GRAPHEME_VOCAB,
    LANG_TO_ID,
    LANGUAGES,
    PHONEME_LIST,
    PHONEME_TO_ID,
    VOWEL_PHONEMES,
    _default_grapheme,
    _target_foreignness,
)
from silver_aligner import (
    ACTIVE_LATIN_LANGS,
    ESPEAK_CORPUS_PATH,
    HELD_OUT_PATH,
    SILVER_CORPUS_PATH,
    AlignmentResult,
    load_clean_silver_and_split,
    load_held_out_sets,
    normalize_word_loose,
    normalize_word_nfc,
    parse_espeak_ipa,
)


def set_seed(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def detect_device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    # PyTorch MPS backend has a strided-view crash in nn.GRU on macOS; use tuned multi-core CPU.
    torch.set_num_threads(8)
    return torch.device("cpu")


class PhonologicalSequenceNet(nn.Module):
    """Multi-Layer Residual 1D-CNN + BiGRU dual-head mapper over 5-phoneme windows."""

    def __init__(
        self,
        num_phonemes: int,
        feature_dim: int,
        num_langs: int,
        num_graphemes: int,
    ) -> None:
        super().__init__()
        self.phoneme_emb = nn.Embedding(num_phonemes, 48)
        self.lang_emb = nn.Embedding(num_langs, 24)

        in_channels = 48 + feature_dim + 24  # 48 + 25 + 24 = 97
        self.conv_proj = nn.Conv1d(in_channels, 192, kernel_size=3, padding=1)
        self.conv_res1 = nn.Conv1d(192, 192, kernel_size=3, padding=1)
        self.conv_res2 = nn.Conv1d(192, 192, kernel_size=5, padding=2)
        self.act = nn.GELU()

        self.bigru = nn.GRU(
            input_size=192,
            hidden_size=128,
            num_layers=1,
            batch_first=True,
            bidirectional=True,
        )

        fused_dim = 256 + 256 + 192 + in_channels  # 801
        self.trunk = nn.Sequential(
            nn.Linear(fused_dim, 384),
            nn.LayerNorm(384),
            nn.GELU(),
            nn.Dropout(0.10),
            nn.Linear(384, 256),
            nn.GELU(),
        )
        self.grapheme_head = nn.Linear(256, num_graphemes)
        self.foreign_head = nn.Linear(256, 1)
        self.use_fast_conv = True

    @staticmethod
    def _fast_conv1d(x_bcl: torch.Tensor, conv: nn.Conv1d) -> torch.Tensor:
        """Mathematically identical Conv1d for CPU training (~17x faster than naive Conv1d backward)."""
        b, c, l = x_bcl.shape
        k = conv.kernel_size[0]
        pad = conv.padding[0]
        xp = F.pad(x_bcl, (pad, pad))
        cols = xp.unfold(2, k, 1).permute(0, 2, 1, 3).reshape(b * l, c * k)
        w = conv.weight.reshape(conv.out_channels, c * k)
        return F.linear(cols, w, conv.bias).reshape(b, l, conv.out_channels).transpose(1, 2)

    def _run_conv(self, x_bcl: torch.Tensor, conv: nn.Conv1d) -> torch.Tensor:
        return self._fast_conv1d(x_bcl, conv) if self.use_fast_conv else conv(x_bcl)

    def forward(
        self,
        window_phoneme_ids: torch.Tensor,
        window_features: torch.Tensor,
        lang_id: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        p_emb = self.phoneme_emb(window_phoneme_ids)
        l_emb = self.lang_emb(lang_id).unsqueeze(1).expand(-1, 5, -1)
        x_seq = torch.cat([p_emb, window_features, l_emb], dim=-1)

        x_bcl = x_seq.transpose(1, 2)
        h = self.act(self._run_conv(x_bcl, self.conv_proj))
        h = h + self.act(self._run_conv(h, self.conv_res1))
        h = h + self.act(self._run_conv(h, self.conv_res2))
        h_seq = h.transpose(1, 2)

        gru_out, _ = self.bigru(h_seq)
        center_gru = gru_out[:, 2, :]
        pooled_gru = gru_out.mean(dim=1)
        center_cnn = h_seq[:, 2, :]
        center_raw = x_seq[:, 2, :]

        fused = torch.cat([center_gru, pooled_gru, center_cnn, center_raw], dim=-1)
        hidden = self.trunk(fused)
        grapheme_logits = self.grapheme_head(hidden)
        foreign_score = torch.sigmoid(self.foreign_head(hidden)).squeeze(-1)
        return grapheme_logits, foreign_score


# Vectorized feature lookup tables (fast dataset assembly)
_ART_TABLE = np.array(
    [ARTICULATORY_FEATURES[p] for p in PHONEME_LIST], dtype=np.float32
)  # [V, 22]
_PAD_ID = PHONEME_TO_ID["<PAD>"]
_BOS_ID = PHONEME_TO_ID["<BOS>"]
_EOS_ID = PHONEME_TO_ID["<EOS>"]
_UNK_ID = PHONEME_TO_ID["<UNK>"]

WordRecord = Tuple[str, str, List[Tuple[str, str, int, int, float]]]
# (lang, word_key, [(phoneme, target_grapheme, ps, ss, foreign_score), ...])


def records_to_arrays(
    records: List[WordRecord],
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    total_win = sum(len(r[2]) for r in records)
    w_ids = np.zeros((total_win, 5), dtype=np.int64)
    w_feats = np.zeros((total_win, 5, 25), dtype=np.float32)
    l_ids = np.zeros((total_win,), dtype=np.int64)
    y_g = np.zeros((total_win,), dtype=np.int64)
    y_f = np.zeros((total_win,), dtype=np.float32)

    cursor = 0
    for lang, _wkey, items in records:
        n = len(items)
        lid = LANG_TO_ID[lang]
        tok_ids = [PHONEME_TO_ID.get(it[0], _UNK_ID) for it in items]
        ps_arr = [float(it[2]) for it in items]
        ss_arr = [float(it[3]) for it in items]
        bp_arr = [-1.0 if i == 0 else (1.0 if i == n - 1 else 0.0) for i in range(n)]

        for idx in range(n):
            l_ids[cursor] = lid
            y_g[cursor] = GRAPHEME_TO_ID[items[idx][1]]
            y_f[cursor] = items[idx][4]
            for off_i, offset in enumerate((-2, -1, 0, 1, 2)):
                pos = idx + offset
                if pos < 0:
                    tid = _BOS_ID if pos == -1 else _PAD_ID
                    ps, ss, bp = 0.0, 0.0, -1.0
                elif pos >= n:
                    tid = _EOS_ID if pos == n else _PAD_ID
                    ps, ss, bp = 0.0, 0.0, 1.0
                else:
                    tid = tok_ids[pos]
                    ps, ss, bp = ps_arr[pos], ss_arr[pos], bp_arr[pos]
                w_ids[cursor, off_i] = tid
                w_feats[cursor, off_i, :22] = _ART_TABLE[tid]
                w_feats[cursor, off_i, 22] = ps
                w_feats[cursor, off_i, 23] = ss
                w_feats[cursor, off_i, 24] = bp
            cursor += 1
    assert cursor == total_win
    return w_ids, w_feats, l_ids, y_g, y_f


def make_loader(
    arrays: Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray],
    batch_size: int,
    shuffle: bool,
) -> DataLoader:
    ds = TensorDataset(
        torch.from_numpy(arrays[0]),
        torch.from_numpy(arrays[1]),
        torch.from_numpy(arrays[2]),
        torch.from_numpy(arrays[3]),
        torch.from_numpy(arrays[4]),
    )
    return DataLoader(ds, batch_size=batch_size, shuffle=shuffle)


def build_ko_ja_retention(seed: int = 42, words_per_lang: int = 260) -> List[WordRecord]:
    """Light retention set for ko/ja (~5% of Stage 1 windows) to keep all 8 lang IDs valid."""
    rng = random.Random(seed)
    cons_map = {
        "ko": ["p","b","t","d","k","ɡ","pʰ","tʰ","kʰ","p͈","t͈","k͈","s","s͈","ɕ","ɕ͈","tɕ","dʑ","tɕʰ","tɕ͈","h","m","n","ɲ","ŋ","l","ɾ","w","j"],
        "ja": ["p","b","t","d","k","ɡ","s","z","ɕ","ʑ","tɕ","dʑ","ts","ɸ","h","m","n","ɲ","ŋ","ɾ","w","j","kʲ","ɡʲ","pʲ","bʲ","mʲ","ɾʲ"],
    }
    vows_map = {
        "ko": ["a","ʌ","o","u","ɯ","i","e","ɛ","ɯi"],
        "ja": ["a","aː","i","iː","ɯ","ɯː","e","eː","o","oː"],
    }
    out: List[WordRecord] = []
    for lang in ("ko", "ja"):
        cons = cons_map[lang]
        vows = vows_map[lang]
        for idx in range(words_per_lang):
            num_sylls = rng.choice([2, 2, 3, 3, 4])
            raw_seq: List[Tuple[str, int, int]] = []
            for s_idx in range(num_sylls):
                if rng.random() < 0.85:
                    raw_seq.append((cons[idx % len(cons)] if s_idx == 0 else rng.choice(cons), 0, 0))
                raw_seq.append((vows[idx % len(vows)] if s_idx == 0 else rng.choice(vows), 0, 0))
                if rng.random() < 0.40:
                    coda = rng.choice(["ɴ", "t̚"]) if lang == "ja" else rng.choice(["m", "n", "ŋ", "l", "p̚", "t̚", "k̚"])
                    raw_seq.append((coda, 0, 0))
            n = len(raw_seq)
            items: List[Tuple[str, str, int, int, float]] = []
            for i, (p, ps, ss) in enumerate(raw_seq):
                pr = "<BOS>" if i == 0 else raw_seq[i - 1][0]
                nx = "<EOS>" if i == n - 1 else raw_seq[i + 1][0]
                bp = -1 if i == 0 else (1 if i == n - 1 else 0)
                g = _default_grapheme(p, lang, pr, nx, bp)
                items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
            out.append((lang, f"syn_{lang}_{idx}", items))
    return out


def alignment_to_record(r: AlignmentResult) -> WordRecord:
    items: List[Tuple[str, str, int, int, float]] = []
    for (p, ps, ss, bp), g in zip(r.tokens, r.graphemes):
        items.append((p, g, ps, ss, _target_foreignness(p, r.lang, bp)))
    return (r.lang, normalize_word_nfc(r.word), items)


def build_stage1_records(
    silver_val_keys: Set[Tuple[str, str]],
    seed: int = 42,
) -> Tuple[List[WordRecord], List[WordRecord], Dict[str, object]]:
    """Build Stage 1 zero-skew `espeak-ng.js` dataset + clean `GOLD_WORDS` + light `ko`/`ja`."""
    nfc_ho, loose_ho, pseq_ho = load_held_out_sets(HELD_OUT_PATH)

    by_lang: Dict[str, List[WordRecord]] = collections.defaultdict(list)
    seen: Set[Tuple[str, str]] = set()
    ho_dropped_espeak = 0
    sval_dropped_espeak = 0
    empty_dropped = 0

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
            loose_key = (lang, normalize_word_loose(word))
            if nfc_key in seen:
                continue
            seen.add(nfc_key)

            toks = parse_espeak_ipa(ipa)
            if not toks:
                empty_dropped += 1
                continue
            pseq_key = (lang, tuple(t[0] for t in toks))
            if nfc_key in nfc_ho or loose_key in loose_ho or pseq_key in pseq_ho:
                ho_dropped_espeak += 1
                continue
            if nfc_key in silver_val_keys:
                sval_dropped_espeak += 1
                continue

            n = len(toks)
            items: List[Tuple[str, str, int, int, float]] = []
            valid = True
            for i, (p, ps, ss, bp) in enumerate(toks):
                pr = "<BOS>" if i == 0 else toks[i - 1][0]
                nx = "<EOS>" if i == n - 1 else toks[i + 1][0]
                g = _default_grapheme(p, lang, pr, nx, bp)
                if g not in GRAPHEME_TO_ID:
                    valid = False
                    break
                items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
            if valid:
                by_lang[lang].append((lang, nfc_key[1], items))

    # Clean GOLD_WORDS (exclude any phoneme-sequence match with held-out eval set)
    gold_dropped = 0
    gold_kept_latin: List[WordRecord] = []
    gold_kept_koja: List[WordRecord] = []
    for lang, seq in GOLD_WORDS:
        pseq_key = (lang, tuple(t[0] for t in seq))
        if pseq_key in pseq_ho:
            gold_dropped += 1
            continue
        n = len(seq)
        items = []
        for i, (p, g, ps, ss) in enumerate(seq):
            bp = -1 if i == 0 else (1 if i == n - 1 else 0)
            items.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
        rec: WordRecord = (lang, f"gold_{'|'.join(t[0] for t in seq)}", items)
        if lang in ("ko", "ja"):
            gold_kept_koja.append(rec)
        else:
            gold_kept_latin.append(rec)

    # Split espeak corpus 95% train / 5% internal s1_val stratified by lang
    rng = random.Random(seed)
    s1_train: List[WordRecord] = []
    s1_val: List[WordRecord] = []
    for lang in ACTIVE_LATIN_LANGS:
        rows = by_lang[lang]
        rng.shuffle(rows)
        n_val = max(100, int(round(len(rows) * 0.05)))
        s1_val.extend(rows[:n_val])
        s1_train.extend(rows[n_val:])

    # Upsample clean GOLD_WORDS moderately in Stage 1 train
    for _ in range(8):
        s1_train.extend(gold_kept_latin)

    # Add light ko/ja retention (~5-6% of total Stage 1 windows)
    ko_ja_syn = build_ko_ja_retention(seed=seed, words_per_lang=260)
    for _ in range(10):
        s1_train.extend(gold_kept_koja)
    for _ in range(6):
        s1_train.extend(ko_ja_syn)

    # Verify zero overlap with held-out or silver_val inside s1_train
    s1_train_keys = {(lang, w) for lang, w, _ in s1_train}
    assert s1_train_keys.isdisjoint(nfc_ho), "Held-out leaked into Stage 1 train!"
    assert s1_train_keys.isdisjoint(silver_val_keys), "silver_val leaked into Stage 1 train!"

    # Measure exact Latin vs ko/ja window share
    win_by_lang: Dict[str, int] = collections.Counter()
    for lang, _w, items in s1_train:
        win_by_lang[lang] += len(items)
    total_w = sum(win_by_lang.values())
    latin_w = sum(win_by_lang[l] for l in ACTIVE_LATIN_LANGS)
    latin_pct = (latin_w / max(total_w, 1)) * 100.0

    info = {
        "espeak_held_out_dropped": ho_dropped_espeak,
        "espeak_silver_val_dropped": sval_dropped_espeak,
        "espeak_empty_dropped": empty_dropped,
        "gold_words_held_out_dropped": gold_dropped,
        "s1_train_records": len(s1_train),
        "s1_val_records": len(s1_val),
        "s1_train_windows": total_w,
        "s1_latin_window_share_pct": round(latin_pct, 2),
        "s1_windows_by_lang": dict(sorted(win_by_lang.items())),
    }
    return s1_train, s1_val, info


def evaluate_grapheme_and_loss(
    model: nn.Module,
    loader: DataLoader,
    ce_fn: nn.Module,
    device: torch.device,
) -> Tuple[float, float, float]:
    model.eval()
    correct = 0
    total = 0
    loss_sum = 0.0
    mae_sum = 0.0
    with torch.no_grad():
        for w_ids, w_feats, l_ids, y_g, y_f in loader:
            w_ids = w_ids.to(device)
            w_feats = w_feats.to(device)
            l_ids = l_ids.to(device)
            y_g = y_g.to(device)
            y_f = y_f.to(device)
            logits, f_pred = model(w_ids, w_feats, l_ids)
            loss_sum += float(ce_fn(logits, y_g).item()) * y_g.size(0)
            preds = logits.argmax(dim=-1)
            correct += int((preds == y_g).sum().item())
            total += y_g.numel()
            mae_sum += float(torch.abs(f_pred - y_f).sum().item())
    return correct / max(total, 1), loss_sum / max(total, 1), mae_sum / max(total, 1)


def evaluate_word_em(
    model: nn.Module,
    records: List[WordRecord],
    device: torch.device,
) -> Tuple[float, Dict[str, float]]:
    """Fast batched exact-match accuracy on word records (e.g., internal silver_val)."""
    model.eval()
    arrays = records_to_arrays(records)
    w_ids = torch.from_numpy(arrays[0]).to(device)
    w_feats = torch.from_numpy(arrays[1]).to(device)
    l_ids = torch.from_numpy(arrays[2]).to(device)
    preds_all: List[int] = []
    with torch.no_grad():
        for start in range(0, w_ids.size(0), 2048):
            logits, _ = model(
                w_ids[start : start + 2048],
                w_feats[start : start + 2048],
                l_ids[start : start + 2048],
            )
            preds_all.extend(logits.argmax(dim=-1).cpu().tolist())

    cursor = 0
    ok_total = 0
    per_lang_ok: Dict[str, int] = collections.Counter()
    per_lang_n: Dict[str, int] = collections.Counter()
    for lang, _w, items in records:
        n = len(items)
        pred_word = "".join(GRAPHEME_VOCAB[p] for p in preds_all[cursor : cursor + n])
        ref_word = "".join(it[1] for it in items)
        cursor += n
        per_lang_n[lang] += 1
        if pred_word == ref_word:
            ok_total += 1
            per_lang_ok[lang] += 1
    per_lang_em = {
        l: round(per_lang_ok[l] / max(per_lang_n[l], 1), 4)
        for l in sorted(per_lang_n.keys())
    }
    return ok_total / max(len(records), 1), per_lang_em


def main() -> None:
    t_start = time.time()
    set_seed(42)
    device = detect_device()
    print(f"[train_and_export] Device={device}, torch_threads={torch.get_num_threads()}")

    # 0. Load & align Gemini silver corpus + create stratified internal silver_val
    silver_train_al, silver_val_al, align_summary = load_clean_silver_and_split(
        silver_path=SILVER_CORPUS_PATH,
        held_out_path=HELD_OUT_PATH,
        val_ratio=0.10,
        seed=42,
    )
    silver_val_keys = {(r.lang, normalize_word_nfc(r.word)) for r in silver_val_al}
    silver_train_records = [alignment_to_record(r) for r in silver_train_al]
    silver_val_records = [alignment_to_record(r) for r in silver_val_al]

    print(
        f"[train_and_export] Silver aligned: {align_summary['total_accepted']}/{align_summary['total_raw']} "
        f"({align_summary['total_pass_rate_pct']}%) | train={len(silver_train_records)}, val={len(silver_val_records)}"
    )

    # 1. Build Stage 1 Zero-Skew dataset (strictly excludes held-out & silver_val)
    s1_train_records, s1_val_records, s1_info = build_stage1_records(silver_val_keys, seed=42)
    print(f"[train_and_export] Stage 1 info: {json.dumps(s1_info)}")
    assert 90.0 <= float(s1_info["s1_latin_window_share_pct"]) <= 96.5, (
        f"Latin window share out of target range: {s1_info['s1_latin_window_share_pct']}%"
    )

    s1_train_arr = records_to_arrays(s1_train_records)
    s1_val_arr = records_to_arrays(s1_val_records)
    silver_val_arr = records_to_arrays(silver_val_records)

    s1_train_loader = make_loader(s1_train_arr, batch_size=1024, shuffle=True)
    s1_val_loader = make_loader(s1_val_arr, batch_size=2048, shuffle=False)
    silver_val_loader = make_loader(silver_val_arr, batch_size=1024, shuffle=False)

    model = PhonologicalSequenceNet(
        num_phonemes=len(PHONEME_LIST),
        feature_dim=25,
        num_langs=len(LANGUAGES),
        num_graphemes=len(GRAPHEME_VOCAB),
    ).to(device)
    param_count = sum(p.numel() for p in model.parameters())
    print(f"[train_and_export] Model params: {param_count:,} (contract unchanged: 145->25->8->70)")

    foreign_weight = 0.05
    reg_fn = nn.SmoothL1Loss()

    # =========================================================
    # STAGE 1: Zero-Skew Pretraining on espeak_ipa_corpus
    # =========================================================
    s1_epochs = 12
    s1_lr = 2.5e-3
    s1_opt = torch.optim.AdamW(model.parameters(), lr=s1_lr, weight_decay=1e-4)
    s1_sched = torch.optim.lr_scheduler.CosineAnnealingLR(s1_opt, T_max=s1_epochs)
    s1_ce = nn.CrossEntropyLoss()

    best_s1_acc = -1.0
    best_s1_loss = float("inf")
    best_s1_state: Dict[str, torch.Tensor] = {}
    best_s1_epoch = 0

    print(f"\n=== STAGE 1: Zero-Skew Pretraining ({s1_epochs} epochs, lr={s1_lr}, foreign_w={foreign_weight}) ===")
    for epoch in range(1, s1_epochs + 1):
        ep_t0 = time.time()
        model.train()
        running_loss = 0.0
        n_win = 0
        for b_w_ids, b_w_feats, b_l_ids, b_y_g, b_y_f in s1_train_loader:
            b_w_ids = b_w_ids.to(device)
            b_w_feats = b_w_feats.to(device)
            b_l_ids = b_l_ids.to(device)
            b_y_g = b_y_g.to(device)
            b_y_f = b_y_f.to(device)

            s1_opt.zero_grad()
            logits, f_pred = model(b_w_ids, b_w_feats, b_l_ids)
            loss = s1_ce(logits, b_y_g) + foreign_weight * reg_fn(f_pred, b_y_f)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            s1_opt.step()
            running_loss += float(loss.item()) * b_y_g.size(0)
            n_win += b_y_g.size(0)

        s1_sched.step()
        val_acc, val_loss, val_mae = evaluate_grapheme_and_loss(model, s1_val_loader, s1_ce, device)
        sv_acc, sv_loss, _ = evaluate_grapheme_and_loss(model, silver_val_loader, s1_ce, device)
        improved = (val_acc > best_s1_acc) or (val_acc == best_s1_acc and val_loss < best_s1_loss)
        if improved:
            best_s1_acc = val_acc
            best_s1_loss = val_loss
            best_s1_epoch = epoch
            best_s1_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        print(
            f"  [S1] Ep {epoch:02d}/{s1_epochs} ({time.time()-ep_t0:4.1f}s) | "
            f"loss={running_loss/max(n_win,1):.4f} | s1_val={val_acc*100:.2f}% (l={val_loss:.4f}) | "
            f"silver_val={sv_acc*100:.2f}% (l={sv_loss:.4f}) {'*' if improved else ''}"
        )

    model.load_state_dict(best_s1_state)
    s1_sv_em, s1_sv_per_lang = evaluate_word_em(model, silver_val_records, device)
    s1_val_acc_final, s1_val_loss_final, s1_val_mae_final = evaluate_grapheme_and_loss(
        model, s1_val_loader, s1_ce, device
    )
    print(
        f"[Stage 1 Best] ep={best_s1_epoch}, s1_val_acc={s1_val_acc_final*100:.2f}%, "
        f"silver_val_EM={s1_sv_em*100:.2f}% per_lang={s1_sv_per_lang}"
    )

    # =========================================================
    # STAGE 2: Real-World Gemini Silver Fine-Tuning + 20% Replay
    # =========================================================
    rng = random.Random(42)
    s1_replay_pool = list(s1_train_records)
    rng.shuffle(s1_replay_pool)
    replay_count = int(round(len(s1_replay_pool) * 0.20))
    replay_records = s1_replay_pool[:replay_count]

    silver_upsample = 8
    s2_train_records: List[WordRecord] = []
    for _ in range(silver_upsample):
        s2_train_records.extend(silver_train_records)
    s2_train_records.extend(replay_records)

    s2_win_by_lang: Dict[str, int] = collections.Counter()
    s2_silver_wins = sum(len(r[2]) for r in silver_train_records) * silver_upsample
    s2_replay_wins = sum(len(r[2]) for r in replay_records)
    for lang, _w, items in s2_train_records:
        s2_win_by_lang[lang] += len(items)
    s2_total_w = sum(s2_win_by_lang.values())
    s2_latin_pct = (sum(s2_win_by_lang[l] for l in ACTIVE_LATIN_LANGS) / max(s2_total_w, 1)) * 100.0

    print(
        f"\n=== STAGE 2: Silver Fine-Tuning (silver x{silver_upsample}={s2_silver_wins:,} win + "
        f"20% replay={s2_replay_wins:,} win | Latin share={s2_latin_pct:.2f}%) ==="
    )
    s2_train_arr = records_to_arrays(s2_train_records)
    s2_train_loader = make_loader(s2_train_arr, batch_size=768, shuffle=True)

    s2_epochs = 16
    s2_lr = 6.0e-4  # 0.24x of Stage 1 LR
    s2_ce = nn.CrossEntropyLoss(label_smoothing=0.04)
    s2_eval_ce = nn.CrossEntropyLoss()  # unsmoothed CE for clean early stopping comparison
    s2_opt = torch.optim.AdamW(model.parameters(), lr=s2_lr, weight_decay=1e-4)
    s2_sched = torch.optim.lr_scheduler.CosineAnnealingLR(s2_opt, T_max=s2_epochs)

    best_s2_em = s1_sv_em
    best_s2_loss = evaluate_grapheme_and_loss(model, silver_val_loader, s2_eval_ce, device)[1]
    best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    best_s2_epoch = 0
    patience = 4
    stale_epochs = 0

    for epoch in range(1, s2_epochs + 1):
        ep_t0 = time.time()
        model.train()
        running_loss = 0.0
        n_win = 0
        for b_w_ids, b_w_feats, b_l_ids, b_y_g, b_y_f in s2_train_loader:
            b_w_ids = b_w_ids.to(device)
            b_w_feats = b_w_feats.to(device)
            b_l_ids = b_l_ids.to(device)
            b_y_g = b_y_g.to(device)
            b_y_f = b_y_f.to(device)

            s2_opt.zero_grad()
            logits, f_pred = model(b_w_ids, b_w_feats, b_l_ids)
            loss = s2_ce(logits, b_y_g) + foreign_weight * reg_fn(f_pred, b_y_f)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            s2_opt.step()
            running_loss += float(loss.item()) * b_y_g.size(0)
            n_win += b_y_g.size(0)

        s2_sched.step()
        sv_acc, sv_loss, sv_mae = evaluate_grapheme_and_loss(model, silver_val_loader, s2_eval_ce, device)
        sv_em, sv_per_lang = evaluate_word_em(model, silver_val_records, device)
        s1_chk_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, s2_eval_ce, device)

        improved = (sv_em > best_s2_em + 1e-6) or (
            abs(sv_em - best_s2_em) <= 1e-6 and sv_loss < best_s2_loss - 1e-4
        )
        if improved:
            best_s2_em = sv_em
            best_s2_loss = sv_loss
            best_s2_epoch = epoch
            best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            stale_epochs = 0
        else:
            stale_epochs += 1

        print(
            f"  [S2] Ep {epoch:02d}/{s2_epochs} ({time.time()-ep_t0:4.1f}s) | "
            f"loss={running_loss/max(n_win,1):.4f} | silver_val={sv_acc*100:.2f}% EM={sv_em*100:.2f}% "
            f"(l={sv_loss:.4f}) | s1_val={s1_chk_acc*100:.2f}% {'*' if improved else ''}"
        )
        if stale_epochs >= patience:
            print(f"  [S2] Early stopping at epoch {epoch} (patience={patience}).")
            break

    model.load_state_dict(best_s2_state)
    final_s1_acc, final_s1_loss, final_s1_mae = evaluate_grapheme_and_loss(
        model, s1_val_loader, s2_eval_ce, device
    )
    final_sv_acc, final_sv_loss, final_sv_mae = evaluate_grapheme_and_loss(
        model, silver_val_loader, s2_eval_ce, device
    )
    final_sv_em, final_sv_per_lang = evaluate_word_em(model, silver_val_records, device)
    print(
        f"\n[Stage 2 Best] ep={best_s2_epoch} | silver_val_acc={final_sv_acc*100:.2f}% | "
        f"silver_val_EM={final_sv_em*100:.2f}% per_lang={final_sv_per_lang} | "
        f"s1_val_acc={final_s1_acc*100:.2f}%"
    )

    # =========================================================
    # Export Candidate FP32 + INT8 ONNX (DO NOT overwrite prod!)
    # =========================================================
    repo_root = Path(__file__).resolve().parent.parent
    models_dir = repo_root / "apps" / "dugonginaja" / "public" / "models"
    fp32_path = models_dir / "ipa_to_indo_fp32.onnx"
    int8_path = models_dir / "ipa_to_indo_int8.onnx"
    ext_data_path = models_dir / "ipa_to_indo_fp32.onnx.data"
    if ext_data_path.exists():
        ext_data_path.unlink()

    model_cpu = model.to("cpu").eval()
    model_cpu.use_fast_conv = False  # export exact canonical Conv1d ONNX graph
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
    if ext_data_path.exists():
        ext_data_path.unlink()

    fp32_mb = os.path.getsize(fp32_path) / (1024.0 * 1024.0)

    # PyTorch vs ORT FP32 parity check
    ort_session = ort.InferenceSession(str(fp32_path), providers=["CPUExecutionProvider"])
    test_ids = torch.randint(0, len(PHONEME_LIST), (32, 5), dtype=torch.long)
    test_feats = torch.randn((32, 5, 25), dtype=torch.float32)
    test_langs = torch.randint(0, len(LANGUAGES), (32,), dtype=torch.long)
    with torch.no_grad():
        pt_logits, pt_foreign = model_cpu(test_ids, test_feats, test_langs)
    ort_logits, ort_foreign = ort_session.run(
        None,
        {
            "window_phoneme_ids": test_ids.numpy(),
            "window_features": test_feats.numpy(),
            "lang_id": test_langs.numpy(),
        },
    )
    logits_diff = float(np.max(np.abs(pt_logits.numpy() - ort_logits)))
    foreign_diff = float(np.max(np.abs(pt_foreign.numpy() - ort_foreign)))
    assert logits_diff < 1e-4, f"FP32 logits parity failed: {logits_diff}"
    assert foreign_diff < 1e-4, f"FP32 foreign parity failed: {foreign_diff}"
    print(
        f"[train_and_export] Exported {fp32_path.name} ({fp32_mb:.2f} MB) | "
        f"parity logits={logits_diff:.2e}, foreign={foreign_diff:.2e}"
    )

    # Dynamic INT8 quantization candidate
    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(int8_path),
        weight_type=QuantType.QInt8,
    )
    int8_mb = os.path.getsize(int8_path) / (1024.0 * 1024.0)
    print(f"[train_and_export] Exported {int8_path.name} ({int8_mb:.2f} MB)")

    # Save honest training metrics (internal validation only; held-out eval runs separately)
    train_metrics = {
        "pipeline": "wave4b2_two_stage_zero_skew_silver",
        "elapsed_sec": round(time.time() - t_start, 1),
        "model_parameters": param_count,
        "foreign_loss_weight": foreign_weight,
        "stage1": {
            "epochs": s1_epochs,
            "best_epoch": best_s1_epoch,
            "lr": s1_lr,
            "info": s1_info,
            "s1_val_grapheme_acc": round(s1_val_acc_final, 4),
            "s1_val_loss": round(s1_val_loss_final, 4),
            "s1_val_foreign_mae": round(s1_val_mae_final, 4),
            "silver_val_word_em": round(s1_sv_em, 4),
            "silver_val_per_lang": s1_sv_per_lang,
        },
        "stage2": {
            "epochs_max": s2_epochs,
            "best_epoch": best_s2_epoch,
            "lr": s2_lr,
            "label_smoothing": 0.04,
            "silver_upsample": silver_upsample,
            "replay_ratio": 0.20,
            "silver_windows": s2_silver_wins,
            "replay_windows": s2_replay_wins,
            "latin_window_share_pct": round(s2_latin_pct, 2),
            "silver_val_grapheme_acc": round(final_sv_acc, 4),
            "silver_val_word_em": round(final_sv_em, 4),
            "silver_val_loss": round(final_sv_loss, 4),
            "silver_val_per_lang": final_sv_per_lang,
            "s1_val_grapheme_acc_after_s2": round(final_s1_acc, 4),
            "s1_val_foreign_mae_after_s2": round(final_s1_mae, 4),
        },
        "alignment_summary": {
            k: v for k, v in align_summary.items() if k != "rejected_samples"
        },
        "candidates": {
            "fp32_bytes": os.path.getsize(fp32_path),
            "fp32_mb": round(fp32_mb, 3),
            "int8_bytes": os.path.getsize(int8_path),
            "int8_mb": round(int8_mb, 3),
        },
    }
    metrics_out = repo_root / "ml-training" / "datasets" / "wave4b2_train_metrics.json"
    metrics_out.write_text(json.dumps(train_metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[train_and_export] Saved internal train metrics -> {metrics_out}")
    print(f"[train_and_export] Total elapsed: {train_metrics['elapsed_sec']}s")


if __name__ == "__main__":
    main()
