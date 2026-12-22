"""Train a compact PyTorch Initialism vs Acronym Phonotactic Classifier
and export it to public/models/acronym_clf.onnx.

Predicts probability that an ALL-CAPS token (length 2-8 or dotted like U.S.A.)
should be spelled letter-by-letter (INITIALISM -> 1.0) rather than pronounced
as a single word (ACRONYM -> 0.0).
"""

from __future__ import annotations

import random
import re
from pathlib import Path
from typing import List, Set, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset
from wordfreq import top_n_list

FEATURE_DIM = 32

VALID_ONSETS: Set[str] = {
    "bl", "br", "ch", "cl", "cr", "dr", "dw", "fl", "fr", "gh", "gl", "gr",
    "kn", "ph", "pl", "pr", "qu", "sc", "sh", "sk", "sl", "sm", "sn", "sp",
    "st", "sw", "th", "tr", "tw", "wh", "wr",
}

VALID_CODAS: Set[str] = {
    "ch", "ck", "ct", "ft", "gh", "lb", "ld", "lf", "lk", "lm", "ln", "lp",
    "lt", "mp", "nd", "ng", "nk", "nt", "ph", "pt", "rb", "rc", "rd", "rf",
    "rk", "rl", "rm", "rn", "rp", "rs", "rt", "sh", "sk", "sp", "ss", "st",
    "th", "ll", "ff", "zz",
}

COMMON_BIGRAMS: Set[str] = {
    "th", "he", "in", "er", "an", "re", "on", "at", "en", "nd", "ti", "es",
    "or", "te", "of", "ed", "is", "it", "al", "ar", "st", "to", "nt", "ng",
    "se", "ha", "as", "ou", "io", "le", "ve", "co", "me", "de", "hi", "ri",
    "ro", "ic", "ne", "ea", "ra", "ce", "li", "ch", "ll", "be", "ma", "si",
    "om", "ur", "na", "sa", "ta", "la", "fo", "mo", "pi", "ra", "da", "su",
    "sc", "ba", "ca", "da", "fa", "ga", "ja", "ka", "pa", "va", "wa", "za",
    "lo", "so", "no", "go", "do", "po", "bo", "co", "mi", "ni", "fi", "vi",
    "wi", "di", "ki", "bi", "gi", "ci", "un", "op", "ec", "pe", "ke", "ge",
    "fe", "we", "ye", "ze", "am", "im", "em", "um", "ol", "el", "il", "ul",
    "ac", "ad", "ag", "ak", "ap", "et", "ot", "ut", "if", "ef", "of", "uf",
    "us", "os", "as", "cu", "bu", "lu", "mu", "nu", "pu", "ru", "tu", "sh",
    "tr", "pr", "br", "cr", "fr", "gr", "dr", "pl", "bl", "cl", "fl", "gl",
    "sl", "sp", "sw", "sk", "sm", "sn", "ck", "rt", "nt", "ns", "rs", "ts",
}

VOWELS = set("aeiou")


