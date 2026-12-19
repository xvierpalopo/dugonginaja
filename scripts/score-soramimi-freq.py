#!/usr/bin/env python3
"""Deterministic word frequency scorer (0-9 bucket) for Soramimi lexicons.

Reads JSON from stdin:
  { "languages": { "en": ["word1", ...], ... } }

Writes JSON to stdout:
  {
    "en": { "source": "wordfreq", "zipf": [7.09, ...], "buckets": "9..." },
    ...
  }
"""
import json
import math
import sys

try:
    from wordfreq import available_languages, get_frequency_dict, zipf_frequency
except Exception as exc:  # pragma: no cover - graceful fallback
    available_languages = None
    get_frequency_dict = None
    zipf_frequency = None
    sys.stderr.write(f"[score-soramimi-freq] wordfreq unavailable: {exc}\n")

LANG_MAP = {
    "en": "en",
    "id": "id",
    "es": "es",
    "fr": "fr",
    "de": "de",
    "it": "it",
    "tl": "fil",
    "ko": "ko",
    "ja": "ja",
    "zh": "zh",
}

# Languages whose wordfreq tokenizer pulls optional native libs (e.g. MeCab for ko).
# Direct dictionary lookup produces the same Zipf scale without extra dependencies.
DICT_ONLY_LANGS = {"ko", "ja", "zh"}


def zipf_to_bucket(zipf: float) -> int:
    if zipf <= 2.0:
        return 0
    return max(0, min(9, int(round((zipf - 2.0) * 1.8))))


def fallback_scores(words: list[str]) -> tuple[list[float], list[int]]:
    total = len(words)
    if total == 0:
        return [], []
    denom = max(1, total - 1)
    zipfs: list[float] = []
    buckets: list[int] = []
    for idx in range(total):
        # Map top of curated wordlist -> 6.5 (bucket 8), bottom -> 3.7 (bucket 3)
        z = round(6.5 - (idx / denom) * 2.8, 3)
        zipfs.append(z)
        buckets.append(zipf_to_bucket(z))
    return zipfs, buckets


def main() -> int:
    payload = json.load(sys.stdin)
    languages: dict[str, list[str]] = payload.get("languages", {})
    avail = set(available_languages().keys()) if available_languages else set()
    output: dict[str, dict] = {}

    for lang, words in languages.items():
        wf_lang = LANG_MAP.get(lang)
        if not wf_lang or wf_lang not in avail:
            zipfs, buckets = fallback_scores(words)
            output[lang] = {
                "source": "wordlist-fallback",
                "zipf": zipfs,
                "buckets": "".join(str(b) for b in buckets),
            }
            continue

        if lang in DICT_ONLY_LANGS:
            freq_dict = get_frequency_dict(wf_lang)
            zipfs = []
            buckets = []
            for word in words:
                prob = float(freq_dict.get(word, 0.0))
                if prob <= 0.0:
                    prob = float(freq_dict.get(word.lower(), 0.0))
                z = round(math.log10(prob) + 9.0, 3) if prob > 0.0 else 0.0
                zipfs.append(z)
                buckets.append(zipf_to_bucket(z))
            output[lang] = {
                "source": f"wordfreq-dict ({wf_lang})",
                "zipf": zipfs,
                "buckets": "".join(str(b) for b in buckets),
            }
            continue

        zipfs = []
        buckets = []
        for word in words:
            z = round(float(zipf_frequency(word, wf_lang)), 3)
            zipfs.append(z)
            buckets.append(zipf_to_bucket(z))
        source_label = f"wordfreq ({wf_lang})" if wf_lang != lang else "wordfreq"
        output[lang] = {
            "source": source_label,
            "zipf": zipfs,
            "buckets": "".join(str(b) for b in buckets),
        }

    json.dump(output, sys.stdout, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
