"""
Generate per-scene TTS audio for the ShadowPay narrated walkthrough.

Three backends in priority order — switchable via SHADOWPAY_TTS env var:
  1. **Gitee AI Spark-TTS-0.5B**  (preferred, Chinese-native, broadcast quality)
     - Endpoint: https://ai.gitee.com/v1/async/audio/speech (async task)
     - Auth: Authorization: Bearer ${GITEE_AI_API_KEY}
     - Required body: inputs, model, gender ("male"/"female"), pitch (int 1-5),
       speed (int 1-5).
     - Returns a task_id; poll
       https://ai.gitee.com/api/v1/task/<task_id> until status=success,
       then GET output.file_url (which is actually a WAV with .mpeg suffix).
  2. **Edge-TTS** (en-US-GuyNeural) — neural English voice if you ever
     want an English re-render. Fails on networks where
     speech.platform.bing.com is unreachable.
  3. **Windows SAPI** (Microsoft David Desktop) — offline fallback that
     ships with every Windows install; placeholder quality.

Outputs (into video-teaser/_audio/):
  scene-NN.mp3       audio per scene (mono, 24 kHz). NN is zero-padded.
  narration.srt      SRT subtitles aligned to the actual audio durations
  narration.txt      tab-separated manifest (scene, start, end, mp3, caption)
                     so build_narrated.sh can size scene windows dynamically.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from urllib.request import Request, urlopen


# Portable ffmpeg/ffprobe (kept in user's home so the build pipeline works
# regardless of PATH). Falls back to whatever's on PATH if missing.
_PORTABLE_FFPROBE = Path(
    "C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffprobe.exe"
)
_PORTABLE_FFMPEG = Path(
    "C:/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe"
)
FFPROBE = (
    str(_PORTABLE_FFPROBE) if _PORTABLE_FFPROBE.exists() else (shutil.which("ffprobe") or "ffprobe")
)
FFMPEG = (
    str(_PORTABLE_FFMPEG) if _PORTABLE_FFMPEG.exists() else (shutil.which("ffmpeg") or "ffmpeg")
)


# ────────────────────── BACKEND CONFIG ──────────────────────

GITEE_API_KEY = os.environ.get(
    "GITEE_AI_API_KEY",
    "ICN8ZXNGCSTR0OEO6NJ1JXOZPHTVBRPM1NGHW517",
)
GITEE_MODEL = "Spark-TTS-0.5B"
GITEE_VOICE_GENDER = "male"
GITEE_VOICE_PITCH = 3      # 1=very low, 5=very high
GITEE_VOICE_SPEED = 3      # 1=very slow, 5=very fast
GITEE_TASK_TIMEOUT = 720   # seconds — Gitee queues under load; be patient
GITEE_PARALLEL = 2         # 2 keeps us off the slow queue; 4 starts queuing

EDGE_VOICE = "en-US-GuyNeural"
# 0% = Edge's natural pace. Slower than the previous +5% per user feedback —
# the demo is dense, viewers need a beat to absorb each step. Override with
# the SHADOWPAY_TTS_RATE env var if you want the old peppy cut back.
EDGE_RATE = os.environ.get("SHADOWPAY_TTS_RATE", "-2%")

SAPI_VOICE = "Microsoft David Desktop"
SAPI_RATE = 3

# Override which backend to use:
#   gitee  → Spark-TTS via Gitee AI (Chinese-only — best quality for ZH)
#   edge   → Edge-TTS (en-US-GuyNeural — best quality for EN)
#   sapi   → Windows SAPI (English placeholder, offline)
#   auto   → Try gitee → edge → sapi in order
# If unset, the default depends on the language: zh→gitee, en→edge.


# ────────────────────── SCRIPT (17 SCENES, ZH-CN) ──────────────────────

@dataclass(frozen=True)
class Scene:
    idx: int
    image: str              # logical name; mapped to a screenshot in build_narrated.sh
    caption: str            # short on-screen subtitle (ASS)
    narration: str          # what the TTS reads aloud

# Choose script language via SHADOWPAY_LANG env var. The build_narrated.py
# pipeline reads narration.txt and is language-agnostic.
LANG = os.environ.get("SHADOWPAY_LANG", "zh").lower()

# Chinese script — paired with Spark-TTS-0.5B (Gitee AI).
SCENES_ZH: list[Scene] = [
    Scene( 1, "title",
        "ShadowPay · 基于 Zama FHEVM 的隐私工资协议",
        "你好，我是 ShadowPay。一个基于 Zama 全同态加密虚拟机的链上隐私工资发放协议。"
        "我可以让公司在以太坊上发放完全加密的薪水，同时让税务审计依然可以验证合规。"),
    Scene( 2, "hero",
        "现有方案的两难选择",
        "在我之前，加密工资发放面临两难选择。"
        "公开流式协议像 Sablier 或 LlamaPay，所有人的薪水将被永久公开在区块链上。"
        "而中心化的 Deel、Toku 等服务，工资数据库就完全掌握在第三方公司手里。两种都不理想。"),
    Scene( 3, "hero",
        "ShadowPay 的解决方案",
        "ShadowPay 用 Zama 的全同态加密虚拟机来解决这个问题。"
        "所有薪水以 euint64 加密类型存储在链上。同事、竞争对手、抢跑机器人，看到的全是密文。"
        "累积金额在加密空间下计算，从未被解密。"),
    Scene( 4, "demo_bar",
        "内置的演示钱包，一键切换角色",
        "现在让我们开始演示。我们已经预置了三个 Sepolia 测试网钱包。"
        "无需 MetaMask，浏览器右下角，一键切换角色。"),
    Scene( 5, "employer",
        "雇主：创建公司",
        "首先，作为雇主，我们创建一家公司。"
        "审计师地址会自动填充，无需手动复制粘贴长串地址。"
        "我们设置一个五分钟的薪资周期，方便快速验证。"),
    Scene( 6, "employer",
        "雇主：充值金库",
        "接下来给公司金库充值一万 USDT。一次授权，一次转账，简洁的 Web2 体验。"),
    Scene( 7, "employer",
        "雇主：创建加密的工资流",
        "为员工创建一个年薪六万 USDT 的加密工资流。"
        "薪资金额在浏览器里加密，链上只看到密文，连金额都看不到。"),
    Scene( 8, "employer",
        "揭示加密的承诺薪资",
        "需要确认我承诺给员工的薪资？一次签名，Zama 中继器返回明文。"
        "我们看到承诺薪资是 5 万 9 千 9 百 8 十 1 USDT。没有 JSON，没有哈希。"),
    Scene( 9, "demo_bar",
        "切换到员工角色",
        "现在切换到员工角色。浏览器底部一键完成，瞬间生效。"),
    Scene(10, "employee",
        "员工：一键领取薪水",
        "作为员工，我看到一个工资流正在累积。"
        "点击 领取 按钮，背后会自动执行三笔交易：链上请求、KMS 公开解密、最终结算。"
        "我们不需要理解任何细节。"),
    Scene(11, "employee",
        "USDT 真实到账",
        "真实的 USDT 转账到员工的钱包。本次共领取 109.31 USDT。"
        "揭示历史累计领取，同样是 109.31 USDT。"),
    Scene(12, "demo_bar",
        "切换到审计师角色",
        "最后看一下审计师的视角。再次一键切换。"),
    Scene(13, "auditor",
        "审计师：周期级别的访问",
        "审计师可以看到所有已委托公司的薪资周期。每一个周期，都是一个独立的密文胶囊。"),
    Scene(14, "auditor",
        "审计师：解锁单个周期",
        "选择一个已结束、且过了审计延迟的周期，签名解锁。Zama KMS 返回这个周期的总额。"
        "我们看到 109.31 USDT，与员工领取的金额完全一致。"),
    Scene(15, "outro",
        "一个真相，三个视角",
        "让我们对比："
        "雇主看到的支付总额是 109.31，"
        "员工领取的金额是 109.31，"
        "审计师解锁的周期总额，也是 109.31。"
        "同一个加密真相，三个不同的可解密视图。"),
    Scene(16, "hero",
        "完全在 Sepolia 上验证",
        "整个流程在 Sepolia 测试网上真实运行。"
        "所有合约都已部署，链接在仓库 README 中。无需相信，可以亲自验证。"),
    Scene(17, "hero",
        "立即体验 ShadowPay",
        "ShadowPay 把链上隐私工资变成 Web2 级别的产品体验，基于 Zama FHEVM 真实部署。"
        "代码、文档、视频已全部开源，欢迎查看仓库。"
        "本项目参与 OpenBuild 与 Zama 5000 cUSDT 比赛。谢谢观看。"),
]

# English script — paired with Edge-TTS (en-US-GuyNeural). Same beat sheet
# as the Chinese version but rewritten for flow in English; subtitle lines
# are kept short so they fit the burned-in chip without wrapping.
SCENES_EN: list[Scene] = [
    Scene( 1, "title",
        "ShadowPay — Confidential payroll on Zama FHEVM",
        "Hi, I'm ShadowPay — a confidential payroll protocol built on Zama's "
        "fully homomorphic EVM. Pay your team in fully encrypted USDT on Ethereum, "
        "and still let tax auditors verify the totals."),
    Scene( 2, "hero",
        "The trade-off everyone hates",
        "Before ShadowPay, on-chain payroll forced an ugly trade-off. "
        "Public streaming protocols like Sablier and LlamaPay leak every salary forever. "
        "Centralised services like Deel and Toku custody the entire payroll database. "
        "Neither is good enough."),
    Scene( 3, "hero",
        "ShadowPay's answer: encrypted on-chain",
        "ShadowPay solves it with Zama's fully homomorphic EVM. "
        "Every salary is stored as an encrypted euint64 on-chain. "
        "Coworkers, competitors, MEV bots — they all see ciphertext. "
        "Accruals are computed under encryption and never decrypted on the wire."),
    Scene( 4, "demo_bar",
        "Three roles · one window",
        "Let me walk you through the live demo. "
        "We'll switch through three roles — employer, employee, and auditor — "
        "and watch the same encrypted state appear differently to each one."),
    Scene( 5, "employer",
        "Employer · spin up a confidential company",
        "First, as the employer, we create a company tenant. "
        "We pick our auditor and set a five-minute payroll period for fast iteration."),
    Scene( 6, "employer",
        "Employer · top up the vault · live Sepolia transaction",
        "Next, let's fund the company vault with ten thousand USDT for real, on Sepolia. "
        "We click the Fund ten thousand button. "
        "Two transactions land back to back — the USDT approval first, then the transfer into the vault. "
        "Both confirm on-chain in about twelve seconds each. "
        "There it is — vault topped up, encrypted total updated, all on real Sepolia."),
    Scene( 7, "employer",
        "Employer · create an encrypted salary stream",
        "Now we open a salary stream of sixty thousand USDT a year per employee. "
        "The amount is encrypted client-side; the chain only ever sees ciphertext. "
        "Even the salary value itself is invisible."),
    Scene( 8, "employer",
        "Encrypted commitment · only the owner can reveal",
        "Need to confirm what we've actually promised the team? "
        "We click Reveal on the encrypted commitment. "
        "ShadowPay asks for one signature, and Zama's relayer takes over from there. "
        "Only the wallet that holds the key can read this number — "
        "coworkers, the public, even MEV bots, all see ciphertext."),
    Scene( 9, "demo_bar",
        "Swap to the Employee role",
        "Time to switch to the employee."),
    Scene(10, "employee",
        "Employee · one-click claim · 3 live transactions",
        "As the employee, we see our salary stream accruing in real time. "
        "We hit the Claim now button. "
        "Under the hood, ShadowPay fires three transactions in sequence. "
        "First, an on-chain request that locks the current ciphertext for decryption. "
        "Second, a public decryption call routed through Zama's threshold KMS — "
        "this is the slow part as the network assembles the plaintext. "
        "Third, the final settlement transaction that transfers the decrypted USDT into the wallet. "
        "Three signatures, three blocks, but the user only ever sees one button. "
        "Watch the toasts walk through each step in real time."),
    Scene(11, "employee",
        "Real USDT lands in the wallet",
        "Real USDT moves into the wallet — instantly visible in the streaming card. "
        "We can also reveal the lifetime claimed total. "
        "The two numbers always agree, because the cleartext was computed under encryption."),
    Scene(12, "demo_bar",
        "Swap to the Auditor role",
        "Finally, let's look at the auditor's view."),
    Scene(13, "auditor",
        "Auditor · period-level access only",
        "The auditor sees every payroll period across every delegating company. "
        "Each period is its own ciphertext capsule — neat compliance boundary."),
    Scene(14, "auditor",
        "Unlock one period · live KMS decryption",
        "I pick a period that's closed and past its audit delay, then click Unlock. "
        "ShadowPay submits one transaction that asks Zama's KMS to decrypt the period total. "
        "While we wait for the chain to confirm and the KMS to return the plaintext, "
        "notice that I never see any individual employee's salary — only the period aggregate. "
        "There it is — the period total decrypts to a real USDT figure. "
        "That's the auditor's only window into payroll — period sums, nothing more."),
    Scene(15, "outro",
        "One truth · three views",
        "Let's line them up. "
        "The employer sees the total committed and paid out. "
        "The employee claims their personal total. "
        "The auditor unlocks a period aggregate. "
        "Same encrypted truth on chain, three different decryptable views — and every number matches."),
    Scene(16, "hero",
        "Verifiable on Sepolia · no trust required",
        "Every step you just saw runs on Sepolia for real. "
        "All contracts are deployed and linked from the repo README. "
        "Don't trust — verify it yourself."),
    Scene(17, "hero",
        "Try ShadowPay today",
        "ShadowPay turns confidential on-chain payroll into a Web2-grade product, "
        "shipped live on Zama's FHEVM. "
        "Code, docs, and this video are all open source — check the repo. "
        "Submission for the OpenBuild × Zama 5000 cUSDT bounty. Thanks for watching."),
]

SCENES: list[Scene] = SCENES_EN if LANG == "en" else SCENES_ZH


# ────────────────────── COMMON HELPERS ──────────────────────

def fmt_srt_time(t: float) -> str:
    h, rem = divmod(int(t), 3600)
    m, s = divmod(rem, 60)
    ms = int(round((t - int(t)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def probe_duration(audio_path: Path) -> float:
    try:
        out = subprocess.check_output(
            [
                FFPROBE, "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            text=True,
        )
        return float(out.strip())
    except (subprocess.CalledProcessError, FileNotFoundError, ValueError):
        return -1.0


def normalise_to_mp3(src: Path, dst: Path) -> None:
    """Re-encode whatever the upstream backend gave us (WAV from Gitee /
    Spark-TTS, MP3 from Edge-TTS, WAV from SAPI) into a single MP3 format
    that build_narrated.sh expects."""
    subprocess.check_call(
        [
            FFMPEG, "-y", "-loglevel", "error",
            "-i", str(src),
            "-ac", "1", "-ar", "24000",
            "-c:a", "libmp3lame", "-b:a", "96k",
            str(dst),
        ]
    )


# ────────────────────── BACKEND: GITEE AI / SPARK-TTS ──────────────────────

def _with_retry(call, retries: int = 5, base_delay: float = 2.0):
    """Retry transient network errors (SSL EOF, ConnectionReset, timeouts)
    with exponential backoff. Re-raises after `retries` attempts."""
    last_exc: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            return call()
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            if attempt == retries:
                break
            sleep = base_delay * (2 ** (attempt - 1))
            print(f"  http retry {attempt}/{retries} after {type(exc).__name__}: {exc} — sleeping {sleep:.1f}s", flush=True)
            time.sleep(sleep)
    assert last_exc is not None
    raise last_exc


def http_post(url: str, headers: dict, body: dict, timeout: int = 30) -> dict:
    data = json.dumps(body).encode("utf-8")
    def _do() -> dict:
        req = Request(url, data=data, headers=headers, method="POST")
        with urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    return _with_retry(_do)


def http_get(url: str, headers: dict, timeout: int = 30) -> dict:
    def _do() -> dict:
        req = Request(url, headers=headers, method="GET")
        with urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    return _with_retry(_do)


def http_download(url: str, dst: Path, timeout: int = 60) -> None:
    def _do() -> None:
        req = Request(url, method="GET")
        with urlopen(req, timeout=timeout) as resp, open(dst, "wb") as f:
            while chunk := resp.read(64 * 1024):
                f.write(chunk)
    _with_retry(_do)


def gitee_submit(scene: Scene) -> tuple[str, str]:
    """POST one async TTS task; returns (task_id, poll_url)."""
    submit = http_post(
        url="https://ai.gitee.com/v1/async/audio/speech",
        headers={
            "Authorization": f"Bearer {GITEE_API_KEY}",
            "Content-Type": "application/json",
        },
        body={
            "inputs": scene.narration,
            "model": GITEE_MODEL,
            "gender": GITEE_VOICE_GENDER,
            "pitch": GITEE_VOICE_PITCH,
            "speed": GITEE_VOICE_SPEED,
        },
    )
    return submit["task_id"], submit["urls"]["get"]


def gitee_wait_for_url(task_id: str, poll_url: str) -> str:
    """Poll until success/failure, return file_url."""
    started = time.time()
    while time.time() - started < GITEE_TASK_TIMEOUT:
        time.sleep(2)
        status = http_get(
            url=poll_url,
            headers={"Authorization": f"Bearer {GITEE_API_KEY}"},
        )
        s = status.get("status", "")
        if s == "success":
            return status["output"]["file_url"]
        if s == "failure":
            err = status.get("output", {}).get("error", "unknown")
            raise RuntimeError(f"Gitee task {task_id} failed: {err}")
    raise TimeoutError(f"Gitee task {task_id} did not finish within {GITEE_TASK_TIMEOUT}s")


def render_one_gitee(scene: Scene, out_dir: Path) -> Path:
    """Submit an async TTS task, poll until done, download, transcode to MP3."""
    task_id, poll_url = gitee_submit(scene)
    file_url = gitee_wait_for_url(task_id, poll_url)

    # Output URL has .mpeg suffix but is actually a WAV stream from Spark-TTS.
    raw_path = out_dir / f"scene-{scene.idx:02d}.wav"
    mp3_path = out_dir / f"scene-{scene.idx:02d}.mp3"
    http_download(file_url, raw_path, timeout=60)
    normalise_to_mp3(raw_path, mp3_path)
    raw_path.unlink(missing_ok=True)
    return mp3_path


async def render_all_gitee(scenes: list[Scene], out_dir: Path) -> list[Path]:
    """Run Gitee tasks with bounded concurrency. Resumable: scenes whose
    mp3 already exists on disk are skipped, so a partial run can be
    re-launched without burning extra credits / wall time."""
    sem = asyncio.Semaphore(GITEE_PARALLEL)
    results: dict[int, Path] = {}

    async def one(scene: Scene) -> None:
        existing = out_dir / f"scene-{scene.idx:02d}.mp3"
        if existing.exists() and existing.stat().st_size > 1024:
            dur = probe_duration(existing)
            print(f"  scene {scene.idx:02d} ({scene.image:8s}) cached  -> {existing.name}  {dur:.2f}s", flush=True)
            results[scene.idx] = existing
            return
        async with sem:
            print(f"  scene {scene.idx:02d} ({scene.image:8s}) submitting…", flush=True)
            mp3 = await asyncio.to_thread(render_one_gitee, scene, out_dir)
            dur = probe_duration(mp3)
            print(f"  scene {scene.idx:02d} ({scene.image:8s}) -> {mp3.name}  {dur:.2f}s", flush=True)
            results[scene.idx] = mp3

    await asyncio.gather(*(one(s) for s in scenes))
    return [results[s.idx] for s in scenes]


# ────────────────────── BACKEND: EDGE-TTS ──────────────────────

async def render_one_edge(scene: Scene, out_dir: Path) -> Path:
    out_path = out_dir / f"scene-{scene.idx:02d}.mp3"
    if out_path.exists() and out_path.stat().st_size > 1024:
        return out_path  # resume: skip already-rendered scenes

    import edge_tts  # imported lazily so SAPI-only / Gitee-only runs don't need the dep

    # speech.platform.bing.com occasionally drops handshakes; retry with
    # exponential backoff so a single TLS hiccup doesn't kill the whole run.
    last_exc: Exception | None = None
    for attempt in range(5):
        try:
            communicate = edge_tts.Communicate(scene.narration, voice=EDGE_VOICE, rate=EDGE_RATE)
            await communicate.save(str(out_path))
            last_exc = None
            break
        except Exception as exc:
            last_exc = exc
            wait = 2.0 * (attempt + 1)
            print(
                f"    edge-tts error on scene {scene.idx:02d} (attempt {attempt+1}/5): "
                f"{type(exc).__name__}; retrying in {wait:.1f}s",
                flush=True,
            )
            await asyncio.sleep(wait)
    if last_exc is not None:
        raise last_exc
    return out_path


# ────────────────────── BACKEND: WINDOWS SAPI ──────────────────────

def render_one_sapi(scene: Scene, out_dir: Path) -> Path:
    import base64

    wav_path = out_dir / f"scene-{scene.idx:02d}.wav"
    mp3_path = out_dir / f"scene-{scene.idx:02d}.mp3"

    caption_b64 = base64.b64encode(scene.narration.encode("utf-16-le")).decode("ascii")
    ps = (
        "Add-Type -AssemblyName System.Speech;"
        f"$bytes = [Convert]::FromBase64String('{caption_b64}');"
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
    normalise_to_mp3(wav_path, mp3_path)
    wav_path.unlink(missing_ok=True)
    return mp3_path


# ────────────────────── ORCHESTRATION ──────────────────────

async def render_with_backend(scene: Scene, out_dir: Path, backend: str) -> Path:
    if backend == "gitee":
        return render_one_gitee(scene, out_dir)
    if backend == "edge":
        return await render_one_edge(scene, out_dir)
    if backend == "sapi":
        return render_one_sapi(scene, out_dir)
    raise ValueError(f"Unknown backend: {backend}")


async def probe_backend(backend: str, sentinel_scene: Scene, out_dir: Path) -> bool:
    """Render a single scene to confirm the backend works in this network /
    OS / dependency configuration. Used by SHADOWPAY_TTS=auto."""
    try:
        await render_with_backend(sentinel_scene, out_dir, backend)
        return True
    except Exception as exc:  # noqa: BLE001
        print(f"  [{backend}] probe failed: {type(exc).__name__}: {exc}")
        return False


async def pick_backend_auto(out_dir: Path) -> str:
    print("Auto-probing backends in order: gitee → edge → sapi")
    for backend in ("gitee", "edge", "sapi"):
        if await probe_backend(backend, SCENES[0], out_dir):
            print(f"  [{backend}] OK — using this backend for the run")
            return backend
    raise RuntimeError("All TTS backends failed.")


def write_srt(scenes: Iterable[Scene], starts: list[float], durations: list[float], path: Path) -> None:
    lines: list[str] = []
    for i, scene in enumerate(scenes):
        end = starts[i] + durations[i]
        lines.append(str(scene.idx))
        lines.append(f"{fmt_srt_time(starts[i])} --> {fmt_srt_time(end)}")
        lines.append(scene.caption)
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def write_manifest(
    scenes: list[Scene],
    starts: list[float],
    durations: list[float],
    path: Path,
    audio_subdir: str,
) -> None:
    rows = ["scene\timage\tstart\tend\tmp3\tcaption\tnarration"]
    for i, scene in enumerate(scenes):
        end = starts[i] + durations[i]
        rows.append(
            f"{scene.idx}\t{scene.image}\t{starts[i]:.2f}\t{end:.2f}\t"
            f"{audio_subdir}/scene-{scene.idx:02d}.mp3\t{scene.caption}\t{scene.narration}"
        )
    path.write_text("\n".join(rows), encoding="utf-8")


async def main() -> int:
    # Per-language audio subdirs so EN and ZH renders don't trample each other.
    out_dir = Path(__file__).parent / f"_audio_{LANG}" if LANG != "zh" else Path(__file__).parent / "_audio"
    out_dir.mkdir(parents=True, exist_ok=True)

    default_backend = "edge" if LANG == "en" else "gitee"
    backend = os.environ.get("SHADOWPAY_TTS", default_backend).lower()
    if backend == "auto":
        backend = await pick_backend_auto(out_dir)

    print(f"Rendering {len(SCENES)} scenes ({LANG}) with backend={backend}", flush=True)

    if backend == "gitee":
        mp3s = await render_all_gitee(SCENES, out_dir)
        durations = [max(probe_duration(p), 4.0) for p in mp3s]
    else:
        durations = []
        for scene in SCENES:
            mp3 = await render_with_backend(scene, out_dir, backend)
            dur = probe_duration(mp3)
            if dur < 0:
                dur = 4.0  # fallback estimate if ffprobe missing
            durations.append(dur)
            print(f"  scene {scene.idx:02d} ({scene.image:8s}) -> {mp3.name}  {dur:.2f}s")

    # Lay out the timeline. The live walkthrough recorder runs scene-to-scene
    # with no audible pause (Playwright simply continues navigating), so the
    # narration must run the same way. Any breath > 0 here would push every
    # scene's narration progressively later vs the recorded visuals (16 gaps
    # × 0.4s = 6.4s of cumulative desync by the closing scene). For
    # screenshot-based cuts where the build script applies xfade overlap
    # this could be > 0, but with live recording 0.0 is correct.
    BREATH = 0.0
    starts: list[float] = []
    cursor = 0.0
    for d in durations:
        starts.append(cursor)
        cursor += d + BREATH
    total = starts[-1] + durations[-1]
    print(f"Total narrated runtime: {total:.1f}s ({total/60:.1f} min)")

    write_srt(SCENES, starts, durations, out_dir / "narration.srt")
    write_manifest(SCENES, starts, durations, out_dir / "narration.txt", audio_subdir=out_dir.name)
    print(f"Wrote narration.srt and narration.txt with measured durations")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
