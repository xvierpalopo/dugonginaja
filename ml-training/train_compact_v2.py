"""Compact Distilled Student Training & ONNX Export for `ipa_to_indo.onnx` (v2).

Trains two compact student architectures (~300k params, ~3.4x smaller than the 1.03M teacher)
via two-stage zero-skew + Gemini silver training with knowledge distillation from the current
1.03M `ipa_to_indo.onnx` teacher:
  - Candidate A (`slim_bigru`): Residual 1D-CNN (96ch) + BiGRU (64h) + MLP (224->144)
  - Candidate B (`pure_cnn`):   Multi-scale Residual 1D-CNN (112ch, no GRU) + MLP (224->144)

Strict zero-leakage guard:
  Excludes BOTH `eval_multilang_gold.json` (216 words) AND `eval_heldout_v2_sterile.json` (386 items)
  as well as internal `silver_val` from all training windows.

Writes candidate INT8 ONNX models to `/tmp/dugong-ml-candidates/` WITHOUT touching
`apps/dugonginaja/public/models/ipa_to_indo.onnx`.

Usage:
    ml-training/.venv/bin/python ml-training/train_compact_v2.py
"""

from __future__ import annotations

import collections
import json
import os
import random
import re
import time
import zlib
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
    GRAPHEME_TO_ID,
    GRAPHEME_VOCAB,
    LANG_TO_ID,
    LANGUAGES,
    PHONEME_LIST,
    PHONEME_TO_ID,
    _default_grapheme,
    _target_foreignness,
)
from silver_aligner import (
    ACTIVE_LATIN_LANGS,
    ESPEAK_CORPUS_PATH,
    HELD_OUT_PATH,
    SILVER_CORPUS_PATH,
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
from quantize_gru_weights import main as quantize_gru_weights_file


REPO_ROOT = Path(__file__).resolve().parent.parent
STERILE_V2_PATH = REPO_ROOT / "ml-training" / "datasets" / "eval_heldout_v2_sterile.json"
TEACHER_ONNX_PATH = REPO_ROOT / "apps" / "dugonginaja" / "public" / "models" / "ipa_to_indo.onnx"
CANDIDATE_DIR = Path("/tmp/dugong-ml-candidates")


def load_sterile_v2_exclusions() -> Tuple[Set[Tuple[str, str]], Set[Tuple[str, str]]]:
    """Extract all (lang, word) keys from `eval_heldout_v2_sterile.json` to guarantee 0 leakage."""
    rows = json.loads(STERILE_V2_PATH.read_text(encoding="utf-8"))
    nfc_keys: Set[Tuple[str, str]] = set()
    loose_keys: Set[Tuple[str, str]] = set()
    word_re = re.compile(r"[\w'’\-]+", re.UNICODE)
    for r in rows:
        lang = str(r.get("lang", "")).lower()
        if lang not in ACTIVE_LATIN_LANGS:
            continue
        text = str(r.get("text", ""))
        for tok in word_re.findall(text):
            nfc_keys.add((lang, normalize_word_nfc(tok)))
            loose_keys.add((lang, normalize_word_loose(tok)))
    return nfc_keys, loose_keys


class SlimBiGRUNet(nn.Module):
    """Compact ~300k-param Residual 1D-CNN + BiGRU dual-head mapper."""

    def __init__(
        self,
        num_phonemes: int,
        feature_dim: int,
        num_langs: int,
        num_graphemes: int,
    ) -> None:
        super().__init__()
        self.phoneme_emb = nn.Embedding(num_phonemes, 32)
        self.lang_emb = nn.Embedding(num_langs, 16)

        in_channels = 32 + feature_dim + 16  # 73
        self.conv_proj = nn.Conv1d(in_channels, 96, kernel_size=3, padding=1)
        self.conv_res1 = nn.Conv1d(96, 96, kernel_size=3, padding=1)
        self.conv_res2 = nn.Conv1d(96, 96, kernel_size=5, padding=2)
        self.act = nn.GELU()

        self.bigru = nn.GRU(
            input_size=96,
            hidden_size=64,
            num_layers=1,
            batch_first=True,
            bidirectional=True,
        )

        fused_dim = 128 + 128 + 96 + in_channels  # 425
        self.trunk = nn.Sequential(
            nn.Linear(fused_dim, 224),
            nn.LayerNorm(224),
            nn.GELU(),
            nn.Linear(224, 144),
            nn.GELU(),
        )
        self.grapheme_head = nn.Linear(144, num_graphemes)
        self.foreign_head = nn.Linear(144, 1)
        self.use_fast_conv = True

    @staticmethod
    def _fast_conv1d(x_bcl: torch.Tensor, conv: nn.Conv1d) -> torch.Tensor:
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


class PureCNNNet(nn.Module):
    """Compact ~315k-param Multi-Scale Residual 1D-CNN (zero GRU ops) dual-head mapper."""

    def __init__(
        self,
        num_phonemes: int,
        feature_dim: int,
        num_langs: int,
        num_graphemes: int,
    ) -> None:
        super().__init__()
        self.phoneme_emb = nn.Embedding(num_phonemes, 32)
        self.lang_emb = nn.Embedding(num_langs, 16)

        in_channels = 32 + feature_dim + 16  # 73
        self.conv_proj = nn.Conv1d(in_channels, 112, kernel_size=3, padding=1)
        self.conv_res1 = nn.Conv1d(112, 112, kernel_size=3, padding=1)
        self.conv_res2 = nn.Conv1d(112, 112, kernel_size=5, padding=2)
        self.conv_res3 = nn.Conv1d(112, 112, kernel_size=3, padding=1)
        self.act = nn.GELU()

        # Full 5-position context: left1, center, right1, pooled mean, plus center_raw
        fused_dim = 112 * 4 + in_channels  # 521
        self.trunk = nn.Sequential(
            nn.Linear(fused_dim, 224),
            nn.LayerNorm(224),
            nn.GELU(),
            nn.Linear(224, 144),
            nn.GELU(),
        )
        self.grapheme_head = nn.Linear(144, num_graphemes)
        self.foreign_head = nn.Linear(144, 1)
        self.use_fast_conv = True

    @staticmethod
    def _fast_conv1d(x_bcl: torch.Tensor, conv: nn.Conv1d) -> torch.Tensor:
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
        h = h + self.act(self._run_conv(h, self.conv_res3))
        h_seq = h.transpose(1, 2)

        left_cnn = h_seq[:, 1, :]
        center_cnn = h_seq[:, 2, :]
        right_cnn = h_seq[:, 3, :]
        pooled_cnn = h_seq.mean(dim=1)
        center_raw = x_seq[:, 2, :]

        fused = torch.cat([left_cnn, center_cnn, right_cnn, pooled_cnn, center_raw], dim=-1)
        hidden = self.trunk(fused)
        grapheme_logits = self.grapheme_head(hidden)
        foreign_score = torch.sigmoid(self.foreign_head(hidden)).squeeze(-1)
        return grapheme_logits, foreign_score


def build_clean_datasets(seed: int = 42):
    """Build Stage 1 and Stage 2 datasets strictly excluding gold-216 AND sterile-v2."""
    nfc_ho, loose_ho, pseq_ho = load_held_out_sets(HELD_OUT_PATH)
    nfc_v2, loose_v2 = load_sterile_v2_exclusions()
    all_nfc_ho = nfc_ho | nfc_v2
    all_loose_ho = loose_ho | loose_v2

    silver_train_al, silver_val_al, align_summary = load_clean_silver_and_split(
        silver_path=SILVER_CORPUS_PATH,
        held_out_path=HELD_OUT_PATH,
        val_ratio=0.10,
        seed=seed,
    )
    # Also exclude sterile-v2 words from silver_train (zero overlap already verified, double-check here!)
    silver_train_al = [
        r for r in silver_train_al
        if (r.lang, normalize_word_nfc(r.word)) not in all_nfc_ho
        and (r.lang, normalize_word_loose(r.word)) not in all_loose_ho
    ]
    silver_val_keys = {(r.lang, normalize_word_nfc(r.word)) for r in silver_val_al}
    silver_train_records = [alignment_to_record(r) for r in silver_train_al]
    silver_val_records = [alignment_to_record(r) for r in silver_val_al]

    by_lang: Dict[str, List[WordRecord]] = collections.defaultdict(list)
    seen: Set[Tuple[str, str]] = set()
    v2_dropped = 0
    ho_dropped = 0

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
                continue
            pseq_key = (lang, tuple(t[0] for t in toks))
            if nfc_key in nfc_v2 or loose_key in loose_v2:
                v2_dropped += 1
                continue
            if nfc_key in nfc_ho or loose_key in loose_ho or pseq_key in pseq_ho:
                ho_dropped += 1
                continue
            if nfc_key in silver_val_keys:
                continue

            n = len(toks)
            items = []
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

    # Clean GOLD_WORDS
    gold_kept_latin: List[WordRecord] = []
    gold_kept_koja: List[WordRecord] = []
    from phonology_data import GOLD_WORDS
    for lang, seq in GOLD_WORDS:
        pseq_key = (lang, tuple(t[0] for t in seq))
        if pseq_key in pseq_ho:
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

    rng = random.Random(seed)
    s1_train: List[WordRecord] = []
    s1_val: List[WordRecord] = []
    for lang in ACTIVE_LATIN_LANGS:
        rows = by_lang[lang]
        rng.shuffle(rows)
        n_val = max(100, int(round(len(rows) * 0.05)))
        s1_val.extend(rows[:n_val])
        s1_train.extend(rows[n_val:])

    for _ in range(8):
        s1_train.extend(gold_kept_latin)
    ko_ja_syn = build_ko_ja_retention(seed=seed, words_per_lang=260)
    for _ in range(10):
        s1_train.extend(gold_kept_koja)
    for _ in range(6):
        s1_train.extend(ko_ja_syn)

    # Assert strict zero overlap with gold-216, sterile-v2, and silver_val
    s1_keys = {(l, w) for l, w, _ in s1_train}
    assert s1_keys.isdisjoint(all_nfc_ho), "Held-out leaked into s1_train!"
    assert s1_keys.isdisjoint(silver_val_keys), "silver_val leaked into s1_train!"

    print(
        f"[datasets] s1_train={len(s1_train)} recs, s1_val={len(s1_val)} recs | "
        f"silver_train={len(silver_train_records)}, silver_val={len(silver_val_records)} | "
        f"dropped gold={ho_dropped}, sterile_v2={v2_dropped}"
    )
    return s1_train, s1_val, silver_train_records, silver_val_records


def compute_teacher_logits(arrays, batch_size: int = 4096) -> Tuple[np.ndarray, np.ndarray]:
    """Run current 1.03M teacher ONNX to obtain soft logits (fp16) + foreign scores (fp32)."""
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
    print(f"[teacher] Precomputed {n:,} windows in {time.time() - t0:.1f}s")
    return out_logits, out_foreign


def make_distill_loader(arrays, t_logits_fp16, t_foreign, batch_size: int, shuffle: bool) -> DataLoader:
    ds = TensorDataset(
        torch.from_numpy(arrays[0]),
        torch.from_numpy(arrays[1]),
        torch.from_numpy(arrays[2]),
        torch.from_numpy(arrays[3]),
        torch.from_numpy(arrays[4]),
        torch.from_numpy(t_logits_fp16),
        torch.from_numpy(t_foreign),
    )
    return DataLoader(ds, batch_size=batch_size, shuffle=shuffle)


def train_candidate(
    name: str,
    model: nn.Module,
    has_gru: bool,
    s1_train_loader: DataLoader,
    s1_val_loader: DataLoader,
    s2_train_loader: DataLoader,
    silver_val_loader: DataLoader,
    silver_val_records: List[WordRecord],
    device: torch.device,
) -> Dict[str, object]:
    t0 = time.time()
    model = model.to(device)
    params = sum(p.numel() for p in model.parameters())
    print(f"\n================ CANDIDATE: {name} ({params:,} params) ================")

    ce_hard = nn.CrossEntropyLoss(reduction="none")
    ce_eval = nn.CrossEntropyLoss()
    reg_fn = nn.SmoothL1Loss()
    temp = 1.5

    def margin_weighted_kd_loss(logits: torch.Tensor, f_pred: torch.Tensor, bt_lg: torch.Tensor, bt_f: torch.Tensor) -> torch.Tensor:
        top2 = torch.topk(bt_lg, k=2, dim=-1).values
        margin = top2[:, 0] - top2[:, 1]
        # Focus 5x capacity on borderline teacher decisions (margin < 2.0) like æ/aʊ/ə while preserving easy phonemes.
        w = 1.0 + 4.0 * (margin < 2.0).float()
        bt_arg = bt_lg.argmax(dim=-1)
        mse_per = ((logits - bt_lg) ** 2).mean(dim=-1)
        kl_per = F.kl_div(
            F.log_softmax(logits / temp, dim=-1),
            F.softmax(bt_lg / temp, dim=-1),
            reduction="none",
        ).sum(dim=-1) * (temp * temp)
        ce_per = ce_hard(logits, bt_arg)
        loss_g = ((0.30 * mse_per + 0.45 * kl_per + 0.25 * ce_per) * w).mean()
        return loss_g + 0.50 * reg_fn(f_pred, bt_f)

    # Stage 1: Margin-weighted pure teacher distillation on clean Stage 1 windows
    s1_epochs = 16
    opt1 = torch.optim.AdamW(model.parameters(), lr=3.5e-3, weight_decay=0.0)
    sched1 = torch.optim.lr_scheduler.CosineAnnealingLR(opt1, T_max=s1_epochs)
    best_s1_loss = float("inf")
    best_s1_state: Dict[str, torch.Tensor] = {}

    for ep in range(1, s1_epochs + 1):
        ep_t0 = time.time()
        model.train()
        run_l = 0.0
        n_b = 0
        for bw, bf, bl, _by, _bfy, bt_lg, bt_f in s1_train_loader:
            bw, bf, bl = bw.to(device), bf.to(device), bl.to(device)
            bt_lg = bt_lg.to(device=device, dtype=torch.float32)
            bt_f = bt_f.to(device)

            opt1.zero_grad()
            logits, f_pred = model(bw, bf, bl)
            loss = margin_weighted_kd_loss(logits, f_pred, bt_lg, bt_f)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt1.step()
            run_l += float(loss.item())
            n_b += 1

        sched1.step()
        avg_l = run_l / max(n_b, 1)
        s1_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, ce_eval, device)
        sv_em, _ = evaluate_word_em(model, silver_val_records, device)
        improved = avg_l < best_s1_loss
        if improved:
            best_s1_loss = avg_l
            best_s1_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        if ep in (1, 4, 8, 12, s1_epochs) or improved:
            print(f"  [{name} S1-MWKD] ep {ep:02d}/{s1_epochs} ({time.time()-ep_t0:4.1f}s) | kd_loss={avg_l:.4f} | s1_val={s1_acc*100:.2f}% | silver_val_EM={sv_em*100:.2f}% {'*' if improved else ''}")

    model.load_state_dict(best_s1_state)

    # Stage 2: Margin-weighted polish on silver + replay windows (100% teacher-faithful compression)
    s2_epochs = 12
    opt2 = torch.optim.AdamW(model.parameters(), lr=8.0e-4, weight_decay=0.0)
    sched2 = torch.optim.lr_scheduler.CosineAnnealingLR(opt2, T_max=s2_epochs)
    best_s2_loss = float("inf")
    best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    stale = 0

    for ep in range(1, s2_epochs + 1):
        ep_t0 = time.time()
        model.train()
        run_l = 0.0
        n_b = 0
        for bw, bf, bl, _by, _bfy, bt_lg, bt_f in s2_train_loader:
            bw, bf, bl = bw.to(device), bf.to(device), bl.to(device)
            bt_lg = bt_lg.to(device=device, dtype=torch.float32)
            bt_f = bt_f.to(device)

            opt2.zero_grad()
            logits, f_pred = model(bw, bf, bl)
            loss = margin_weighted_kd_loss(logits, f_pred, bt_lg, bt_f)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt2.step()
            run_l += float(loss.item())
            n_b += 1

        sched2.step()
        avg_l = run_l / max(n_b, 1)
        sv_acc, sv_loss, _ = evaluate_grapheme_and_loss(model, silver_val_loader, ce_eval, device)
        sv_em, sv_per = evaluate_word_em(model, silver_val_records, device)
        improved = avg_l < best_s2_loss - 1e-4
        if improved:
            best_s2_loss = avg_l
            best_s2_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            stale = 0
        else:
            stale += 1
        print(f"  [{name} S2-MWKD] ep {ep:02d}/{s2_epochs} ({time.time()-ep_t0:4.1f}s) | kd_loss={avg_l:.4f} | sv_acc={sv_acc*100:.2f}% sv_EM={sv_em*100:.2f}% {'*' if improved else ''}")
        if stale >= 4:
            print(f"  [{name} S2-MWKD] Early stop at ep {ep}")
            break

    model.load_state_dict(best_s2_state)
    final_sv_em, final_sv_per = evaluate_word_em(model, silver_val_records, device)
    final_s1_acc, _, _ = evaluate_grapheme_and_loss(model, s1_val_loader, ce_eval, device)

    # Export ONNX FP32 -> INT8 dynamic -> (if GRU) INT8 GRU weights
    CANDIDATE_DIR.mkdir(parents=True, exist_ok=True)
    fp32_path = CANDIDATE_DIR / f"{name}_fp32.onnx"
    int8_path = CANDIDATE_DIR / f"{name}_int8.onnx"
    final_path = CANDIDATE_DIR / f"{name}_final.onnx"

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
        model_output=str(int8_path),
        weight_type=QuantType.QInt8,
    )
    if has_gru:
        quantize_gru_weights_file(str(int8_path), str(final_path))
    else:
        final_path.write_bytes(int8_path.read_bytes())

    # Remove intermediate fp32/int8 files to keep /tmp tidy
    fp32_path.unlink(missing_ok=True)
    int8_path.unlink(missing_ok=True)

    raw_bytes = final_path.stat().st_size
    gz_bytes = len(zlib.compress(final_path.read_bytes(), 9))
    print(
        f"[{name}] Done in {time.time()-t0:.1f}s | params={params:,} | "
        f"final={raw_bytes:,} B ({raw_bytes/1024:.1f} KB raw, {gz_bytes/1024:.1f} KB zlib) | "
        f"silver_val_EM={final_sv_em*100:.2f}% | s1_val={final_s1_acc*100:.2f}%"
    )
    return {
        "name": name,
        "path": str(final_path),
        "params": params,
        "raw_bytes": raw_bytes,
        "silver_val_em": round(final_sv_em, 4),
        "silver_val_per_lang": final_sv_per,
        "s1_val_acc": round(final_s1_acc, 4),
        "elapsed_sec": round(time.time() - t0, 1),
    }


