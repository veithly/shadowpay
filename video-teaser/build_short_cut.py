"""
Build a ~2-minute highlights cut from the existing 4:43 walkthrough.webm.

Pipeline:
  1) Slice 7 clips from the recorded webm at curated start/end timestamps.
  2) Concatenate them into a single 1920x1080 H.264 MP4.
  3) Generate one short Edge-TTS narration per clip (English).
  4) Compose an SRT timeline that lines each caption up with its clip.
  5) Mix the narration onto the muxed video, burn subtitles, write GIF.

Output:
  assets/shadowpay-walkthrough-en-2min.mp4
  assets/shadowpay-walkthrough-en-2min.gif

Why a separate script (instead of extending build_walkthrough.py):
  - The 2-min cut isn't a re-encode of the long cut: it's a different
    selection of the source webm and a different narration script.
  - The long cut (4:43) is the "deep dive"; the short cut (~2 min) is the
    optional teaser. Keeping the two pipelines side-by-side lets us evolve
    them independently.
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import edge_tts


# ────────────────────── PATHS / TOOLS ──────────────────────

ROOT = Path(__file__).resolve().parents[1]
VT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
SOURCE_WEBM = VT / "_video_en" / "walkthrough.webm"
TMP = VT / "_short_en"
TMP.mkdir(parents=True, exist_ok=True)

PORTABLE = Path("C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe")
PORTABLE_PROBE = PORTABLE.with_name("ffprobe.exe")
FFMPEG = str(PORTABLE) if PORTABLE.exists() else (shutil.which("ffmpeg") or "")
FFPROBE = str(PORTABLE_PROBE) if PORTABLE_PROBE.exists() else (shutil.which("ffprobe") or "")
if not FFMPEG or not FFPROBE:
    sys.stderr.write("ffmpeg/ffprobe not found\n")
    sys.exit(1)

W, H = 1920, 1080
EDGE_VOICE = "en-US-GuyNeural"
EDGE_RATE = "+12%"  # slightly faster than the long cut so 2 min feels punchy


# ────────────────────── CLIP SPEC ──────────────────────
#
# `src_start`/`src_end` are timestamps (seconds) into walkthrough.webm.
# The recorder log cited the following per-scene cumulative offsets:
#   scene 1 (intro)         0.00 - 12.20
#   scene 2 (problem)      12.20 - 28.49
#   scene 3 (solution)     28.49 - 45.95
#   scene 4 (demo bar)     45.95 - 57.80
#   scene 5 (employer)     57.80 - 70.69
#   scene 6 (fund)         70.69 - 96.76    [REAL TX — Fund 10000 USDT]
#   scene 7 (streams)      96.76 - 109.84
#   scene 8 (reveal)      109.84 - 134.21   [REAL FHE user-decryption]
#   scene 9 (swap empl)   134.21 - 140.67
#   scene 10 (claim)      140.67 - 177.30   [REAL 3-TX — requestClaim/dec/finalize]
#   scene 11 (landed)     177.30 - 190.51
#   scene 12 (swap aud)   190.51 - 196.10
#   scene 13 (auditor)    196.10 - 205.16
#   scene 14 (unlock)     205.16 - 233.18   [REAL TX — unlockForAudit]
#   scene 15 (outro)      233.18 - 249.77
#   scene 16 (verify)     249.77 - 259.67
#   scene 17 (closing)    259.67 - 281.03

@dataclass
class Clip:
    idx: int
    src_start: float        # cut start in walkthrough.webm
    src_end: float          # cut end   in walkthrough.webm
    narration: str          # voiceover text
    caption: str            # SRT caption (usually a shorter version)


# Clip cuts are tuned so each "real Sepolia tx" scene captures the WHOLE
# moment of action: a beat BEFORE the saffron click pulse fires (so the
# viewer sees the button highlighted), the click, the wait, and the
# success toast. Click times come from the recorder's per-scene work:
#
#   scene 6 (fund)    starts ~70.7s, click fires at ~72.4s, toast ~85s
#   scene 8 (reveal)  starts ~109.8s, click ~112.5s, cleartext ~115s
#   scene 10 (claim)  starts ~140.7s, click ~143.4s, toast ~177s
#   scene 14 (unlock) starts ~205.2s, click ~206.4s, toast ~213s
CLIPS: list[Clip] = [
    Clip(
        1, 0.0, 7.0,
        "ShadowPay — confidential payroll on Zama FHEVM. Encrypted salary streams. Auditors still satisfied.",
        "Confidential payroll on Zama FHEVM",
    ),
    Clip(
        2, 32.0, 44.0,
        "Salary rates, accruals and aggregates live on-chain as encrypted ciphertexts. Computed under FHE, never decrypted at rest.",
        "Salaries encrypted on-chain forever",
    ),
    Clip(
        # Start 1.5s BEFORE the Fund click so the saffron pulse around the
        # button is visible in the cut.
        3, 71.0, 91.0,
        "Step one. The employer funds the vault with ten thousand USDT. The amount is public, but the company commitment lands as an encrypted aggregate. That toast is a real Sepolia confirmation.",
        "Employer funds the vault — real Sepolia tx",
    ),
    Clip(
        # Start ~1s before the Reveal click; end after the cleartext renders.
        4, 111.0, 128.0,
        "Step two. The employer clicks Reveal on the encrypted commitment. Zama's relayer signs a user-decryption — only the employer sees the cleartext.",
        "Reveal: only the employer can decrypt",
    ),
    Clip(
        # Start ~1s before the Claim click (catches the saffron pulse on the
        # 'Claim now' button), end ~3s past the toast which lives in scene 11.
        5, 142.0, 180.0,
        "Step three. The employee clicks Claim now. Three real on-chain transactions fire in sequence: requestClaim accrues under FHE, the KMS publicly decrypts the amount, and finalizeClaim transfers USDT. No JSON, no hashes, just one button.",
        "Employee claim: 3 real Sepolia txs, one button",
    ),
    Clip(
        # Start at the top of scene 14 (so the company-pick + Unlock
        # click pulses both land in the cut), end after the unlockForAudit
        # tx confirms (~src 232 — toast appears around src 230). Clip 6
        # is the longest single-action clip on purpose: viewers need to
        # SEE the period status flip from "Ready to unlock" to "Unlocked"
        # for the auditor scene to mean anything.
        6, 205.0, 233.0,
        "Step four. The auditor wallet. Once the audit delay elapses, the auditor unlocks a closed period. The KMS reveals the period total — and only the period total. No live payroll. No individual salaries. Compliance without surveillance.",
        "Auditor unlocks period totals only",
    ),
    Clip(
        7, 270.0, 279.0,
        "One ciphertext. Three views: employer, employee, auditor. All on Sepolia. All open source. ShadowPay.",
        "One ciphertext, three views — Sepolia, open source",
    ),
]


# ────────────────────── HELPERS ──────────────────────

def run(cmd: list[str], **kw) -> None:
    subprocess.run(cmd, check=True, **kw)


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)],
        text=True,
    )
    return float(out.strip())


def srt_ts(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = seconds % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


# ────────────────────── PIPELINE ──────────────────────

def slice_clips() -> list[Path]:
    """Cut each clip out of walkthrough.webm and re-encode to a uniform
    1080p / 30 fps H.264 MP4. Re-encoding (not stream-copying) is the only
    way to get clean cuts at non-keyframe boundaries — concat-without-cut
    would drift by up to 2s on a libvpx-vp9 source."""
    paths: list[Path] = []
    for clip in CLIPS:
        out = TMP / f"clip-{clip.idx:02d}.mp4"
        dur = clip.src_end - clip.src_start
        run([
            FFMPEG, "-y", "-loglevel", "error",
            "-ss", f"{clip.src_start}", "-t", f"{dur}",
            "-i", str(SOURCE_WEBM),
            "-vf", f"scale={W}:{H}:force_original_aspect_ratio=decrease,"
                   f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=#F5EFE0,fps=30",
            "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-preset", "medium", "-crf", "20",
            "-an",
            str(out),
        ])
        actual = probe_duration(out)
        print(f"  clip {clip.idx} src=[{clip.src_start:6.1f}..{clip.src_end:6.1f}]  -> {actual:5.2f}s  '{clip.caption}'", flush=True)
        paths.append(out)
    return paths


def concat_clips(paths: list[Path]) -> Path:
    """ffmpeg concat with the demuxer is reliable when every input shares
    the same codec params (which we just enforced in slice_clips)."""
    list_path = TMP / "concat.txt"
    list_path.write_text("\n".join(f"file '{p.as_posix()}'" for p in paths))
    out = TMP / "video.mp4"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(list_path),
        "-c", "copy",
        str(out),
    ])
    return out


async def render_narration() -> list[tuple[Clip, Path, float, list[tuple[float, float, str]]]]:
    """Generate one MP3 per clip via Edge-TTS AND collect WordBoundary
    events so the SRT can show the actual narration text in chunks of ~7
    words instead of one static caption per clip.

    Returns (clip, mp3, duration, [(start_s, end_s, phrase), ...]) tuples.
    The phrase list is empty if the cached MP3 is reused (we re-render
    when --force-narration is passed).
    """
    out: list[tuple[Clip, Path, float, list[tuple[float, float, str]]]] = []
    for clip in CLIPS:
        mp3 = TMP / f"narration-{clip.idx:02d}.mp3"
        words_path = mp3.with_suffix(".words.txt")  # cache word boundaries

        if not (mp3.exists() and mp3.stat().st_size > 1024 and words_path.exists()):
            # boundary='WordBoundary' is required — Edge-TTS 6+ defaults to
            # SentenceBoundary, which would give us only one timestamp per
            # narration and ruin the per-phrase SRT.
            communicate = edge_tts.Communicate(
                clip.narration,
                voice=EDGE_VOICE,
                rate=EDGE_RATE,
                boundary="WordBoundary",
            )
            words: list[tuple[float, float, str]] = []  # (offset_s, duration_s, text)
            with open(mp3, "wb") as audio_f:
                async for chunk in communicate.stream():
                    if chunk["type"] == "audio":
                        audio_f.write(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        offset_s = chunk["offset"] / 10_000_000.0
                        dur_s = chunk["duration"] / 10_000_000.0
                        words.append((offset_s, dur_s, chunk["text"]))
            words_path.write_text(
                "\n".join(f"{o}\t{d}\t{t}" for o, d, t in words),
                encoding="utf-8",
            )
        else:
            words = []
            for line in words_path.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                o, d, t = line.split("\t", 2)
                words.append((float(o), float(d), t))

        dur = probe_duration(mp3)
        print(f"  clip {clip.idx} narration -> {mp3.name}  {dur:5.2f}s  ({len(words)} word boundaries)", flush=True)
        out.append((clip, mp3, dur, words))
    return out


def chunk_words(words: list[tuple[float, float, str]],
                source_text: str,
                target_words_per_phrase: int = 7,
                min_phrase_seconds: float = 1.5) -> list[tuple[float, float, str]]:
    """Group word boundaries into 5-9-word phrases that fit on one subtitle
    line. The displayed phrase text is taken from the SOURCE narration so
    punctuation and capitalisation are preserved (Edge-TTS WordBoundary
    events strip punctuation). Sentence-final commas/periods/etc. force a
    break. Returns (start_s, end_s, source_phrase) tuples."""
    if not words:
        return []

    # Tokenise the source so each token corresponds to one Edge-TTS word.
    # Edge-TTS emits one boundary event per *spoken* word, so pure-symbol
    # tokens like '—' or '·' must be glued to the next word; otherwise the
    # source list is longer than the boundary list and we'd lose the tail
    # of every clip's narration.
    raw_tokens = source_text.split()
    source_tokens: list[str] = []
    pending_prefix = ""
    for tok in raw_tokens:
        if not any(ch.isalnum() for ch in tok):
            # pure-symbol token (em-dash, mid-dot, …); attach to the next word
            pending_prefix += tok + " "
            continue
        source_tokens.append(pending_prefix + tok)
        pending_prefix = ""
    if pending_prefix:
        # trailing punctuation token: glue to the last word
        source_tokens[-1] += " " + pending_prefix.strip()

    if len(source_tokens) != len(words):
        # Last-resort fallback: if counts still disagree (e.g. an abbreviation
        # split differently or an unexpected hyphenation), trim to the shorter.
        n = min(len(source_tokens), len(words))
        source_tokens = source_tokens[:n]
        words = words[:n]

    phrases: list[tuple[float, float, str]] = []
    buf_idxs: list[int] = []
    for i, src in enumerate(source_tokens):
        buf_idxs.append(i)
        sentence_break = src.endswith((".", "!", "?", ":", ";"))
        soft_break = src.endswith((",", "—"))
        long_enough = len(buf_idxs) >= target_words_per_phrase
        if sentence_break or (soft_break and len(buf_idxs) >= 4) or long_enough:
            start = words[buf_idxs[0]][0]
            end = words[buf_idxs[-1]][0] + words[buf_idxs[-1]][1]
            text = " ".join(source_tokens[j] for j in buf_idxs)
            if end - start < min_phrase_seconds:
                end = start + min_phrase_seconds
            phrases.append((start, end, text))
            buf_idxs = []
    if buf_idxs:
        start = words[buf_idxs[0]][0]
        end = words[buf_idxs[-1]][0] + words[buf_idxs[-1]][1]
        text = " ".join(source_tokens[j] for j in buf_idxs)
        phrases.append((start, end, text))
    return phrases


def build_audio_track(rows: list[tuple[Clip, Path, float, list[tuple[float, float, str]]]],
                      clip_paths: list[Path],
                      total_duration: float) -> Path:
    """Place each narration MP3 at its clip's start offset on the timeline.
    Uses amix with normalize=0 (clips never overlap) plus dynaudnorm so
    silent gaps don't drag perceived loudness through the floor."""
    inputs: list[str] = []
    for _, mp3, _, _ in rows:
        inputs += ["-i", str(mp3)]

    # cumulative start offset of each clip on the OUTPUT timeline
    offsets: list[float] = []
    cur = 0.0
    for p in clip_paths:
        offsets.append(cur)
        cur += probe_duration(p)

    parts: list[str] = []
    labels: list[str] = []
    for i, off in enumerate(offsets):
        delay_ms = int(round(off * 1000))
        parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms}[a{i}]")
        labels.append(f"[a{i}]")
    parts.append(
        f"{''.join(labels)}amix=inputs={len(rows)}:duration=longest"
        f":dropout_transition=0:normalize=0,"
        f"dynaudnorm=f=200:g=15:p=0.71:m=10[aout]"
    )
    filter_complex = ";".join(parts)
    out = TMP / "audio.aac"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        *inputs,
        "-filter_complex", filter_complex,
        "-map", "[aout]",
        "-c:a", "aac", "-b:a", "160k",
        "-t", f"{total_duration:.3f}",
        str(out),
    ])
    return out


