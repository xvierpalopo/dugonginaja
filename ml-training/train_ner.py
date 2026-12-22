"""Train a lightweight PyTorch Lexical + Contextual Entity Protection Classifier
and export it to public/models/entity_ner.onnx (<= 50 KB).

Reads COMMON_WORDS_RAW directly from src/lib/ner/entity-protector.ts so train and
runtime share the exact same lexical lookup table with zero skew.
"""

from __future__ import annotations

import json
import random
import re
import unicodedata
from pathlib import Path
from typing import List, Set, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

FEATURE_DIM = 22
REPO_ROOT = Path(__file__).resolve().parent.parent
PROTECTOR_TS_PATH = REPO_ROOT / "src" / "lib" / "ner" / "entity-protector.ts"
ENTITIES_JSON_PATH = REPO_ROOT / "src" / "lib" / "protected-entities.json"

STEM_SUFFIXES = ["ings", "ing", "ness", "ment", "less", "ful", "est", "ers", "er", "ed", "ly", "es", "s"]
COMMON_STARTERS: Set[str] = {
    "the", "a", "an", "i", "you", "he", "she", "it", "we", "they", "my", "your",
    "his", "her", "our", "their", "this", "that", "these", "those", "there", "here",
    "give", "take", "make", "let", "just", "because", "if", "when", "while", "where",
    "what", "who", "why", "how", "and", "but", "or", "so", "for", "to", "in", "on",
    "at", "by", "with", "from", "of", "promise", "know", "treat", "hold", "stay",
    "don't", "won't", "we'll", "i'm", "you're", "it's", "can't", "never", "always",
    "bonjour", "bonsoir", "merci", "je", "tu", "il", "elle", "nous", "vous", "dans",
    "chaque", "un", "une", "le", "la", "les", "buenos", "buenas", "hola", "gracias",
    "por", "para", "con", "sobre", "uber", "über", "ich", "du", "wir", "der", "die", "das",
    "buongiorno", "ciao", "oggi", "gue", "gua", "aku", "saya", "kamu",
    "mau", "jangan", "kalau", "kalo", "sudah", "udah", "tidak", "gak", "nggak",
}


def load_common_words() -> Set[str]:
    text = PROTECTOR_TS_PATH.read_text(encoding="utf-8")
    m = re.search(r"const COMMON_WORDS_RAW = '([^']+)';", text)
    if not m or m.group(1) == "__COMMON_WORDS_PLACEHOLDER__":
        raise RuntimeError("COMMON_WORDS_RAW is not populated in entity-protector.ts")
    return set(m.group(1).split(" "))


def strip_diacritics_lower(raw: str) -> str:
    norm = unicodedata.normalize("NFD", raw)
    stripped = "".join(ch for ch in norm if not (0x0300 <= ord(ch) <= 0x036F))
    return re.sub(r"[^a-z]", "", stripped.lower())


def is_common_word(clean_lower: str, common_words: Set[str]) -> bool:
    asc = strip_diacritics_lower(clean_lower)
    if not asc:
        return False
    return (asc in common_words) or (clean_lower in COMMON_STARTERS)


def is_common_stem(clean_lower: str, common_words: Set[str]) -> bool:
    asc = strip_diacritics_lower(clean_lower)
    if not asc:
        return False
    if asc in common_words:
        return True
    for suf in STEM_SUFFIXES:
        if len(asc) > len(suf) + 2 and asc.endswith(suf):
            stem = asc[: -len(suf)]
            if stem in common_words:
                return True
            if suf in ("ing", "ed", "er", "est") and f"{stem}e" in common_words:
                return True
            if suf in ("ing", "ed", "er") and len(stem) >= 3 and stem[-1] == stem[-2]:
                if stem[:-1] in common_words:
                    return True
    return False