def extract_acronym_features(token: str) -> List[float]:
    """Extract 32 deterministic phonotactic and character-ngram features."""
    letters = re.sub(r"[^A-Za-z]", "", token).lower()
    n = len(letters)
    denom = float(max(n, 1))

    vowel_count = sum(1 for c in letters if c in VOWELS)
    y_count = sum(1 for c in letters if c == "y")

    max_cons_run = 0
    cur_cons = 0
    max_vowel_run = 0
    cur_vowel = 0
    vowel_groups = 0
    in_vowel_group = False

    for c in letters:
        if c in VOWELS:
            cur_vowel += 1
            cur_cons = 0
            if cur_vowel > max_vowel_run:
                max_vowel_run = cur_vowel
            if not in_vowel_group:
                vowel_groups += 1
                in_vowel_group = True
        else:
            cur_cons += 1
            cur_vowel = 0
            in_vowel_group = False
            if cur_cons > max_cons_run:
                max_cons_run = cur_cons

    cv_transitions = 0
    valid_bigrams = 0
    has_double_cons = False
    for i in range(max(0, n - 1)):
        a_v = letters[i] in VOWELS
        b_v = letters[i + 1] in VOWELS
        if a_v != b_v:
            cv_transitions += 1
        bg = letters[i : i + 2]
        if bg in COMMON_BIGRAMS:
            valid_bigrams += 1
        if not a_v and letters[i] == letters[i + 1]:
            has_double_cons = True

    invalid_onset = (
        1.0
        if (
            n >= 2
            and letters[0] not in VOWELS
            and letters[1] not in VOWELS
            and letters[:2] not in VALID_ONSETS
        )
        else 0.0
    )
    invalid_coda = (
        1.0
        if (
            n >= 2
            and letters[-1] not in VOWELS
            and letters[-2] not in VOWELS
            and letters[-2:] not in VALID_CODAS
        )
        else 0.0
    )

    feats: List[float] = [
        min(n, 8) / 8.0,
        1.0 if n == 2 else 0.0,
        1.0 if n == 3 else 0.0,
        1.0 if n >= 4 else 0.0,
        vowel_count / denom,
        (vowel_count + y_count) / denom,
        1.0 if vowel_count == 0 else 0.0,
        1.0 if vowel_count == 1 else 0.0,
        min(max_cons_run, 6) / 6.0,
        1.0 if max_cons_run >= 3 else 0.0,
        min(max_vowel_run, 4) / 4.0,
        1.0 if "." in token else 0.0,
        1.0 if any(c.isdigit() for c in token) else 0.0,
        1.0 if (n > 0 and letters[0] in VOWELS) else 0.0,
        1.0 if (n > 0 and letters[-1] in VOWELS) else 0.0,
        cv_transitions / float(max(n - 1, 1)),
        1.0 if any(c in "qxzjvw" for c in letters) else 0.0,
        invalid_onset,
        invalid_coda,
        valid_bigrams / float(max(n - 1, 1)),
        1.0 if has_double_cons else 0.0,
        1.0 if (n > 0 and letters[-1] in "xvcjq") else 0.0,
        min(vowel_groups, 4) / 4.0,
        (n - vowel_count) / denom,
    ]

    buckets = [0.0] * 8
    total_grams = 0
    for size in (2, 3):
        if n >= size:
            for i in range(n - size + 1):
                gram = letters[i : i + size]
                h = 0
                for ch in gram:
                    h = (h * 31 + ord(ch)) % 8
                buckets[h] += 1.0
                total_grams += 1

    norm_grams = float(max(total_grams, 1))
    feats.extend(b / norm_grams for b in buckets)
    assert len(feats) == FEATURE_DIM
    return feats


class AcronymClfNet(nn.Module):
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

    def forward(self, token_features: torch.Tensor) -> torch.Tensor:
        return torch.sigmoid(self.net(token_features)).squeeze(-1)


UNSEEN_INITIALISM_PROBES = [
    "ONNX", "MCP", "KGB", "HTTP", "XRP", "VFX", "SFX", "CRM", "SKU", "SOP",
]
UNSEEN_ACRONYM_PROBES = [
    "LORA", "DARPA", "SONAR", "FEMA", "SORA", "NOVA", "ECHO", "GIFT", "LOVE", "RUDE",
]
UNSEEN_PROBE_SET = set(UNSEEN_INITIALISM_PROBES + UNSEEN_ACRONYM_PROBES)


def _is_pronounceable_english_word(word: str) -> bool:
    if not re.fullmatch(r"[a-z]{3,7}", word):
        return False
    v_cnt = sum(1 for c in word if c in VOWELS)
    if v_cnt == 0:
        return False
    ratio = v_cnt / len(word)
    if ratio < 0.25 or ratio > 0.70:
        return False
    max_c = 0
    cur_c = 0
    for c in word:
        if c in VOWELS:
            cur_c = 0
        else:
            cur_c += 1
            if cur_c > max_c:
                max_c = cur_c
    return max_c <= 2


