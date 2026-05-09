"""
Drive a real Chromium session against the local ShadowPay dev server and
record a single 1920x1080 video that walks through the 17-scene narration.

Each scene's runtime comes from `_audio_<lang>/narration.txt`, so the video
stays perfectly aligned to the TTS audio without any post-hoc trimming.

Usage:
  # Make sure the dev server is running on localhost:4013 first
  cd web && npx next dev -p 4013

  # Then drive the recording (pointing at whichever language manifest you
  # already rendered with narrate.py)
  SHADOWPAY_LANG=en python video-teaser/record_walkthrough.py

Output:
  video-teaser/_video_<lang>/walkthrough.webm   (Playwright native output)

The build_walkthrough.py script then transcodes this to MP4, mixes it
with the per-scene narration audio, and burns subtitles.
"""

from __future__ import annotations

import os
import shutil
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from playwright.sync_api import sync_playwright, Page, BrowserContext, expect


# ────────────────────── CONFIG ──────────────────────

BASE = os.environ.get("SHADOWPAY_BASE_URL", "http://localhost:4013")
LANG = os.environ.get("SHADOWPAY_LANG", "en").lower()
W, H = 1920, 1080

VT = Path(__file__).resolve().parent
AUD_DIR = VT / (f"_audio_{LANG}" if LANG != "zh" else "_audio")
VIDEO_DIR = VT / f"_video_{LANG}"
MANIFEST = AUD_DIR / "narration.txt"


# ────────────────────── MANIFEST ──────────────────────

@dataclass
class SceneRow:
    idx: int
    image: str
    duration: float
    caption: str


def load_scenes() -> list[SceneRow]:
    rows: list[SceneRow] = []
    for line in MANIFEST.read_text(encoding="utf-8").splitlines()[1:]:
        parts = line.split("\t")
        if len(parts) < 7:
            continue
        idx, image, start, end, _mp3, caption, _narration = parts[:7]
        rows.append(SceneRow(int(idx), image, float(end) - float(start), caption))
    return rows


# ────────────────────── INTERACTION HELPERS ──────────────────────

def smooth_scroll(page: Page, total_pixels: int, ms: int) -> None:
    """Scroll the page by `total_pixels` over `ms` milliseconds in small
    requestAnimationFrame steps so the recorded video shows visible motion
    rather than a single jump.

    The JS promise also self-terminates after ms+1500 ms so a misbehaving
    page (paint-blocked, infinite loop) can never wedge the recorder."""
    page.evaluate(
        """
        ([px, ms]) => new Promise(resolve => {
          const startY = window.scrollY;
          const startT = performance.now();
          const safety = setTimeout(() => resolve(null), ms + 1500);
          function step(t) {
            const k = Math.min(1, (t - startT) / ms);
            const eased = k < 0.5 ? 2*k*k : 1 - Math.pow(-2*k+2, 2)/2;
            window.scrollTo(0, startY + px * eased);
            if (k < 1) requestAnimationFrame(step);
            else { clearTimeout(safety); resolve(null); }
          }
          requestAnimationFrame(step);
        })
        """,
        [total_pixels, ms],
    )


def hover_safely(page: Page, selector: str, timeout_ms: int = 3000) -> bool:
    """Best-effort hover; doesn't blow up the recording if a UI element
    isn't visible yet (some demo wallets may not have data). Returns
    whether the hover actually fired."""
    try:
        loc = page.locator(selector).first
        loc.wait_for(state="visible", timeout=timeout_ms)
        loc.hover()
        return True
    except Exception:
        return False


def click_safely(page: Page, selector: str, timeout_ms: int = 3000) -> bool:
    try:
        loc = page.locator(selector).first
        loc.wait_for(state="visible", timeout=timeout_ms)
        loc.click()
        return True
    except Exception:
        return False


def is_demo_bar_open(page: Page) -> bool:
    """Detect the dropdown by its unique 'Built-in demo wallets' header.
    Playwright's sync `is_visible` doesn't take a timeout — the dropdown
    is rendered immediately on click so an instantaneous check is what
    we actually want."""
    try:
        return page.locator('text=Built-in demo wallets').first.is_visible()
    except Exception:
        return False


