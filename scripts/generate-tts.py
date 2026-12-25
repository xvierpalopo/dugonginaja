#!/usr/bin/env python3
"""Records the English, Korean and Japanese lessons, the songs and the mascots' lines as small MP3 files.

    python3 -m venv /tmp/tts && /tmp/tts/bin/pip install edge-tts
    /tmp/tts/bin/python scripts/generate-tts.py            # makes what is missing, removes what is no longer used
    /tmp/tts/bin/python scripts/generate-tts.py --check    # only checks the files that are there

The voices are Microsoft's neural voices (edge-tts). Needs node, ffmpeg and ffprobe; runs on this computer only,
the app itself just plays the files. A name is the hash of voice, tempo, pitch, text and recipe, so a line is
recorded again only when one of them changes.
"""
import argparse
import asyncio
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'apps/english-app/public/audio'
MANIFEST = OUT / 'manifest.json'
RECIPE = 'v1'
LOUDNESS = -16.0
PEAK_DB = -1.5
BUDGET_BYTES = 8 * 1024 * 1024
MIN_BYTES, MIN_SECONDS = 1024, 0.25
# “A” and “it” are over in a blink; some players drop a file that short.
PAD_TO = 0.34
VOICES_AT_ONCE, FFMPEG_AT_ONCE, TRIES = 8, 6, 5
# Silence at both ends goes; a breath of it stays, so no consonant is cut off.
EDGE = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03'
TRIM = f'{EDGE},areverse,{EDGE.replace("0.03", "0.06")},areverse'


def hash_of(line: dict) -> str:
    return hashlib.sha256('|'.join([RECIPE, line['voice'], line['rate'], line['pitch'], line['text']]).encode()).hexdigest()[:12]


def path_of(line: dict) -> Path:
    name = f'{line["slot"]}-{hash_of(line)}' if line['dir'] == 'mascot' else hash_of(line)
    return OUT / line['dir'] / f'{name}.mp3'


