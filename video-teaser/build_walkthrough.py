"""
Stitch the Playwright-recorded walkthrough (.webm) with the per-scene
narration MP3s and burned-in SRT subtitles into a final shipping MP4.

Inputs:
  video-teaser/_video_<lang>/walkthrough.webm   Playwright recording
  video-teaser/_audio_<lang>/scene-NN.mp3       per-scene narration
  video-teaser/_audio_<lang>/narration.txt      manifest with timings
  video-teaser/_audio_<lang>/narration.srt      subtitle file

Outputs:
  assets/shadowpay-walkthrough-<lang>.mp4       1920x1080 narrated walkthrough
  assets/shadowpay-walkthrough-<lang>.gif       16-second teaser GIF

The audio offsets come from the SAME manifest the recording driver
honoured, so the narration and motion stay in sync without any
hand-tuned per-scene offsets.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

# ────────────────────── PATHS / TOOLS ──────────────────────

ROOT = Path(__file__).resolve().parents[1]
VT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
LANG = os.environ.get("SHADOWPAY_LANG", "en").lower()

AUD_DIR = VT / (f"_audio_{LANG}" if LANG != "zh" else "_audio")
VIDEO_DIR = VT / f"_video_{LANG}"
TMP_DIR = VT / f"_tmp_walkthrough_{LANG}"

PORTABLE = Path("C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe")
PORTABLE_PROBE = PORTABLE.with_name("ffprobe.exe")
FFMPEG = str(PORTABLE) if PORTABLE.exists() else (shutil.which("ffmpeg") or "")
FFPROBE = str(PORTABLE_PROBE) if PORTABLE_PROBE.exists() else (shutil.which("ffprobe") or "")
if not FFMPEG or not FFPROBE:
    print("ffmpeg/ffprobe not found", file=sys.stderr)
    sys.exit(1)

W, H = 1920, 1080


# ────────────────────── HELPERS ──────────────────────

@dataclass
class SceneRow:
    idx: int
    image: str
    start: float
    end: float
    mp3: Path
    caption: str


def parse_manifest(path: Path) -> list[SceneRow]:
    rows: list[SceneRow] = []
    for line in path.read_text(encoding="utf-8").splitlines()[1:]:
        parts = line.split("\t")
        if len(parts) < 7:
            continue
        idx, image, start, end, mp3, caption, _narr = parts[:7]
        rows.append(SceneRow(int(idx), image, float(start), float(end),
                             (VT / mp3).resolve(), caption))
    return rows


def run(cmd: list[str], **kw) -> None:
    subprocess.run(cmd, check=True, **kw)


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [FFPROBE, "-v", "error",
         "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1",
         str(path)],
        text=True,
    )
    return float(out.strip())


def transcode_webm_to_mp4(src: Path, dst: Path, pad_tail_seconds: float = 0.0) -> None:
    """Re-encode the recording at exactly 1920x1080 / 30 fps so the
    rest of the pipeline has a predictable canvas. Preserve the original
    aspect ratio with letterboxing if Playwright's video diverged. If
    `pad_tail_seconds` > 0, freeze the last frame for that long so the
    closing narration has somewhere to sit (Playwright's wait_for_timeout
    accumulates a small drift versus the audio total)."""
    vf_parts = [
        f"scale={W}:{H}:force_original_aspect_ratio=decrease",
        f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=#F5EFE0",
        "fps=30",
    ]
    if pad_tail_seconds > 0:
        # tpad freezes the final frame; clone_last is the desired mode
        vf_parts.append(f"tpad=stop_mode=clone:stop_duration={pad_tail_seconds:.2f}")
    vf = ",".join(vf_parts)
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", str(src),
        "-vf", vf,
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "medium", "-crf", "20",
        "-an",
        str(dst),
    ])


def build_audio_track(scenes: list[SceneRow], total_seconds: float, dst: Path) -> None:
    """Mix the per-scene MP3s into a single AAC track using `adelay`. The
    offsets come directly from the manifest, so what the driver scheduled
    on the timeline is what we mix here."""
    if not scenes:
        return
    inputs: list[str] = []
    for s in scenes:
        inputs += ["-i", str(s.mp3)]
    parts = []
    labels = []
    for i, s in enumerate(scenes):
        delay_ms = int(round(s.start * 1000))
        parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms}[a{i}]")
        labels.append(f"[a{i}]")
    # IMPORTANT: amix divides each input by N to prevent clipping ("normalize"
    # mode). Since our 17 narration tracks NEVER overlap (each scene has its
    # own slot on the timeline), normalize=0 gives correct unity gain — at any
    # given moment exactly one input is non-silent, so the sum equals the
    # original. With normalize=1 (default) we lost ~24 dB on a 17-input mix
    # and only recovered ~6 dB with volume=2.0, leaving the final track
    # painfully quiet. dynaudnorm afterwards rides the level so silent gaps
    # don't push perceived loudness through the floor either.
    parts.append(
        f"{''.join(labels)}amix=inputs={len(scenes)}:duration=longest"
        f":dropout_transition=0:normalize=0,"
        f"dynaudnorm=f=200:g=15:p=0.71:m=10[aout]"
    )
    filter_complex = ";".join(parts)
    run([
        FFMPEG, "-y", "-loglevel", "error",
        *inputs,
        "-filter_complex", filter_complex,
        "-map", "[aout]",
        "-c:a", "aac", "-b:a", "160k",
        "-t", f"{total_seconds:.3f}",
        str(dst),
    ])


def burn_subtitles_and_mux(src_video: Path, src_audio: Path, srt: Path, dst: Path) -> None:
    """Burn the SRT into the video AND mux the audio in one pass.
    Filter paths must be basenames (cwd=TMP_DIR) because Windows
    drive letters confuse ffmpeg's filter parser."""
    local_srt = TMP_DIR / "narration.srt"
    shutil.copy(srt, local_srt)
    local_video = TMP_DIR / "video.mp4"
    if src_video.resolve() != local_video.resolve():
        shutil.copy(src_video, local_video)
    local_audio = TMP_DIR / "audio.aac"
    if src_audio.resolve() != local_audio.resolve():
        shutil.copy(src_audio, local_audio)
    local_out = TMP_DIR / "out.mp4"
    # Pick a font with both EN + CJK coverage so the same pipeline works
    # for both languages. BorderStyle=1 = outline only (no opaque box behind
    # the text — the user explicitly didn't want a background bar). FontSize
    # is in libass "script units" which scale to the play_res height (288 by
    # default), so 14 maps to roughly 52px on a 1080p canvas — a typical
    # broadcast subtitle size. The outline is a fully-opaque ivory so the
    # dark walnut text stays legible against any background, including the
    # employer console's saffron CTAs.
    style = (
        "FontName=Microsoft YaHei,FontSize=14,"
        "PrimaryColour=&H001A1611&,"            # walnut espresso text (matches --text-1)
        "OutlineColour=&H00FAF6EC&,"            # bright ivory halo
        "BorderStyle=1,Outline=4,Shadow=0,"     # fat halo so dark text always pops
        "MarginV=24,Alignment=2"
    )
    vf = f"subtitles=narration.srt:fontsdir=.:force_style='{style}'"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", local_video.name, "-i", local_audio.name,
        "-vf", vf,
        "-map", "0:v", "-map", "1:a",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "160k",
        "-shortest", "-movflags", "+faststart",
        local_out.name,
    ], cwd=TMP_DIR)
    shutil.copy(local_out, dst)