def write_srt(rows: list[tuple[Clip, Path, float, list[tuple[float, float, str]]]],
              clip_paths: list[Path]) -> Path:
    """Build a TRANSCRIPT-style SRT: one cue per phrase (5-9 words), aligned
    to the actual word-boundary timestamps from Edge-TTS. The phrase windows
    are shifted by the clip's offset on the output timeline so the SRT
    stays in sync with the muxed audio.

    If a clip has no word boundaries (cached from before this feature
    landed), fall back to the static caption stretched across the clip."""
    srt = TMP / "narration.srt"
    lines: list[str] = []
    cue_idx = 0
    cur_offset = 0.0
    for (clip, _mp3, _nar_dur, words), p in zip(rows, clip_paths):
        clip_dur = probe_duration(p)
        if words:
            phrases = chunk_words(words, clip.narration)
            for ph_start, ph_end, text in phrases:
                cue_idx += 1
                # clamp the phrase end so it never exceeds the clip window
                t_start = cur_offset + ph_start
                t_end = cur_offset + min(ph_end, clip_dur)
                lines.append(f"{cue_idx}\n{srt_ts(t_start)} --> {srt_ts(t_end)}\n{text}\n")
        else:
            cue_idx += 1
            t_start = cur_offset
            t_end = cur_offset + clip_dur
            lines.append(f"{cue_idx}\n{srt_ts(t_start)} --> {srt_ts(t_end)}\n{clip.caption}\n")
        cur_offset += clip_dur
    srt.write_text("\n".join(lines), encoding="utf-8")
    return srt