def _build_dataset(seed: int = 42) -> Tuple[np.ndarray, np.ndarray, List[str]]:
    rng = random.Random(seed)

    initialisms_raw = [
        "FBI", "CIA", "CEO", "CFO", "CTO", "COO", "CMO", "CIO", "HTML", "CSS",
        "HTTPS", "TCP", "UDP", "SSH", "FTP", "DNS", "VPN", "CDN", "SDK", "CLI",
        "GUI", "API", "URL", "URI", "USB", "CPU", "GPU", "TPU", "SSD", "HDD",
        "LED", "LCD", "PDF", "PNG", "JPG", "SVG", "CSV", "XML", "SQL", "JWT",
        "LLM", "RAG", "BTC", "ETH", "NFT", "KYC", "IPO", "ROI", "KPI", "MVP",
        "PRD", "SLA", "OKR", "QA", "UX", "UI", "AI", "ML", "NLP", "OMG", "TBH",
        "BTW", "IMO", "IMHO", "IDK", "IRL", "DM", "PM", "POV", "DIY", "FAQ",
        "FYI", "ASAP", "ETA", "RSVP", "ATM", "CCTV", "GPS", "SMS", "VIP", "USA",
        "UK", "UAE", "EU", "UN", "GDP", "MRI", "DNA", "RNA", "ICU", "TV", "DJ",
        "MC", "PC", "HR", "PR", "WTH", "WTF", "SMH", "NGL", "FYP", "OOTD",
        "NSFW", "TLDR", "LGTM", "AFK", "BRB", "WFH", "OOO", "PTO", "TBA", "TBD",
        "EOD", "KFC", "HBO", "IBM", "AMD", "BTS", "JYP", "NCT", "EXO", "TXT",
        "BMW", "VW", "NBA", "NFL", "PSG", "BBC", "CNN", "MTV", "ESPN", "UFC",
        "OST", "MV", "EP", "LP", "CD", "DVD", "WAV", "IMF", "WTO", "WHO",
        "U.S.A.", "U.K.", "P.S.", "A.I.", "U.N.", "D.C.", "M.D.", "P.H.D.",
        "B2B", "B2C", "C2C", "P2P", "4K", "8K", "3D", "2D", "5G", "4G", "H2O",
        "CO2", "K9", "MP3", "MP4", "M4A", "PS5", "PS4", "F1", "A1", "B1",
        "NRP", "KFC", "HSBC", "UPS", "DHL", "FedEx", "GDM", "RGB", "HSV", "CMYK",
        "UTF", "ASCII", "YAML", "TOML", "WSDL", "GRPC", "RPC", "ORM", "ODM",
        "XSS", "CSRF", "CORS", "TTL", "SSL", "TLS", "SMTP", "IMAP", "POP3",
        "NVME", "PCI", "PCIe", "HDMI", "VGA", "DVI", "BIOS", "UEFI", "MBR",
        "GPT", "NTFS", "EXT4", "APFS", "GNU", "BSD", "OSX", "IOS", "APK", "IPA",
        "NPM", "YARN", "PNPM", "PIP", "UV", "VENV", "ENV", "CFG", "TMP", "SRC",
        "PKG", "BIN", "LIB", "DOC", "PPT", "XLS", "TXT", "MD", "RST", "RTF",
        "PHP", "ASP", "JSP", "JSX", "TSX", "CSS3", "HTML5", "SVGZ", "TTF",
        "OTF", "WOFF", "EOT", "ICO", "BMP", "TIFF", "RAW", "PSD", "EPS", "AIFF",
        "FLAC", "OGG", "AAC", "MKV", "MOV", "AVI", "WMV", "FLV", "WEBM",
        "XLM", "ADA", "DOT", "SOL", "BNB", "TRX", "LTC", "BCH", "ZEC", "XMR",
        "VCS", "PR", "MR", "CI", "CD", "TDD", "BDD", "DDD", "MVC", "MVVM",
        "OOP", "FP", "DRY", "KISS", "YAGNI", "SOLID", "POSIX", "ANSI",
        # Karaoke, K-pop, chat, pop-culture & short vowel-bearing initialisms
        "LOL", "SOS", "RIP", "ROFL", "EDM", "TFW", "RNB", "BPM", "PV", "ITB",
        "UGM", "TMI", "ICYMI", "OMW", "IKR", "TBT", "TGIF", "GTG", "TTYL",
        "WYD", "HMU", "JK", "NVM", "BFF", "NPC", "OG", "GG", "VCR", "CGI",
        "SEO", "SEM", "ERP", "POS", "UFO", "HBO", "MTV", "NPR", "NBC", "CBS",
        "ABC", "FOX", "PBS", "ESPN", "BAP", "GOT", "EXID", "APINK", "OHMY",
        "DOD", "DOE", "DOJ", "DOT", "EPA", "FDA", "SEC", "IRS", "FCC", "FAA",
        "TSA", "DMV", "CDC", "NSA", "DEA", "ATF", "BOA", "AOL", "ATT", "SAP",
        "SAS", "AWS", "GCP", "OCI", "IBM", "AMD", "MSI", "HP", "LG", "GE",
        "BP", "GM", "EA", "UBI", "ID", "OK", "OP", "GGWP", "GLHF", "F2P",
        "P2W", "RPG", "FPS", "MMO", "MOBA", "OST", "DIY", "VIP", "POV", "ASAP",
        "IU", "DJ", "MC", "UI", "UX", "AI", "ML", "MV", "TV", "CD", "LP", "EP",
        "SM", "YG", "JYP", "BTS", "EXO", "NCT", "TXT", "SVT",
    ]

    # Synthetic consonant-only / awkward-cluster / dotted / digit initialisms
    cons = "bcdfghjklmnpqrstvwxz"
    for _ in range(180):
        ln = rng.choice([2, 3, 3, 4, 4, 5])
        tok = "".join(rng.choice(cons).upper() for _ in range(ln))
        initialisms_raw.append(tok)
    for _ in range(60):
        # Single awkward vowel or rare-cluster non-pronounceable codes (e.g. XVP, QBA, CTV, ZKX, OXX)
        patterns = [
            lambda: rng.choice("qxzjvw") + rng.choice(cons) + rng.choice("aeiou"),
            lambda: rng.choice("aeiou") + rng.choice(cons) + rng.choice("xqcjv"),
            lambda: rng.choice(cons) + rng.choice("aeiou") + rng.choice(cons) + rng.choice(cons) + rng.choice(cons),
            lambda: rng.choice(cons) + rng.choice("0123456789") + rng.choice(cons),
            lambda: ".".join(rng.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(rng.choice([2, 3]))) + ".",
        ]
        tok = rng.choice(patterns)().upper()
        initialisms_raw.append(tok)

    acronyms_raw = [
        "NASA", "NATO", "UNESCO", "UNICEF", "OPEC", "FOMO", "YOLO", "PIN",
        "RAM", "ROM", "SIM", "LASER", "RADAR", "SCUBA", "WIFI", "GIF", "JPEG",
        "MPEG", "BLOB", "BASH", "PERL", "LISP", "COBOL", "BASIC", "SWIFT",
        "DART", "RUST", "WASM", "CUDA", "BERT", "SPAM", "SWOT", "STEM", "MOOC",
        "AIDS", "SARS", "POTUS", "OSHA", "HIPAA", "NAFTA", "ASEAN", "BRICS",
        "NORAD", "CERN", "LIGO", "SAAS", "PAAS", "IAAS", "ACID", "CRUD", "MIME",
        "HELM", "KUBE", "NOVA", "APEX", "ECHO", "HALO", "AURA", "META", "OMNI",
        "FIFA", "IKEA", "LEGO", "ASICS", "SEGA", "ATARI", "CANON", "NIKON",
        "KODAK", "XEROX", "FEDEX", "RECAP", "MODEM", "CODEC", "PIXEL", "VOXEL",
        "LINUX", "REDIS", "MONGO", "KAFKA", "SPARK", "FLINK", "TORCH", "KERAS",
        "NUMPY", "SCIPY", "PANDAS", "FLASK", "DJANGO", "VITE", "ASTRO", "REMIX",
        "TANGO", "BRAVO", "DELTA", "ALPHA", "OMEGA", "SIGMA", "GAMMA", "ZETA",
        "KAPPA", "LAMBDA", "PRISM", "SOLAR", "LUNAR", "POLAR", "VORTEX", "NEXUS",
        "ORBIT", "PULSE", "SPARK", "QUEST", "CREST", "FROST", "BLAZE", "FLAME",
    ]

    # Remove accidental real words/acronyms from initialism pool and guarantee clean separation
    initialism_blocklist = {"KISS", "SOLID", "FOX", "GOT", "BOA", "SAP", "SAS", "OHMY", "APINK", "EXID", "UBI", "AM", "PM"}
    initialisms_raw = [t for t in initialisms_raw if t not in initialism_blocklist]

    # Add real pronounceable 3-7 letter words from wordfreq as uppercase acronym targets
    wf_words = top_n_list("en", 2500)
    added_wf = 0
    for w in wf_words:
        if _is_pronounceable_english_word(w):
            up = w.upper()
            if up not in UNSEEN_PROBE_SET:
                acronyms_raw.append(up)
                added_wf += 1
                if added_wf >= 260:
                    break

    # Exclude known short vowel-bearing initialisms from wordfreq acronym pool so labels never contradict
    init_upper_set = {t.strip().upper() for t in initialisms_raw}
    acronyms_raw = [t for t in acronyms_raw if t.strip().upper() not in init_upper_set]

    # Deduplicate cleanly and guarantee zero overlap with UNSEEN_PROBE_SET
    seen: Set[str] = set()
    records: List[Tuple[str, float]] = []

    for tok in initialisms_raw:
        t = tok.strip().upper()
        if not t or t in UNSEEN_PROBE_SET or t in seen:
            continue
        seen.add(t)
        records.append((t, 1.0))

    for tok in acronyms_raw:
        t = tok.strip().upper()
        if not t or t in UNSEEN_PROBE_SET or t in seen:
            continue
        seen.add(t)
        records.append((t, 0.0))

    xs = np.array([extract_acronym_features(t) for t, _ in records], dtype=np.float32)
    ys = np.array([y for _, y in records], dtype=np.float32)
    tokens = [t for t, _ in records]
    return xs, ys, tokens