def make_features(
    *,
    is_cap: float = 0.0,
    is_mid: float = 0.0,
    is_camel: float = 0.0,
    is_acr: float = 0.0,
    has_digit: float = 0.0,
    prev_hon: float = 0.0,
    next_hon: float = 0.0,
    prev_prep: float = 0.0,
    next_cap: float = 0.0,
    prev_cap: float = 0.0,
    in_dict: float = 0.0,
    word_len_norm: float = 0.4,
    indo_suf: float = 0.0,
    pronoun_i: float = 0.0,
    dot_apos: float = 0.0,
    common_exact: float = 0.0,
    common_stem: float = 0.0,
    title_line: float = 0.0,
    allcaps_line: float = 0.0,
    contraction: float = 0.0,
    vowel_ratio: float = 0.4,
    rare_char: float = 0.0,
) -> List[float]:
    feats = [
        is_cap, is_mid, is_camel, is_acr, has_digit, prev_hon, next_hon,
        prev_prep, next_cap, prev_cap, in_dict, word_len_norm, indo_suf,
        pronoun_i, dot_apos, common_exact, common_stem, title_line,
        allcaps_line, contraction, vowel_ratio, rare_char,
    ]
    assert len(feats) == FEATURE_DIM
    return feats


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
            gid = f"ent_{int(label)}_{group_seq}_{c_idx}"
            j_len = max(0.07, min(1.0, feats[11] + rng.uniform(-0.18, 0.18)))
            j_vr = max(0.1, min(0.85, feats[20] + rng.uniform(-0.15, 0.15)))
            row = list(feats)
            row[11] = j_len
            row[20] = j_vr
            xs.append(row)
            ys.append(label)
            groups.append(gid)

    # === POSITIVES (entities to protect) ===
    # 1. Known unambiguous entity in curated dict (any casing/position except shouting/title false rules)
    for mid in (0.0, 1.0):
        for cap in (0.0, 1.0):
            for prep in (0.0, 1.0):
                for common in (0.0, 1.0):
                    add(
                        make_features(
                            is_cap=cap, is_mid=mid, prev_prep=prep, in_dict=1.0,
                            common_exact=common, common_stem=common,
                            rare_char=rng.choice([0.0, 1.0]),
                        ),
                        1.0, count=12,
                    )

    # 2. Unseen capitalized OOV proper nouns (artists, brands, places NOT in dict!) at start OR mid-line
    #    Key goal: Gims, Stromae, Indila, Rammstein, Laufey, Bandcamp, Sapporo at start or mid-line -> 1.0
    for mid in (0.0, 1.0):
        for prep in (0.0, 1.0):
            for rare in (0.0, 1.0):
                for adj_cap in (0.0, 1.0):
                    add(
                        make_features(
                            is_cap=1.0, is_mid=mid, prev_prep=prep,
                            next_cap=adj_cap, prev_cap=0.0, in_dict=0.0,
                            word_len_norm=rng.uniform(0.25, 0.7),
                            common_exact=0.0, common_stem=0.0,
                            title_line=0.0, allcaps_line=0.0,
                            vowel_ratio=rng.uniform(0.22, 0.65),
                            rare_char=rare,
                        ),
                        1.0, count=28,
                    )

    # 3. CamelCase brands / groups (NewJeans, iPhone, YouTube, TikTok, NextJS)
    for cap in (0.0, 1.0):
        for in_d in (0.0, 1.0):
            add(
                make_features(is_cap=cap, is_mid=rng.choice([0.0, 1.0]), is_camel=1.0, in_dict=in_d, common_exact=0.0, common_stem=0.0),
                1.0, count=45,
            )

    # 4. Honorific + capitalized name (even if name collides with a common word!)
    for mid in (0.0, 1.0):
        for common in (0.0, 1.0):
            add(make_features(is_cap=1.0, is_mid=mid, prev_hon=1.0, common_exact=common, common_stem=common), 1.0, count=40)
            add(make_features(is_cap=1.0, is_mid=mid, next_hon=1.0, common_exact=common, common_stem=common), 1.0, count=40)

    # 5. Digit-tagged product/model names (iPhone15, PS5, GOT7)
    add(make_features(is_cap=1.0, is_mid=1.0, is_camel=1.0, has_digit=1.0, in_dict=0.0), 1.0, count=40)
    add(make_features(is_cap=1.0, is_mid=0.0, is_acr=1.0, has_digit=1.0, in_dict=0.0), 1.0, count=40)

    # 6. Multi-word mid-sentence capitalized proper names (Shawn Mendes, Pak Hendrawan)
    for common in (0.0, 1.0):
        add(
            make_features(
                is_cap=1.0, is_mid=1.0, prev_cap=1.0, next_cap=0.0,
                indo_suf=rng.choice([0.0, 1.0]), common_exact=common, common_stem=common,
            ),
            1.0, count=25,
        )

    # === NEGATIVES (normal lyric words — NOT entities) ===
    # 1. Lowercase non-dict words anywhere (including rare lyric words not in common_words)
    for prep in (0.0, 1.0):
        for common in (0.0, 1.0):
            for rare in (0.0, 1.0):
                add(
                    make_features(
                        is_cap=0.0, is_mid=rng.choice([0.0, 1.0]), prev_prep=prep,
                        in_dict=0.0, common_exact=common, common_stem=common,
                        rare_char=rare,
                    ),
                    0.0, count=45,
                )

    # 2. Capitalized common words or common stems at START OR MID-LINE (Love, Running, Never, Twice, Solo, Drive, Official, Word)
    for mid in (0.0, 1.0):
        for prep in (0.0, 1.0):
            for rare in (0.0, 1.0):
                for common_exact, common_stem in ((1.0, 1.0), (0.0, 1.0)):
                    add(
                        make_features(
                            is_cap=1.0, is_mid=mid, prev_prep=prep,
                            in_dict=0.0, common_exact=common_exact, common_stem=common_stem,
                            title_line=0.0, allcaps_line=0.0,
                            rare_char=rare,
                        ),
                        0.0, count=55,
                    )

    # 3. Title-case / ALL-CAPS shouting lyric lines (non-dict words must NOT freeze)
    for common in (0.0, 1.0):
        add(make_features(is_cap=1.0, is_mid=1.0, in_dict=0.0, title_line=1.0, common_exact=common, common_stem=common), 0.0, count=80)
        add(make_features(is_cap=1.0, is_mid=1.0, in_dict=0.0, allcaps_line=1.0, common_exact=common, common_stem=common), 0.0, count=80)

    # 4. English pronoun "I" and contractions anywhere
    for mid in (0.0, 1.0):
        add(make_features(is_cap=1.0, is_mid=mid, pronoun_i=1.0, word_len_norm=0.07, common_exact=1.0, common_stem=1.0), 0.0, count=100)
        add(make_features(is_cap=1.0, is_mid=mid, dot_apos=1.0, contraction=1.0, common_exact=0.0, common_stem=0.0), 0.0, count=120)

    return np.array(xs, dtype=np.float32), np.array(ys, dtype=np.float32), groups


