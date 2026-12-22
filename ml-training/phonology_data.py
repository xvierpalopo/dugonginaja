"""Linguistic feature tables, casual Indonesian ('Dugong') grapheme mappings,
and contextual training data.

Outputs strictly 26-letter lowercase ASCII Indonesian reading tokens ('a'-'z')
with zero diacritics, zero hyphens, and natural Indonesian speech smoothing.
"""

from __future__ import annotations

import random
from typing import Dict, List, Tuple

LANGUAGES: List[str] = ["es", "en-us", "en-gb", "fr-fr", "de", "it", "ko", "ja"]
LANG_TO_ID: Dict[str, int] = {code: idx for idx, code in enumerate(LANGUAGES)}

FEATURE_NAMES: List[str] = [
    "syllabic",
    "consonantal",
    "sonorant",
    "continuant",
    "delayed_release",
    "approximant",
    "tap_flap",
    "trill",
    "nasal",
    "voice",
    "spread_glottis",
    "constr_glottis",
    "labial",
    "round",
    "coronal",
    "anterior",
    "distributed",
    "dorsal",
    "high",
    "low",
    "back",
    "tense_long",
]

ARTICULATORY_FEATURES: Dict[str, List[float]] = {
    "<PAD>": [0.0] * 22,
    "<BOS>": [0.0] * 22,
    "<EOS>": [0.0] * 22,
    "<UNK>": [0.5] * 22,
    # --- Vowels (Front Unrounded) ---
    "i":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    "iː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1],
    "ɪ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0.7, 0, 0.1, 0],
    "e":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0.4],
    "eː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1],
    "ɛ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.3, 0, 0],
    "ɛː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.3, 0, 1],
    "æ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.8, 0, 0],
    # --- Vowels (Front Rounded) ---
    "y":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0],
    "yː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1],
    "ʏ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0.7, 0, 0.1, 0],
    "ø":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0.4],
    "øː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1],
    "œ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 0, 0],
    "œː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 0, 1],
    # --- Vowels (Central) ---
    "a":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0.3, 0],
    "aː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0.3, 1],
    "ɐ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.6, 0.5, 0],
    "ə":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.5, 0],
    "ɚ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0.5, 0.3],
    "ɜ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.2, 0.5, 0],
    "ɜː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.2, 0.5, 1],
    "ᵻ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0.8, 0, 0.5, 0],
    # --- Vowels (Back Unrounded) ---
    "ɯ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "ɯː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1],
    "ʌ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.4, 0.9, 0],
    "ɑ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0],
    "ɑː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1],
    # --- Vowels (Back Rounded) ---
    "u":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0],
    "uː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1],
    "ʊ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0.7, 0, 0.9, 0],
    "o":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0.4],
    "oː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1],
    "ɔ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 1, 0],
    "ɔː":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 1, 1],
    "ɒ":   [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0],
    # --- French Nasal Vowels ---
    "ɑ̃":  [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0.6],
    "ɛ̃":  [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.3, 0, 0.6],
    "ɔ̃":  [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 1, 0.6],
    "œ̃":  [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0.3, 0, 0.6],
    # --- Diphthongs ---
    "aɪ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0.5, 0.5, 0.2, 0.7],
    "eɪ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0.4, 0, 0, 0.7],
    "ɔɪ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0.6, 0, 0, 0, 1, 0.4, 0.2, 0.5, 0.7],
    "aʊ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0.6, 0, 0, 0, 1, 0.4, 0.5, 0.6, 0.7],
    "oʊ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0.4, 0, 1, 0.7],
    "əʊ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0.8, 0, 0, 0, 1, 0.4, 0, 0.7, 0.7],
    "ɪə":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0.6, 0, 0.2, 0.7],
    "eə":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.2, 0.2, 0.7],
    "ʊə":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0.7, 0, 0, 0, 1, 0.5, 0, 0.7, 0.7],
    "ɔʏ":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0.5, 0.2, 0.5, 0.7],
    "ɔø":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0.7, 0, 0, 0, 1, 0.5, 0.2, 0.5, 0.7],
    "ɯi":  [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0.5, 0.7],
    # --- Plain Stops ---
    "p":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "b":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "t":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "d":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "k":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "ɡ":   [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "ʔ":   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    # --- Korean Aspirated / Tense / Unreleased Stops ---
    "pʰ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0.3],
    "tʰ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0.3],
    "kʰ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0.3],
    "p͈":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "t͈":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "k͈":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1],
    "p̚":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "t̚":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "k̚":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    # --- Geminates ---
    "pː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "bː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "tː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "dː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "kː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1],
    "ɡː":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1],
    "sː":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "zː":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "ɕː":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1],
    "fː":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "vː":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "lː":  [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "mː":  [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    "nː":  [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "rː":  [0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    # --- Affricates ---
    "tʃ":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    "dʒ":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    "tʃː": [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1],
    "dʒː": [0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1],
    "tɕ":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "dʑ":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "tɕʰ": [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0.3],
    "tɕ͈": [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1],
    "tɕː": [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1],
    "ts":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "dz":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "tsː": [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "dzː": [0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "pf":  [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    # --- Fricatives ---
    "f":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "v":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "ɸ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0.1],
    "β":   [0, 1, 0, 1, 0, 0.5, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "θ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0],
    "ð":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0],
    "s":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "s͈":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
    "z":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "ʃ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    "ʒ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    "ɕ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "ɕ͈":  [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1],
    "ʑ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "ç":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    "x":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "ɣ":   [0, 1, 0, 1, 0, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "χ":   [0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
    "ʁ":   [0, 1, 0.5, 1, 0, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
    "h":   [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    "ɦ":   [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    # --- Nasals ---
    "m":   [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    "n":   [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "ɲ":   [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "ŋ":   [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    "ɴ":   [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
    # --- Liquids & Glides ---
    "l":   [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "ɫ":   [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0],
    "ʎ":   [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0],
    "r":   [0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0.5],
    "ɾ":   [0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0],
    "ɹ":   [0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    "ɻ":   [0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0.5, 0],
    "ʀ":   [0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0.5],
    "j":   [0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    "w":   [0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0],
    "ɥ":   [0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0],
    # --- Palatalized Japanese Onsets ---
    "kʲ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0.3, 0],
    "ɡʲ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0.3, 0],
    "pʲ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0],
    "bʲ":  [0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0],
    "mʲ":  [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0],
    "ɾʲ":  [0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0],
    "nʲ":  [0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0],
}

PHONEME_LIST: List[str] = list(ARTICULATORY_FEATURES.keys())
PHONEME_TO_ID: Dict[str, int] = {p: i for i, p in enumerate(PHONEME_LIST)}

VOWEL_PHONEMES: List[str] = [
    p for p, feat in ARTICULATORY_FEATURES.items() if feat[0] == 1.0
]

# Strictly 26-letter lowercase ASCII Indonesian reading graphemes (no diacritics, no hyphens)
GRAPHEME_VOCAB: List[str] = [
    "",
    "a", "i", "u", "e", "o",
    "eo", "eu", "er",
    "ai", "ay", "ei", "oi", "au", "aw", "ow", "ou", "ie", "ue",
    "yu", "ui",
    "ang", "ong", "on", "en", "eng",
    "p", "b", "t", "d", "k", "g",
    "c", "j", "f", "v", "s", "z", "sy", "h", "kh",
    "m", "n", "ny", "ng", "l", "ly", "r", "w", "y",
    "ts", "dz", "pf", "ph", "th", "ch",
    "pp", "tt", "kk", "ss", "cc", "ll", "mm", "nn",
    "ky", "gy", "py", "by", "my", "ry",
]
GRAPHEME_TO_ID: Dict[str, int] = {g: i for i, g in enumerate(GRAPHEME_VOCAB)}

FOREIGN_SOUND_METADATA: Dict[str, Tuple[float, str]] = {
    "θ":   (0.92, "Selipkan ujung lidah sedikit di antara gigi atas dan bawah, lalu hembuskan udara lembut."),
    "ð":   (0.88, "Tempelkan ujung lidah di antara gigi atas dan bawah sambil menggetarkan pita suara."),
    "y":   (0.86, "Bulatkan bibir seperti mengucap 'u', lalu ucapkan bunyi 'i'."),
    "yː":  (0.87, "Bulatkan bibir seperti 'u' dan tahan bunyi 'i' agak panjang."),
    "ʏ":   (0.82, "Bulatkan bibir sedikit sambil mengucap vokal 'i' pendek."),
    "ʁ":   (0.85, "Getarkan pangkal lidah di tenggorokan belakang dengan lembut."),
    "ʀ":   (0.85, "Getarkan anak tekak di tenggorokan belakang dengan lembut."),
    "ø":   (0.84, "Bulatkan bibir seperti 'o', lalu posisikan lidah untuk mengucap 'e'."),
    "øː":  (0.85, "Bulatkan bibir seperti 'o' dan tahan bunyi 'e'."),
    "œ":   (0.82, "Buka mulut agak lebar dengan bibir membulat lalu ucapkan 'e'."),
    "œː":  (0.83, "Pertahankan bibir membulat sambil menahan bunyi 'e'."),
    "ç":   (0.82, "Dekatkan tengah lidah ke langit-langit lalu hembuskan udara lembut."),
    "ɥ":   (0.80, "Luncurkan bunyi cepat antara 'y' dan 'w' dengan bibir membulat."),
    "ɑ̃":  (0.78, "Ucapkan 'a' sambil mengalirkan udara lewat hidung."),
    "ɛ̃":  (0.78, "Ucapkan 'e' sengau lewat hidung tanpa menutup langit-langit."),
    "ɔ̃":  (0.78, "Ucapkan 'o' sengau lewat hidung dengan bibir tetap membulat."),
    "œ̃":  (0.79, "Ucapkan 'e' dengan bibir membulat sambil mengalirkan suara lewat hidung."),
}

# Grounded casual Dugong examples across all 8 language codes
GOLD_WORDS: List[Tuple[str, List[Tuple[str, str, int, int]]]] = [
    # --- English US (Shawn Mendes "Treat You Better" + everyday speech) ---
    ("en-us", [("ɡ","g",0,0),("ɪ","i",1,0),("v","v",0,0)]),  # give -> giv
    ("en-us", [("m","m",0,0),("iː","i",0,1)]),  # me -> mi
    ("en-us", [("ɐ","e",0,0)]),  # a -> e
    ("en-us", [("s","s",0,0),("aɪ","ay",1,0),("n","n",0,0)]),  # sign -> sayn
    ("en-us", [("t","t",0,0),("eɪ","e",1,0),("k","k",0,0)]),  # take -> tek
    ("en-us", [("m","m",0,0),("aɪ","a",0,0)]),  # my -> ma (or mai)
    ("en-us", [("h","h",0,0),("æ","e",1,0),("n","n",0,0),("d","d",0,0)]),  # hand -> hend
    ("en-us", [("w","w",0,0),("iː","i",0,0),("l","l",0,0)]),  # we'll -> wil
    ("en-us", [("b","b",0,0),("iː","i",0,0)]),  # be -> bi
    ("en-us", [("f","f",0,0),("aɪ","ai",1,0),("n","n",0,0)]),  # fine -> fain
    ("en-us", [("p","p",0,0),("ɹ","r",0,0),("ɑː","o",1,0),("m","m",0,0),("ɪ","i",0,0),("s","s",0,0)]),  # promise -> promis
    ("en-us", [("aɪ","ai",0,0)]),  # I -> ai
    ("en-us", [("w","w",0,0),("oʊ","o",0,0),("n","n",0,0),("t","t",0,0)]),  # won't -> wont
    ("en-us", [("l","l",0,0),("ɛ","e",1,0),("t","t",0,0)]),  # let -> let
    ("en-us", [("j","y",0,0),("uː","u",0,0)]),  # you -> yu
    ("en-us", [("d","d",0,0),("aʊ","aw",1,0),("n","n",0,0)]),  # down -> dawn
    ("en-us", [("dʒ","j",0,0),("ʌ","e",1,0),("s","s",0,0),("t","t",0,0)]),  # just -> jes
    ("en-us", [("n","n",0,0),("oʊ","ow",1,0)]),  # know -> now
    ("en-us", [("ð","d",0,0),("æ","e",0,0),("t","t",0,0)]),  # that -> det
    ("en-us", [("d","d",0,0),("oʊ","o",1,0),("n","n",0,0),("t","t",0,0)]),  # don't -> dont
    ("en-us", [("h","h",0,0),("æ","e",0,0),("v","v",0,0)]),  # have -> hev
    ("en-us", [("t","t",0,0),("ə","u",0,0)]),  # to -> tu
    ("en-us", [("d","d",0,0),("uː","u",1,0)]),  # do -> du
    ("en-us", [("ð","d",0,0),("ɪ","i",0,0),("s","s",0,0)]),  # this -> dis
    ("en-us", [("ɐ","e",0,0),("l","l",0,0),("oʊ","o",1,0),("n","n",0,0)]),  # alone -> elon
    ("en-us", [("b","b",0,0),("ɪ","i",0,0),("k","k",0,0),("ʌ","o",1,0),("z","z",0,0)]),  # because -> bikoz
    ("en-us", [("k","k",0,0),("æ","e",0,0),("n","n",0,0)]),  # can -> ken
    ("en-us", [("t","t",0,0),("ɹ","r",0,0),("iː","i",1,0),("t","t",0,0)]),  # treat -> trit
    ("en-us", [("b","b",0,0),("ɛ","e",1,0),("ɾ","d",0,0),("ɚ","er",0,0)]),  # better -> beder
    ("en-us", [("ð","d",0,0),("ɐ","e",0,0),("n","n",0,0)]),  # than -> den
    ("en-us", [("h","h",0,0),("iː","i",0,0)]),  # he -> hi
    ("en-us", [("w","w",0,0),("ɔː","o",1,0),("ɾ","d",0,0),("ɚ","er",0,0)]),  # water -> woder
    ("en-us", [("θ","t",0,0),("ɹ","r",0,0),("uː","u",0,0)]),  # through -> tru
    ("en-us", [("ð","d",0,0),("ə","e",0,0)]),  # the -> de
    ("en-us", [("f","f",0,0),("ɑː","a",1,0),("ð","d",0,0),("ɚ","er",0,0)]),  # father -> fader
    ("en-us", [("ɹ","r",0,0),("ɪ","i",1,0),("θ","t",0,0),("m","m",0,0)]),  # rhythm -> ritm (post-smoothed)

    # --- English UK (en-gb) ---
    ("en-gb", [("ʃ","sy",0,0),("ɛ","e",1,0),("dʒ","j",0,0),("uː","u",0,0),("l","l",0,0)]),  # schedule -> syejul
    ("en-gb", [("b","b",0,0),("æ","e",1,0),("θ","t",0,0)]),  # bath -> bet
    ("en-gb", [("w","w",0,0),("ɔː","o",1,0),("t","t",0,0),("ə","e",0,0)]),  # water -> wote
    ("en-gb", [("b","b",0,0),("ɜː","e",1,0),("d","d",0,0)]),  # bird -> bed
    ("en-gb", [("h","h",0,0),("əʊ","o",1,0),("m","m",0,0)]),  # home -> hom
    ("en-gb", [("k","k",0,0),("ɒ","o",1,0),("f","f",0,0),("i","i",0,0)]),  # coffee -> kofi

    # --- French (fr-fr) ---
    ("fr-fr", [("b","b",0,0),("ɔ̃","ong",0,0),("ʒ","z",0,0),("u","u",1,0),("ʁ","r",0,0)]),  # bonjour -> bongzur
    ("fr-fr", [("ʒ","z",0,0),("ə","e",0,0)]),  # je -> ze
    ("fr-fr", [("t","t",0,0),("ɛ","e",1,0),("m","m",0,0)]),  # t'aime -> tem
    ("fr-fr", [("s","s",0,0),("y","yu",0,0),("i","i",0,1)]),  # suis -> syui
    ("fr-fr", [("ø","eu",0,0),("ʁ","r",0,0),("ø","eu",1,0)]),  # heureux -> eureu
    ("fr-fr", [("l","l",0,0),("y","yu",1,0),("n","n",0,0)]),  # lune -> lyun
    ("fr-fr", [("k","k",0,0),("œ","eu",1,0),("ʁ","r",0,0)]),  # cœur -> keur
    ("fr-fr", [("v","v",0,0),("ɛ̃","eng",1,0)]),  # vin -> veng
    ("fr-fr", [("b","b",0,0),("l","l",0,0),("ɑ̃","ang",1,0)]),  # blanc -> blang
    ("fr-fr", [("œ̃","eng",1,0)]),  # un -> eng
    ("fr-fr", [("m","m",0,0),("ɔ̃","ong",0,0),("t","t",0,0),("a","a",1,0),("ɲ","ny",0,0)]),  # montagne -> mongtany
    ("fr-fr", [("ʃ","sy",0,0),("o","o",0,0),("p","p",0,0),("ɛ̃","eng",1,0)]),  # Chopin -> Syopeng
    ("fr-fr", [("m","m",0,0),("a","a",0,0),("t","t",0,0),("ɛ̃","eng",1,0)]),  # matin -> mateng

    # --- Spanish (es) ---
    ("es", [("b","b",0,0),("w","w",0,0),("e","e",1,0),("n","n",0,0),("o","o",0,0),("s","s",0,0)]),  # buenos
    ("es", [("ð","d",0,0),("i","i",1,0),("a","a",0,0),("s","s",0,0)]),  # dias
    ("es", [("e","e",0,1),("s","s",0,0),("p","p",0,0),("a","a",0,0),("ɲ","ny",0,0),("o","o",1,0),("l","l",0,0)]),  # espanyol
    ("es", [("ɡ","g",0,0),("i","i",0,0),("t","t",0,0),("a","a",1,0),("r","r",0,0),("a","a",0,0)]),  # gitara
    ("es", [("p","p",0,0),("e","e",1,0),("r","r",0,0),("o","o",0,0)]),  # pero
    ("es", [("k","k",0,0),("a","a",1,0),("ʎ","ly",0,0),("e","e",0,0)]),  # kalye
    ("es", [("k","k",0,0),("o","o",0,1),("ɾ","r",0,0),("a","a",0,0),("θ","s",0,0),("o","o",1,0),("n","n",0,0)]),  # korason
    ("es", [("x","h",0,0),("e","e",1,0),("f","f",0,0),("e","e",0,0)]),  # jefe -> hefe
    ("es", [("x","h",0,0),("o","o",1,0),("ɾ","r",0,0),("x","h",0,0),("e","e",0,0)]),  # Jorge -> Horhe
    ("es", [("x","h",0,0),("w","w",0,0),("a","a",1,0),("n","n",0,0)]),  # Juan -> Huan
    ("es", [("x","h",0,0),("e","e",0,0),("n","n",0,0),("t","t",0,0),("e","e",1,0)]),  # gente -> hente

    # --- German (de) ---
    ("de", [("ʔ","",0,0),("yː","yu",0,1),("b","b",0,0),("ɜ","er",0,0)]),  # yuber
    ("de", [("ʃ","sy",0,0),("t","t",0,0),("ɾ","r",0,0),("ɑː","a",1,0),("s","s",0,0),("ə","e",0,0)]),  # sytrase
    ("de", [("ɪ","i",0,0),("ç","kh",0,0)]),  # ikh
    ("de", [("m","m",0,0),("œ","eu",1,0),("ç","kh",0,0),("t","t",0,0),("ə","e",0,0)]),  # meukhte
    ("de", [("ʃ","sy",0,0),("øː","eu",1,0),("n","n",0,0),("ə","e",0,0),("s","s",0,0)]),  # syeunes
    ("de", [("v","v",0,0),("a","a",1,0),("s","s",0,0),("ɜ","er",0,0)]),  # vaser
    ("de", [("ts","ts",0,0),("uː","u",1,0),("k","k",0,0)]),  # tsuk
    ("de", [("d","d",0,0),("ɔø","oi",1,0),("t","t",0,0),("ʃ","sy",0,0)]),  # Deutsch -> Doitsy
    ("de", [("ʃ","sy",0,0),("p","p",0,0),("ɾ","r",0,0),("ɛ","e",1,0),("ç","kh",0,0),("ə","e",0,0),("n","n",0,0)]),  # sprechen -> syprekhen

    # --- Italian (it) ---
    ("it", [("b","b",0,0),("ʊ","u",0,0),("o","o",0,0),("n","n",0,0),("dʒ","j",0,0),("ɔ","o",1,0),("r","r",0,0),("n","n",0,0),("o","o",0,0)]),  # buonjorno
    ("it", [("ɲ","ny",0,0),("ɔ","o",1,0),("kː","kk",0,0),("i","i",0,0)]),  # nyokki
    ("it", [("p","p",0,0),("j","y",0,0),("a","a",1,0),("tsː","ts",0,0),("a","a",0,0)]),  # pyatsa
    ("it", [("tʃ","c",0,0),("e","e",1,0),("n","n",0,0),("a","a",0,0)]),  # cena

    # --- Korean (ko) ---
    ("ko", [("a","a",0,0),("n","n",0,0),("ɲ","ny",0,0),("ʌ","eo",0,0),("ŋ","ng",0,0),("h","h",0,0),("a","a",0,0),("s","s",0,0),("e","e",0,0),("j","y",0,0),("o","o",0,0)]),  # annyeonghaseyo
    ("ko", [("p","p",0,0),("a","a",0,0),("n","n",0,0),("ɡ","g",0,0),("a","a",0,0),("p̚","p",0,0),("s͈","ss",0,0),("ɯ","eu",0,0),("m","m",0,0),("n","n",0,0),("i","i",0,0),("d","d",0,0),("a","a",0,0)]),  # pangapsseumnida
    ("ko", [("s","s",0,0),("a","a",0,0),("ɾ","r",0,0),("a","a",0,0),("ŋ","ng",0,0),("h","h",0,0),("ɛ","e",0,0)]),  # saranghe
    ("ko", [("o","o",0,0),("n","n",0,0),("ɯ","eu",0,0),("l","l",0,0)]),  # oneul
    ("ko", [("p","p",0,0),("a","a",0,0),("m","m",0,0)]),  # pam
    ("ko", [("s","s",0,0),("ʌ","eo",0,0),("u","u",0,0),("l","l",0,0)]),  # seoul
    ("ko", [("k","k",0,0),("a","a",0,0),("m","m",0,0),("s","s",0,0),("a","a",0,0),("h","h",0,0),("a","a",0,0),("m","m",0,0),("n","n",0,0),("i","i",0,0),("d","d",0,0),("a","a",0,0)]),  # kamsahamnida
    ("ko", [("h","h",0,0),("a","a",0,0),("k̚","k",0,0),("k͈","kk",0,0),("j","y",0,0),("o","o",0,0)]),  # hakkyo

    # --- Japanese (ja) ---
    ("ja", [("t","t",0,0),("oː","o",0,0),("kʲ","ky",0,0),("oː","o",0,0)]),  # tokyo
    ("ja", [("o","o",0,0),("h","h",0,0),("a","a",0,0),("j","y",0,0),("oː","o",0,0)]),  # ohayo
    ("ja", [("a","a",0,0),("ɾ","r",0,0),("i","i",0,0),("ɡ","g",0,0),("a","a",0,0),("t","t",0,0),("oː","o",0,0)]),  # arigato
    ("ja", [("k","k",0,0),("o","o",0,0),("nː","nn",0,0),("i","i",0,0),("tɕ","c",0,0),("i","i",0,0),("w","w",0,0),("a","a",0,0)]),  # konniciwa
    ("ja", [("ɸ","f",0,0),("ɯ","u",0,0),("dʑ","j",0,0),("i","i",0,0),("s","s",0,0),("a","a",0,0),("ɴ","ng",0,0)]),  # fujisang
    ("ja", [("s","s",0,0),("ɯ","u",0,0),("ɕ","sy",0,0),("i","i",0,0)]),  # susyi
    ("ja", [("ɕ","sy",0,0),("i","i",0,0),("ɴ","n",0,0),("k","k",0,0),("a","a",0,0),("ɴ","n",0,0),("s","s",0,0),("e","e",0,0),("ɴ","ng",0,0)]),  # syinkanseng
]


VOWEL_SET = set(VOWEL_PHONEMES)


def _default_grapheme(
    phoneme: str,
    lang: str,
    prev_p: str,
    next_p: str,
    boundary_pos: int,
) -> str:
    """Casual 'Dugong' Indonesian grapheme target using strictly 26 Latin letters (a-z).

    Tuned for real browser `espeak-ng.js` IPA output across `en-us`, `en-gb-x-rp`,
    `fr-fr`, `de`, `es`, `it`, plus `ko` and `ja`.
    """
    # Prevent duplicate 'r' when espeak-ng.js emits rhotic vowel followed by /ɹ/ or /r/ (e.g., ɚ_ɹ -> er)
    if phoneme in ("ɹ", "ɻ", "r", "ɾ") and prev_p in ("ɚ", "ɜː", "ɜ") and lang in ("en-us", "en-gb"):
        return ""
    # Collapse doubled multi-letter/affricate/glide phonemes (e.g., Italian ɲ_ɲ -> ny, not nyny)
    if phoneme in ("ɲ", "tʃ", "dʒ", "ts", "dz", "j") and prev_p == phoneme:
        return ""
    # British RP yod-coalescence from espeak-ng.js en-gb-x-rp (d_j -> j)
    if lang == "en-gb" and phoneme == "d" and next_p == "j":
        return "j"
    if lang == "en-gb" and phoneme == "j" and prev_p == "d":
        return ""
    # Spanish <UNK> in espeak_ipa_corpus.jsonl is 100% palatal /ʝ/ (ya, yo, mayor, proyecto, playa)
    if lang == "es" and phoneme == "<UNK>":
        return "y"
    # German diminutive/syllable-final devoicing before /ç/ (e.g., mädchen -> metkhen)
    if lang == "de" and phoneme == "d" and next_p == "ç":
        return "t"
    if phoneme == "ʌ":
        return "eo" if lang == "ko" else "a"
    if phoneme in ("ɯ", "ɯː"):
        return "eu" if lang == "ko" else "u"
    if phoneme in ("ɜː", "ɚ"):
        if lang == "en-gb" and phoneme == "ɚ":
            return "e"
        if lang == "en-gb" and phoneme == "ɜː":
            return "e"
        return "er" if lang == "en-us" else "e"
    if phoneme == "ɜ":
        return "er" if lang == "de" else "e"
    if phoneme == "ɐ":
        if lang == "de":
            if boundary_pos == 1:
                return "er"
            return "a" if prev_p == "<BOS>" else "r"
        return "e"
    if phoneme == "ð":
        return "d"
    if phoneme == "θ":
        return "s" if lang == "es" else "t"
    if phoneme == "ʒ":
        return "z"
    if phoneme == "ɾ":
        return "d" if lang == "en-us" else "r"
    if phoneme == "r":
        return "r"
    if phoneme in ("oʊ", "əʊ"):
        return "ow" if boundary_pos == 1 else "o"
    if phoneme == "eɪ":
        if boundary_pos == 1 or next_p not in VOWEL_SET:
            return "ei"
        return "e"
    if phoneme == "aʊ":
        return "aw" if (lang in ("en-us", "en-gb") and next_p in ("n", "m", "ŋ")) else "au"
    if phoneme in ("ɑː", "ɑ"):
        if lang == "en-gb":
            return "a"
        if lang == "en-us" and next_p in ("m", "p", "t", "k", "n", "d", "b", "ɡ", "s", "z"):
            return "o"
        return "a"
    if phoneme == "ɔ̃":
        return "ong"
    if phoneme in ("ɛ̃", "œ̃"):
        return "eng"
    if phoneme == "x":
        return "h" if lang == "es" else "kh"
    if phoneme == "ʔ":
        return ""
    if phoneme == "h":
        return "" if lang in ("es", "fr-fr", "it") else "h"
    if phoneme == "ɴ":
        return "ng" if boundary_pos == 1 else "n"
    if phoneme in ("y", "yː"):
        return "yu"
    if phoneme == "ʏ":
        if lang == "de":
            return "yu"
        return "yu" if prev_p in ("<BOS>", "f", "m", "b", "p") else "i"
    # Spanish post-consonantal glides (siempre, tiene, tiempo, cuando, bueno, fuego)
    if phoneme == "j" and prev_p != "<BOS>" and prev_p not in VOWEL_SET and lang == "es":
        return "i"
    if phoneme == "w" and prev_p != "<BOS>" and prev_p not in VOWEL_SET and lang == "es":
        return "u"
    # French nasal vowel /ɑ̃/
    if phoneme == "ɑ̃":
        return "ang"

    static_map: Dict[str, str] = {
        "<PAD>": "", "<BOS>": "", "<EOS>": "", "<UNK>": "",
        "i": "i", "iː": "i", "ɪ": "i", "ᵻ": "i",
        "e": "e", "eː": "e", "ɛ": "e", "ɛː": "e", "æ": "e",
        "ø": "eu", "øː": "eu", "œ": "eu", "œː": "eu",
        "a": "a", "aː": "a",
        "ə": "e",
        "u": "u", "uː": "u", "ʊ": "u",
        "o": "o", "oː": "o", "ɔ": "o", "ɔː": "o", "ɒ": "o",
        "ɑ̃": "ang", "ɛ̃": "eng", "œ̃": "eng",
        "aɪ": "ai", "ɔɪ": "oi",
        "ɪə": "ie", "eə": "e", "ʊə": "ue", "ɔʏ": "oi", "ɔø": "oi", "ɯi": "ui",
        "p": "p", "b": "b", "t": "t", "d": "d", "k": "k", "ɡ": "g",
        "pʰ": "ph", "tʰ": "th", "kʰ": "kh",
        "p͈": "pp", "t͈": "tt", "k͈": "kk", "s͈": "ss", "tɕ͈": "cc", "ɕ͈": "ss",
        "p̚": "p", "t̚": "t", "k̚": "k",
        "pː": "pp", "bː": "b", "tː": "tt", "dː": "d", "kː": "kk", "ɡː": "g",
        "sː": "ss", "zː": "z", "ɕː": "ss", "fː": "f", "vː": "v",
        "lː": "ll", "mː": "mm", "nː": "nn", "rː": "r",
        "tʃ": "c", "dʒ": "j", "tʃː": "cc", "dʒː": "j",
        "tɕ": "c", "dʑ": "j", "tɕʰ": "ch", "tɕː": "cc",
        "ts": "ts", "dz": "dz", "tsː": "ts", "dzː": "dz", "pf": "pf",
        "f": "f", "v": "v", "ɸ": "f", "β": "b",
        "s": "s", "z": "z", "ʃ": "sy", "ɕ": "sy", "ʑ": "j",
        "ç": "kh", "x": "kh", "ɣ": "g", "χ": "kh", "ʁ": "r", "ɦ": "h",
        "m": "m", "n": "n", "ɲ": "ny", "ŋ": "ng",
        "l": "l", "ɫ": "l", "ʎ": "ly",
        "ɹ": "r", "ɻ": "r", "ʀ": "r",
        "j": "y", "w": "w", "ɥ": "yu",
        "kʲ": "ky", "ɡʲ": "gy", "pʲ": "py", "bʲ": "by", "mʲ": "my", "ɾʲ": "ry", "nʲ": "ny",
    }
    return static_map.get(phoneme, "")


def _target_foreignness(phoneme: str, lang: str, boundary_pos: int) -> float:
    if phoneme in ("<PAD>", "<BOS>", "<EOS>", "<UNK>"):
        return 0.0
    if phoneme == "ð" and lang == "es":
        return 0.24
    if phoneme == "ʌ" and lang == "ko":
        return 0.54
    if phoneme == "ɯ" and lang == "ko":
        return 0.52
    if phoneme == "ɯ" and lang == "ja":
        return 0.28
    if phoneme == "ts" and boundary_pos == -1:
        return 0.55
    if phoneme in FOREIGN_SOUND_METADATA:
        return FOREIGN_SOUND_METADATA[phoneme][0]
    return 0.06


def build_window_feature(
    phoneme: str, primary_stress: int, secondary_stress: int, boundary_pos: int
) -> List[float]:
    art = ARTICULATORY_FEATURES.get(phoneme, ARTICULATORY_FEATURES["<UNK>"])
    return art + [float(primary_stress), float(secondary_stress), float(boundary_pos)]


def generate_dataset(seed: int = 42) -> Tuple[
    List[List[int]],
    List[List[List[float]]],
    List[int],
    List[int],
    List[float],
    List[str],
]:
    rng = random.Random(seed)
    all_window_ids: List[List[int]] = []
    all_window_feats: List[List[List[float]]] = []
    all_lang_ids: List[int] = []
    all_graph_targets: List[int] = []
    all_foreign_targets: List[float] = []
    all_group_keys: List[str] = []

    def add_sequence(
        lang: str,
        items: List[Tuple[str, str, int, int, float]],
        repeat: int = 1,
    ) -> None:
        lang_id = LANG_TO_ID[lang]
        group_key = f"{lang}:{'|'.join(t[0] for t in items)}"
        n = len(items)
        for _ in range(repeat):
            for idx in range(n):
                win_ids: List[int] = []
                win_feats: List[List[float]] = []
                for offset in (-2, -1, 0, 1, 2):
                    pos = idx + offset
                    if pos < 0:
                        tok = "<BOS>" if pos == -1 else "<PAD>"
                        ps, ss, bp = 0, 0, -1
                    elif pos >= n:
                        tok = "<EOS>" if pos == n else "<PAD>"
                        ps, ss, bp = 0, 0, 1
                    else:
                        tok, _, ps, ss, _ = items[pos]
                        bp = -1 if pos == 0 else (1 if pos == n - 1 else 0)
                    win_ids.append(PHONEME_TO_ID.get(tok, PHONEME_TO_ID["<UNK>"]))
                    win_feats.append(build_window_feature(tok, ps, ss, bp))

                _, target_g, _, _, target_f = items[idx]
                all_window_ids.append(win_ids)
                all_window_feats.append(win_feats)
                all_lang_ids.append(lang_id)
                all_graph_targets.append(GRAPHEME_TO_ID[target_g])
                all_foreign_targets.append(target_f)
                all_group_keys.append(group_key)

    for lang, seq in GOLD_WORDS:
        enriched: List[Tuple[str, str, int, int, float]] = []
        n = len(seq)
        for i, (p, g, ps, ss) in enumerate(seq):
            bp = -1 if i == 0 else (1 if i == n - 1 else 0)
            enriched.append((p, g, ps, ss, _target_foreignness(p, lang, bp)))
        add_sequence(lang, enriched, repeat=14)

    lang_consonants: Dict[str, List[str]] = {
        "es":    ["p","b","t","d","k","ɡ","f","θ","s","x","tʃ","m","n","ɲ","l","ʎ","ɾ","r","β","ð","ɣ","w","j"],
        "en-us": ["p","b","t","d","k","ɡ","f","v","θ","ð","s","z","ʃ","ʒ","h","tʃ","dʒ","m","n","ŋ","l","ɫ","ɹ","ɾ","w","j"],
        "en-gb": ["p","b","t","d","k","ɡ","f","v","θ","ð","s","z","ʃ","ʒ","h","tʃ","dʒ","m","n","ŋ","l","ɫ","ɹ","w","j"],
        "fr-fr": ["p","b","t","d","k","ɡ","f","v","s","z","ʃ","ʒ","m","n","ɲ","l","ʁ","w","j","ɥ"],
        "de":    ["p","b","t","d","k","ɡ","ʔ","f","v","s","z","ʃ","ç","x","h","pf","ts","tʃ","m","n","ŋ","l","ɾ","ʁ","j"],
        "it":    ["p","b","t","d","k","ɡ","f","v","s","z","ʃ","tʃ","dʒ","ts","dz","m","n","ɲ","l","ʎ","r","ɾ","pː","tː","kː","sː","lː","mː","nː","rː","tsː","dzː","tʃː","dʒː","w","j"],
        "ko":    ["p","b","t","d","k","ɡ","pʰ","tʰ","kʰ","p͈","t͈","k͈","s","s͈","ɕ","ɕ͈","tɕ","dʑ","tɕʰ","tɕ͈","h","m","n","ɲ","ŋ","l","ɾ","p̚","t̚","k̚","w","j"],
        "ja":    ["p","b","t","d","k","ɡ","s","z","ɕ","ʑ","tɕ","dʑ","ts","ɸ","h","m","n","ɲ","ŋ","ɴ","ɾ","w","j","kʲ","ɡʲ","pʲ","bʲ","mʲ","ɾʲ","pː","tː","kː","sː","ɕː","tɕː"],
    }
    lang_vowels: Dict[str, List[str]] = {
        "es":    ["a","e","ɛ","i","o","u"],
        "en-us": ["iː","ɪ","ɛ","æ","ɑː","ɔː","ʊ","uː","ʌ","ə","ɚ","ɜː","ɐ","aɪ","eɪ","ɔɪ","aʊ","oʊ"],
        "en-gb": ["iː","ɪ","ɛ","æ","ɑː","ɒ","ɔː","ʊ","uː","ʌ","ə","ɜː","ɐ","aɪ","eɪ","ɔɪ","aʊ","əʊ","ɪə","eə","ʊə"],
        "fr-fr": ["i","e","ɛ","a","ɑ","ɔ","o","u","y","ø","œ","ə","ɑ̃","ɛ̃","ɔ̃","œ̃"],
        "de":    ["iː","ɪ","eː","ɛ","ɛː","a","aː","oː","ɔ","uː","ʊ","yː","ʏ","øː","œ","ə","ɜ","ɐ","aɪ","aʊ","ɔʏ"],
        "it":    ["i","e","ɛ","a","ɔ","o","u","ʊ"],
        "ko":    ["a","ʌ","o","u","ɯ","i","e","ɛ","ɯi"],
        "ja":    ["a","aː","i","iː","ɯ","ɯː","e","eː","o","oː"],
    }

    for lang in LANGUAGES:
        cons = lang_consonants[lang]
        vows = lang_vowels[lang]
        for target_iter in range(540):
            num_sylls = rng.choice([1, 2, 2, 3, 3, 4])
            stressed_syll = rng.randrange(num_sylls)
            raw_seq: List[Tuple[str, int, int]] = []
            for s_idx in range(num_sylls):
                ps = 1 if (s_idx == stressed_syll and lang not in ("ko", "ja")) else 0
                ss = 1 if (s_idx != stressed_syll and num_sylls >= 3 and rng.random() < 0.25) else 0
                if rng.random() < 0.85:
                    c1 = cons[target_iter % len(cons)] if s_idx == 0 else rng.choice(cons)
                    if c1 in ("p̚", "t̚", "k̚", "ɴ") or c1.endswith("ː"):
                        c1 = rng.choice([c for c in cons if c not in ("p̚", "t̚", "k̚", "ɴ") and not c.endswith("ː")])
                    raw_seq.append((c1, 0, 0))
                    if rng.random() < 0.16 and lang in ("es", "en-us", "en-gb", "fr-fr", "de", "it"):
                        c2 = rng.choice(["l", "ɾ", "ɹ", "ʁ", "w", "j"])
                        if c2 in cons:
                            raw_seq.append((c2, 0, 0))
                v = vows[target_iter % len(vows)] if s_idx == 0 else rng.choice(vows)
                raw_seq.append((v, ps, ss))
                if rng.random() < 0.42:
                    if lang == "ja":
                        coda = rng.choice(["ɴ", "t̚"] if "t̚" in cons else ["ɴ"])
                    elif lang == "ko":
                        coda = rng.choice(["m", "n", "ŋ", "l", "p̚", "t̚", "k̚"])
                    else:
                        coda = rng.choice([c for c in cons if not c.endswith("ː") and c not in ("ʔ", "h")])
                    raw_seq.append((coda, 0, 0))

            seq_len = len(raw_seq)
            enriched_syn: List[Tuple[str, str, int, int, float]] = []
            for i, (p, ps, ss) in enumerate(raw_seq):
                prev_p = "<BOS>" if i == 0 else raw_seq[i - 1][0]
                next_p = "<EOS>" if i == seq_len - 1 else raw_seq[i + 1][0]
                bp = -1 if i == 0 else (1 if i == seq_len - 1 else 0)
                g = _default_grapheme(p, lang, prev_p, next_p, bp)
                f = _target_foreignness(p, lang, bp)
                enriched_syn.append((p, g, ps, ss, f))
            add_sequence(lang, enriched_syn, repeat=1)

    # 3. Real high-frequency lexicon sequences from CMUdict + wordfreq (strict held-out blocked)
    held_out_keys = _load_held_out_eval_words()
    try:
        from lexicon_builder import build_open_lexicon_sequences

        lexicon_seqs = build_open_lexicon_sequences(
            max_en_words=8000, max_other_words=1800, exclude_keys=held_out_keys
        )
        for lang, word_seqs in lexicon_seqs.items():
            for raw_seq in word_seqs:
                seq_len = len(raw_seq)
                enriched_lex: List[Tuple[str, str, int, int, float]] = []
                for i, (p, ps, ss) in enumerate(raw_seq):
                    prev_p = "<BOS>" if i == 0 else raw_seq[i - 1][0]
                    next_p = "<EOS>" if i == seq_len - 1 else raw_seq[i + 1][0]
                    bp = -1 if i == 0 else (1 if i == seq_len - 1 else 0)
                    g = _default_grapheme(p, lang, prev_p, next_p, bp)
                    f = _target_foreignness(p, lang, bp)
                    enriched_lex.append((p, g, ps, ss, f))
                add_sequence(lang, enriched_lex, repeat=1)
    except ImportError:
        pass

    # 4. Dual-Source Harvested Lyric Sequences (Gold/Approved OCR + LRCLIB seeds)
    _add_dual_source_sequences(add_sequence)

    return (
        all_window_ids,
        all_window_feats,
        all_lang_ids,
        all_graph_targets,
        all_foreign_targets,
        all_group_keys,
    )


def _load_held_out_eval_words() -> set[Tuple[str, str]]:
    """Load strictly held-out `(lang, word)` entries from eval_multilang_gold.json."""
    import json
    from pathlib import Path

    eval_path = Path(__file__).resolve().parent / "datasets" / "eval_multilang_gold.json"
    if not eval_path.exists():
        return set()
    try:
        rows = json.loads(eval_path.read_text(encoding="utf-8"))
        return {(str(r["lang"]).lower(), str(r["word"]).lower()) for r in rows}
    except Exception:
        return set()


def _add_dual_source_sequences(add_sequence: Any) -> None:
    """Ingest gold_verified, approved review_queue, and cached LRCLIB seed words."""
    import json
    import re
    from pathlib import Path

    base_dir = Path(__file__).resolve().parent
    datasets_dir = base_dir / "datasets"
    lrclib_dir = base_dir / ".cache" / "lrclib"
    seeds_path = base_dir / "seed_songs.json"
    held_out = _load_held_out_eval_words()

    try:
        import cmudict as _cmu_mod
        from lexicon_builder import (
            _french_to_ipa,
            _german_to_ipa,
            _italian_to_ipa,
            _spanish_to_ipa,
            arpa_to_ipa_seq,
        )
        from teachers import _slugify, korean_word_to_ipa_seq
    except ImportError:
        return

    cmu_map = _cmu_mod.dict()
    euro_fns = {
        "es": _spanish_to_ipa,
        "fr-fr": _french_to_ipa,
        "de": _german_to_ipa,
        "it": _italian_to_ipa,
    }
    hangul_re = re.compile(r"[\uAC00-\uD7AF]+")
    latin_re = re.compile(r"[A-Za-z'’]+")
    seen_words: set[Tuple[str, str]] = set()
    gold_count = 0
    seed_count = 0

    def emit_word(lang: str, raw_seq: List[Tuple[str, int, int]], repeat: int) -> bool:
        if not raw_seq or lang not in LANG_TO_ID:
            return False
        seq_len = len(raw_seq)
        enriched: List[Tuple[str, str, int, int, float]] = []
        for i, (p, ps, ss) in enumerate(raw_seq):
            if p not in ARTICULATORY_FEATURES:
                return False
            prev_p = "<BOS>" if i == 0 else raw_seq[i - 1][0]
            next_p = "<EOS>" if i == seq_len - 1 else raw_seq[i + 1][0]
            bp = -1 if i == 0 else (1 if i == seq_len - 1 else 0)
            g = _default_grapheme(p, lang, prev_p, next_p, bp)
            if g not in GRAPHEME_TO_ID:
                return False
            f = _target_foreignness(p, lang, bp)
            enriched.append((p, g, ps, ss, f))
        add_sequence(lang, enriched, repeat=repeat)
        return True

    def ingest_line(text: str, lang_hint: str, repeat: int, limit_flag: bool = False) -> int:
        added = 0
        for hw in hangul_re.findall(text):
            if limit_flag and seed_count + added >= 2500:
                return added
            key = ("ko", hw)
            if key in seen_words:
                continue
            seen_words.add(key)
            if emit_word("ko", korean_word_to_ipa_seq(hw), repeat):
                added += 1

        lat_lang = lang_hint if lang_hint in ("en-us", "en-gb", "es", "fr-fr", "de", "it") else "en-us"
        for lw in latin_re.findall(text):
            if limit_flag and seed_count + added >= 2500:
                return added
            clean = lw.lower().replace("’", "'").strip("'")
            if len(clean) < 2:
                continue
            key = (lat_lang, clean)
            if key in seen_words or key in held_out:
                continue
            seen_words.add(key)
            raw_seq: List[Tuple[str, int, int]] = []
            if lat_lang in ("en-us", "en-gb"):
                prons = cmu_map.get(clean) or cmu_map.get(clean.replace("'", ""))
                if prons:
                    raw_seq = arpa_to_ipa_seq(prons[0], uk_mode=(lat_lang == "en-gb"))
            elif lat_lang in euro_fns:
                raw_seq = euro_fns[lat_lang](clean)
            if emit_word(lat_lang, raw_seq, repeat):
                added += 1
        return added

    # 4a. Gold verified + explicitly approved review queue entries (6x upweight)
    for fname, approved_only in (("gold_verified.json", False), ("review_queue.json", True)):
        fpath = datasets_dir / fname
        if not fpath.exists():
            continue
        try:
            rows = json.loads(fpath.read_text(encoding="utf-8"))
        except Exception:
            continue
        for row in rows:
            if approved_only and not row.get("approved"):
                continue
            gold_count += ingest_line(
                str(row.get("original") or ""),
                str(row.get("language") or "en-us"),
                repeat=6,
            )

    # 4b. Harvested LRCLIB seed songs (1x natural lyric distribution)
    seed_lang_by_slug: Dict[str, str] = {}
    if seeds_path.exists():
        try:
            for item in json.loads(seeds_path.read_text(encoding="utf-8")):
                slug = _slugify(f"{item.get('artist', '')}_{item.get('title', '')}")
                seed_lang_by_slug[slug] = str(item.get("language") or "en-us")
        except Exception:
            pass

    if lrclib_dir.exists():
        for cf in sorted(lrclib_dir.glob("*.json")):
            if seed_count >= 2500:
                break
            lang_hint = seed_lang_by_slug.get(cf.stem, "en-us")
            try:
                payload = json.loads(cf.read_text(encoding="utf-8"))
                tracks = payload.get("tracks") if isinstance(payload, dict) else payload
                if not tracks:
                    continue
                best = tracks[0]
                raw_lyrics = str(best.get("syncedLyrics") or best.get("plainLyrics") or "")
                cleaned = re.sub(r"\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]", " ", raw_lyrics)
                seed_count += ingest_line(cleaned, lang_hint, repeat=1, limit_flag=True)
            except Exception:
                continue

    print(f"[phonology_data] Dual-source lyrics: {gold_count} gold words (6x), {seed_count} seed words (1x)")
