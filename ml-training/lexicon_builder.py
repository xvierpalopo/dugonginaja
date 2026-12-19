"""Build large-vocabulary cross-lingual IPA -> casual Indonesian training sequences
using open pronunciation lexicons (cmudict + wordfreq) across all 8 language accents.
"""

from __future__ import annotations

import re
from typing import Dict, List, Tuple

import cmudict
from wordfreq import top_n_list

from phonology_data import ARTICULATORY_FEATURES, LANGUAGES

# ARPAbet -> IPA mapping matching ARTICULATORY_FEATURES
ARPA_BASE_TO_IPA: Dict[str, str] = {
    "AA": "ɑː",
    "AE": "æ",
    "AH": "ʌ",
    "AO": "ɔː",
    "AW": "aʊ",
    "AY": "aɪ",
    "B": "b",
    "CH": "tʃ",
    "D": "d",
    "DH": "ð",
    "EH": "ɛ",
    "ER": "ɚ",
    "EY": "eɪ",
    "F": "f",
    "G": "ɡ",
    "HH": "h",
    "IH": "ɪ",
    "IY": "iː",
    "JH": "dʒ",
    "K": "k",
    "L": "l",
    "M": "m",
    "N": "n",
    "NG": "ŋ",
    "OW": "oʊ",
    "OY": "ɔɪ",
    "P": "p",
    "R": "ɹ",
    "S": "s",
    "SH": "ʃ",
    "T": "t",
    "TH": "θ",
    "UH": "ʊ",
    "UW": "uː",
    "V": "v",
    "W": "w",
    "Y": "j",
    "Z": "z",
    "ZH": "ʒ",
}

VOWEL_ARPA = {
    "AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"
}


def arpa_to_ipa_seq(
    phones: List[str], uk_mode: bool = False
) -> List[Tuple[str, int, int]]:
    """Convert a CMUdict ARPAbet phone list into (ipa, primary_stress, secondary_stress)."""
    raw: List[Tuple[str, int, int, str]] = []
    for p in phones:
        stress = -1
        base = p
        if p[-1] in ("0", "1", "2"):
            stress = int(p[-1])
            base = p[:-1]

        ps = 1 if stress == 1 else 0
        ss = 1 if stress == 2 else 0

        if base == "AH":
            ipa = "ə" if stress == 0 else "ʌ"
        elif base == "ER":
            ipa = "ɜː" if stress == 1 else "ɚ"
        elif uk_mode and base == "AO":
            ipa = "ɔː"
        elif uk_mode and base == "AA":
            ipa = "ɑː"
        elif uk_mode and base == "OW":
            ipa = "əʊ"
        else:
            ipa = ARPA_BASE_TO_IPA.get(base, "")

        if ipa and ipa in ARTICULATORY_FEATURES:
            raw.append((ipa, ps, ss, base))

    # Apply US intervocalic T/D flap -> /ɾ/ when following vowel is unstressed
    out: List[Tuple[str, int, int]] = []
    for i, (ipa, ps, ss, base) in enumerate(raw):
        if (
            not uk_mode
            and base in ("T", "D")
            and 0 < i < len(raw) - 1
            and raw[i - 1][3] in VOWEL_ARPA
            and raw[i + 1][3] in VOWEL_ARPA
            and raw[i + 1][1] == 0
        ):
            out.append(("ɾ", ps, ss))
        else:
            out.append((ipa, ps, ss))
    return out