def train_and_export_acronym() -> None:
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    X, y, tokens = _build_dataset(42)
    # Stratified held-out validation split (15% per class)
    init_indices = [i for i in range(len(tokens)) if y[i] == 1.0]
    acro_indices = [i for i in range(len(tokens)) if y[i] == 0.0]
    shuffler = random.Random(42)
    shuffler.shuffle(init_indices)
    shuffler.shuffle(acro_indices)
    i_split = int(len(init_indices) * 0.85)
    a_split = int(len(acro_indices) * 0.85)
    tr_idx = init_indices[:i_split] + acro_indices[:a_split]
    va_idx = init_indices[i_split:] + acro_indices[a_split:]

    assert set(tokens[i] for i in tr_idx).isdisjoint(set(tokens[i] for i in va_idx))
    assert set(tokens).isdisjoint(UNSEEN_PROBE_SET)

    # Stronger positive class weighting for short 2-4 letter initialisms to counter CVC word bias
    weights = np.array(
        [
            2.2 if (y[i] == 1.0 and 2 <= len(re.sub(r"[^A-Za-z]", "", tokens[i])) <= 4) else (1.3 if y[i] == 1.0 else 1.0)
            for i in range(len(tokens))
        ],
        dtype=np.float32,
    )

    train_loader = DataLoader(
        TensorDataset(
            torch.from_numpy(X[tr_idx]),
            torch.from_numpy(y[tr_idx]),
            torch.from_numpy(weights[tr_idx]),
        ),
        batch_size=32,
        shuffle=True,
    )
    val_x = torch.from_numpy(X[va_idx])
    val_y = torch.from_numpy(y[va_idx])

    model = AcronymClfNet()
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=2e-4)
    bce = nn.BCELoss(reduction="none")

    for _ in range(75):
        model.train()
        for bx, by, bw in train_loader:
            opt.zero_grad()
            loss = (bce(model(bx), by) * bw).mean()
            loss.backward()
            opt.step()

    model.eval()
    with torch.no_grad():
        val_probs = model(val_x)
        val_preds = (val_probs >= 0.5).float()
        val_acc = float((val_preds == val_y).float().mean().item())

    n_init = int((y == 1.0).sum())
    n_acro = int((y == 0.0).sum())
    print(
        f"[train_acronym] Dataset: {len(tokens)} unique tokens "
        f"({n_init} INITIALISM, {n_acro} ACRONYM) | "
        f"train={len(tr_idx)}, val={len(va_idx)}"
    )
    print(f"[train_acronym] Grouped validation accuracy: {val_acc*100:.2f}%")

    # Evaluate completely unseen held-out probes
    print("\n=== Held-Out Unseen Acronym/Initialism Probes ===")
    probe_passed = 0
    probe_total = len(UNSEEN_INITIALISM_PROBES) + len(UNSEEN_ACRONYM_PROBES)
    with torch.no_grad():
        for tok in UNSEEN_INITIALISM_PROBES:
            feat = torch.tensor([extract_acronym_features(tok)], dtype=torch.float32)
            p = float(model(feat).item())
            label = "INITIALISM" if p >= 0.5 else "ACRONYM"
            if label == "INITIALISM":
                probe_passed += 1
            print(f"  {tok:<8} -> {label:<10} (p_init={p:.3f}, expected=INITIALISM)")
        for tok in UNSEEN_ACRONYM_PROBES:
            feat = torch.tensor([extract_acronym_features(tok)], dtype=torch.float32)
            p = float(model(feat).item())
            label = "INITIALISM" if p >= 0.5 else "ACRONYM"
            if label == "ACRONYM":
                probe_passed += 1
            print(f"  {tok:<8} -> {label:<10} (p_init={p:.3f}, expected=ACRONYM)")

    print(f"[train_acronym] Unseen probes accuracy: {probe_passed}/{probe_total}")

    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "apps" / "dugonginaja" / "public" / "models" / "acronym_clf.onnx"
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
        output_names=["initialism_prob"],
        dynamic_axes={"token_features": {0: "batch"}, "initialism_prob": {0: "batch"}},
        dynamo=False,
    )

    onnx_m = onnx.load(str(out_path))
    onnx.checker.check_model(onnx_m)
    onnx.save_model(onnx_m, str(out_path), save_as_external_data=False)
    if ext.exists():
        ext.unlink()

    size_kb = out_path.stat().st_size / 1024.0
    sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
    test_in = torch.randn((16, FEATURE_DIM), dtype=torch.float32)
    with torch.no_grad():
        pt_out = model(test_in).numpy()
    ort_out = sess.run(None, {"token_features": test_in.numpy()})[0]
    diff = float(np.max(np.abs(pt_out - ort_out)))

    print(
        f"[train_acronym] Exported {out_path} ({size_kb:.1f} KB) | "
        f"parity max_diff={diff:.2e}"
    )
    assert size_kb <= 40.0, f"Model exceeds 40 KB: {size_kb:.1f} KB"
    assert diff < 1e-4, f"ONNX parity mismatch: {diff}"
    assert val_acc >= 0.85, f"Validation accuracy below 85%: {val_acc*100:.2f}%"


if __name__ == "__main__":
    train_and_export_acronym()
