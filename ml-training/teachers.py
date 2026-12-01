"""Specialist Synthetic Phonetic Teachers for Dual-Source 'Easy Lyrics' Harvesting
+ IPv4-first LRCLIB client + Japanese Kanji Lexicon exporter.

Supports Korean (g2pk2 + pure-Python Hangul phonological assimilation),
Japanese (pykakasi + particle rules + ja_kanji_lexicon.json),
English (cmudict + lyric-slang.json + orthographic fallback), and
European languages (Spanish, French, German, Italian).
"""

from __future__ import annotations

import json
import re
import socket
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cmudict
from wordfreq import top_n_list

from lexicon_builder import (
    _french_to_ipa,
    _german_to_ipa,
    _italian_to_ipa,
    _spanish_to_ipa,
    arpa_to_ipa_seq,
)
from phonology_data import ARTICULATORY_FEATURES, _default_grapheme

REPO_ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(__file__).resolve().parent / ".cache"
LRCLIB_CACHE_DIR = CACHE_DIR / "lrclib"
SLANG_PATH = REPO_ROOT / "src" / "lib" / "lyric-slang.json"

# Lazy singletons
_CMU_DICT: Optional[Dict[str, List[List[str]]]] = None
_KAKASI: Any = None
_G2PK_INSTANCE: Any = None
_G2PK_CHECKED = False
_SLANG_DATA: Optional[Dict[str, Dict[str, str]]] = None

# ---------------------------------------------------------------------------
# IPv4-first LRCLIB fetcher & cache
# ---------------------------------------------------------------------------
_ORIG_GETADDRINFO = socket.getaddrinfo


def _ipv4_getaddrinfo(
    host: Any, port: Any, family: int = 0, type: int = 0, proto: int = 0, flags: int = 0
) -> Any:
    res = _ORIG_GETADDRINFO(host, port, family, type, proto, flags)
    ipv4 = [r for r in res if r[0] == socket.AF_INET]
    return ipv4 or res


def _slugify(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s).strip("_").lower()
    return s[:80] or "track"


_LRC_TS_RE = re.compile(r"\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]")
_META_TAG_RE = re.compile(r"^\[(ti|ar|al|au|by|length|re|ve|offset):.*\]$", re.I)


def parse_lrc_timestamps(raw_lrc: str) -> List[Tuple[float, str]]:
    """Parse standard [mm:ss.xx] LRC lines into sorted (time_sec, lyric_text) tuples."""
    rows: List[Tuple[float, str]] = []
    for raw_line in raw_lrc.replace("\r\n", "\n").split("\n"):
        trimmed = raw_line.strip()
        if not trimmed or _META_TAG_RE.match(trimmed):
            continue
        matches = list(_LRC_TS_RE.finditer(trimmed))
        if not matches:
            continue
        lyric_text = _LRC_TS_RE.sub("", trimmed).strip()
        if not lyric_text:
            continue
        for m in matches:
            mins = int(m.group(1))
            secs = int(m.group(2))
            frac_raw = m.group(3) or "0"
            if len(frac_raw) == 1:
                frac = int(frac_raw) / 10.0
            elif len(frac_raw) == 2:
                frac = int(frac_raw) / 100.0
            else:
                frac = int(frac_raw) / 1000.0
            rows.append((round(mins * 60 + secs + frac, 2), lyric_text))
    rows.sort(key=lambda x: x[0])
    return rows


def _score_lrclib_track(
    track: Dict[str, Any], target_title: str, target_artist: str
) -> int:
    score = 0
    if track.get("syncedLyrics"):
        score += 100
    elif track.get("plainLyrics"):
        score += 20
    if track.get("instrumental"):
        score -= 80
    t_name = str(track.get("trackName") or "").lower()
    a_name = str(track.get("artistName") or "").lower()
    qt = target_title.lower().strip()
    qa = target_artist.lower().strip()
    if qt and qt in t_name:
        score += 35
    if qa and qa in a_name:
        score += 30
    return score