def train_and_export_ner() -> None:
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    common_words = load_common_words()
    ent_json = json.loads(ENTITIES_JSON_PATH.read_text(encoding="utf-8"))
    curated = set(
        ent_json["brands_objects"]
        + ent_json["artists_groups"]
        + ent_json["places"]
        + ent_json["person_names"]
        + ent_json["acronyms"]
    )

    X, y, groups = _generate_ner_dataset(42)
    pos_idx = [i for i in range(len(groups)) if y[i] == 1.0]
    neg_idx = [i for i in range(len(groups)) if y[i] == 0.0]
    shuffler = random.Random(42)
    shuffler.shuffle(pos_idx)
    shuffler.shuffle(neg_idx)
    p_split = int(len(pos_idx) * 0.85)
    n_split = int(len(neg_idx) * 0.85)
    tr_idx = np.array(pos_idx[:p_split] + neg_idx[:n_split], dtype=np.int64)
    va_idx = np.array(pos_idx[p_split:] + neg_idx[n_split:], dtype=np.int64)
    assert set(groups[i] for i in tr_idx).isdisjoint(set(groups[i] for i in va_idx))

    train_loader = DataLoader(
        TensorDataset(torch.from_numpy(X[tr_idx]), torch.from_numpy(y[tr_idx])),
        batch_size=64,
        shuffle=True,
    )
    val_x = torch.from_numpy(X[va_idx])
    val_y = torch.from_numpy(y[va_idx])

    model = EntityNerNet(FEATURE_DIM)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-4)
    bce = nn.BCELoss()

    for _ in range(35):
        model.train()
        for bx, by in train_loader:
            opt.zero_grad()
            loss = bce(model(bx), by)
            loss.backward()
            opt.step()

    model.eval()
    with torch.no_grad():
        preds = (model(val_x) >= 0.55).float()
        acc = float((preds == val_y).float().mean().item())
    print(f"[train_ner] Common words loaded: {len(common_words)} | Dataset: {len(X)} (pos={int(y.sum())}, neg={int((1-y).sum())})")
    print(f"[train_ner] Validation accuracy: {acc*100:.2f}%")

    # Real-world karaoke probe (no dict shortcut for unseen artists!)
    probes = [
        ("Gims", True, 0.0, 0.0, "unseen artist start"),
        ("Gims", True, 1.0, 0.0, "unseen artist mid"),
        ("Stromae", True, 0.0, 0.0, "unseen artist start"),
        ("Stromae", True, 1.0, 0.0, "unseen artist mid"),
        ("Indila", True, 0.0, 0.0, "unseen artist start"),
        ("Rammstein", True, 1.0, 0.0, "unseen band mid"),
        ("Laufey", True, 0.0, 0.0, "unseen artist start"),
        ("Bandcamp", True, 1.0, 1.0, "unseen brand after on"),
        ("Sapporo", True, 1.0, 0.0, "unseen city mid"),
        ("Love", False, 0.0, 0.0, "lyric start common"),
        ("Love", False, 1.0, 1.0, "mid-line after for"),
        ("Running", False, 0.0, 0.0, "lyric start common"),
        ("Dancing", False, 0.0, 0.0, "lyric start stem"),
        ("Never", False, 0.0, 0.0, "lyric start common"),
        ("Holding", False, 0.0, 0.0, "lyric start stem"),
        ("Someone", False, 0.0, 0.0, "lyric start common"),
        ("Maybe", False, 0.0, 0.0, "lyric start common"),
        ("Midnight", False, 0.0, 0.0, "lyric start lyric word"),
        ("Twice", False, 0.0, 0.0, "ambiguous common word"),
        ("Solo", False, 1.0, 0.0, "ambiguous common word"),
        ("Drive", False, 1.0, 0.0, "ambiguous common word"),
        ("Official", False, 1.0, 0.0, "ambiguous common word"),
        ("Word", False, 1.0, 0.0, "ambiguous common word"),
        ("Seventeen", False, 1.0, 0.0, "ambiguous number word"),
    ]
    print("\n=== Unseen Lexical NER Probes (raw ONNX, in_dict=0) ===")
    passed = 0
    with torch.no_grad():
        for word, exp, mid, prep, desc in probes:
            cl = word.lower()
            asc = strip_diacritics_lower(word)
            vr = sum(1 for c in asc if c in "aeiouy") / max(len(asc), 1)
            rare = 1.0 if (any(ord(c) > 127 for c in word) or any(c in "qxzjkw" for c in asc)) else 0.0
            feat = make_features(
                is_cap=1.0, is_mid=mid, prev_prep=prep, in_dict=0.0,
                word_len_norm=min(len(cl), 15) / 15.0,
                common_exact=1.0 if is_common_word(cl, common_words) else 0.0,
                common_stem=1.0 if is_common_stem(cl, common_words) else 0.0,
                vowel_ratio=vr, rare_char=rare,
            )
            p = float(model(torch.tensor([feat], dtype=torch.float32)).item())
            ok = (p >= 0.55) == exp
            if ok:
                passed += 1
            print(f"  {word:<11} ({desc:<22}) | exp={int(exp)} | p={p:.3f} | {'OK' if ok else 'MISS'}")
    print(f"[train_ner] Lexical probe accuracy: {passed}/{len(probes)}")
    assert passed == len(probes), f"Expected all probes to pass, got {passed}/{len(probes)}"

    out_path = REPO_ROOT / "apps" / "dugonginaja" / "public" / "models" / "entity_ner.onnx"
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

    size_kb = out_path.stat().st_size / 1024.0
    sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
    test_in = torch.randn((8, FEATURE_DIM), dtype=torch.float32)
    with torch.no_grad():
        pt_out = model(test_in).numpy()
    ort_out = sess.run(None, {"token_features": test_in.numpy()})[0]
    diff = float(np.max(np.abs(pt_out - ort_out)))
    print(f"[train_ner] Exported {out_path} ({size_kb:.1f} KB) | curated={len(curated)} | parity max_diff={diff:.2e}")
    assert size_kb <= 50.0, f"entity_ner.onnx exceeds 50 KB: {size_kb:.1f} KB"
    assert diff < 1e-4


if __name__ == "__main__":
    train_and_export_ner()