def main() -> None:
    set_seed(42)
    device = detect_device()
    print(f"[train_compact_v2] device={device}, threads={torch.get_num_threads()}")

    s1_train, s1_val, silver_train, silver_val = build_clean_datasets(seed=42)

    rng = random.Random(42)
    replay_pool = list(s1_train)
    rng.shuffle(replay_pool)
    replay_records = replay_pool[: int(round(len(replay_pool) * 0.20))]
    s2_train: List[WordRecord] = []
    for _ in range(8):
        s2_train.extend(silver_train)
    s2_train.extend(replay_records)

    s1_train_arr = records_to_arrays(s1_train)
    s1_val_arr = records_to_arrays(s1_val)
    s2_train_arr = records_to_arrays(s2_train)
    silver_val_arr = records_to_arrays(silver_val)

    # Precompute teacher logits once for both Stage 1 and Stage 2
    t_s1_lg, t_s1_f = compute_teacher_logits(s1_train_arr)
    t_s2_lg, t_s2_f = compute_teacher_logits(s2_train_arr)

    s1_train_loader = make_distill_loader(s1_train_arr, t_s1_lg, t_s1_f, batch_size=1024, shuffle=True)
    s2_train_loader = make_distill_loader(s2_train_arr, t_s2_lg, t_s2_f, batch_size=768, shuffle=True)
    s1_val_loader = DataLoader(
        TensorDataset(*(torch.from_numpy(a) for a in s1_val_arr)), batch_size=2048, shuffle=False
    )
    silver_val_loader = DataLoader(
        TensorDataset(*(torch.from_numpy(a) for a in silver_val_arr)), batch_size=1024, shuffle=False
    )

    import sys
    only_arg = None
    if "--only" in sys.argv:
        only_arg = sys.argv[sys.argv.index("--only") + 1]

    results = []
    for name, cls, has_gru in [
        ("slim_bigru", SlimBiGRUNet, True),
        ("pure_cnn", PureCNNNet, False),
    ]:
        if only_arg and name != only_arg:
            continue
        set_seed(42)
        model = cls(
            num_phonemes=len(PHONEME_LIST),
            feature_dim=25,
            num_langs=len(LANGUAGES),
            num_graphemes=len(GRAPHEME_VOCAB),
        )
        res = train_candidate(
            name=name,
            model=model,
            has_gru=has_gru,
            s1_train_loader=s1_train_loader,
            s1_val_loader=s1_val_loader,
            s2_train_loader=s2_train_loader,
            silver_val_loader=silver_val_loader,
            silver_val_records=silver_val,
            device=device,
        )
        results.append(res)

    summary_path = CANDIDATE_DIR / "summary.json"
    summary_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\n[train_compact_v2] Saved summary -> {summary_path}")


if __name__ == "__main__":
    main()