def fetch_lrclib_synced(
    query: str,
    artist: str = "",
    title: str = "",
    cache_dir: Path = LRCLIB_CACHE_DIR,
) -> Optional[Dict[str, Any]]:
    """Fetch & cache LRCLIB track metadata + parsed synced lines via IPv4."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    slug = _slugify(f"{artist}_{title}" if (artist or title) else query)
    cache_file = cache_dir / f"{slug}.json"

    tracks: List[Dict[str, Any]] = []
    if cache_file.exists():
        try:
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
            if isinstance(cached, list):
                tracks = cached
            elif isinstance(cached, dict) and cached.get("tracks"):
                tracks = cached["tracks"]
        except Exception:
            tracks = []

    if not tracks:
        socket.getaddrinfo = _ipv4_getaddrinfo
        try:
            url = f"https://lrclib.net/api/search?q={urllib.parse.quote(query)}"
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "DugonginAja-Trainer/1.0 (https://dugonginaja.vercel.app)",
                    "Accept": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
                if isinstance(raw, list):
                    tracks = [
                        t for t in raw if t.get("syncedLyrics") or t.get("plainLyrics")
                    ]
            cache_file.write_text(
                json.dumps({"query": query, "tracks": tracks}, ensure_ascii=False),
                encoding="utf-8",
            )
        except Exception:
            return None
        finally:
            socket.getaddrinfo = _ORIG_GETADDRINFO

    if not tracks:
        return None

    best = max(tracks, key=lambda t: _score_lrclib_track(t, title or query, artist))
    synced_raw = best.get("syncedLyrics") or ""
    plain_raw = best.get("plainLyrics") or ""
    synced_lines = parse_lrc_timestamps(synced_raw) if synced_raw else []
    plain_lines = [l.strip() for l in plain_raw.splitlines() if l.strip()] if plain_raw else []

    return {
        "id": best.get("id"),
        "trackName": best.get("trackName") or title or query,
        "artistName": best.get("artistName") or artist,
        "duration": best.get("duration"),
        "is_synced": bool(synced_lines),
        "synced_lines": synced_lines,
        "plain_lines": plain_lines,
    }


# ---------------------------------------------------------------------------
# Lyric Slang Loader
# ---------------------------------------------------------------------------
def _load_slang() -> Dict[str, Dict[str, str]]:
    global _SLANG_DATA
    if _SLANG_DATA is None:
        if SLANG_PATH.exists():
            _SLANG_DATA = json.loads(SLANG_PATH.read_text(encoding="utf-8"))
        else:
            _SLANG_DATA = {"phrases": {}, "words": {}}
    return _SLANG_DATA


# ---------------------------------------------------------------------------
# Korean Phonological Assimilation + Easy Lyrics Teacher
# ---------------------------------------------------------------------------
HANGUL_BASE = 0xAC00
HANGUL_END = 0xD7A3

KO_INITIALS = [
    "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
    "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
]
KO_MEDIALS = [
    "ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ",
    "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ",
]
KO_FINALS = [
    "", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ",
    "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ",
    "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
]

KO_DOUBLE_FINAL_SPLIT = {
    "ㄳ": ("ㄱ", "ㅅ"), "ㄵ": ("ㄴ", "ㅈ"), "ㄶ": ("ㄴ", "ㅎ"),
    "ㄺ": ("ㄹ", "ㄱ"), "ㄻ": ("ㄹ", "ㅁ"), "ㄼ": ("ㄹ", "ㅂ"),
    "ㄽ": ("ㄹ", "ㅅ"), "ㄾ": ("ㄹ", "ㅌ"), "ㄿ": ("ㄹ", "ㅍ"),
    "ㅀ": ("ㄹ", "ㅎ"), "ㅄ": ("ㅂ", "ㅅ"),
}
KO_DOUBLE_FINAL_NEUTRAL = {
    "ㄳ": "ㄱ", "ㄵ": "ㄴ", "ㄶ": "ㄴ", "ㄺ": "ㄱ", "ㄻ": "ㅁ",
    "ㄼ": "ㄹ", "ㄽ": "ㄹ", "ㄾ": "ㄹ", "ㄿ": "ㅂ", "ㅀ": "ㄹ", "ㅄ": "ㅂ",
}
KO_NEUTRALIZE = {
    "ㄱ": "ㄱ", "ㄲ": "ㄱ", "ㅋ": "ㄱ",
    "ㄴ": "ㄴ",
    "ㄷ": "ㄷ", "ㅅ": "ㄷ", "ㅆ": "ㄷ", "ㅈ": "ㄷ", "ㅊ": "ㄷ", "ㅌ": "ㄷ", "ㅎ": "ㄷ",
    "ㄹ": "ㄹ", "ㅁ": "ㅁ", "ㅂ": "ㅂ", "ㅍ": "ㅂ", "ㅇ": "ㅇ",
}
KO_TENSIFY = {"ㄱ": "ㄲ", "ㄷ": "ㄸ", "ㅂ": "ㅃ", "ㅅ": "ㅆ", "ㅈ": "ㅉ"}
KO_ASPIRATE = {"ㄱ": "ㅋ", "ㄷ": "ㅌ", "ㅂ": "ㅍ", "ㅈ": "ㅊ"}

# Korean -> Indonesian Easy Lyrics jamo tables (following eo->o, eu->u, ae/e->e, oe/wae->we, ch->c)
KO_INI_EASY = {
    "ㄱ": "k", "ㄲ": "k", "ㄴ": "n", "ㄷ": "t", "ㄸ": "t", "ㄹ": "r",
    "ㅁ": "m", "ㅂ": "p", "ㅃ": "p", "ㅅ": "s", "ㅆ": "s", "ㅇ": "",
    "ㅈ": "j", "ㅉ": "j", "ㅊ": "c", "ㅋ": "k", "ㅌ": "t", "ㅍ": "p", "ㅎ": "h",
}
KO_INI_VOICED_EASY = {"ㄱ": "g", "ㄷ": "d", "ㅂ": "b", "ㅈ": "j"}

KO_MED_EASY = {
    "ㅏ": "a", "ㅐ": "e", "ㅑ": "ya", "ㅒ": "ye", "ㅓ": "o", "ㅔ": "e",
    "ㅕ": "yo", "ㅖ": "ye", "ㅗ": "o", "ㅘ": "wa", "ㅙ": "we", "ㅚ": "we",
    "ㅛ": "yo", "ㅜ": "u", "ㅝ": "wo", "ㅞ": "we", "ㅟ": "wi", "ㅠ": "yu",
    "ㅡ": "u", "ㅢ": "ui", "ㅣ": "i",
}
KO_FIN_EASY = {
    "": "", "ㄱ": "k", "ㄲ": "k", "ㅋ": "k", "ㄴ": "n", "ㄷ": "t", "ㄹ": "l",
    "ㅁ": "m", "ㅂ": "p", "ㅍ": "p", "ㅅ": "t", "ㅆ": "t", "ㅇ": "ng",
    "ㅈ": "t", "ㅊ": "t", "ㅎ": "",
}

KO_INI_IPA = {
    "ㄱ": "k", "ㄲ": "k͈", "ㄴ": "n", "ㄷ": "t", "ㄸ": "t͈", "ㄹ": "ɾ",
    "ㅁ": "m", "ㅂ": "p", "ㅃ": "p͈", "ㅅ": "s", "ㅆ": "s͈", "ㅇ": "",
    "ㅈ": "tɕ", "ㅉ": "tɕ͈", "ㅊ": "tɕʰ", "ㅋ": "kʰ", "ㅌ": "tʰ", "ㅍ": "pʰ", "ㅎ": "h",
}
KO_MED_IPA = {
    "ㅏ": ["a"], "ㅐ": ["ɛ"], "ㅑ": ["j", "a"], "ㅒ": ["j", "ɛ"],
    "ㅓ": ["ʌ"], "ㅔ": ["e"], "ㅕ": ["j", "ʌ"], "ㅖ": ["j", "e"],
    "ㅗ": ["o"], "ㅘ": ["w", "a"], "ㅙ": ["w", "ɛ"], "ㅚ": ["w", "e"],
    "ㅛ": ["j", "o"], "ㅜ": ["u"], "ㅝ": ["w", "ʌ"], "ㅞ": ["w", "e"],
    "ㅟ": ["w", "i"], "ㅠ": ["j", "u"], "ㅡ": ["ɯ"], "ㅢ": ["ɯi"], "ㅣ": ["i"],
}
KO_FIN_IPA = {
    "": "", "ㄱ": "k̚", "ㄴ": "n", "ㄷ": "t̚", "ㄹ": "l",
    "ㅁ": "m", "ㅂ": "p̚", "ㅇ": "ŋ",
}


def _try_g2pk(text: str) -> str:
    global _G2PK_INSTANCE, _G2PK_CHECKED
    if not _G2PK_CHECKED:
        _G2PK_CHECKED = True
        try:
            from g2pk2 import G2p

            inst = G2p()
            _ = inst("같이")
            _G2PK_INSTANCE = inst
        except Exception:
            _G2PK_INSTANCE = None
    if _G2PK_INSTANCE is not None:
        try:
            return str(_G2PK_INSTANCE(text))
        except Exception:
            pass
    return text


def _decompose_ko_syllables(word: str) -> List[List[str]]:
    sylls: List[List[str]] = []
    for ch in word:
        code = ord(ch)
        if HANGUL_BASE <= code <= HANGUL_END:
            off = code - HANGUL_BASE
            ini = KO_INITIALS[off // (21 * 28)]
            med = KO_MEDIALS[(off % (21 * 28)) // 28]
            fin = KO_FINALS[off % 28]
            sylls.append([ini, med, fin])
    return sylls


def _assimilate_ko_word(word: str) -> List[Tuple[str, str, str, bool]]:
    """Run Korean phonological assimilation returning [(ini, med, fin, voiced_ini), ...]."""
    normalized = _try_g2pk(word)
    sylls = _decompose_ko_syllables(normalized)
    if not sylls:
        sylls = _decompose_ko_syllables(word)
    if not sylls:
        return []

    n = len(sylls)
    voiced = [False] * n

    for i in range(n - 1):
        fin = sylls[i][2]
        nxt_ini = sylls[i + 1][0]
        nxt_med = sylls[i + 1][1]
        if not fin:
            continue

        # 1. Palatalization: ㄷ/ㅌ + 이/여 -> ㅈ/ㅊ
        if nxt_ini == "ㅇ" and nxt_med in ("ㅣ", "ㅕ") and fin in ("ㄷ", "ㅌ"):
            sylls[i][2] = ""
            sylls[i + 1][0] = "ㅈ" if fin == "ㄷ" else "ㅊ"
            continue

        # 2. ㅎ liaison / aspiration
        if fin == "ㅎ":
            if nxt_ini == "ㅇ":
                sylls[i][2] = ""
            elif nxt_ini in KO_ASPIRATE:
                sylls[i][2] = ""
                sylls[i + 1][0] = KO_ASPIRATE[nxt_ini]
            continue

        if fin in KO_DOUBLE_FINAL_SPLIT:
            f1, f2 = KO_DOUBLE_FINAL_SPLIT[fin]
            if f2 == "ㅎ":
                if nxt_ini == "ㅇ":
                    sylls[i][2] = f1
                elif nxt_ini in KO_ASPIRATE:
                    sylls[i][2] = f1
                    sylls[i + 1][0] = KO_ASPIRATE[nxt_ini]
                else:
                    sylls[i][2] = f1
                continue
            if nxt_ini == "ㅇ":
                sylls[i][2] = f1
                sylls[i + 1][0] = "ㅆ" if f2 == "ㅅ" else f2
                continue
            sylls[i][2] = KO_DOUBLE_FINAL_NEUTRAL[fin]
            fin = sylls[i][2]

        # 3. Liaison to ㅇ onset (except ㅇ coda)
        if nxt_ini == "ㅇ" and fin != "ㅇ":
            sylls[i][2] = ""
            sylls[i + 1][0] = fin
            continue

        # 4. Syllable-final neutralization before consonant
        fin = KO_NEUTRALIZE.get(fin, fin)
        sylls[i][2] = fin

        # 5. Reverse aspiration (stop + ㅎ)
        if nxt_ini == "ㅎ" and fin in KO_ASPIRATE:
            sylls[i][2] = ""
            sylls[i + 1][0] = KO_ASPIRATE[fin]
            continue

        # 6. Nasalization before ㄴ / ㅁ
        if nxt_ini in ("ㄴ", "ㅁ"):
            if fin == "ㄱ":
                sylls[i][2] = "ㅇ"
            elif fin == "ㄷ":
                sylls[i][2] = "ㄴ"
            elif fin == "ㅂ":
                sylls[i][2] = "ㅁ"
            fin = sylls[i][2]

        # 7. Liquidization ㄴ + ㄹ / ㄹ + ㄴ
        if (fin == "ㄴ" and nxt_ini == "ㄹ") or (fin == "ㄹ" and nxt_ini == "ㄴ"):
            sylls[i][2] = "ㄹ"
            sylls[i + 1][0] = "ㄹ"
            continue

        # 8. Post-obstruent tensification
        if fin in ("ㄱ", "ㄷ", "ㅂ") and nxt_ini in KO_TENSIFY:
            sylls[i + 1][0] = KO_TENSIFY[nxt_ini]

    # Neutralize final coda + compute intervocalic voicing
    sylls[-1][2] = KO_DOUBLE_FINAL_NEUTRAL.get(
        sylls[-1][2], KO_NEUTRALIZE.get(sylls[-1][2], sylls[-1][2])
    )
    for i in range(1, n):
        prev_fin = sylls[i - 1][2]
        if prev_fin in ("", "ㄴ", "ㄹ", "ㅁ", "ㅇ") and sylls[i][0] in KO_INI_VOICED_EASY:
            voiced[i] = True

    return [(s[0], s[1], s[2], voiced[idx]) for idx, s in enumerate(sylls)]


def korean_word_to_easy(word: str) -> str:
    assimilated = _assimilate_ko_word(word)
    if not assimilated:
        return word
    out_parts: List[str] = []
    for idx, (ini, med, fin, is_voiced) in enumerate(assimilated):
        c_ini = KO_INI_VOICED_EASY[ini] if (is_voiced and ini in KO_INI_VOICED_EASY) else KO_INI_EASY.get(ini, "")
        # Smooth ㅅ + ㅣ/ㅑ/ㅕ/ㅛ/ㅠ -> sy
        if ini == "ㅅ" and med in ("ㅣ", "ㅑ", "ㅕ", "ㅛ", "ㅠ"):
            c_ini = "sy"
        # Liaison-friendly ㄹ between vowels -> r, at end -> l
        if ini == "ㄹ":
            c_ini = "l" if idx > 0 and assimilated[idx - 1][2] == "ㄹ" else "r"
        v = KO_MED_EASY.get(med, "a")
        # Simplify double medial glides when preceded by palatals (저/자/처/차)
        if ini in ("ㅈ", "ㅉ", "ㅊ") and v.startswith("y"):
            v = v[1:]
        c_fin = KO_FIN_EASY.get(fin, "")
        out_parts.append(f"{c_ini}{v}{c_fin}")
    return "".join(out_parts)


def korean_word_to_ipa_seq(word: str) -> List[Tuple[str, int, int]]:
    assimilated = _assimilate_ko_word(word)
    if not assimilated:
        return []
    phones: List[str] = []
    for idx, (ini, med, fin, is_voiced) in enumerate(assimilated):
        if is_voiced:
            ipa_ini = {"ㄱ": "ɡ", "ㄷ": "d", "ㅂ": "b", "ㅈ": "dʑ"}.get(ini, "")
        elif ini == "ㄹ":
            ipa_ini = "l" if idx > 0 and assimilated[idx - 1][2] == "ㄹ" else "ɾ"
        elif ini in ("ㅅ", "ㅆ") and med in ("ㅣ", "ㅑ", "ㅕ", "ㅛ", "ㅠ", "ㅟ", "ㅖ", "ㅒ"):
            ipa_ini = "ɕ͈" if ini == "ㅆ" else "ɕ"
        else:
            ipa_ini = KO_INI_IPA.get(ini, "")
        if ipa_ini and ipa_ini in ARTICULATORY_FEATURES:
            phones.append(ipa_ini)

        for mp in KO_MED_IPA.get(med, []):
            if mp in ARTICULATORY_FEATURES:
                phones.append(mp)

        ipa_fin = KO_FIN_IPA.get(fin, "")
        if ipa_fin and ipa_fin in ARTICULATORY_FEATURES:
            phones.append(ipa_fin)

    return [(p, 0, 0) for p in phones]


# ---------------------------------------------------------------------------
# Japanese pykakasi Teacher + ja_kanji_lexicon.json Builder
# ---------------------------------------------------------------------------
_KANJI_RE = re.compile(r"[\u4e00-\u9fff]")


def _get_kakasi() -> Any:
    global _KAKASI
    if _KAKASI is None:
        import pykakasi

        _KAKASI = pykakasi.kakasi()
    return _KAKASI


def _kana_to_katakana(text: str) -> str:
    out: List[str] = []
    for ch in text:
        code = ord(ch)
        if 0x3041 <= code <= 0x3096:
            out.append(chr(code + 0x60))
        else:
            out.append(ch)
    return "".join(out)


def japanese_to_easy(text: str) -> str:
    kks = _get_kakasi()
    items = kks.convert(text)
    out: List[str] = []
    for item in items:
        orig = item.get("orig", "")
        hira = item.get("hira", "")
        hep = item.get("hepburn", "")
        if orig == "は" and hep in ("ha", "wa"):
            rom = "wa"
        elif orig == "へ" and hep in ("he", "e"):
            rom = "e"
        elif orig == "を":
            rom = "o"
        else:
            rom = hep or hira or orig
        rom = rom.lower()
        rom = rom.replace("sh", "sy").replace("ch", "c").replace("ts", "ts")
        rom = rom.replace("ou", "o").replace("uu", "u")
        rom = re.sub(r"[^a-z]", "", rom)
        if rom:
            out.append(rom)
    return " ".join(out)


def build_ja_kanji_lexicon(
    out_path: Path,
    extra_ja_lines: Optional[List[str]] = None,
    max_entries: int = 4200,
) -> int:
    """Export top Kanji -> Katakana lexicon (< 400 KB) for fast client-side G2P."""
    kks = _get_kakasi()
    lexicon: Dict[str, str] = {}

    def register_word(word: str) -> None:
        if len(lexicon) >= max_entries:
            return
        w = word.strip()
        if not w or not _KANJI_RE.search(w) or len(w) > 10:
            return
        if re.search(r"[a-zA-Z0-9\s]", w):
            return
        conv = kks.convert(w)
        kana = "".join(item.get("kana") or _kana_to_katakana(item.get("hira", "")) for item in conv)
        kana = _kana_to_katakana(kana).strip()
        if kana and not _KANJI_RE.search(kana) and re.fullmatch(r"[ァ-ヶー]+", kana):
            lexicon[w] = kana

    # Priority 1: Real J-Pop harvested lyric words from LRCLIB cache
    if extra_ja_lines:
        for line in extra_ja_lines:
            for item in kks.convert(line):
                orig = item.get("orig", "")
                if _KANJI_RE.search(orig):
                    kana = _kana_to_katakana(item.get("kana") or item.get("hira") or "")
                    if (
                        kana
                        and not _KANJI_RE.search(kana)
                        and re.fullmatch(r"[ァ-ヶー]+", kana)
                        and orig not in lexicon
                    ):
                        lexicon[orig] = kana

    # Priority 2: wordfreq top Japanese Kanji vocabulary
    for w in top_n_list("ja", 16000):
        register_word(w)
        if len(lexicon) >= max_entries:
            break

    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(lexicon, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(payload, encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024.0
    print(f"[teachers] Exported {out_path} ({len(lexicon)} Kanji entries, {size_kb:.1f} KB)")
    assert size_kb < 400.0, f"ja_kanji_lexicon.json exceeded 400 KB: {size_kb:.1f} KB"
    return len(lexicon)


# ---------------------------------------------------------------------------
# English + European Phonetic Teachers
# ---------------------------------------------------------------------------
def _get_cmudict() -> Dict[str, List[List[str]]]:
    global _CMU_DICT
    if _CMU_DICT is None:
        _CMU_DICT = cmudict.dict()
    return _CMU_DICT


def _ipa_seq_to_dugong(seq: List[Tuple[str, int, int]], lang: str) -> str:
    n = len(seq)
    if n == 0:
        return ""
    out: List[str] = []
    for i, (p, _ps, _ss) in enumerate(seq):
        prev_p = "<BOS>" if i == 0 else seq[i - 1][0]
        next_p = "<EOS>" if i == n - 1 else seq[i + 1][0]
        bp = -1 if i == 0 else (1 if i == n - 1 else 0)
        out.append(_default_grapheme(p, lang, prev_p, next_p, bp))
    joined = "".join(out)
    return re.sub(r"[^a-z]", "", joined)


def _ortho_fallback_english(word: str) -> str:
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return ""
    # Clean orthographic approximation for OOV English pop/slang words
    w = w.replace("tion", "syen").replace("sion", "syen")
    w = w.replace("ight", "ait").replace("ough", "o")
    w = w.replace("ee", "i").replace("oo", "u").replace("ea", "i")
    w = w.replace("ai", "ei").replace("ay", "ei").replace("oa", "o")
    w = w.replace("ck", "k").replace("qu", "kw").replace("ph", "f")
    w = w.replace("sh", "sy").replace("ch", "c").replace("th", "d")
    w = re.sub(r"c([eiy])", r"s\1", w).replace("c", "k")
    w = re.sub(r"e$", "", w) if len(w) > 3 else w
    return re.sub(r"[^a-z]", "", w) or word.lower()


def english_word_to_dugong(word: str, lang: str = "en-us") -> str:
    slang = _load_slang()
    clean = word.lower().replace("’", "'").strip(".,!?;:\"'()[]{}")
    if not clean:
        return ""
    if clean in slang.get("words", {}):
        return slang["words"][clean]
    if clean == "i":
        return "ai"

    cmu = _get_cmudict()
    lookup = clean.replace("'", "")
    prons = cmu.get(clean) or cmu.get(lookup)
    if prons:
        seq = arpa_to_ipa_seq(prons[0], uk_mode=(lang == "en-gb"))
        if seq:
            dug = _ipa_seq_to_dugong(seq, lang)
            if dug:
                return dug

    return _ortho_fallback_english(clean)


def latin_word_to_dugong(word: str, lang: str) -> str:
    if lang in ("en-us", "en-gb"):
        return english_word_to_dugong(word, lang)
    clean = word.strip(".,!?;:\"'()[]{}")
    fn_map = {
        "es": _spanish_to_ipa,
        "fr-fr": _french_to_ipa,
        "de": _german_to_ipa,
        "it": _italian_to_ipa,
    }
    fn = fn_map.get(lang)
    if fn:
        seq = fn(clean)
        if seq:
            dug = _ipa_seq_to_dugong(seq, lang)
            if dug:
                return dug
    return english_word_to_dugong(clean, "en-us")


def _apply_phrase_slang(text: str) -> str:
    slang = _load_slang()
    out = text
    for phrase, repl in slang.get("phrases", {}).items():
        pattern = re.compile(rf"\b{re.escape(phrase)}\b", re.IGNORECASE)
        out = pattern.sub(repl, out)
    return out


_SCRIPT_RUN_RE = re.compile(
    r"([\uAC00-\uD7AF]+|[\u3040-\u30FF\u4E00-\u9FFF々]+|[A-Za-z0-9'’_-]+)"
)


def teacher_translate_line(line: str, primary_lang: str = "ko") -> str:
    """Translate any lyric line (single-language or mixed script) into Indonesian Easy Lyrics."""
    slang = _load_slang()
    phrase_map = slang.get("phrases", {})

    tokens = _SCRIPT_RUN_RE.findall(line)
    if not tokens:
        return ""

    # Apply multi-word English slang phrases before word-by-word rendering
    rendered_tokens: List[str] = []
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if i + 1 < len(tokens) and re.fullmatch(r"[A-Za-z'’]+", tok) and re.fullmatch(r"[A-Za-z'’]+", tokens[i + 1]):
            pair_key = f"{tok.lower()} {tokens[i + 1].lower()}".replace("’", "'")
            if pair_key in phrase_map:
                rendered_tokens.append(phrase_map[pair_key])
                i += 2
                continue
        if i + 2 < len(tokens):
            tri_key = f"{tok.lower()} {tokens[i + 1].lower()} {tokens[i + 2].lower()}".replace("’", "'")
            if tri_key in phrase_map:
                rendered_tokens.append(phrase_map[tri_key])
                i += 3
                continue

        if re.search(r"[\uAC00-\uD7AF]", tok):
            rendered_tokens.append(korean_word_to_easy(tok))
        elif re.search(r"[\u3040-\u30FF\u4E00-\u9FFF]", tok):
            ja_res = japanese_to_easy(tok)
            if ja_res:
                rendered_tokens.append(ja_res)
        elif re.fullmatch(r"[A-Za-z'’_-]+", tok):
            lang = "en-us" if primary_lang in ("ko", "ja", "auto") else primary_lang
            rendered_tokens.append(latin_word_to_dugong(tok, lang))
        else:
            rendered_tokens.append(tok.lower())
        i += 1

    text = " ".join(t for t in rendered_tokens if t).strip()
    if not text:
        return ""
    return text[0].upper() + text[1:]