def open_demo_bar(page: Page) -> None:
    """Idempotent: clicks the floating pill only if the dropdown isn't
    already showing. Calling this multiple times in a row no longer
    silently closes the menu."""
    if is_demo_bar_open(page):
        return
    btn = page.locator('button[title="Switch demo wallet"]').first
    try:
        btn.wait_for(state="visible", timeout=3000)
        btn.click()
        page.wait_for_timeout(400)
    except Exception:
        pass


def close_demo_bar(page: Page) -> None:
    if not is_demo_bar_open(page):
        return
    try:
        x_btn = page.locator('button[aria-label="Collapse"]').first
        x_btn.click(timeout=1500)
        page.wait_for_timeout(200)
    except Exception:
        pass


def pick_role(page: Page, role: str) -> None:
    """Open the demo bar (if needed) and click the requested role's
    button inside the dropdown. Scopes the locator to the dropdown card
    so we don't accidentally hit the role nav links in the page header."""
    open_demo_bar(page)
    # Scope to the open dropdown to avoid matching nav-bar role links.
    dropdown = page.locator('div.card:has-text("Built-in demo wallets")').first
    btn = dropdown.locator(f'button:has-text("{role.capitalize()}")').first
    try:
        btn.wait_for(state="visible", timeout=3000)
        btn.click()
        page.wait_for_timeout(2500)  # let wagmi settle the swap
    except Exception as exc:
        print(f"  WARN: failed to click role {role} — {type(exc).__name__}: {exc}")


def go(page: Page, path: str) -> None:
    target = BASE.rstrip("/") + path
    # Use 'commit' (fires as soon as the navigation response arrives) so
    # we don't get blocked by long-running module init in dev mode (Zama
    # SDK / RainbowKit can keep DOMContentLoaded pending). Then sleep a
    # bit for the React tree to settle before the scene begins acting.
    page.goto(target, wait_until="commit", timeout=30000)
    page.wait_for_timeout(1500)


def wait(page: Page, seconds: float) -> None:
    """Drop into a short sleep so the video keeps the current visible state
    on screen for the right amount of time."""
    page.wait_for_timeout(int(max(0, seconds) * 1000))


class Budget:
    """Helps a handler do a sequence of best-effort actions while never
    exceeding its scene duration. Each step gets the remaining budget;
    if `tail=True` we drop the rest of the budget into a final wait so
    the visible state lingers until the next scene starts."""

    def __init__(self, page: Page, total: float):
        self.page = page
        self.total = total
        self.t0 = time.time()

    @property
    def used(self) -> float:
        return time.time() - self.t0

    @property
    def remaining(self) -> float:
        return max(0.0, self.total - self.used)

    def step(self, callable_, *, max_ms: int = 1500) -> None:
        if self.remaining <= 0.05:
            return
        budget_ms = min(max_ms, int(self.remaining * 1000))
        try:
            callable_(budget_ms)
        except Exception as exc:  # noqa: BLE001
            print(f"    step {callable_.__name__ if hasattr(callable_, '__name__') else 'lambda'} skipped: {exc}")

    def settle(self, ms: int) -> None:
        self.page.wait_for_timeout(min(ms, int(self.remaining * 1000)))

    def tail(self) -> None:
        self.page.wait_for_timeout(int(self.remaining * 1000))


# ────────────────────── SCENE CHOREOGRAPHY ──────────────────────

def scene_intro(page: Page, dur: float) -> None:
    """Scene 1 — title. Park on the landing page hero so the screen reads
    as 'product surface' from the first frame."""
    b = Budget(page, dur)
    go(page, "/")
    b.tail()


def scene_problem(page: Page, dur: float) -> None:
    """Scene 2 — slow scroll into the cipher mockup (problem framing)."""
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, 380, ms=min(ms, 6000)), max_ms=7000)
    b.tail()


def scene_solution(page: Page, dur: float) -> None:
    """Scene 3 — keep scrolling to the three-role lifecycle / features grid."""
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, 700, ms=min(ms, 8000)), max_ms=8500)
    b.tail()


def scene_demo_bar_intro(page: Page, dur: float) -> None:
    """Scene 4 — pop the demo bar dropdown open and let it sit so viewers
    can read the three role cards."""
    b = Budget(page, dur)
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    b.step(lambda ms: open_demo_bar(page), max_ms=1500)
    for sel in ['button:has-text("Employer")', 'button:has-text("Employee")', 'button:has-text("Auditor")']:
        b.step(lambda ms, s=sel: (hover_safely(page, s, timeout_ms=min(ms, 1200)), b.settle(700)), max_ms=2000)
    b.tail()