# Lightweight G2P rules for generating real high-frequency word sequences from wordfreq
def _spanish_to_ipa(word: str) -> List[Tuple[str, int, int]]:
    w = word.lower()
    if not re.fullmatch(r"[a-záéíóúüñ]+", w):
        return []
    phones: List[str] = []
    i = 0
    while i < len(w):
        two = w[i : i + 2]
        ch = w[i]
        if two == "ch":
            phones.append("tʃ"); i += 2; continue
        if two == "ll":
            phones.append("ʎ"); i += 2; continue
        if two == "rr":
            phones.append("r"); i += 2; continue
        if two in ("qu", "gu") and i + 2 < len(w) and w[i + 2] in "eiéí":
            phones.append("k" if two == "qu" else "ɡ"); i += 2; continue
        if ch == "h":
            i += 1; continue
        if ch == "ñ":
            phones.append("ɲ"); i += 1; continue
        if ch == "j":
            phones.append("x"); i += 1; continue
        if ch == "g" and i + 1 < len(w) and w[i + 1] in "eiéí":
            phones.append("x"); i += 1; continue
        if ch == "c":
            phones.append("θ" if (i + 1 < len(w) and w[i + 1] in "eiéí") else "k"); i += 1; continue
        if ch == "z":
            phones.append("θ"); i += 1; continue
        if ch == "v":
            phones.append("b"); i += 1; continue
        if ch == "y":
            phones.append("i" if i == len(w) - 1 else "j"); i += 1; continue
        if ch == "r":
            phones.append("r" if i == 0 else "ɾ"); i += 1; continue
        mapping = {
            "a": "a", "á": "a", "e": "e", "é": "e", "i": "i", "í": "i",
            "o": "o", "ó": "o", "u": "u", "ú": "u", "ü": "u",
            "b": "b", "d": "d", "f": "f", "g": "ɡ", "k": "k", "l": "l",
            "m": "m", "n": "n", "p": "p", "s": "s", "t": "t", "w": "w", "x": "s",
        }
        if ch in mapping:
            phones.append(mapping[ch])
        i += 1
    return [(p, 1 if idx == max(0, len(phones) - 2) else 0, 0) for idx, p in enumerate(phones) if p in ARTICULATORY_FEATURES]


def _french_to_ipa(word: str) -> List[Tuple[str, int, int]]:
    w = word.lower()
    if not re.fullmatch(r"[a-zàâçèéêëîïôùûüœ]+", w):
        return []
    phones: List[str] = []
    i = 0
    while i < len(w):
        three = w[i : i + 3]
        two = w[i : i + 2]
        ch = w[i]
        if three == "eau":
            phones.append("o"); i += 3; continue
        if two in ("ou", "où"):
            phones.append("u"); i += 2; continue
        if two in ("au",):
            phones.append("o"); i += 2; continue
        if two in ("eu", "œu"):
            phones.append("ø"); i += 2; continue
        if two in ("ai", "ei"):
            phones.append("ɛ"); i += 2; continue
        if two == "oi":
            phones.extend(["w", "a"]); i += 2; continue
        if two == "ch":
            phones.append("ʃ"); i += 2; continue
        if two == "gn":
            phones.append("ɲ"); i += 2; continue
        if two == "ph":
            phones.append("f"); i += 2; continue
        if two in ("an", "am", "en", "em") and (i + 2 == len(w) or w[i + 2] not in "aeiouyàâèéêëîïôùûümn"):
            phones.append("ɑ̃"); i += 2; continue
        if two in ("on", "om") and (i + 2 == len(w) or w[i + 2] not in "aeiouyàâèéêëîïôùûümn"):
            phones.append("ɔ̃"); i += 2; continue
        if two in ("in", "im", "un", "yn") and (i + 2 == len(w) or w[i + 2] not in "aeiouyàâèéêëîïôùûümn"):
            phones.append("ɛ̃"); i += 2; continue
        if i == len(w) - 1 and ch in ("s", "t", "d", "p", "x", "z", "e"):
            i += 1; continue
        if ch == "h":
            i += 1; continue
        mapping = {
            "a": "a", "à": "a", "â": "ɑ", "é": "e", "è": "ɛ", "ê": "ɛ", "ë": "ɛ",
            "i": "i", "î": "i", "ï": "i", "o": "o", "ô": "o", "u": "y", "ù": "y", "û": "y",
            "ü": "y", "œ": "œ", "ç": "s", "b": "b", "c": "k", "d": "d", "f": "f",
            "g": "ɡ", "j": "ʒ", "k": "k", "l": "l", "m": "m", "n": "n", "p": "p",
            "q": "k", "r": "ʁ", "s": "s", "t": "t", "v": "v", "w": "w", "x": "k", "y": "j", "z": "z",
        }
        if ch == "c" and i + 1 < len(w) and w[i + 1] in "eiéèê":
            phones.append("s")
        elif ch == "g" and i + 1 < len(w) and w[i + 1] in "eiéèê":
            phones.append("ʒ")
        elif ch in mapping:
            phones.append(mapping[ch])
        i += 1
    return [(p, 1 if idx == len(phones) - 1 else 0, 0) for idx, p in enumerate(phones) if p in ARTICULATORY_FEATURES]


