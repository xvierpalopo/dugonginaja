"""Train a lightweight PyTorch Entity / Proper-Noun Protection Classifier
and export it to public/models/entity_ner.onnx.

Predicts whether a token should be protected (Person Name, Brand, Real-World Object,
Place, or Acronym) rather than phoneticized.
"""

from __future__ import annotations

import random
from pathlib import Path
from typing import List, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

FEATURE_DIM = 16


class EntityNerNet(nn.Module):
    def __init__(self, in_dim: int = FEATURE_DIM) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 64),
            nn.GELU(),
            nn.Dropout(0.1),
            nn.Linear(64, 32),
            nn.GELU(),
            nn.Linear(32, 1),
        )

    def forward(self, features: torch.Tensor) -> torch.Tensor:
        return torch.sigmoid(self.net(features)).squeeze(-1)


def _generate_ner_dataset(seed: int = 42) -> Tuple[np.ndarray, np.ndarray, List[str]]:
    rng = random.Random(seed)
    xs: List[List[float]] = []
    ys: List[float] = []
    groups: List[str] = []
    group_seq = 0

    def add(feats: List[float], label: float, count: int = 1) -> None:
        nonlocal group_seq
        for c_idx in range(count):
            group_seq += 1
            gid = f"entity_{int(label)}_{group_seq}_{c_idx}"
            # Keep deterministic duplicate group key across slight length jitter per entity
            for sub in range(2):
                jittered = [
                    max(0.0, min(1.0, v + (rng.uniform(-0.04, 0.04) if i == 11 else 0.0)))
                    for i, v in enumerate(feats)
                ]
                xs.append(jittered)
                ys.append(label)
                groups.append(gid if sub < 2 else gid)

    # Positive examples:
    # 1. Known brand/name/place in curated dict (mid-sentence or sentence-start)
    for mid in (0.0, 1.0):
        for cap in (0.0, 1.0):
            for prep in (0.0, 1.0):
                add([cap, mid, 0, 0, 0, 0, 0, prep, 0, 0, 1.0, 0.4, 0, 0, 0, 0], 1.0, count=25)
    # 2. CamelCase brand/object (iPhone, YouTube, TikTok, NextJS)
    for in_dict in (0.0, 1.0):
        add([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, in_dict, 0.45, 0, 0, 0, 0], 1.0, count=40)
        add([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, in_dict, 0.45, 0, 0, 0, 0], 1.0, count=40)
    # 3. All-caps acronyms (BTS, JYP, AI, UI, NASA)
    for mid in (0.0, 1.0):
        add([1, mid, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0, 0], 1.0, count=35)
        add([1, mid, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0.25, 0, 0, 0, 0], 1.0, count=35)
    # 4. Mid-sentence capitalized unseen person name or multi-word name ("Budi", "Shawn Mendes", "Pak Hendrawan")
    for hon in (0.0, 1.0):
        for suf in (0.0, 1.0):
            for adj_cap in (0.0, 1.0):
                add([1, 1, 0, 0, 0, hon, 0, 0, adj_cap, 0, 0, 0.45, suf, 0, 0, 0], 1.0, count=30)
                add([1, 1, 0, 0, 0, 0, hon, 0, 0, adj_cap, 0, 0.45, suf, 0, 0, 0], 1.0, count=30)
    # 5. Sentence-initial honorific + capitalized name ("Pak Hendrawan", "Mr. Tanaka")
    add([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0], 1.0, count=50)
    add([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.4, 0, 0, 0, 0], 1.0, count=50)
    # 6. Mid-sentence capitalized place/object after preposition ("in Jakarta", "on Spotify", "at Starbucks")
    add([1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 0, 0, 0, 0], 1.0, count=60)
    # 7. Digit-tagged model/product ("iPhone15", "PS5")
    add([1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0], 1.0, count=30)

    # Negative examples:
    # 1. Normal lowercase foreign/English words
    for prep in (0.0, 1.0):
        for wlen in (0.15, 0.35, 0.6):
            add([0, 1, 0, 0, 0, 0, 0, prep, 0, 0, 0, wlen, 0, 0, 0, 0], 0.0, count=120)
            add([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, wlen, 0, 0, 0, 0], 0.0, count=80)
    # 2. Sentence-start capitalized normal verbs/pronouns/conjunctions ("Give", "Promise", "Just", "Because", "Bonjour")
    for wlen in (0.2, 0.4, 0.6):
        add([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, wlen, 0, 0, 0, 1.0], 0.0, count=150)
        add([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, wlen, 0, 0, 0, 0.0], 0.0, count=80)
    # 3. English pronoun "I" anywhere in sentence -> must become "Ai", NOT protected!
    for mid in (0.0, 1.0):
        add([1, mid, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.07, 0, 1.0, 0, 1.0], 0.0, count=180)
    # 4. Contractions at sentence start or mid-sentence ("I'm", "We'll", "Don't")
    for mid in (0.0, 1.0):
        add([1, mid, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 1.0, 1.0], 0.0, count=100)

    return np.array(xs, dtype=np.float32), np.array(ys, dtype=np.float32), groups