def scene_employer_create(page: Page, dur: float) -> None:
    """Scene 5 — Employer page: companies sidebar, hero stats, focus on
    the 'Create' affordance, then click the 'Zama Demo Corp' tenant so
    later scenes (fund, reveal, claim, unlock) all act on the SAME
    company that the auditor wallet is assigned to."""
    b = Budget(page, dur)
    b.step(lambda ms: pick_role(page, "employer"), max_ms=4000)
    b.step(lambda ms: close_demo_bar(page), max_ms=600)
    b.step(lambda ms: go(page, "/employer"), max_ms=2500)
    # Pick the demo tenant explicitly. Its sidebar entry is a button whose
    # accessible text contains the company name.
    b.step(lambda ms: click_safely(page, 'button:has-text("Zama Demo Corp")', timeout_ms=ms), max_ms=2000)
    b.settle(700)
    b.step(lambda ms: hover_safely(page, 'button:has-text("New company")', timeout_ms=ms), max_ms=1500)
    b.tail()


def scene_employer_fund(page: Page, dur: float) -> None:
    """Scene 6 — vault top-up. Fires a REAL Sepolia transaction:
    approve(MockUSDT) then transfer to vault. Waits for the success
    toast before yielding control back to the timeline."""
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, 300, ms=min(ms, 1200)), max_ms=1500)
    # Click the actual "Fund 10000 USDT" CTA. It may be one of several
    # presets — pick the explicit "Fund 10000 USDT" if present, otherwise
    # the first generic Fund button.
    fund_buttons = [
        'button:has-text("Fund 10000 USDT")',
        'button:has-text("Fund 10,000 USDT")',
        'button:has-text("Fund")',
    ]
    for sel in fund_buttons:
        if click_safely(page, sel, timeout_ms=2000):
            print("    clicked Fund button")
            break
    # Wait for the on-chain confirmation toast — at most the rest of our
    # budget. The toast text may be the approve toast, the transfer toast,
    # or finally the success "Vault topped up".
    success_pattern = 'text=/Vault topped up|allowance ready|already approved/i'
    try:
        page.locator(success_pattern).first.wait_for(
            state="visible",
            timeout=int(b.remaining * 1000),
        )
        print("    saw vault success toast")
    except Exception as exc:
        print(f"    no success toast within budget — {exc}")
    b.tail()


def scene_employer_stream(page: Page, dur: float) -> None:
    """Scene 7 — switch to the Streams tab and hover the New stream CTA."""
    b = Budget(page, dur)
    b.step(lambda ms: click_safely(page, 'button:has-text("Streams")', timeout_ms=ms), max_ms=2000)
    b.settle(800)
    b.step(lambda ms: hover_safely(page, 'button:has-text("New stream")', timeout_ms=ms), max_ms=1500)
    b.tail()


def scene_employer_reveal(page: Page, dur: float) -> None:
    """Scene 8 — fires a REAL Zama user-decryption: signTypedData prompt
    is auto-approved by the env-baked demo wallet, the relayer returns
    the cleartext, and the encrypted chip flips to a number."""
    b = Budget(page, dur)
    b.step(lambda ms: click_safely(page, 'button:has-text("Overview")', timeout_ms=ms), max_ms=2000)
    b.settle(600)
    b.step(lambda ms: smooth_scroll(page, -400, ms=min(ms, 1200)), max_ms=1500)
    # The 'COMMITTED PAYROLL' tile has its own Reveal button. We scope to
    # that tile so we don't accidentally hit the LIFETIME PAID Reveal.
    committed_reveal = (
        'div:has(> :text("COMMITTED PAYROLL")) button:has-text("Reveal"), '
        'div:has(:text("COMMITTED PAYROLL")) button:has-text("Reveal")'
    )
    if not click_safely(page, committed_reveal, timeout_ms=2500):
        # Fallback: just click the first visible Reveal anywhere on the page.
        click_safely(page, 'button:has-text("Reveal")', timeout_ms=2000)
    print("    clicked Reveal on committed payroll")
    # Wait for the cleartext numeric font-mono span to appear (replaces the
    # 'encrypted' chip). Best signal: a USDT-formatted number in mono font.
    try:
        page.locator('span.font-mono:has-text("USDT")').first.wait_for(
            state="visible",
            timeout=int(b.remaining * 1000),
        )
        print("    cleartext rendered")
    except Exception as exc:
        print(f"    no cleartext within budget — {exc}")
    b.tail()


