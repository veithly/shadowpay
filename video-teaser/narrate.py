"""
Generate per-scene TTS audio for the ShadowPay teaser.

Two backends, automatic fallback:
  1. **Edge-TTS** (`en-US-GuyNeural`) — broadcast-quality neural voice. The
     default. Requires outbound websocket to speech.platform.bing.com which
     can be blocked from some networks (notably mainland China, some
     corp DNS).
  2. **Windows SAPI** (`Microsoft David Desktop`) — offline, ships with
     Windows, guaranteed to work. Quality is "fine for a placeholder you'll
     replace with your own voice later", which is the user's stated goal.

Outputs (into video-teaser/_audio/):
  scene-N.mp3      one file per scene (MP3, 24kHz, mono)
  narration.txt    a flat manifest with start/end timestamps in seconds
  narration.srt    SRT-format subtitles aligned to the teaser timeline

The teaser scene timing must stay in sync with build.sh:
    title 2.5s, hero 3.5, bar 3.0, employer 4.0, employee 4.0,
    auditor 4.0, outro 3.5     (xfade overlap = 0.5s)
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path


VOICE = "en-US-GuyNeural"        # Edge-TTS preferred neural voice
RATE = "+5%"                     # Slight speed-up so captions fit their windows
SAPI_VOICE = "Microsoft David Desktop"  # Windows fallback (en-US male)
SAPI_RATE = 3                    # SAPI's `Rate` is -10..10; 3 ≈ 130% speed — keeps
                                 # placeholder narration close to the visible scene
                                 # windows without sounding rushed.

USE_SAPI = os.environ.get("SHADOWPAY_TTS", "auto").lower() == "sapi"


@dataclass(frozen=True)
class Scene:
    idx: int
    start: float   # absolute seconds in the teaser timeline
    duration: float
    caption: str   # one-liner shown on screen + spoken aloud


# MUST stay in lock-step with build_narrated.sh. The narrated build extends
# every visible scene to 4.5–5.5s so the SAPI placeholder voice (~140 wpm)
# can read the caption without clipping. The crossfade overlap is unchanged.
XF = 0.5
DURATIONS = {
    "title":    4.5,
    "hero":     5.0,
    "bar":      5.0,
    "employer": 5.0,
    "employee": 5.0,
    "auditor":  5.0,
    "outro":    5.5,
}
CAPTIONS = {
    "title":    "ShadowPay. Encrypted payroll on Zama FHEVM.",
    "hero":     "Salaries should be private. Block explorers shouldn't see them.",
    "bar":      "Three roles. One click each. No MetaMask.",
    "employer": "Create encrypted streams. Reveal payroll with one signature.",
    "employee": "Claim accrued salary in one tap. Settled in real USDT.",
    "auditor":  "Unlock one period at a time. Earlier ones stay sealed.",
    "outro":    "One truth, three views. The same number across all three roles.",
}


def build_scene_list() -> list[Scene]:
    scenes: list[Scene] = []
    cursor = 0.0
    for idx, key in enumerate(DURATIONS, start=1):
        scenes.append(Scene(idx=idx, start=cursor, duration=DURATIONS[key], caption=CAPTIONS[key]))
        # next scene starts (duration - xfade) later; the caption itself plays
        # within the *full* scene duration so the viewer reads it during the
        # crossfade too.
        cursor += DURATIONS[key] - XF
    # Last scene's true visible end is `cursor + XF` because there is no
    # successor to fade into.
    return scenes


async def render_one_edge(scene: Scene, out_dir: Path) -> Path:
    """Render with Edge-TTS (network)."""
    import edge_tts  # imported lazily so SAPI-only runs don't need the dep

    out_path = out_dir / f"scene-{scene.idx}.mp3"
    communicate = edge_tts.Communicate(scene.caption, voice=VOICE, rate=RATE)
    await communicate.save(str(out_path))
    return out_path


def render_one_sapi(scene: Scene, out_dir: Path) -> Path:
    """Render with Windows SAPI (offline). Outputs WAV first, then re-encodes
    to MP3 with ffmpeg so the rest of the pipeline stays format-agnostic."""
    wav_path = out_dir / f"scene-{scene.idx}.wav"
    mp3_path = out_dir / f"scene-{scene.idx}.mp3"

    # PowerShell script: SAPI → WAV. We escape the caption text via a
    # base64 round-trip to dodge quote-escaping nightmares (apostrophes,
    # double-quotes, ampersands, ...).
    import base64

    caption_b64 = base64.b64encode(scene.caption.encode("utf-16-le")).decode("ascii")
    ps = (
        "Add-Type -AssemblyName System.Speech;"
        "$bytes = [Convert]::FromBase64String('" + caption_b64 + "');"
        "$text = [System.Text.Encoding]::Unicode.GetString($bytes);"
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;"
        f"try {{ $s.SelectVoice('{SAPI_VOICE}') }} catch {{}};"
        f"$s.Rate = {SAPI_RATE};"
        f"$s.SetOutputToWaveFile('{wav_path}');"
        "$s.Speak($text);"
        "$s.Dispose();"
    )
    subprocess.check_call(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps],
    )

    # Re-encode WAV -> MP3 (mono, 24kHz, 96 kbps, deterministic).
    subprocess.check_call(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-i", str(wav_path),
            "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "96k",
            str(mp3_path),
        ]
    )
    wav_path.unlink(missing_ok=True)
    return mp3_path


async def render_one(scene: Scene, out_dir: Path, *, use_sapi: bool) -> Path:
    if use_sapi:
        return render_one_sapi(scene, out_dir)
    return await render_one_edge(scene, out_dir)


def fmt_srt_time(t: float) -> str:
    h, rem = divmod(int(t), 3600)
    m, s = divmod(rem, 60)
    ms = int(round((t - int(t)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(scenes: list[Scene], path: Path) -> None:
    lines: list[str] = []
    for scene in scenes:
        # Hold the caption a touch past the scene fade so the next caption
        # doesn't replace it the instant it begins to fade out.
        end = scene.start + scene.duration
        lines.append(str(scene.idx))
        lines.append(f"{fmt_srt_time(scene.start)} --> {fmt_srt_time(end)}")
        lines.append(scene.caption)
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def write_manifest(scenes: list[Scene], path: Path) -> None:
    """A plain table — start, end, MP3 path, raw caption — useful if the
    user wants to swap out a single voice line later without re-running TTS
    for the rest."""
    rows = ["scene\tstart\tend\tmp3\tcaption"]
    for scene in scenes:
        end = scene.start + scene.duration
        rows.append(
            f"{scene.idx}\t{scene.start:.2f}\t{end:.2f}\t"
            f"_audio/scene-{scene.idx}.mp3\t{scene.caption}"
        )
    path.write_text("\n".join(rows), encoding="utf-8")


def probe_duration(mp3: Path) -> float:
    """ffprobe the freshly-written mp3 to confirm it fits inside its
    scene window. We warn (not fail) so a single tight line won't blow up
    the whole pipeline."""
    try:
        out = subprocess.check_output(
            [
                "ffprobe", "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(mp3),
            ],
            text=True,
        )
        return float(out.strip())
    except (subprocess.CalledProcessError, FileNotFoundError, ValueError):
        return -1.0


async def try_edge_first(scenes: list[Scene], out_dir: Path) -> bool:
    """Attempt to render scene 1 with Edge-TTS. If it works, do the rest with
    Edge-TTS too. If it fails (network, dependency missing, etc.) return
    False so main() can fall back to SAPI without restarting the user."""
    try:
        await render_one_edge(scenes[0], out_dir)
        return True
    except Exception as exc:  # noqa: BLE001 — broad catch is intentional
        print(f"  Edge-TTS failed ({type(exc).__name__}: {exc}). Falling back to SAPI.")
        return False


async def main() -> int:
    out_dir = Path(__file__).parent / "_audio"
    out_dir.mkdir(parents=True, exist_ok=True)

    scenes = build_scene_list()

    use_sapi = USE_SAPI
    if not use_sapi:
        print(f"Probing Edge-TTS ({VOICE}, rate {RATE}) ...")
        ok = await try_edge_first(scenes, out_dir)
        use_sapi = not ok

    backend = f"Windows SAPI ({SAPI_VOICE})" if use_sapi else f"Edge-TTS ({VOICE})"
    print(f"Rendering {len(scenes)} captions with {backend}")

    # If Edge-TTS already wrote scene 1, only render scenes 2..N. If we are
    # using SAPI, render *all* scenes (the Edge probe attempt may have left
    # an unusable scene-1.mp3 on disk; overwrite it).
    start_idx = 0 if use_sapi else 1

    for scene in scenes[start_idx:]:
        mp3 = await render_one(scene, out_dir, use_sapi=use_sapi)
        dur = probe_duration(mp3)
        ok = "OK" if dur < 0 or dur <= scene.duration + 0.05 else "TIGHT"
        suffix = f" ({dur:.2f}s vs {scene.duration:.2f}s window - {ok})" if dur > 0 else ""
        print(f"  scene {scene.idx} -> {mp3.name}{suffix}")

    srt = out_dir / "narration.srt"
    write_srt(scenes, srt)
    print(f"Wrote {srt.name}")

    manifest = out_dir / "narration.txt"
    write_manifest(scenes, manifest)
    print(f"Wrote {manifest.name}")

    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
