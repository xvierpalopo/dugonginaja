"""Video Frame OCR + Multi-Line LRCLIB Auto-Aligner for DugonginAja.

Downloads compact 360p-480p video-only streams (YouTube/TikTok via yt-dlp) or reads
local .mp4 / image slides, crops to the lyric ROI, runs frame-diff RapidOCR at 0.5s
steps, filters tiny corner watermarks, searches the global intro offset against synced
LRCLIB + Synthetic Teacher lines, and exports aligned candidate pairs.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR

from teachers import CACHE_DIR, fetch_lrclib_synced, teacher_translate_line

BASE_DIR = Path(__file__).resolve().parent
SOURCES_PATH = BASE_DIR / "video_sources.json"
VIDEOS_CACHE_DIR = CACHE_DIR / "videos"
ALIGNED_CACHE_DIR = CACHE_DIR / "ocr_aligned"

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}


def normalize_for_matching(text: str) -> str:
    s = text.lower()
    s = s.replace("ch", "c").replace("sh", "sy").replace("eo", "o").replace("eu", "u")
    s = s.replace("ae", "e").replace("oo", "u").replace("ee", "i")
    s = re.sub(r"([kptscmnlr])\1+", r"\1", s)
    return re.sub(r"[^a-z0-9]", "", s)


def _latin_ratio(text: str) -> Tuple[int, float]:
    latin = len(re.findall(r"[A-Za-z]", text))
    alpha = len(re.findall(r"[A-Za-z\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]", text))
    return latin, (latin / alpha if alpha > 0 else 0.0)


def _phonetic_sim(a: str, b: str) -> float:
    na = normalize_for_matching(a)
    nb = normalize_for_matching(b)
    if not na or not nb:
        return 0.0
    return SequenceMatcher(None, na, nb).ratio()


def download_video(url: str, source_id: str) -> Path:
    VIDEOS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out_path = VIDEOS_CACHE_DIR / f"{source_id}.mp4"
    if out_path.exists() and out_path.stat().st_size > 10_000:
        print(f"[ocr_harvest] Using cached video: {out_path}")
        return out_path

    ytdlp_bin = str(Path(__file__).resolve().parent / ".venv" / "bin" / "yt-dlp")
    if not Path(ytdlp_bin).exists():
        ytdlp_bin = "yt-dlp"

    cmd = [
        ytdlp_bin,
        "-f",
        "worstvideo[height>=360][ext=mp4]/worstvideo[height>=360]/worst[height>=360]/worst",
        "--no-playlist",
        "--merge-output-format",
        "mp4",
        "-o",
        str(out_path),
        url,
    ]
    print(f"[ocr_harvest] Downloading compact stream for {source_id}...")
    subprocess.run(cmd, check=True)
    return out_path


def _extract_ocr_lines_from_frame(
    ocr_engine: RapidOCR,
    roi_bgr: np.ndarray,
    timestamp_sec: float,
) -> List[Dict[str, Any]]:
    raw_res, _ = ocr_engine(roi_bgr)
    if not raw_res:
        return []

    boxes: List[Dict[str, Any]] = []
    roi_h = max(1, roi_bgr.shape[0])
    for item in raw_res:
        pts, txt, conf = item
        txt_clean = str(txt).strip()
        if not txt_clean:
            continue
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        h = max(ys) - min(ys)
        cx = sum(xs) / len(xs)
        cy = sum(ys) / len(ys)
        boxes.append(
            {
                "text": txt_clean,
                "conf": float(conf),
                "h": h,
                "cx": cx,
                "cy": cy,
                "min_x": min(xs),
            }
        )

    if not boxes:
        return []

    heights = sorted(b["h"] for b in boxes)
    median_h = heights[len(heights) // 2]
    # Filter tiny text boxes (< 40% of median lyric font height)
    kept = [b for b in boxes if b["h"] >= 0.40 * median_h]
    if not kept:
        return []

    # Group detections on the same horizontal Y-band into lines
    kept.sort(key=lambda b: (b["cy"], b["min_x"]))
    y_bands: List[List[Dict[str, Any]]] = []
    for box in kept:
        placed = False
        for band in y_bands:
            band_y = sum(b["cy"] for b in band) / len(band)
            band_h = sum(b["h"] for b in band) / len(band)
            if abs(box["cy"] - band_y) <= max(10.0, 0.65 * band_h):
                band.append(box)
                placed = True
                break
        if not placed:
            y_bands.append([box])

    lines_out: List[Dict[str, Any]] = []
    for band in y_bands:
        band.sort(key=lambda b: b["min_x"])
        line_text = " ".join(b["text"] for b in band).strip()
        avg_conf = sum(b["conf"] for b in band) / len(band)
        avg_y_norm = (sum(b["cy"] for b in band) / len(band)) / roi_h
        lines_out.append(
            {
                "timestamp_sec": round(timestamp_sec, 2),
                "text": line_text,
                "conf": round(avg_conf, 4),
                "y_norm": round(avg_y_norm, 3),
            }
        )
    return lines_out


def extract_video_ocr_lines(
    media_path: Path,
    crop_roi: Dict[str, float],
    sample_step_sec: float = 0.5,
    diff_threshold: float = 0.020,
) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    ocr_engine = RapidOCR()
    raw_observations: List[Dict[str, Any]] = []
    sampled_frames = 0
    ocr_frames = 0

    def crop_frame(frame: np.ndarray) -> np.ndarray:
        fh, fw = frame.shape[:2]
        x1 = max(0, min(fw - 1, int(crop_roi.get("x1", 0.15) * fw)))
        x2 = max(x1 + 1, min(fw, int(crop_roi.get("x2", 0.85) * fw)))
        y1 = max(0, min(fh - 1, int(crop_roi.get("y1", 0.18) * fh)))
        y2 = max(y1 + 1, min(fh, int(crop_roi.get("y2", 0.82) * fh)))
        return frame[y1:y2, x1:x2]

    if media_path.suffix.lower() in IMAGE_EXTENSIONS:
        img = cv2.imread(str(media_path))
        if img is None:
            raise RuntimeError(f"Failed to load image: {media_path}")
        sampled_frames = 1
        ocr_frames = 1
        raw_observations.extend(_extract_ocr_lines_from_frame(ocr_engine, crop_frame(img), 0.0))
    else:
        cap = cv2.VideoCapture(str(media_path))
        if not cap.isOpened():
            raise RuntimeError(f"Failed to open video: {media_path}")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        step_frames = max(1, int(round(fps * sample_step_sec)))
        prev_thumb: Optional[np.ndarray] = None

        frame_idx = 0
        while frame_idx < total_frames or total_frames == 0:
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            sampled_frames += 1
            t_sec = frame_idx / fps

            roi = crop_frame(frame)
            gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
            thumb = cv2.resize(gray, (160, 90), interpolation=cv2.INTER_AREA)

            run_ocr = False
            if prev_thumb is None:
                run_ocr = True
            else:
                diff = float(np.mean(np.abs(thumb.astype(np.float32) - prev_thumb.astype(np.float32)))) / 255.0
                if diff >= diff_threshold:
                    run_ocr = True

            if run_ocr:
                prev_thumb = thumb
                ocr_frames += 1
                raw_observations.extend(_extract_ocr_lines_from_frame(ocr_engine, roi, t_sec))

            frame_idx += step_frames

        cap.release()

    # Deduplicate consecutive / nearby identical lines held across frames
    deduped: List[Dict[str, Any]] = []
    for obs in raw_observations:
        norm_obs = normalize_for_matching(obs["text"])
        if not norm_obs:
            continue

        matched_existing = None
        for prev in reversed(deduped[-8:]):
            if abs(obs["timestamp_sec"] - prev["last_seen_sec"]) <= 6.0:
                sim = SequenceMatcher(None, norm_obs, normalize_for_matching(prev["text"])).ratio()
                if sim >= 0.88:
                    matched_existing = prev
                    break

        if matched_existing is not None:
            matched_existing["last_seen_sec"] = obs["timestamp_sec"]
            if obs["conf"] > matched_existing["conf"]:
                matched_existing["text"] = obs["text"]
                matched_existing["conf"] = obs["conf"]
        else:
            deduped.append(
                {
                    "timestamp_sec": obs["timestamp_sec"],
                    "last_seen_sec": obs["timestamp_sec"],
                    "text": obs["text"],
                    "conf": obs["conf"],
                    "y_norm": obs["y_norm"],
                }
            )

    stats = {
        "sampled_frames": sampled_frames,
        "ocr_frames": ocr_frames,
        "raw_detections": len(raw_observations),
        "deduped_lines": len(deduped),
    }
    return deduped, stats


def align_ocr_with_lrclib(
    source: Dict[str, Any],
    ocr_lines: List[Dict[str, Any]],
) -> Dict[str, Any]:
    lang = source.get("language", "ko")
    lrc_data = fetch_lrclib_synced(
        source["song"],
        artist=source.get("artist", ""),
        title=source.get("title", ""),
    )
    if not lrc_data:
        raise RuntimeError(f"Could not fetch LRCLIB lyrics for {source['song']}")

    # Build Teacher translation for every LRCLIB line
    if lrc_data["synced_lines"]:
        lrc_entries = [
            {
                "lrc_time_sec": ts,
                "original": orig,
                "teacher": teacher_translate_line(orig, lang),
            }
            for ts, orig in lrc_data["synced_lines"]
        ]
        is_synced = True
    else:
        step = 3.5
        lrc_entries = [
            {
                "lrc_time_sec": round(idx * step, 2),
                "original": orig,
                "teacher": teacher_translate_line(orig, lang),
            }
            for idx, orig in enumerate(lrc_data["plain_lines"])
        ]
        is_synced = False

    # Separate Latin Easy Lyrics OCR candidates from non-Latin Hangul/noise lines
    latin_ocr: List[Tuple[int, Dict[str, Any]]] = []
    non_latin_ocr: List[Dict[str, Any]] = []
    for idx, line in enumerate(ocr_lines):
        latin_cnt, ratio = _latin_ratio(line["text"])
        if latin_cnt >= 2 and ratio >= 0.55:
            latin_ocr.append((idx, line))
        else:
            non_latin_ocr.append(line)

    # Search optimal video-vs-LRC intro offset (-15.0s .. +15.0s in 0.5s steps)
    best_offset = 0.0
    best_score = -1.0
    if is_synced and latin_ocr:
        offset_candidates = [round(-15.0 + 0.5 * k, 1) for k in range(61)]
        for offset in offset_candidates:
            total_sim = 0.0
            for lrc in lrc_entries:
                target_t = lrc["lrc_time_sec"] + offset
                local_best = 0.0
                for _, oline in latin_ocr:
                    # Easy Lyrics lines stay on screen 0..5s around onset; check overlap window [-2.5, +2.5]
                    if (
                        oline["timestamp_sec"] <= target_t + 2.5
                        and oline["last_seen_sec"] >= target_t - 2.5
                    ):
                        sim = _phonetic_sim(oline["text"], lrc["teacher"])
                        if sim > local_best:
                            local_best = sim
                if local_best >= 0.40:
                    total_sim += local_best
            if total_sim > best_score:
                best_score = total_sim
                best_offset = offset

    # Align each LRCLIB line with its best matching Latin OCR line within +-2.5s
    aligned_pairs: List[Dict[str, Any]] = []
    used_ocr_indices = set()

    for lrc in lrc_entries:
        target_t = lrc["lrc_time_sec"] + best_offset
        best_match: Optional[Tuple[int, Dict[str, Any], float]] = None

        for idx, oline in latin_ocr:
            if is_synced:
                in_window = (
                    oline["timestamp_sec"] <= target_t + 2.5
                    and oline["last_seen_sec"] >= target_t - 2.5
                )
                if not in_window:
                    continue
            sim = _phonetic_sim(oline["text"], lrc["teacher"])
            if best_match is None or sim > best_match[2]:
                best_match = (idx, oline, sim)

        if best_match is not None and best_match[2] >= 0.30:
            used_ocr_indices.add(best_match[0])
            aligned_pairs.append(
                {
                    "lrc_time_sec": lrc["lrc_time_sec"],
                    "aligned_video_sec": round(target_t, 2),
                    "ocr_time_sec": best_match[1]["timestamp_sec"],
                    "original": lrc["original"],
                    "teacher": lrc["teacher"],
                    "ocr": best_match[1]["text"],
                    "ocr_conf": best_match[1]["conf"],
                    "raw_sim": round(best_match[2], 4),
                }
            )
        else:
            aligned_pairs.append(
                {
                    "lrc_time_sec": lrc["lrc_time_sec"],
                    "aligned_video_sec": round(target_t, 2),
                    "ocr_time_sec": None,
                    "original": lrc["original"],
                    "teacher": lrc["teacher"],
                    "ocr": "",
                    "ocr_conf": 0.0,
                    "raw_sim": 0.0,
                }
            )

    unmatched_ocr = [
        oline for idx, oline in latin_ocr if idx not in used_ocr_indices
    ] + non_latin_ocr

    return {
        "source_id": source["id"],
        "song": source["song"],
        "artist": lrc_data["artistName"],
        "title": lrc_data["trackName"],
        "language": lang,
        "style": source.get("style", "easy_lyrics"),
        "is_synced": is_synced,
        "best_offset_sec": best_offset,
        "aligned_pairs": aligned_pairs,
        "unmatched_ocr": unmatched_ocr,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Harvest & align Easy Lyrics via Video OCR + LRCLIB")
    parser.add_argument("--id", help="Run only specific video source id")
    parser.add_argument("--all", action="store_true", help="Run all sources regardless of enabled flag")
    parser.add_argument("--cleanup-videos", action="store_true", help="Delete downloaded MP4 after OCR")
    args = parser.parse_args()

    sources: List[Dict[str, Any]] = json.loads(SOURCES_PATH.read_text(encoding="utf-8"))
    selected = [
        s
        for s in sources
        if (args.id and s["id"] == args.id) or (not args.id and (args.all or s.get("enabled")))
    ]
    if not selected:
        print("[ocr_harvest] No enabled video sources found in video_sources.json.")
        return

    ALIGNED_CACHE_DIR.mkdir(parents=True, exist_ok=True)

    for src in selected:
        sid = src["id"]
        stype = src["source_type"]
        if stype in ("youtube_url", "tiktok_url"):
            media_path = download_video(src["url"], sid)
        elif stype == "local_path":
            media_path = (BASE_DIR.parent / src["local_path"]).resolve()
        else:
            raise ValueError(f"Unsupported source_type: {stype}")

        ocr_lines, stats = extract_video_ocr_lines(
            media_path, src.get("crop_roi", {"x1": 0.15, "y1": 0.18, "x2": 0.85, "y2": 0.82})
        )
        print(
            f"[ocr_harvest] {sid}: sampled={stats['sampled_frames']} frames, "
            f"ocr_ran={stats['ocr_frames']} frames, deduped_lines={stats['deduped_lines']}"
        )

        aligned = align_ocr_with_lrclib(src, ocr_lines)
        aligned["ocr_stats"] = stats
        out_path = ALIGNED_CACHE_DIR / f"{sid}.json"
        out_path.write_text(json.dumps(aligned, ensure_ascii=False, indent=2), encoding="utf-8")
        print(
            f"[ocr_harvest] {sid}: best_offset={aligned['best_offset_sec']:+.1f}s | "
            f"paired_lines={sum(1 for p in aligned['aligned_pairs'] if p['ocr'])}/"
            f"{len(aligned['aligned_pairs'])} | unmatched_noise={len(aligned['unmatched_ocr'])}"
        )

        if args.cleanup_videos and stype in ("youtube_url", "tiktok_url") and media_path.exists():
            media_path.unlink()
            print(f"[ocr_harvest] Cleaned up cached video {media_path}")


if __name__ == "__main__":
    main()