def scene_swap_to_employee(page: Page, dur: float) -> None:
    """Scene 9 — show role swap via the demo bar."""
    b = Budget(page, dur)
    b.step(lambda ms: open_demo_bar(page), max_ms=1500)
    b.step(
        lambda ms: hover_safely(
            page,
            'div.card:has-text("Built-in demo wallets") button:has-text("Employee")',
            timeout_ms=ms,
        ),
        max_ms=1500,
    )
    b.settle(700)
    b.step(lambda ms: pick_role(page, "employee"), max_ms=4000)
    b.step(lambda ms: close_demo_bar(page), max_ms=600)
    b.tail()


def scene_employee_claim(page: Page, dur: float) -> None:
    """Scene 10 — fires a REAL 3-tx claim flow on Sepolia:
       1) requestClaim()   (~12s confirmation)
       2) Zama publicDecrypt via relayer  (~5-15s)
       3) finalizeClaim()  (~12s confirmation)
    The whole sequence usually fits in ~36-50s. We block until the
    'Claimed XX USDT' success toast or the budget runs out."""
    b = Budget(page, dur)
    b.step(lambda ms: go(page, "/employee"), max_ms=2500)
    # Use 'Claim now' CTA on the first salary stream card.
    if not click_safely(page, 'button:has-text("Claim now")', timeout_ms=3000):
        click_safely(page, 'button:has-text("Claim")', timeout_ms=2000)
    print("    clicked Claim now")
    # Wait for the success toast: 'Claimed X.XX USDT'. Match leniently
    # so any thousands separator works.
    try:
        page.locator('text=/Claimed [0-9.,]+ USDT/i').first.wait_for(
            state="visible",
            timeout=int(b.remaining * 1000),
        )
        print("    saw Claimed success toast")
    except Exception as exc:
        print(f"    no Claimed toast within budget — {exc}")
    b.tail()


def scene_employee_landed(page: Page, dur: float) -> None:
    """Scene 11 — focus on the 'paid this round' / lifetime stat tiles."""
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, -200, ms=min(ms, 1500)), max_ms=2000)
    b.step(lambda ms: hover_safely(page, 'text=Lifetime', timeout_ms=ms), max_ms=1500)
    b.tail()


def scene_swap_to_auditor(page: Page, dur: float) -> None:
    """Scene 12 — swap demo wallet to auditor."""
    b = Budget(page, dur)
    b.step(lambda ms: open_demo_bar(page), max_ms=1500)
    b.step(
        lambda ms: hover_safely(
            page,
            'div.card:has-text("Built-in demo wallets") button:has-text("Auditor")',
            timeout_ms=ms,
        ),
        max_ms=1500,
    )
    b.settle(600)
    b.step(lambda ms: pick_role(page, "auditor"), max_ms=4000)
    b.step(lambda ms: close_demo_bar(page), max_ms=600)
    b.tail()


def scene_auditor_overview(page: Page, dur: float) -> None:
    b = Budget(page, dur)
    b.step(lambda ms: go(page, "/auditor"), max_ms=2500)
    b.step(lambda ms: smooth_scroll(page, 400, ms=min(ms, 1800)), max_ms=2200)
    b.step(lambda ms: hover_safely(page, 'text=Assigned companies', timeout_ms=ms), max_ms=1500)
    b.tail()


def scene_auditor_unlock(page: Page, dur: float) -> None:
    """Scene 14 — fires a REAL Sepolia unlock transaction
    (PayrollVault.unlockForAudit) on the topmost 'Ready to unlock' period.
    Waits for the 'Period N unlocked' toast."""
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, 200, ms=min(ms, 1000)), max_ms=1200)
    # First active "Unlock" button. AlreadyUnlocked rows render a pill
    # ("Unlocked"), not a button, so the first <button>Unlock</button>
    # match is always the topmost ready-to-unlock period.
    if not click_safely(page, 'button:text-is("Unlock")', timeout_ms=3000):
        click_safely(page, 'button:has-text("Unlock")', timeout_ms=2000)
    print("    clicked Unlock on first period")
    try:
        page.locator('text=/Period \\d+ unlocked/i').first.wait_for(
            state="visible",
            timeout=int(b.remaining * 1000),
        )
        print("    saw Period N unlocked success toast")
    except Exception as exc:
        print(f"    no unlock toast within budget — {exc}")
    b.tail()