def make_gif(src_video: Path, dst: Path, start: float = 76.0,
             max_seconds: float = 16.0, fps: int = 8, width: int = 720) -> None:
    """Default start slice = scene 6 (employer Fund 10000 USDT button click +
    real Sepolia confirmation toast). That's the most visually compelling
    16-second window — viewers see the actual on-chain transaction land."""
    palette = TMP_DIR / "palette.png"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-ss", f"{start}", "-t", f"{max_seconds}", "-i", str(src_video),
        "-vf", f"fps={fps},scale={width}:-1:flags=lanczos,palettegen",
        str(palette),
    ])
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-ss", f"{start}", "-t", f"{max_seconds}", "-i", str(src_video), "-i", str(palette),
        "-lavfi", f"fps={fps},scale={width}:-1:flags=lanczos[x];[x][1:v]paletteuse",
        str(dst),
    ])


# ────────────────────── MAIN ──────────────────────

def main() -> int:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)

    manifest = AUD_DIR / "narration.txt"
    srt = AUD_DIR / "narration.srt"
    webm = VIDEO_DIR / "walkthrough.webm"
    if not (manifest.exists() and srt.exists() and webm.exists()):
        print(f"Missing inputs:\n  manifest={manifest.exists()}\n  srt={srt.exists()}\n  webm={webm.exists()}", file=sys.stderr)
        return 1

    scenes = parse_manifest(manifest)
    target_total = max(s.end for s in scenes) + 0.4  # tail breathing room

    print(f"1) Transcoding {webm.name} -> 1920x1080 mp4")
    base_video = TMP_DIR / "video.mp4"
    raw_dur = probe_duration(webm)
    pad_seconds = max(0.0, target_total - raw_dur + 0.4)
    if pad_seconds > 0:
        print(f"   recorded {raw_dur:.2f}s vs narration {target_total:.2f}s — freezing tail +{pad_seconds:.2f}s")
    transcode_webm_to_mp4(webm, base_video, pad_tail_seconds=pad_seconds)

    actual_video = probe_duration(base_video)
    print(f"   final video duration: {actual_video:.2f}s · narration target: {target_total:.2f}s")
    if actual_video < target_total - 1.0:
        print("   WARNING: video is shorter than narration; subtitles may run past the last frame.")

    print(f"2) Mixing per-scene narration into a single audio track")
    audio = TMP_DIR / "audio.aac"
    build_audio_track(scenes, target_total, audio)

    print(f"3) Burning subtitles + muxing audio")
    final_mp4 = ASSETS / f"shadowpay-walkthrough-{LANG}.mp4"
    burn_subtitles_and_mux(base_video, audio, srt, final_mp4)

    print(f"4) Generating GIF preview")
    final_gif = ASSETS / f"shadowpay-walkthrough-{LANG}.gif"
    make_gif(final_mp4, final_gif)

    final_dur = probe_duration(final_mp4)
    final_size = final_mp4.stat().st_size / 1024 / 1024
    print(f"\nDone.")
    print(f"  Video: {final_mp4}  ({final_dur:.1f}s · {final_size:.1f} MB)")
    print(f"  Preview: {final_gif}  ({final_gif.stat().st_size/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