def burn_and_mux(video: Path, audio: Path, srt: Path, dst: Path) -> None:
    """Burn subtitles + mux audio in one pass. Filter paths must be
    basenames (cwd=TMP) because Windows drive letters confuse ffmpeg's
    filter parser."""
    local_srt = TMP / "narration.srt"
    if srt.resolve() != local_srt.resolve():
        shutil.copy(srt, local_srt)
    style = (
        "FontName=Microsoft YaHei,FontSize=14,"
        "PrimaryColour=&H001A1611&,"
        "OutlineColour=&H00FAF6EC&,"
        "BorderStyle=1,Outline=4,Shadow=0,"
        "MarginV=24,Alignment=2"
    )
    vf = f"subtitles=narration.srt:fontsdir=.:force_style='{style}'"
    out = TMP / "out.mp4"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", video.name, "-i", audio.name,
        "-vf", vf,
        "-map", "0:v", "-map", "1:a",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "160k",
        "-shortest", "-movflags", "+faststart",
        out.name,
    ], cwd=TMP)
    shutil.copy(out, dst)


def make_gif(src: Path, dst: Path, start: float = 41.0,
             max_seconds: float = 16.0, fps: int = 8, width: int = 720) -> None:
    """Default GIF window centres on clip 5 (Employee claim, 3 real txs).
    Fund + reveal already played, so this is the most visually engaging
    slice for an autoplay README preview."""
    palette = TMP / "palette.png"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-ss", f"{start}", "-t", f"{max_seconds}", "-i", str(src),
        "-vf", f"fps={fps},scale={width}:-1:flags=lanczos,palettegen",
        str(palette),
    ])
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-ss", f"{start}", "-t", f"{max_seconds}", "-i", str(src), "-i", str(palette),
        "-lavfi", f"fps={fps},scale={width}:-1:flags=lanczos[x];[x][1:v]paletteuse",
        str(dst),
    ])