def scene_outro_compare(page: Page, dur: float) -> None:
    """Scene 15 — back to the landing-page final CTA."""
    b = Budget(page, dur)
    b.step(lambda ms: go(page, "/"), max_ms=2200)
    b.step(lambda ms: smooth_scroll(page, 2000, ms=min(ms, 8000)), max_ms=10000)
    b.tail()


def scene_sepolia_verify(page: Page, dur: float) -> None:
    b = Budget(page, dur)
    b.step(lambda ms: smooth_scroll(page, 600, ms=min(ms, 5000)), max_ms=6000)
    b.tail()


def scene_closing(page: Page, dur: float) -> None:
    """Scene 17 — back to the hero so the last frame is brand-on."""
    b = Budget(page, dur)
    page.evaluate("window.scrollTo({top:0,behavior:'smooth'})")
    b.settle(1500)
    b.tail()


HANDLERS = [
    scene_intro,             # 1
    scene_problem,           # 2
    scene_solution,          # 3
    scene_demo_bar_intro,    # 4
    scene_employer_create,   # 5
    scene_employer_fund,     # 6
    scene_employer_stream,   # 7
    scene_employer_reveal,   # 8
    scene_swap_to_employee,  # 9
    scene_employee_claim,    # 10
    scene_employee_landed,   # 11
    scene_swap_to_auditor,   # 12
    scene_auditor_overview,  # 13
    scene_auditor_unlock,    # 14
    scene_outro_compare,     # 15
    scene_sepolia_verify,    # 16
    scene_closing,           # 17
]


# ────────────────────── DRIVER ──────────────────────

def main() -> int:
    if not MANIFEST.exists():
        print(f"Missing {MANIFEST} — run narrate.py first.", file=sys.stderr)
        return 1
    scenes = load_scenes()
    if len(scenes) != len(HANDLERS):
        print(f"Manifest has {len(scenes)} scenes, but {len(HANDLERS)} handlers exist.", file=sys.stderr)
        return 1

    if VIDEO_DIR.exists():
        shutil.rmtree(VIDEO_DIR)
    VIDEO_DIR.mkdir(parents=True, exist_ok=True)

    total = sum(s.duration for s in scenes)
    print(f"Recording {len(scenes)} scenes ({LANG}) · planned runtime {total:.1f}s ({total/60:.1f} min)", flush=True)
    print(f"Output dir: {VIDEO_DIR}")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--hide-scrollbars",
                "--force-device-scale-factor=1",
                f"--window-size={W},{H}",
                "--window-position=0,0",
            ],
        )
        context: BrowserContext = browser.new_context(
            viewport={"width": W, "height": H},
            screen={"width": W, "height": H},
            device_scale_factor=1,
            record_video_dir=str(VIDEO_DIR),
            record_video_size={"width": W, "height": H},
            ignore_https_errors=True,
        )
        page = context.new_page()
        page.set_default_timeout(7000)

        for scene, handler in zip(scenes, HANDLERS):
            t0 = time.time()
            print(f"  scene {scene.idx:02d} ({scene.image:8s}) target={scene.duration:5.2f}s : {handler.__name__}", flush=True)
            try:
                handler(page, scene.duration)
            except Exception as exc:  # noqa: BLE001
                print(f"    handler raised {type(exc).__name__}: {exc} — sleeping rest of scene", flush=True)
                remaining = max(0, scene.duration - (time.time() - t0))
                page.wait_for_timeout(int(remaining * 1000))
            elapsed = time.time() - t0
            slack = scene.duration - elapsed
            if slack > 0.05:
                page.wait_for_timeout(int(slack * 1000))
            print(f"    actual {time.time() - t0:5.2f}s", flush=True)

        # Close the page → flushes the video file
        path = page.video.path() if page.video else None
        context.close()
        browser.close()

    # Find the produced video file (Playwright names it with a hash)
    webms = sorted(VIDEO_DIR.glob("*.webm"))
    if not webms:
        print("No .webm produced — recording failed.", file=sys.stderr)
        return 1
    final = VIDEO_DIR / "walkthrough.webm"
    webms[-1].rename(final)
    for w in webms[:-1]:
        w.unlink()
    print(f"\nDone. Wrote {final}  ({final.stat().st_size / 1024 / 1024:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