def train_and_export_ner() -> None:
    torch.manual_seed(42)
    X, y, groups = _generate_ner_dataset(42)
    unique_g = sorted(set(groups))
    random.Random(42).shuffle(unique_g)
    g_split = int(len(unique_g) * 0.85)
    tr_groups = set(unique_g[:g_split])
    va_groups = set(unique_g[g_split:])
    assert tr_groups.isdisjoint(va_groups)

    tr_idx = np.array([i for i, g in enumerate(groups) if g in tr_groups], dtype=np.int64)
    va_idx = np.array([i for i, g in enumerate(groups) if g in va_groups], dtype=np.int64)

    train_loader = DataLoader(
        TensorDataset(torch.from_numpy(X[tr_idx]), torch.from_numpy(y[tr_idx])),
        batch_size=64,
        shuffle=True,
    )
    val_x = torch.from_numpy(X[va_idx])
    val_y = torch.from_numpy(y[va_idx])

    model = EntityNerNet()
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-4)
    bce = nn.BCELoss()

    for _ in range(30):
        model.train()
        for bx, by in train_loader:
            opt.zero_grad()
            loss = bce(model(bx), by)
            loss.backward()
            opt.step()

    model.eval()
    with torch.no_grad():
        preds = (model(val_x) >= 0.5).float()
        acc = float((preds == val_y).float().mean().item())
    print(f"[train_ner] Validation accuracy: {acc*100:.2f}% ({len(X)} samples)")

    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "public" / "models" / "entity_ner.onnx"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ext = out_path.with_suffix(".onnx.data")
    if ext.exists():
        ext.unlink()

    dummy = torch.zeros((2, FEATURE_DIM), dtype=torch.float32)
    torch.onnx.export(
        model,
        (dummy,),
        str(out_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["token_features"],
        output_names=["entity_prob"],
        dynamic_axes={"token_features": {0: "batch"}, "entity_prob": {0: "batch"}},
        dynamo=False,
    )
    onnx_m = onnx.load(str(out_path))
    onnx.checker.check_model(onnx_m)
    onnx.save_model(onnx_m, str(out_path), save_as_external_data=False)
    if ext.exists():
        ext.unlink()

    sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
    test_in = torch.randn((8, FEATURE_DIM), dtype=torch.float32)
    with torch.no_grad():
        pt_out = model(test_in).numpy()
    ort_out = sess.run(None, {"token_features": test_in.numpy()})[0]
    diff = float(np.max(np.abs(pt_out - ort_out)))
    print(f"[train_ner] Exported {out_path} ({out_path.stat().st_size/1024:.1f} KB) | parity max_diff={diff:.2e}")
    assert diff < 1e-4


if __name__ == "__main__":
    train_and_export_ner()