def _german_to_ipa(word: str) -> List[Tuple[str, int, int]]:
    w = word.lower()
    if not re.fullmatch(r"[a-zäöüß]+", w):
        return []
    phones: List[str] = []
    i = 0
    while i < len(w):
        three = w[i : i + 3]
        two = w[i : i + 2]
        ch = w[i]
        if three == "sch":
            phones.append("ʃ"); i += 3; continue
        if two == "ch":
            prev_back = i > 0 and w[i - 1] in "aou"
            phones.append("x" if prev_back else "ç"); i += 2; continue
        if two == "pf":
            phones.append("pf"); i += 2; continue
        if two in ("ei", "ai"):
            phones.append("aɪ"); i += 2; continue
        if two == "au":
            phones.append("aʊ"); i += 2; continue
        if two in ("eu", "äu"):
            phones.append("ɔʏ"); i += 2; continue
        if two == "ie":
            phones.append("iː"); i += 2; continue
        if two == "er" and i + 2 == len(w):
            phones.append("ɜ"); i += 2; continue
        if two == "ng":
            phones.append("ŋ"); i += 2; continue
        mapping = {
            "a": "a", "ä": "ɛ", "e": "eː", "i": "ɪ", "o": "oː", "ö": "øː",
            "u": "uː", "ü": "yː", "ß": "s", "b": "b", "c": "k", "d": "d",
            "f": "f", "g": "ɡ", "h": "h", "j": "j", "k": "k", "l": "l",
            "m": "m", "n": "n", "p": "p", "r": "ʁ", "s": "s", "t": "t",
            "v": "f", "w": "v", "z": "ts",
        }
        if ch in mapping:
            phones.append(mapping[ch])
        i += 1
    return [(p, 1 if idx == 0 else 0, 0) for idx, p in enumerate(phones) if p in ARTICULATORY_FEATURES]


def _italian_to_ipa(word: str) -> List[Tuple[str, int, int]]:
    w = word.lower()
    if not re.fullmatch(r"[a-zàèéìòóù]+", w):
        return []
    phones: List[str] = []
    i = 0
    while i < len(w):
        three = w[i : i + 3]
        two = w[i : i + 2]
        ch = w[i]
        if three == "gli":
            phones.extend(["ʎ", "i"]); i += 3; continue
        if two == "gn":
            phones.append("ɲ"); i += 2; continue
        if two in ("sc",) and i + 2 < len(w) and w[i + 2] in "eiéè":
            phones.append("ʃ"); i += 2; continue
        if two in ("ch", "gh"):
            phones.append("k" if two == "ch" else "ɡ"); i += 2; continue
        if two in ("cc", "kk", "tt", "pp", "ss", "ll", "mm", "nn", "rr", "zz"):
            gem_map = {
                "cc": "tʃː", "kk": "kː", "tt": "tː", "pp": "pː", "ss": "sː",
                "ll": "lː", "mm": "mː", "nn": "nː", "rr": "rː", "zz": "tsː",
            }
            phones.append(gem_map[two]); i += 2; continue
        if ch == "h":
            i += 1; continue
        mapping = {
            "a": "a", "à": "a", "e": "e", "è": "ɛ", "é": "e",
            "i": "i", "ì": "i", "o": "o", "ò": "ɔ", "ó": "o", "u": "u", "ù": "u",
            "b": "b", "c": "k", "d": "d", "f": "f", "g": "ɡ", "l": "l",
            "m": "m", "n": "n", "p": "p", "q": "k", "r": "r", "s": "s",
            "t": "t", "v": "v", "z": "ts",
        }
        if ch == "c" and i + 1 < len(w) and w[i + 1] in "eiéè":
            phones.append("tʃ")
        elif ch == "g" and i + 1 < len(w) and w[i + 1] in "eiéè":
            phones.append("dʒ")
        elif ch in mapping:
            phones.append(mapping[ch])
        i += 1
    return [(p, 1 if idx == max(0, len(phones) - 2) else 0, 0) for idx, p in enumerate(phones) if p in ARTICULATORY_FEATURES]


