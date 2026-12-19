"""Phoneme-to-Silver Monotonic Forced Aligner & Dataset Hygiene (Wave 4B-2).

Maps real `espeak-ng.js` IPA phoneme sequences to valid grapheme class sequences
in `GRAPHEME_VOCAB` (including empty string "" for silent letters, reductions,
and collapsed geminates), rejects anomalous/hallucinated Gemini silver entries,
enforces strict zero-overlap with `eval_multilang_gold.json`, and creates a
deterministic stratified internal validation split (~10% per language).

Usage:
    ml-training/.venv/bin/python ml-training/silver_aligner.py
"""

from __future__ import annotations

import collections
import json
import math
import random
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from phonology_data import (
    GRAPHEME_TO_ID,
    GRAPHEME_VOCAB,
    LANG_TO_ID,
    PHONEME_TO_ID,
    VOWEL_SET,
    _default_grapheme,
)

BASE_DIR = Path(__file__).resolve().parent
DATASETS_DIR = BASE_DIR / "datasets"
HELD_OUT_PATH = DATASETS_DIR / "eval_multilang_gold.json"
ESPEAK_CORPUS_PATH = DATASETS_DIR / "espeak_ipa_corpus.jsonl"
SILVER_CORPUS_PATH = DATASETS_DIR / "gemini_silver_corpus.jsonl"

ACTIVE_LATIN_LANGS = ("en-us", "en-gb", "fr-fr", "de", "es", "it")
_SORTED_PHONEME_KEYS = sorted(
    [k for k in PHONEME_TO_ID if not k.startswith("<")], key=len, reverse=True
)
_VOICE_TAG_RE = re.compile(r"\([a-zA-Z0-9_-]{1,12}\)")
_STRICT_LATIN_RE = re.compile(r"^[a-z]+$")


def normalize_word_nfc(word: str) -> str:
    return unicodedata.normalize("NFC", str(word)).strip().lower().replace("’", "'").replace("‘", "'")


def normalize_word_loose(word: str) -> str:
    decomposed = unicodedata.normalize("NFD", str(word)).lower()
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9']", "", stripped.replace("’", "'").replace("‘", "'"))


def load_held_out_sets(path: Path = HELD_OUT_PATH) -> Tuple[Set[Tuple[str, str]], Set[Tuple[str, str]], Set[Tuple[str, Tuple[str, ...]]]]:
    """Return (nfc_keys, loose_keys, phoneme_seq_keys) from strict held-out eval set."""
    rows = json.loads(path.read_text(encoding="utf-8"))
    nfc_keys: Set[Tuple[str, str]] = set()
    loose_keys: Set[Tuple[str, str]] = set()
    pseq_keys: Set[Tuple[str, Tuple[str, ...]]] = set()
    for r in rows:
        lang = str(r["lang"]).lower()
        word = str(r["word"])
        nfc_keys.add((lang, normalize_word_nfc(word)))
        loose_keys.add((lang, normalize_word_loose(word)))
        toks = parse_espeak_ipa(str(r["ipa"]))
        pseq_keys.add((lang, tuple(t[0] for t in toks)))
    return nfc_keys, loose_keys, pseq_keys