# ────────────────────── MAIN ──────────────────────

async def main_async() -> int:
    if not SOURCE_WEBM.exists():
        sys.stderr.write(f"missing source recording: {SOURCE_WEBM}\n")
        return 1

    print("1) Slicing clips out of walkthrough.webm", flush=True)
    clip_paths = slice_clips()
    total_dur = sum(probe_duration(p) for p in clip_paths)
    print(f"   sliced {len(clip_paths)} clips, total {total_dur:.1f}s\n", flush=True)

    print("2) Rendering Edge-TTS narration", flush=True)
    rows = await render_narration()
    nar_dur = sum(d for _, _, d, _ in rows)
    print(f"   narration total {nar_dur:.1f}s\n", flush=True)

    print("3) Concatenating clips", flush=True)
    video = concat_clips(clip_paths)

    print("4) Mixing narration on the timeline", flush=True)
    audio = build_audio_track(rows, clip_paths, total_dur)

    print("5) Writing SRT + burning + muxing", flush=True)
    srt = write_srt(rows, clip_paths)
    final = ASSETS / "shadowpay-walkthrough-en-2min.mp4"
    burn_and_mux(video, audio, srt, final)

    print("6) GIF preview", flush=True)
    final_gif = ASSETS / "shadowpay-walkthrough-en-2min.gif"
    make_gif(final, final_gif)

    fdur = probe_duration(final)
    fsize = final.stat().st_size / 1024 / 1024
    print(f"\nDone.")
    print(f"  Video: {final}  ({fdur:.1f}s · {fsize:.1f} MB)")
    print(f"  Preview: {final_gif}  ({final_gif.stat().st_size/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main_async()))