def _korean_to_ipa(word: str) -> List[Tuple[str, int, int]]:
    HANGUL_BASE = 0xAC00
    HANGUL_END = 0xD7A3
    INIS = ["k","k͈","n","t","t͈","ɾ","m","p","p͈","s","s͈","","tɕ","tɕ͈","tɕʰ","kʰ","tʰ","pʰ","h"]
    MEDS = ["a","ɛ","ja","jɛ","ʌ","e","jʌ","je","o","wa","wɛ","we","jo","u","wʌ","we","wi","ju","ɯ","ɯi","i"]
    FINS = ["","k̚","k̚","k̚","n","n","n","t̚","l","k̚","m","l","l","l","l","l","m","p̚","p̚","t̚","t̚","ŋ","t̚","t̚","k̚","t̚","p̚","t̚"]
    phones: List[str] = []
    for ch in word:
        code = ord(ch)
        if HANGUL_BASE <= code <= HANGUL_END:
            off = code - HANGUL_BASE
            ini = INIS[off // (21 * 28)]
            med = MEDS[(off % (21 * 28)) // 28]
            fin = FINS[off % 28]
            if ini:
                phones.append(ini)
            for m_ch in (med if med in ARTICULATORY_FEATURES else list(med)):
                if m_ch in ARTICULATORY_FEATURES:
                    phones.append(m_ch)
            if fin:
                phones.append(fin)
    return [(p, 0, 0) for p in phones if p in ARTICULATORY_FEATURES]


def build_open_lexicon_sequences(
    max_en_words: int = 9000,
    max_other_words: int = 2000,
    exclude_keys: set[Tuple[str, str]] | None = None,
) -> Dict[str, List[List[Tuple[str, int, int]]]]:
    """Build real word IPA sequences from cmudict + wordfreq across languages."""
    blocked = exclude_keys or set()
    sequences: Dict[str, List[List[Tuple[str, int, int]]]] = {lang: [] for lang in LANGUAGES}

    # 1. English (en-us & en-gb) from CMUdict filtered by wordfreq top English words
    cmu = cmudict.dict()
    top_en = top_n_list("en", max_en_words)
    for w in top_en:
        prons = cmu.get(w)
        if not prons:
            continue
        phones = prons[0]
        if ("en-us", w.lower()) not in blocked:
            seq_us = arpa_to_ipa_seq(phones, uk_mode=False)
            if seq_us:
                sequences["en-us"].append(seq_us)
        if ("en-gb", w.lower()) not in blocked:
            seq_gb = arpa_to_ipa_seq(phones, uk_mode=True)
            if seq_gb:
                sequences["en-gb"].append(seq_gb)

    # 2. High-frequency Spanish, French, German, Italian, Korean from wordfreq
    builders = {
        "es": ("es", _spanish_to_ipa),
        "fr-fr": ("fr", _french_to_ipa),
        "de": ("de", _german_to_ipa),
        "it": ("it", _italian_to_ipa),
        "ko": ("ko", _korean_to_ipa),
    }
    for lang_code, (wf_code, fn) in builders.items():
        for w in top_n_list(wf_code, max_other_words):
            if (lang_code, w.lower()) in blocked:
                continue
            seq = fn(w)
            if len(seq) >= 2:
                sequences[lang_code].append(seq)

    return sequences