def parse_espeak_ipa(raw_ipa: str) -> List[Tuple[str, int, int, int]]:
    """Exact Python mirror of `src/lib/ml/ipa-parser.ts:parseIpaWord`.

    Returns list of `(phoneme, primary_stress, secondary_stress, boundary_pos)`.
    """
    if not raw_ipa:
        return []
    collapsed = (
        _VOICE_TAG_RE.sub("", raw_ipa)
        .replace("r_ɾ", "rː")
        .replace("rɾ", "rː")
    )
    chunks = [c for c in re.split(r"[_-]+", collapsed) if c]
    parsed: List[Tuple[str, int, int]] = []
    for chunk in chunks:
        clean = (
            _VOICE_TAG_RE.sub("", chunk)
            .replace("\u0361", "")
            .replace("\u035c", "")
            .replace("g", "ɡ")
            .replace(":", "ː")
            .replace("e̞", "e")
            .replace("o̞", "o")
            .replace("ä", "a")
            .replace("l\u0329", "əl")
            .replace("n\u0329", "ən")
            .replace("m\u0329", "əm")
            .replace("ᵝ", "")
            .strip()
        )
        if not clean:
            continue
        i = 0
        pending_ps = 0
        pending_ss = 0
        while i < len(clean):
            ch = clean[i]
            if ch == "ˈ":
                pending_ps = 1
                i += 1
                continue
            if ch == "ˌ":
                pending_ss = 1
                i += 1
                continue
            if ch in ".|":
                i += 1
                continue
            matched: Optional[str] = None
            for key in _SORTED_PHONEME_KEYS:
                if clean.startswith(key, i):
                    matched = key
                    break
            if matched is not None:
                parsed.append((matched, pending_ps, pending_ss))
                pending_ps = 0
                pending_ss = 0
                i += len(matched)
            else:
                code = ord(ch)
                if not (0x0300 <= code <= 0x036F) and "<UNK>" in PHONEME_TO_ID:
                    parsed.append(("<UNK>", pending_ps, pending_ss))
                    pending_ps = 0
                    pending_ss = 0
                i += 1

    n = len(parsed)
    return [
        (p, ps, ss, -1 if idx == 0 else (1 if idx == n - 1 else 0))
        for idx, (p, ps, ss) in enumerate(parsed)
    ]