async def run(*args: str) -> str:
    proc = await asyncio.create_subprocess_exec(*args, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    out, err = await proc.communicate()
    if proc.returncode:
        raise RuntimeError(err.decode()[-400:])
    return out.decode() + err.decode()


async def loudness_of(wav: Path) -> tuple[float, float]:
    """Integrated loudness and peak. Short words are repeated, because the meter needs a few seconds."""
    report = await run('ffmpeg', '-hide_banner', '-nostats', '-stream_loop', '9', '-i', str(wav), '-af', 'ebur128=peak=true', '-f', 'null', '-')
    summary = report[report.rindex('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', summary)[1]), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', summary)[1])


async def record(line: dict, voices: asyncio.Semaphore, encoders: asyncio.Semaphore) -> None:
    import edge_tts

    target = path_of(line)
    with tempfile.TemporaryDirectory() as tmp:
        raw, wav, done = Path(tmp) / 'raw.mp3', Path(tmp) / 'cut.wav', Path(tmp) / 'done.mp3'
        for attempt in range(TRIES):
            try:
                async with voices:
                    await asyncio.wait_for(edge_tts.Communicate(line['text'], line['voice'], rate=line['rate'], pitch=line['pitch']).save(str(raw)), 40)
                if raw.stat().st_size > 0:
                    break
            except Exception as error:
                if attempt == TRIES - 1:
                    raise RuntimeError(f'{line["voice"]}: {line["text"]}: {error}') from error
            await asyncio.sleep(1.5 * 2**attempt)
        async with encoders:
            await run('ffmpeg', '-y', '-v', 'error', '-i', str(raw), '-af', TRIM, '-ac', '1', '-ar', '24000', str(wav))
            level, _ = await loudness_of(wav)
            limit = 10 ** (PEAK_DB / 20)
            chain = f'volume={LOUDNESS - level:.2f}dB,alimiter=limit={limit:.3f}:attack=2:release=40:level=false,apad=whole_dur={PAD_TO}'
            await run('ffmpeg', '-y', '-v', 'error', '-i', str(wav), '-af', chain, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '32k',
                      '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', str(done))
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(done.read_bytes())


async def problem_of(path: Path, encoders: asyncio.Semaphore) -> str | None:
    if not path.exists():
        return 'missing'
    if path.stat().st_size <= MIN_BYTES:
        return f'{path.stat().st_size} bytes'
    async with encoders:
        try:
            info = json.loads(await run('ffprobe', '-v', 'error', '-of', 'json', '-show_entries', 'format=duration:stream=codec_name,channels,sample_rate', str(path)))
            stats = await run('ffmpeg', '-hide_banner', '-nostats', '-xerror', '-i', str(path), '-af', 'volumedetect', '-f', 'null', '-')
        except RuntimeError as error:
            return f'broken: {error}'
    stream = info['streams'][0]
    if (stream['codec_name'], stream['channels'], stream['sample_rate']) != ('mp3', 1, '24000'):
        return f'wrong format: {stream}'
    if float(info['format']['duration']) <= MIN_SECONDS:
        return f'{info["format"]["duration"]} s'
    mean = re.search(r'mean_volume: (-?[\d.]+|-inf) dB', stats)
    if not mean or mean[1] == '-inf' or float(mean[1]) < -45:
        return 'silent'
    return None


def manifest_of(lines: list[dict]) -> dict:
    out: dict = {'version': 1, 'en-us': {}, 'en-gb': {}, 'mascot': {}}
    for line in lines:
        if line['dir'] == 'mascot':
            out['mascot'].setdefault(line['slot'], {})[line['key']] = hash_of(line)
        else:
            out.setdefault(line['dir'], {}).setdefault(line['key'], [None, None])[line['slot']] = hash_of(line)
    return out


async def main() -> int:
    args = argparse.ArgumentParser()
    args.add_argument('--check', action='store_true')
    check_only = args.parse_args().check
    listed = subprocess.run(['node', '--import', './scripts/ts-hooks.mjs', 'scripts/list-tts-lines.mjs'], cwd=ROOT, check=True, capture_output=True, text=True)
    lines = json.loads(listed.stdout)
    voices, encoders = asyncio.Semaphore(VOICES_AT_ONCE), asyncio.Semaphore(FFMPEG_AT_ONCE)

    if not check_only:
        flaws = await asyncio.gather(*(problem_of(path_of(line), encoders) for line in lines))
        missing = [line for line, flaw in zip(lines, flaws) if flaw]
        print(f'{len(lines)} lines, {len(missing)} to record', flush=True)
        jobs = [asyncio.create_task(record(line, voices, encoders)) for line in missing]
        failed = 0
        for i, job in enumerate(asyncio.as_completed(jobs), 1):
            try:
                await job
            except Exception as error:
                failed += 1
                print('FAILED', error, flush=True)
            if i % 100 == 0:
                print(f'{i}/{len(jobs)}', flush=True)
        if failed:
            print(f'{failed} lines failed; run again to retry them')
            return 1
        wanted = {path_of(line) for line in lines}
        for old in OUT.glob('*/*.mp3'):
            if old not in wanted:
                old.unlink()
        MANIFEST.write_text(json.dumps(manifest_of(lines), ensure_ascii=False, separators=(',', ':')) + '\n')

    paths = sorted({path_of(line) for line in lines})
    problems = [(path, bad) for path, bad in zip(paths, await asyncio.gather(*(problem_of(path, encoders) for path in paths))) if bad]
    for path, bad in problems:
        print('BAD', path.relative_to(OUT), bad)
    stray = [path for path in OUT.glob('*/*') if path not in set(paths)]
    size = sum(path.stat().st_size for path in OUT.rglob('*') if path.is_file())
    current = MANIFEST.exists() and json.loads(MANIFEST.read_text()) == manifest_of(lines)
    print(f'{len(paths) - len(problems)}/{len(paths)} files fine, {size / 1024 / 1024:.2f} MB, manifest {"current" if current else "OUT OF DATE"}, {len(stray)} stray')
    return 0 if not problems and not stray and current and size <= BUDGET_BYTES else 1


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
