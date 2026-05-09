"""
Build the narrated walkthrough MP4 from the manifest produced by narrate.py.

Strategy (kept deliberately simple so 17 scenes don't become a 2-screen ffmpeg
filtergraph):
  1. For each scene
       - take its measured audio (+0.4s silence tail for breathing room)
       - render the matching screenshot/card to a 1920x1080 still
       - mux into a single H.264/AAC clip of exactly that length
  2. Use ffmpeg's concat demuxer to glue all 17 scene clips into one stream
  3. Burn the SRT subtitles onto the concatenated video using the `subtitles`
     filter; the SRT timestamps were authored to match the same per-scene
     durations so they stay aligned through the concat.

Inputs:
  video-teaser/_audio/narration.txt   tab-separated manifest written by narrate.py
  video-teaser/_audio/narration.srt   subtitle file (timestamps already absolute)
  video-teaser/_audio/scene-NN.mp3    per-scene narration

Outputs:
  assets/shadowpay-teaser-narrated.mp4
  assets/shadowpay-teaser-narrated.gif (small preview)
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
SHOTS = ASSETS / "screenshots"
AUD_DIR = VT / "_audio"
TMP_DIR = VT / "_tmp_narrated"

PORTABLE_FFMPEG = Path("C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe")
PORTABLE_FFPROBE = Path("C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffprobe.exe")
FFMPEG = str(PORTABLE_FFMPEG) if PORTABLE_FFMPEG.exists() else (shutil.which("ffmpeg") or "")
FFPROBE = str(PORTABLE_FFPROBE) if PORTABLE_FFPROBE.exists() else (shutil.which("ffprobe") or "")
if not FFMPEG or not FFPROBE:
    print("ffmpeg/ffprobe not found", file=sys.stderr)
    sys.exit(1)

W, H = 1920, 1080
FPS = 30
BREATH = 0.4   # silence tail per scene; matches narrate.py
BG = "#F5EFE0"
INK_PRIMARY = "#1A1611"
INK_MUTED = "#6B5D4A"

# Map narrate.py logical image labels → screenshot file (or None for cards)
IMAGE_FILES: dict[str, Path | None] = {
    "title": None,                                 # rendered as a card
    "outro": None,                                 # rendered as a card
    "hero": SHOTS / "01-hero.png",
    "demo_bar": SHOTS / "14-demo-bar-expanded.png",
    "employer": SHOTS / "11-live-employer.png",
    "employee": SHOTS / "12-live-employee.png",
    "auditor": SHOTS / "13-live-auditor.png",
}

# ────────────────────── HELPERS ──────────────────────

@dataclass
class SceneRow:
    idx: int
    image: str
    start: float
    end: float
    mp3: Path
    caption: str
    narration: str

    @property
    def audio_duration(self) -> float:
        return self.end - self.start


def run(cmd: list[str], **kw) -> None:
    subprocess.run(cmd, check=True, **kw)


def parse_manifest(path: Path) -> list[SceneRow]:
    rows: list[SceneRow] = []
    lines = path.read_text(encoding="utf-8").splitlines()
    for line in lines[1:]:
        parts = line.split("\t")
        if len(parts) < 7:
            continue
        idx, image, start, end, mp3, caption, narration = parts[:7]
        rows.append(SceneRow(
            idx=int(idx),
            image=image,
            start=float(start),
            end=float(end),
            mp3=(VT / mp3).resolve(),
            caption=caption,
            narration=narration,
        ))
    return rows


def ensure_fonts() -> tuple[Path, Path]:
    """Copy system fonts into TMP_DIR — Windows absolute paths (with `:`)
    confuse ffmpeg's filter parser. We need a Chinese-capable family for
    both card text and burned-in subtitles."""
    bold = TMP_DIR / "bold.ttc"
    reg = TMP_DIR / "reg.ttc"
    if not bold.exists():
        # Microsoft YaHei Bold — full CJK coverage
        for src in ("/c/Windows/Fonts/msyhbd.ttc", "C:/Windows/Fonts/msyhbd.ttc"):
            if Path(src).exists():
                shutil.copy(src, bold)
                break
    if not reg.exists():
        for src in ("/c/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/msyh.ttc"):
            if Path(src).exists():
                shutil.copy(src, reg)
                break
    return bold, reg


def render_card(out: Path, primary: str, secondary: str, font_bold: Path, font_reg: Path) -> None:
    """Render a centered card. We split each line into a `textfile` so we
    can carry CJK characters without bash/ffmpeg quoting headaches.
    All filter paths are *basenames* — ffmpeg is invoked with cwd=TMP_DIR
    because absolute Windows paths (with `:`) collide with the option
    separator inside drawtext filters."""
    primary_txt = TMP_DIR / f"{out.stem}-primary.txt"
    secondary_txt = TMP_DIR / f"{out.stem}-secondary.txt"
    primary_txt.write_text(primary, encoding="utf-8")
    secondary_txt.write_text(secondary, encoding="utf-8")
    vf = (
        f"drawtext=fontfile={font_bold.name}:textfile={primary_txt.name}:"
        f"fontcolor={INK_PRIMARY}:fontsize=80:x=(w-text_w)/2:y=(h-text_h)/2-40,"
        f"drawtext=fontfile={font_reg.name}:textfile={secondary_txt.name}:"
        f"fontcolor={INK_MUTED}:fontsize=34:x=(w-text_w)/2:y=(h-text_h)/2+80"
    )
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-f", "lavfi", "-i", f"color={BG}:s={W}x{H}:d=1",
        "-vf", vf, "-frames:v", "1", out.name,
    ], cwd=TMP_DIR)


def prep_screenshot(src: Path, dst: Path) -> None:
    vf = (
        f"scale='min({W}*0.94,iw)':'min({H}*0.90,ih)':force_original_aspect_ratio=decrease,"
        f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={BG}"
    )
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", str(src), "-vf", vf, str(dst),
    ])


def make_padded_audio(src: Path, dst: Path, breath: float) -> None:
    """Re-encode the scene's mp3 with `breath` seconds of silence appended,
    so the visual stays after the speaker finishes."""
    af = f"apad=pad_dur={breath}"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", str(src), "-af", af,
        "-ac", "1", "-ar", "44100",
        "-c:a", "aac", "-b:a", "128k",
        str(dst),
    ])


def make_scene_clip(image: Path, audio: Path, duration: float, dst: Path) -> None:
    """Mux a still image with the padded audio into a single .mp4 clip
    of exactly `duration` seconds."""
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-loop", "1", "-t", f"{duration:.3f}", "-i", str(image),
        "-i", str(audio),
        "-r", str(FPS),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "128k",
        "-shortest", "-movflags", "+faststart",
        str(dst),
    ])


def srt_time(t: float) -> str:
    h, rem = divmod(int(t), 3600)
    m, s = divmod(rem, 60)
    ms = int(round((t - int(t)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt_aligned(scenes: list[SceneRow], out_path: Path, breath: float) -> None:
    """Recompute SRT timestamps so they match the *built* video timeline
    (each scene = audio + BREATH tail, concatenated end-to-end). This may
    differ slightly from narrate.py's 0.4s-gap timeline if the rounding
    diverges, so we re-emit them here for safety."""
    lines: list[str] = []
    cursor = 0.0
    for scene in scenes:
        scene_len = scene.audio_duration + breath  # audio + tail silence
        # Captions live for the audio portion only; small lead-in (-0.05) so
        # the chip appears right when the speaker starts.
        cap_start = max(0.0, cursor - 0.05)
        cap_end = cursor + scene.audio_duration
        lines.append(str(scene.idx))
        lines.append(f"{srt_time(cap_start)} --> {srt_time(cap_end)}")
        lines.append(scene.caption)
        lines.append("")
        cursor += scene_len
    out_path.write_text("\n".join(lines), encoding="utf-8")


def concat_clips(clips: list[Path], dst: Path) -> None:
    """Use the concat demuxer (lossless container-level join). All clips
    must share codec/timebase, which they do because we encoded them all
    with identical ffmpeg flags above."""
    list_file = TMP_DIR / "concat-list.txt"
    list_file.write_text(
        "\n".join(f"file '{c.as_posix()}'" for c in clips),
        encoding="utf-8",
    )
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(list_file),
        "-c", "copy", "-movflags", "+faststart",
        str(dst),
    ])


def burn_subtitles(src_video: Path, srt: Path, dst: Path) -> None:
    """Burn the aligned SRT into the video using the `subtitles` filter
    with our Ivory + Saffron palette. ffmpeg is invoked with cwd=TMP_DIR
    so all filter-side paths are basenames (avoiding the `:` colon
    collision with Windows drive letters)."""
    local_srt = TMP_DIR / "narration.srt"
    shutil.copy(srt, local_srt)
    # Copy the source video into TMP_DIR too so its path stays basename-local.
    local_src = TMP_DIR / "rough.mp4"
    if src_video.resolve() != local_src.resolve():
        shutil.copy(src_video, local_src)
    local_dst = TMP_DIR / "final.mp4"

    style = (
        "FontName=Microsoft YaHei,FontSize=22,"
        "PrimaryColour=&H00111622&,OutlineColour=&H00E0EFF5&,"
        "BackColour=&H00E0EFF5&,BorderStyle=3,Outline=8,Shadow=0,"
        "MarginV=40,Alignment=2"
    )
    vf = f"subtitles=narration.srt:fontsdir=.:force_style='{style}'"
    run([
        FFMPEG, "-y", "-loglevel", "error",
        "-i", local_src.name,
        "-vf", vf,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20",
        "-c:a", "copy", "-movflags", "+faststart",
        local_dst.name,
    ], cwd=TMP_DIR)
    shutil.copy(local_dst, dst)


def make_gif(src_video: Path, dst: Path, fps: int = 8, width: int = 720,
             start: float = 49.0, max_seconds: float = 16.0) -> None:
    """Generate a small GIF preview from the most visually interesting
    segment (employer flow → audit reveal). 8 fps × 16 s × 720 px keeps
    the file small enough to embed in the README."""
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
    if not manifest.exists():
        print(f"Missing {manifest} — run narrate.py first.", file=sys.stderr)
        return 1
    scenes = parse_manifest(manifest)
    if not scenes:
        print("Manifest is empty.", file=sys.stderr)
        return 1
    print(f"Loaded {len(scenes)} scenes from manifest")

    bold, reg = ensure_fonts()

    print("1) Rendering title + outro cards")
    cards = {
        "title": (
            "ShadowPay",
            "基于 Zama FHEVM 的链上隐私工资协议",
        ),
        "outro": (
            "一个加密真相，三个解密视图",
            "雇主 109.31  ·  员工 109.31  ·  审计师 109.31  USDT",
        ),
    }
    for label, (primary, secondary) in cards.items():
        out = TMP_DIR / f"card-{label}.png"
        render_card(out, primary, secondary, bold, reg)

    print("2) Prepping unique screenshots")
    prepped: dict[str, Path] = {}
    for label, src in IMAGE_FILES.items():
        if src is None:
            prepped[label] = TMP_DIR / f"card-{label}.png"
            continue
        if not src.exists():
            print(f"Missing screenshot: {src}", file=sys.stderr)
            return 1
        out = TMP_DIR / f"shot-{label}.png"
        prep_screenshot(src, out)
        prepped[label] = out

    print("3) Padding scene audios + muxing per-scene clips")
    clips: list[Path] = []
    for scene in scenes:
        if scene.image not in prepped:
            print(f"  scene {scene.idx} unknown image label '{scene.image}'", file=sys.stderr)
            return 1
        padded = TMP_DIR / f"audio-{scene.idx:02d}.m4a"
        make_padded_audio(scene.mp3, padded, BREATH)
        clip_dur = scene.audio_duration + BREATH
        clip = TMP_DIR / f"scene-{scene.idx:02d}.mp4"
        make_scene_clip(prepped[scene.image], padded, clip_dur, clip)
        print(f"  scene {scene.idx:02d} -> {clip.name}  ({clip_dur:.2f}s)  image={scene.image}")
        clips.append(clip)

    print("4) Concat all 17 scene clips")
    rough = TMP_DIR / "rough.mp4"
    concat_clips(clips, rough)

    print("5) Burning subtitles aligned to the built timeline")
    aligned_srt = TMP_DIR / "aligned.srt"
    write_srt_aligned(scenes, aligned_srt, BREATH)
    final_mp4 = ASSETS / "shadowpay-teaser-narrated.mp4"
    burn_subtitles(rough, aligned_srt, final_mp4)

    print("6) Building GIF preview")
    final_gif = ASSETS / "shadowpay-teaser-narrated.gif"
    make_gif(final_mp4, final_gif)

    # Total length sanity printout
    total = sum(s.audio_duration + BREATH for s in scenes)
    print(f"\nDone. Output: {final_mp4}  ({total:.1f}s = {total/60:.1f} min)")
    print(f"Preview:      {final_gif}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