# Principled alternative phoneme -> grapheme mappings (tier-1 plausible, tier-2 rare)
# Every grapheme string listed MUST belong to GRAPHEME_VOCAB.
_ALT_CANDIDATES: Dict[str, List[Tuple[str, float]]] = {
    # Vowels
    "i": [("i", 0.0), ("y", 0.8), ("e", 1.15)],
    "iː": [("i", 0.0), ("ie", 0.9)],
    "ɪ": [("i", 0.0), ("e", 0.85), ("", 1.25)],
    "e": [("e", 0.0), ("ei", 0.7), ("a", 1.2)],
    "eː": [("e", 0.0), ("ei", 0.8)],
    "ɛ": [("e", 0.0), ("a", 1.1)],
    "ɛː": [("e", 0.0), ("a", 1.15)],
    "æ": [("e", 0.0), ("a", 0.65)],
    "y": [("yu", 0.0), ("u", 0.75), ("i", 0.95)],
    "yː": [("yu", 0.0), ("u", 0.8), ("i", 0.95)],
    "ʏ": [("yu", 0.0), ("i", 0.75), ("u", 0.85)],
    "ø": [("eu", 0.0), ("e", 0.85), ("o", 1.1)],
    "øː": [("eu", 0.0), ("e", 0.85), ("o", 1.1)],
    "œ": [("eu", 0.0), ("e", 0.85), ("o", 1.1)],
    "œː": [("eu", 0.0), ("e", 0.85)],
    "a": [("a", 0.0), ("e", 1.1)],
    "aː": [("a", 0.0)],
    "ɐ": [("e", 0.0), ("a", 0.55), ("er", 0.65), ("r", 0.7), ("o", 1.05), ("", 1.2)],
    "ə": [("e", 0.0), ("a", 0.55), ("o", 0.65), ("i", 0.75), ("u", 0.75), ("", 0.8)],
    "ɚ": [("er", 0.0), ("e", 0.75), ("a", 1.15)],
    "ɜ": [("e", 0.0), ("er", 0.55)],
    "ɜː": [("e", 0.0), ("er", 0.45), ("u", 1.15)],
    "ᵻ": [("i", 0.0), ("e", 0.65), ("", 1.1)],
    "ʌ": [("a", 0.0), ("o", 0.65), ("u", 0.85), ("e", 0.95)],
    "ɑ": [("a", 0.0), ("o", 0.5)],
    "ɑː": [("a", 0.0), ("o", 0.5)],
    "u": [("u", 0.0), ("w", 0.85), ("o", 1.1)],
    "uː": [("u", 0.0), ("yu", 0.85), ("o", 1.15)],
    "ʊ": [("u", 0.0), ("o", 0.9)],
    "o": [("o", 0.0), ("u", 0.85), ("ow", 0.9)],
    "oː": [("o", 0.0), ("ow", 0.85)],
    "ɔ": [("o", 0.0), ("a", 1.1)],
    "ɔː": [("o", 0.0), ("a", 1.05), ("ow", 1.0)],
    "ɒ": [("o", 0.0), ("a", 0.7)],
    # French nasals
    "ɑ̃": [("ang", 0.0), ("an", 0.65), ("am", 1.4)],
    "ɛ̃": [("eng", 0.0), ("en", 0.65)],
    "ɔ̃": [("ong", 0.0), ("on", 0.65)],
    "œ̃": [("eng", 0.0), ("en", 0.65), ("eu", 1.15)],
    # Diphthongs
    "aɪ": [("ai", 0.0), ("ay", 0.5), ("a", 1.1)],
    "eɪ": [("ei", 0.0), ("e", 0.45), ("ey", 0.65), ("a", 1.15)],
    "ɔɪ": [("oi", 0.0), ("oy", 0.6)],
    "aʊ": [("au", 0.0), ("aw", 0.4), ("ou", 0.55), ("ow", 0.75)],
    "oʊ": [("o", 0.0), ("ow", 0.4), ("ou", 0.55)],
    "əʊ": [("o", 0.0), ("ow", 0.4), ("ou", 0.55)],
    "ɪə": [("ie", 0.0), ("i", 0.8), ("e", 0.95), ("er", 1.05)],
    "eə": [("e", 0.0), ("er", 0.75), ("a", 0.95)],
    "ʊə": [("ue", 0.0), ("u", 0.8), ("o", 1.1)],
    "ɔʏ": [("oi", 0.0)],
    "ɔø": [("oi", 0.0)],
    # Stops
    "p": [("p", 0.0), ("pp", 0.85)],
    "b": [("b", 0.0), ("p", 0.95)],
    "t": [("t", 0.0), ("tt", 0.85), ("", 1.35)],
    "d": [("d", 0.0), ("t", 0.65), ("j", 0.8), ("", 1.35)],
    "k": [("k", 0.0), ("kk", 0.85), ("g", 1.15)],
    "ɡ": [("g", 0.0), ("k", 0.85)],
    "ʔ": [("", 0.0)],
    # Geminates
    "pː": [("pp", 0.0), ("p", 0.5)],
    "bː": [("b", 0.0), ("bb", 1.4)],
    "tː": [("tt", 0.0), ("t", 0.5)],
    "dː": [("d", 0.0)],
    "kː": [("kk", 0.0), ("k", 0.5)],
    "ɡː": [("g", 0.0)],
    "sː": [("ss", 0.0), ("s", 0.5)],
    "zː": [("z", 0.0)],
    "fː": [("f", 0.0)],
    "vː": [("v", 0.0)],
    "lː": [("ll", 0.0), ("l", 0.5)],
    "mː": [("mm", 0.0), ("m", 0.5)],
    "nː": [("nn", 0.0), ("n", 0.5)],
    "rː": [("r", 0.0)],
    # Affricates
    "tʃ": [("c", 0.0), ("ts", 1.25)],
    "dʒ": [("j", 0.0), ("dj", 0.95)],
    "tʃː": [("cc", 0.0), ("c", 0.5)],
    "dʒː": [("j", 0.0), ("dj", 0.9)],
    "ts": [("ts", 0.0), ("z", 0.85), ("s", 1.1)],
    "dz": [("dz", 0.0), ("z", 0.8)],
    "tsː": [("ts", 0.0)],
    "dzː": [("dz", 0.0), ("z", 0.8)],
    "pf": [("pf", 0.0), ("f", 1.1)],
    # Fricatives
    "f": [("f", 0.0), ("ph", 1.15), ("v", 1.25)],
    "v": [("v", 0.0), ("f", 0.95), ("b", 1.1)],
    "β": [("b", 0.0)],
    "θ": [("t", 0.0), ("s", 0.55), ("th", 0.7)],
    "ð": [("d", 0.0), ("t", 0.75), ("", 1.4)],
    "s": [("s", 0.0), ("z", 0.75), ("ss", 0.85)],
    "z": [("z", 0.0), ("s", 0.55)],
    "ʃ": [("sy", 0.0), ("sh", 0.9)],
    "ʒ": [("z", 0.0), ("j", 0.6), ("sy", 1.15)],
    "ç": [("kh", 0.0), ("h", 0.8)],
    "x": [("kh", 0.0), ("h", 0.55)],
    "ɣ": [("g", 0.0), ("k", 1.2)],
    "χ": [("kh", 0.0), ("h", 0.8)],
    "ʁ": [("r", 0.0), ("", 1.25)],
    "h": [("h", 0.0), ("", 0.9)],
    "ɦ": [("h", 0.0)],
    # Nasals
    "m": [("m", 0.0), ("mm", 0.85)],
    "n": [("n", 0.0), ("nn", 0.85), ("ng", 1.05)],
    "ɲ": [("ny", 0.0)],
    "ŋ": [("ng", 0.0), ("n", 0.95)],
    # Liquids & Glides
    "l": [("l", 0.0), ("ll", 0.85), ("", 1.35)],
    "ɫ": [("l", 0.0), ("", 1.3)],
    "ʎ": [("ly", 0.0), ("l", 1.15)],
    "r": [("r", 0.0), ("", 1.2)],
    "ɾ": [("r", 0.0), ("d", 0.45), ("t", 0.75), ("", 1.1)],
    "ɹ": [("r", 0.0), ("", 0.9)],
    "ɻ": [("r", 0.0), ("", 0.9)],
    "ʀ": [("r", 0.0)],
    "j": [("y", 0.0), ("i", 0.45)],
    "w": [("w", 0.0), ("u", 0.45), ("", 1.2)],
    "ɥ": [("yu", 0.0), ("u", 0.7), ("w", 0.8)],
    "<UNK>": [("y", 0.4), ("", 1.0)],
}


