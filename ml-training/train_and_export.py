"""Train the upgraded BiGRU + Multi-Layer 1D-CNN Phonological Neural Mapper
and the Entity Protection NER classifier, and export both to ONNX.

Usage:
    ml-training/.venv/bin/python ml-training/train_and_export.py

Outputs:
    public/models/ipa_to_indo.onnx   (~2-6 MB single-file ONNX graph)
    public/models/phoneme_meta.json  (vocabulary, articulatory vectors, tips)
    public/models/entity_ner.onnx    (~35 KB proper-noun/brand NER model)
"""

from __future__ import annotations

import json
import os
import random
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

from phonology_data import (
    ARTICULATORY_FEATURES,
    FEATURE_NAMES,
    FOREIGN_SOUND_METADATA,
    GOLD_WORDS,
    GRAPHEME_VOCAB,
    LANG_TO_ID,
    LANGUAGES,
    PHONEME_LIST,
    PHONEME_TO_ID,
    VOWEL_PHONEMES,
    build_window_feature,
    generate_dataset,
)
from train_ner import train_and_export_ner


def set_seed(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def detect_device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    # Note: PyTorch MPS backend has a known strided-view crash in nn.GRU on macOS;
    # fallback to multi-core CPU on Mac while keeping CUDA auto-detection for GPUs.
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

        # center BiGRU (256) + pooled BiGRU (256) + center CNN (192) + center raw (97) = 801
        fused_dim = 256 + 256 + 192 + in_channels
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

    def forward(
        self,
        window_phoneme_ids: torch.Tensor,
        window_features: torch.Tensor,
        lang_id: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        p_emb = self.phoneme_emb(window_phoneme_ids)  # [B, 5, 48]
        l_emb = self.lang_emb(lang_id).unsqueeze(1).expand(-1, 5, -1)  # [B, 5, 24]
        x_seq = torch.cat([p_emb, window_features, l_emb], dim=-1)  # [B, 5, 97]

        h = self.act(self.conv_proj(x_seq.transpose(1, 2)))
        h = h + self.act(self.conv_res1(h))
        h = h + self.act(self.conv_res2(h))
        h_seq = h.transpose(1, 2)  # [B, 5, 192]

        gru_out, _ = self.bigru(h_seq)  # [B, 5, 256]

        center_gru = gru_out[:, 2, :]
        pooled_gru = gru_out.mean(dim=1)
        center_cnn = h_seq[:, 2, :]
        center_raw = x_seq[:, 2, :]

        fused = torch.cat([center_gru, pooled_gru, center_cnn, center_raw], dim=-1)
        hidden = self.trunk(fused)

        grapheme_logits = self.grapheme_head(hidden)
        foreign_score = torch.sigmoid(self.foreign_head(hidden)).squeeze(-1)
        return grapheme_logits, foreign_score


def evaluate(
    model: nn.Module,
    loader: DataLoader,
    device: torch.device,
) -> Tuple[float, float]:
    model.eval()
    correct = 0
    total = 0
    abs_err_sum = 0.0
    with torch.no_grad():
        for w_ids, w_feats, l_ids, y_g, y_f in loader:
            w_ids = w_ids.to(device)
            w_feats = w_feats.to(device)
            l_ids = l_ids.to(device)
            y_g = y_g.to(device)
            y_f = y_f.to(device)

            logits, f_pred = model(w_ids, w_feats, l_ids)
            preds = logits.argmax(dim=-1)
            correct += int((preds == y_g).sum().item())
            total += y_g.numel()
            abs_err_sum += float(torch.abs(f_pred - y_f).sum().item())

    return correct / max(total, 1), abs_err_sum / max(total, 1)


def predict_word(
    model: nn.Module,
    lang: str,
    seq: List[Tuple[str, int, int]],
    device: torch.device,
) -> Tuple[str, float]:
    n = len(seq)
    w_ids_list, w_feats_list, l_ids_list = [], [], []
    for idx in range(n):
        row_ids, row_feats = [], []
        for offset in (-2, -1, 0, 1, 2):
            pos = idx + offset
            if pos < 0:
                tok = "<BOS>" if pos == -1 else "<PAD>"
                ps, ss, bp = 0, 0, -1
            elif pos >= n:
                tok = "<EOS>" if pos == n else "<PAD>"
                ps, ss, bp = 0, 0, 1
            else:
                tok, ps, ss = seq[pos]
                bp = -1 if pos == 0 else (1 if pos == n - 1 else 0)
            row_ids.append(PHONEME_TO_ID[tok])
            row_feats.append(build_window_feature(tok, ps, ss, bp))
        w_ids_list.append(row_ids)
        w_feats_list.append(row_feats)
        l_ids_list.append(LANG_TO_ID[lang])

    with torch.no_grad():
        logits, f_pred = model(
            torch.tensor(w_ids_list, dtype=torch.long, device=device),
            torch.tensor(w_feats_list, dtype=torch.float32, device=device),
            torch.tensor(l_ids_list, dtype=torch.long, device=device),
        )
    pred_tokens = [GRAPHEME_VOCAB[int(i)] for i in logits.argmax(dim=-1).cpu().tolist()]
    max_f = max(float(v) for v in f_pred.cpu().tolist())
    return "".join(pred_tokens), max_f


def run_sample_transliterations(model: nn.Module, device: torch.device) -> None:
    model.eval()
    seen: Dict[str, List[Tuple[str, str, int, int]]] = {}
    for lang, seq in GOLD_WORDS:
        if lang not in seen:
            seen[lang] = seq

    print("\n=== Sample Transliterations (All 8 Accents) ===")
    for lang in LANGUAGES:
        seq = seen[lang]
        indo_str, max_f = predict_word(
            model, lang, [(p, ps, ss) for p, _, ps, ss in seq], device
        )
        ipa_str = "".join(t[0] for t in seq)
        print(f"  [{lang:<5}] /{ipa_str}/ -> {indo_str:<16} (max foreignness: {max_f:.2f})")

    # Diverse sentence evaluation (pop lyric, everyday speech, French)
    pop_words = [
        ("en-us", [("b","ɪ",0),("ɪ",0,0),("k",0,0),("ʌ",1,0),("z",0,0)]),
    ]
    _ = pop_words
    sample_sentences = [
        (
            "Pop Lyric (en-us)",
            "en-us",
            [
                [("t",0,0),("ɹ",0,0),("iː",1,0),("t",0,0)],
                [("j",0,0),("uː",0,0)],
                [("b",0,0),("ɛ",1,0),("ɾ",0,0),("ɚ",0,0)],
                [("ð",0,0),("ɐ",0,0),("n",0,0)],
                [("h",0,0),("iː",0,0)],
                [("k",0,0),("æ",0,0),("n",0,0)],
            ],
        ),
        (
            "Everyday French (fr-fr)",
            "fr-fr",
            [
                [("b",0,0),("ɔ̃",0,0),("ʒ",0,0),("u",1,0),("ʁ",0,0)],
                [("ʒ",0,0),("ə",0,0)],
                [("t",0,0),("ɛ",1,0),("m",0,0)],
            ],
        ),
        (
            "Mixed K-Pop (ko)",
            "ko",
            [
                [("s",0,0),("a",0,0),("ɾ",0,0),("a",0,0),("ŋ",0,0),("h",0,0),("ɛ",0,0)],
                [("o",0,0),("n",0,0),("ɯ",0,0),("l",0,0)],
                [("p",0,0),("a",0,0),("m",0,0)],
            ],
        ),
    ]
    print("\n=== Sample Phrase Evaluations ===")
    for label, lang, words in sample_sentences:
        outs = [predict_word(model, lang, w, device)[0] for w in words]
        print(f"  {label}: {' '.join(outs)}")


def main() -> None:
    set_seed(42)
    device = detect_device()
    print(f"[train_and_export] Using device: {device}")

    w_ids, w_feats, l_ids, y_g, y_f, group_keys = generate_dataset(seed=42)
    total_samples = len(w_ids)
    unique_groups = sorted(set(group_keys))
    rng_split = random.Random(42)
    rng_split.shuffle(unique_groups)
    group_split_idx = int(len(unique_groups) * 0.88)
    train_groups = set(unique_groups[:group_split_idx])
    val_groups = set(unique_groups[group_split_idx:])
    assert train_groups.isdisjoint(val_groups)

    train_idx = [i for i, g in enumerate(group_keys) if g in train_groups]
    val_idx = [i for i, g in enumerate(group_keys) if g in val_groups]
    print(
        f"[train_and_export] Generated {total_samples:,} windows across {len(unique_groups):,} unique words "
        f"(train={len(train_groups):,} words/{len(train_idx):,} win, "
        f"val={len(val_groups):,} unseen words/{len(val_idx):,} win)."
    )

    def make_dataset(idxs: List[int]) -> TensorDataset:
        return TensorDataset(
            torch.tensor([w_ids[i] for i in idxs], dtype=torch.long),
            torch.tensor([w_feats[i] for i in idxs], dtype=torch.float32),
            torch.tensor([l_ids[i] for i in idxs], dtype=torch.long),
            torch.tensor([y_g[i] for i in idxs], dtype=torch.long),
            torch.tensor([y_f[i] for i in idxs], dtype=torch.float32),
        )

    train_loader = DataLoader(make_dataset(train_idx), batch_size=768, shuffle=True)
    val_loader = DataLoader(make_dataset(val_idx), batch_size=1024, shuffle=False)

    model = PhonologicalSequenceNet(
        num_phonemes=len(PHONEME_LIST),
        feature_dim=25,
        num_langs=len(LANGUAGES),
        num_graphemes=len(GRAPHEME_VOCAB),
    ).to(device)

    param_count = sum(p.numel() for p in model.parameters())
    print(f"[train_and_export] Model parameters: {param_count:,}")

    epochs = 8
    optimizer = torch.optim.AdamW(model.parameters(), lr=2.5e-3, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    ce_loss_fn = nn.CrossEntropyLoss()
    reg_loss_fn = nn.SmoothL1Loss()

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for b_w_ids, b_w_feats, b_l_ids, b_y_g, b_y_f in train_loader:
            b_w_ids = b_w_ids.to(device)
            b_w_feats = b_w_feats.to(device)
            b_l_ids = b_l_ids.to(device)
            b_y_g = b_y_g.to(device)
            b_y_f = b_y_f.to(device)

            optimizer.zero_grad()
            logits, f_pred = model(b_w_ids, b_w_feats, b_l_ids)
            loss = ce_loss_fn(logits, b_y_g) + 2.0 * reg_loss_fn(f_pred, b_y_f)
            loss.backward()
            optimizer.step()
            running_loss += float(loss.item()) * b_y_g.size(0)

        scheduler.step()
        if epoch in (1, 4, 8, epochs):
            train_acc, _ = evaluate(model, train_loader, device)
            val_acc, val_mae = evaluate(model, val_loader, device)
            avg_loss = running_loss / len(train_idx)
            print(
                f"  Epoch {epoch:02d}/{epochs} | loss={avg_loss:.4f} | "
                f"train_acc={train_acc*100:.2f}% | val_acc={val_acc*100:.2f}% | val_mae={val_mae:.4f}"
            )

    val_acc, val_mae = evaluate(model, val_loader, device)
    run_sample_transliterations(model, device)

    repo_root = Path(__file__).resolve().parent.parent
    models_dir = repo_root / "public" / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = models_dir / "ipa_to_indo.onnx"
    meta_path = models_dir / "phoneme_meta.json"

    model_cpu = model.to("cpu").eval()
    dummy_ids = torch.zeros((2, 5), dtype=torch.long)
    dummy_feats = torch.zeros((2, 5, 25), dtype=torch.float32)
    dummy_langs = torch.zeros((2,), dtype=torch.long)

    ext_data_path = models_dir / "ipa_to_indo.onnx.data"
    if ext_data_path.exists():
        ext_data_path.unlink()

    torch.onnx.export(
        model_cpu,
        (dummy_ids, dummy_feats, dummy_langs),
        str(onnx_path),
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

    onnx_model = onnx.load(str(onnx_path))
    onnx.checker.check_model(onnx_model)
    onnx.save_model(onnx_model, str(onnx_path), save_as_external_data=False)
    if ext_data_path.exists():
        ext_data_path.unlink()

    size_mb = os.path.getsize(onnx_path) / (1024.0 * 1024.0)
    print(f"\n[train_and_export] Exported {onnx_path} ({size_mb:.2f} MB)")
    assert size_mb < 10.0, f"ONNX file too large: {size_mb:.2f} MB"

    meta_payload = {
        "version": "2.0.0",
        "target_reader": "id",
        "window_size": 5,
        "feature_dim": 25,
        "feature_names": FEATURE_NAMES + ["primary_stress", "secondary_stress", "boundary_pos"],
        "languages": LANGUAGES,
        "phoneme_to_id": PHONEME_TO_ID,
        "id_to_grapheme": GRAPHEME_VOCAB,
        "articulatory_features": ARTICULATORY_FEATURES,
        "vowel_phonemes": VOWEL_PHONEMES,
        "foreign_threshold": 0.45,
        "foreign_tips": {
            p: {"distance": score, "tip": tip}
            for p, (score, tip) in FOREIGN_SOUND_METADATA.items()
            if score >= 0.40
        },
        "metrics": {
            "val_grapheme_accuracy": round(val_acc, 4),
            "val_foreignness_mae": round(val_mae, 4),
            "total_windows": total_samples,
            "model_parameters": param_count,
        },
    }
    meta_path.write_text(json.dumps(meta_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[train_and_export] Exported {meta_path}")

    ort_session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    test_ids = torch.randint(0, len(PHONEME_LIST), (16, 5), dtype=torch.long)
    test_feats = torch.randn((16, 5, 25), dtype=torch.float32)
    test_langs = torch.randint(0, len(LANGUAGES), (16,), dtype=torch.long)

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
    print(
        f"[train_and_export] ONNX parity check: max_logits_diff={logits_diff:.2e}, "
        f"max_foreign_diff={foreign_diff:.2e}"
    )
    assert logits_diff < 1e-4, f"ONNX logits parity mismatch: {logits_diff}"
    assert foreign_diff < 1e-4, f"ONNX foreignness parity mismatch: {foreign_diff}"
    print("[train_and_export] Phonological model parity PASSED.\n")

    # Train and export Entity NER classifier
    train_and_export_ner()

    ner_path = models_dir / "entity_ner.onnx"
    total_models_mb = (os.path.getsize(onnx_path) + os.path.getsize(ner_path)) / (1024.0 * 1024.0)
    print(f"[train_and_export] Total ONNX bundle size: {total_models_mb:.2f} MB (target < 6.00 MB)")
    assert total_models_mb < 6.0, f"Combined ONNX models exceed 6 MB: {total_models_mb:.2f} MB"


if __name__ == "__main__":
    main()