def _candidate_costs(
    phoneme: str,
    lang: str,
    prev_p: str,
    next_p: str,
    boundary_pos: int,
    primary_stress: int,
) -> List[Tuple[str, float]]:
    default_g = _default_grapheme(phoneme, lang, prev_p, next_p, boundary_pos)
    costs: Dict[str, float] = {default_g: 0.0}

    for g, base_cost in _ALT_CANDIDATES.get(phoneme, []):
        if g not in GRAPHEME_TO_ID:
            continue
        adj = base_cost
        # Context-specific refinements
        if phoneme == "ɾ":
            if lang == "en-us" and g == "d":
                adj = 0.0
            elif lang == "en-us" and g == "t":
                adj = 0.65
            elif lang != "en-us" and g == "r":
                adj = 0.0
        elif phoneme == "θ" and lang == "es" and g == "s":
            adj = 0.0
        elif phoneme == "θ" and lang != "es" and g == "s":
            adj = 1.6  # discourage s for English th
        elif phoneme == "x" and lang == "es" and g == "h":
            adj = 0.0
        elif phoneme == "x" and lang != "es" and g == "h":
            adj = 1.2
        elif phoneme == "j" and lang == "es" and prev_p != "<BOS>" and prev_p not in VOWEL_SET:
            if g == "i":
                adj = 0.0
            elif g == "y":
                adj = 0.55
        elif phoneme == "w" and lang == "es" and prev_p != "<BOS>" and prev_p not in VOWEL_SET:
            if g == "u":
                adj = 0.0
            elif g == "w":
                adj = 0.5
        elif phoneme == "h" and lang in ("es", "fr-fr", "it") and g == "":
            adj = 0.0
        elif phoneme == "h" and lang in ("en-us", "en-gb", "de") and g == "":
            adj = 1.75
        elif phoneme == "ʁ" and lang == "fr-fr" and boundary_pos == 1 and g == "":
            adj = 0.8
        elif phoneme == "d" and lang == "en-gb" and next_p == "j" and g == "j":
            adj = 0.0
        elif phoneme == "j" and lang == "en-gb" and prev_p == "d" and g == "":
            adj = 0.0
        elif phoneme == "n" and lang in ("en-us", "en-gb", "de") and g == "ng":
            adj = 1.85
        elif phoneme == "s" and g == "ss":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "l" and g == "ll":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "n" and g == "nn":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "m" and g == "mm":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "t" and g == "tt":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "p" and g == "pp":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "k" and g == "kk":
            adj = 1.3 if lang != "it" else 0.75
        elif phoneme == "s" and g == "z" and lang in ("en-us", "en-gb"):
            adj = 0.55
        elif phoneme == "z" and g == "s" and lang in ("en-us", "en-gb"):
            adj = 0.55
        elif phoneme == "z" and g == "s" and lang in ("de", "it"):
            adj = 1.8  # reject orthographic German/Italian 's' spelling copy for /z/
        elif phoneme == "ʒ" and g == "j" and lang == "fr-fr":
            adj = 1.5  # keep French /ʒ/ consistent with Stage 1 'z' convention
        elif phoneme == "ŋ" and g == "n" and lang in ("es", "it") and next_p in ("k", "ɡ"):
            adj = 0.25  # Spanish/Italian 'ng'/'nk' orthographic-friendly reading (tengo, nunca)
        elif phoneme == "d" and g == "t" and lang == "de":
            adj = 0.5
        elif phoneme == "ɡ" and g == "k" and lang == "de" and boundary_pos == 1:
            adj = 0.5
        elif phoneme == "b" and g == "p" and lang == "de" and boundary_pos == 1:
            adj = 0.5
        elif phoneme == "eɪ" and g in ("e", "ei"):
            adj = 0.0 if g == default_g else 0.45
        elif phoneme == "oʊ" and g in ("o", "ow"):
            adj = 0.0 if g == default_g else 0.45
        elif phoneme == "əʊ" and g in ("o", "ow"):
            adj = 0.0 if g == default_g else 0.45
        elif phoneme == "aʊ" and g in ("au", "aw"):
            adj = 0.0 if g == default_g else 0.4
        elif phoneme == "aɪ" and g in ("ai", "ay"):
            adj = 0.0 if g == default_g else 0.5
        elif phoneme == "<UNK>" and lang == "es" and g == "y":
            adj = 0.0
        elif phoneme == "<UNK>" and lang != "es":
            adj = 1.8 if g != "" else 0.8
        # Geminate duplicate collapse: allow "" at modest cost when adjacent to same phoneme
        if g == "" and phoneme in ("l", "t", "p", "b", "k", "ɡ", "s", "z", "m", "n", "f", "v", "r", "ɾ", "ɲ", "j"):
            if prev_p == phoneme or next_p == phoneme:
                adj = 0.0 if (phoneme in ("ɲ", "j") and prev_p == phoneme) else (0.75 if lang == "it" else 0.45)
        # Never cheaply drop a stressed vowel
        if g == "" and phoneme in VOWEL_SET and primary_stress == 1:
            adj = 2.5

        if g not in costs or adj < costs[g]:
            costs[g] = adj

    # Also allow geminate duplicate collapse to "" even if not in _ALT_CANDIDATES
    if phoneme in ("l", "t", "p", "b", "k", "ɡ", "s", "z", "m", "n", "f", "v", "r", "ɾ", "ɲ", "j"):
        if prev_p == phoneme or next_p == phoneme:
            col_cost = 0.0 if (phoneme in ("ɲ", "j") and prev_p == phoneme) else (0.75 if lang == "it" else 0.45)
            if "" not in costs or col_cost < costs[""]:
                costs[""] = col_cost

    # Allow Italian/Latin single-letter geminates to match single letter in spelling only via tier-2
    return [(g, c) for g, c in costs.items() if g in GRAPHEME_TO_ID]


@dataclass
class AlignmentResult:
    ok: bool
    lang: str
    word: str
    ipa: str
    reading: str
    tokens: List[Tuple[str, int, int, int]]
    graphemes: List[str]
    total_cost: float
    norm_cost: float
    max_step_cost: float
    reason: str


def align_word_to_reading(
    lang: str,
    word: str,
    ipa: str,
    reading: str,
    max_norm_cost: float = 0.48,
    max_step_cost: float = 1.25,
) -> AlignmentResult:
    clean_reading = str(reading or "").strip().lower()
    if lang not in ACTIVE_LATIN_LANGS or lang not in LANG_TO_ID:
        return AlignmentResult(False, lang, word, ipa, clean_reading, [], [], math.inf, math.inf, math.inf, "bad_lang")
    if not clean_reading or not _STRICT_LATIN_RE.fullmatch(clean_reading):
        return AlignmentResult(False, lang, word, ipa, clean_reading, [], [], math.inf, math.inf, math.inf, "non_latin")

    tokens = parse_espeak_ipa(ipa)
    n = len(tokens)
    m = len(clean_reading)
    if n == 0:
        return AlignmentResult(False, lang, word, ipa, clean_reading, [], [], math.inf, math.inf, math.inf, "empty_ipa")

    # Sanity length ratio against phoneme length N (catches semantic translations & truncations)
    if m < max(1, int(math.floor(n * 0.45))) or m > max(4, int(math.ceil(n * 2.3))):
        return AlignmentResult(False, lang, word, ipa, clean_reading, tokens, [], math.inf, math.inf, math.inf, "length_ratio")

    # Forward monotonic DP: dp[i][j] = min cost aligning first i phonemes to clean_reading[:j]
    inf = 1e9
    dp = [[inf] * (m + 1) for _ in range(n + 1)]
    bp: List[List[Optional[Tuple[int, str, float]]]] = [[None] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = 0.0

    for i in range(n):
        p, ps, _ss, bpos = tokens[i]
        prev_p = "<BOS>" if i == 0 else tokens[i - 1][0]
        next_p = "<EOS>" if i == n - 1 else tokens[i + 1][0]
        cands = _candidate_costs(p, lang, prev_p, next_p, bpos, ps)
        row_cur = dp[i]
        row_nxt = dp[i + 1]
        bp_nxt = bp[i + 1]
        for j in range(m + 1):
            cur_cost = row_cur[j]
            if cur_cost >= inf:
                continue
            for g, sc in cands:
                if sc > max_step_cost:
                    continue
                gl = len(g)
                nj = j + gl
                if nj > m:
                    continue
                if gl > 0 and clean_reading[j:nj] != g:
                    continue
                new_cost = cur_cost + sc
                if new_cost < row_nxt[nj]:
                    row_nxt[nj] = new_cost
                    bp_nxt[nj] = (j, g, sc)

    final_cost = dp[n][m]
    if final_cost >= inf:
        return AlignmentResult(False, lang, word, ipa, clean_reading, tokens, [], math.inf, math.inf, math.inf, "unalignable")

    # Backtrack
    graphemes = [""] * n
    step_costs = [0.0] * n
    j = m
    for i in range(n, 0, -1):
        entry = bp[i][j]
        if entry is None:
            return AlignmentResult(False, lang, word, ipa, clean_reading, tokens, [], math.inf, math.inf, math.inf, "backtrack_fail")
        prev_j, g, sc = entry
        graphemes[i - 1] = g
        step_costs[i - 1] = sc
        j = prev_j

    assert "".join(graphemes) == clean_reading
    norm_cost = final_cost / max(n, 1)
    worst_step = max(step_costs) if step_costs else 0.0
    if norm_cost > max_norm_cost:
        return AlignmentResult(
            False, lang, word, ipa, clean_reading, tokens, graphemes, final_cost, norm_cost, worst_step, "high_cost"
        )
    # Reject single-word collapse where non-trivial word drops >50% of phonemes
    if n >= 4 and sum(1 for g in graphemes if g == "") > n // 2:
        return AlignmentResult(
            False, lang, word, ipa, clean_reading, tokens, graphemes, final_cost, norm_cost, worst_step, "excess_deletion"
        )

    return AlignmentResult(
        True, lang, word, ipa, clean_reading, tokens, graphemes, final_cost, norm_cost, worst_step, "ok"
    )


def load_clean_silver_and_split(
    silver_path: Path = SILVER_CORPUS_PATH,
    held_out_path: Path = HELD_OUT_PATH,
    val_ratio: float = 0.10,
    seed: int = 42,
    max_norm_cost: float = 0.48,
    max_step_cost: float = 1.25,
) -> Tuple[List[AlignmentResult], List[AlignmentResult], Dict[str, object]]:
    """Deduplicate, exclude held-out, align, filter anomalies, and create stratified train/val split."""
    nfc_ho, loose_ho, pseq_ho = load_held_out_sets(held_out_path)
    seen: Set[Tuple[str, str]] = set()

    stats_by_lang: Dict[str, Dict[str, object]] = {
        lang: {
            "raw": 0,
            "dedup_kept": 0,
            "held_out_dropped": 0,
            "accepted": 0,
            "rejected": 0,
            "reject_reasons": collections.Counter(),
        }
        for lang in ACTIVE_LATIN_LANGS
    }
    accepted_by_lang: Dict[str, List[AlignmentResult]] = {lang: [] for lang in ACTIVE_LATIN_LANGS}
    rejected_samples: List[Dict[str, object]] = []
    exact_default_matches = 0
    non_default_accepted = 0

    for line in silver_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        lang = str(row.get("lang") or "").lower()
        word = str(row.get("word") or "")
        ipa = str(row.get("ipa") or "")
        reading = str(row.get("reading") or "")
        if lang not in stats_by_lang:
            continue
        stats_by_lang[lang]["raw"] = int(stats_by_lang[lang]["raw"]) + 1

        nfc_key = (lang, normalize_word_nfc(word))
        loose_key = (lang, normalize_word_loose(word))
        if nfc_key in seen:
            continue
        seen.add(nfc_key)

        toks_check = parse_espeak_ipa(ipa)
        pseq_key = (lang, tuple(t[0] for t in toks_check))
        if nfc_key in nfc_ho or loose_key in loose_ho or pseq_key in pseq_ho:
            stats_by_lang[lang]["held_out_dropped"] = int(stats_by_lang[lang]["held_out_dropped"]) + 1
            continue

        stats_by_lang[lang]["dedup_kept"] = int(stats_by_lang[lang]["dedup_kept"]) + 1
        res = align_word_to_reading(
            lang, word, ipa, reading, max_norm_cost=max_norm_cost, max_step_cost=max_step_cost
        )
        if res.ok:
            stats_by_lang[lang]["accepted"] = int(stats_by_lang[lang]["accepted"]) + 1
            accepted_by_lang[lang].append(res)
            if res.total_cost == 0.0:
                exact_default_matches += 1
            else:
                non_default_accepted += 1
        else:
            stats_by_lang[lang]["rejected"] = int(stats_by_lang[lang]["rejected"]) + 1
            stats_by_lang[lang]["reject_reasons"][res.reason] += 1  # type: ignore[index]
            if len(rejected_samples) < 40:
                rejected_samples.append(
                    {
                        "lang": lang,
                        "word": word,
                        "ipa": ipa,
                        "reading": reading,
                        "reason": res.reason,
                        "norm_cost": None if math.isinf(res.norm_cost) else round(res.norm_cost, 3),
                    }
                )

    rng = random.Random(seed)
    silver_train: List[AlignmentResult] = []
    silver_val: List[AlignmentResult] = []
    for lang in ACTIVE_LATIN_LANGS:
        items = list(accepted_by_lang[lang])
        rng.shuffle(items)
        n_val = max(1, int(round(len(items) * val_ratio))) if items else 0
        silver_val.extend(items[:n_val])
        silver_train.extend(items[n_val:])

    # Final safety assertion: zero overlap among train, val, and held-out
    tr_keys = {(r.lang, normalize_word_nfc(r.word)) for r in silver_train}
    va_keys = {(r.lang, normalize_word_nfc(r.word)) for r in silver_val}
    assert tr_keys.isdisjoint(va_keys), "Train/val silver overlap!"
    assert tr_keys.isdisjoint(nfc_ho), "Held-out leaked into silver train!"
    assert va_keys.isdisjoint(nfc_ho), "Held-out leaked into silver val!"

    # Serialize stats cleanly
    clean_stats: Dict[str, object] = {}
    tot_raw = 0
    tot_acc = 0
    for lang in ACTIVE_LATIN_LANGS:
        s = stats_by_lang[lang]
        raw_n = int(s["raw"])
        acc_n = int(s["accepted"])
        tot_raw += raw_n
        tot_acc += acc_n
        clean_stats[lang] = {
            "raw": raw_n,
            "dedup_kept": int(s["dedup_kept"]),
            "held_out_dropped": int(s["held_out_dropped"]),
            "accepted": acc_n,
            "rejected": int(s["rejected"]),
            "pass_rate_pct": round((acc_n / max(raw_n, 1)) * 100.0, 1),
            "reject_reasons": dict(s["reject_reasons"]),  # type: ignore[arg-type]
        }

    summary: Dict[str, object] = {
        "total_raw": tot_raw,
        "total_accepted": tot_acc,
        "total_pass_rate_pct": round((tot_acc / max(tot_raw, 1)) * 100.0, 1),
        "exact_default_matches": exact_default_matches,
        "non_default_accepted": non_default_accepted,
        "silver_train_count": len(silver_train),
        "silver_val_count": len(silver_val),
        "per_lang": clean_stats,
        "rejected_samples": rejected_samples,
    }
    return silver_train, silver_val, summary


def main() -> None:
    silver_train, silver_val, summary = load_clean_silver_and_split()
    print(
        f"[silver_aligner] Total: {summary['total_accepted']}/{summary['total_raw']} "
        f"({summary['total_pass_rate_pct']}%) passed | "
        f"exact_default={summary['exact_default_matches']}, "
        f"non_default={summary['non_default_accepted']} | "
        f"train={summary['silver_train_count']}, val={summary['silver_val_count']}"
    )
    print("\n=== Per-Language Alignment Pass Rate ===")
    per_lang: Dict[str, Dict[str, object]] = summary["per_lang"]  # type: ignore[assignment]
    for lang in ACTIVE_LATIN_LANGS:
        s = per_lang[lang]
        print(
            f"  [{lang:<5}] {s['accepted']:>3}/{s['raw']:<3} ({s['pass_rate_pct']:>5.1f}%) "
            f"held_out_drop={s['held_out_dropped']} rej={s['rejected']} reasons={s['reject_reasons']}"
        )

    print("\n=== Sample Non-Default Accepted Alignments ===")
    non_def = [r for r in silver_train if r.total_cost > 0.0]
    by_lang: Dict[str, List[AlignmentResult]] = collections.defaultdict(list)
    for r in non_def:
        by_lang[r.lang].append(r)
    for lang in ACTIVE_LATIN_LANGS:
        print(f"  -- {lang} --")
        for r in by_lang[lang][:5]:
            pairs = " ".join(f"{t[0]}->{g or '∅'}" for t, g in zip(r.tokens, r.graphemes))
            print(f"    {r.word:<15} => {r.reading:<15} (cost={r.norm_cost:.2f}) [{pairs}]")

    print("\n=== Sample Rejected Entries ===")
    for item in summary["rejected_samples"][:25]:  # type: ignore[index]
        print(
            f"  [{item['lang']:<5}] {item['word']:<16} /{item['ipa']:<24}/ "
            f"-> {item['reading']:<15} ({item['reason']}, norm={item['norm_cost']})"
        )

    # Save audit summary inside ignored datasets/ folder
    out_summary = DATASETS_DIR / "silver_alignment_report.json"
    out_summary.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n[silver_aligner] Saved report -> {out_summary}")


if __name__ == "__main__":
    main()
