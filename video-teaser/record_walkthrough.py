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


# Self-contained click visualiser. Runs in a single page.evaluate per
# click — installs the styles on first call, then drops the ring/cursor/
# ripple overlays. Works around Next.js dev-mode wiping window helpers
# between the init script and the first click.
_CLICKFX_INVOKE = r"""
([x, y, rect]) => {
  console.log('[__sp_clickfx]', x, y,
              rect ? rect.width + 'x' + rect.height + '@' + rect.x + ',' + rect.y : 'no-rect');
  if (!document.getElementById('__sp_clickfx_style')) {
    const css = `
      .__sp-ring {
        position: fixed;
        left: 0; top: 0;
        border: 4px solid #E8A317;
        border-radius: 16px;
        pointer-events: none;
        z-index: 99998;
        box-shadow:
          0 0 0 0 rgba(232,163,23,0.95),
          0 0 32px 8px rgba(232,163,23,0.45);
        animation: __sp-ring 1300ms ease-out 1 forwards;
      }
      @keyframes __sp-ring {
        0%   { box-shadow: 0 0 0 0 rgba(232,163,23,0.95),
                            0 0 32px 8px rgba(232,163,23,0.45);
               opacity: 1.0; }
        35%  { box-shadow: 0 0 0 8px rgba(232,163,23,0.85),
                            0 0 40px 12px rgba(232,163,23,0.55);
               opacity: 1.0; }
        80%  { box-shadow: 0 0 0 24px rgba(232,163,23,0),
                            0 0 32px 8px rgba(232,163,23,0);
               opacity: 0.7; }
        100% { box-shadow: 0 0 0 32px rgba(232,163,23,0),
                            0 0 32px 8px rgba(232,163,23,0);
               opacity: 0; }
      }
      .__sp-ripple {
        position: fixed;
        left: 0; top: 0;
        width: 56px; height: 56px;
        margin-left: -28px;
        margin-top: -28px;
        border-radius: 9999px;
        background: radial-gradient(circle,
          rgba(232,163,23,0.85) 0%,
          rgba(232,163,23,0.40) 45%,
          rgba(232,163,23,0) 75%);
        pointer-events: none;
        z-index: 99999;
        animation: __sp-ripple 1100ms ease-out 1 forwards;
      }
      @keyframes __sp-ripple {
        0%   { opacity: 1;    transform: scale(0.3); }
        35%  { opacity: 0.85; transform: scale(1.4); }
        100% { opacity: 0;    transform: scale(4.4); }
      }
      .__sp-cursor {
        position: fixed;
        left: 0; top: 0;
        width: 28px; height: 28px;
        margin-left: -14px;
        margin-top: -14px;
        border-radius: 9999px;
        background: rgba(232,163,23,1.0);
        border: 3px solid #FFFFFF;
        box-shadow: 0 4px 18px rgba(26,22,17,0.55);
        pointer-events: none;
        z-index: 100000;
        animation: __sp-cursor 1100ms ease-out 1 forwards;
      }
      @keyframes __sp-cursor {
        0%   { opacity: 0; transform: scale(0.4); }
        25%  { opacity: 1; transform: scale(1.15); }
        60%  { opacity: 1; transform: scale(0.95); }
        100% { opacity: 0; transform: scale(0.7); }
      }
    `;
    const style = document.createElement('style');
    style.id = '__sp_clickfx_style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  if (rect && rect.width > 0 && rect.height > 0) {
    const ring = document.createElement('div');
    ring.className = '__sp-ring';
    ring.style.left   = (rect.x - 6) + 'px';
    ring.style.top    = (rect.y - 6) + 'px';
    ring.style.width  = (rect.width  + 12) + 'px';
    ring.style.height = (rect.height + 12) + 'px';
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 1350);
  }

  const c = document.createElement('div');
  c.className = '__sp-cursor';
  c.style.left = x + 'px';
  c.style.top  = y + 'px';
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 1150);

  const r = document.createElement('div');
  r.className = '__sp-ripple';
  r.style.left = x + 'px';
  r.style.top  = y + 'px';
  document.body.appendChild(r);
  setTimeout(() => r.remove(), 1150);
}
"""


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


def _click_log(selector: str, fired: bool, box: dict | None = None) -> None:
    short = selector if len(selector) < 60 else selector[:57] + "..."
    if fired:
        print(f"    [click] {short} -> rect={box}", flush=True)
    else:
        print(f"    [click] {short} -> SKIPPED (not visible)", flush=True)


def click_safely(page: Page, selector: str, timeout_ms: int = 3000) -> bool:
    """Click `selector` and visually announce the click in the recording
    using the saffron pulse + ring overlay injected by add_init_script.

    The pulse runs for ~1.1s, so we add a 650ms pause after issuing the
    click event — the click itself races the animation otherwise (the
    page may navigate before the ripple has a chance to render).

    CRITICAL: we MUST call scroll_into_view_if_needed() BEFORE measuring
    the bounding box. Playwright's loc.click() does its own scrollInto
    ViewIfNeeded right before the actual click — without our explicit
    scroll first, the box we capture is from the PRE-scroll coords, the
    fixed-position ring lands at those stale coords, then click() scrolls
    the button to a different y, and the ring ends up in empty whitespace
    below the now-shifted button (this is the bug that hid the Unlock
    ring in every prior recording)."""
    try:
        loc = page.locator(selector).first
        loc.wait_for(state="visible", timeout=timeout_ms)
        # Pin the element to its final on-screen position BEFORE we read
        # its bounding box, so the ring overlay coordinates match where
        # the click actually lands. scroll_into_view_if_needed is a no-op
        # if the element is already fully visible, so this is safe to
        # call unconditionally.
        try:
            loc.scroll_into_view_if_needed(timeout=1500)
            # Allow one frame for the scroll to settle before measuring.
            page.wait_for_timeout(120)
        except Exception:
            pass
        # Drop a saffron RING overlay around the button + a cursor dot +
        # a ripple at the click point. Done as inline page.evaluate
        # (instead of a context init script) because Next.js dev mode +
        # Fast Refresh has been observed to wipe window-attached helpers
        # between the initial install and the first click, so we just
        # ship the install + invoke in the same shot.
        try:
            box = loc.bounding_box()
            _click_log(selector, fired=bool(box), box=box)
            if box:
                cx = box["x"] + box["width"] / 2
                cy = box["y"] + box["height"] / 2
                page.evaluate(_CLICKFX_INVOKE, [cx, cy, box])
                # Give the ring 350ms to render visibly before the click
                # (the page may navigate immediately after the click event).
                page.wait_for_timeout(350)
        except Exception as _exc:
            print(f"    [click] visualizer error: {_exc}", flush=True)
        loc.click()
        # Let the ripple + cursor dot finish (~900ms in) before the next
        # handler step. We previously used 150ms which was too short for
        # the ring to land in any captured frame.
        page.wait_for_timeout(450)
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
        """Use up the remaining budget without freezing the frame. A tiny
        smooth scroll keeps the video alive (every browser repaints), and
        we add gentle micro-cursor motion so the screen never reads as a
        stutter even when the action completed early. Falls back to a flat
        wait if the page rejects the eval."""
        ms = int(self.remaining * 1000)
        if ms <= 80:
            return
        try:
            # Drift gently down then back up — total motion ≈ 30 px so
            # nothing reorganises off-screen, just enough to register as
            # 'still alive' to the viewer.
            self.page.evaluate(
                """
                (ms) => new Promise(resolve => {
                  const startY = window.scrollY;
                  const startT = performance.now();
                  const safety = setTimeout(() => resolve(null), ms + 1500);
                  function step(t) {
                    const k = Math.min(1, (t - startT) / ms);
                    // Sine wave: 0 → +30px → 0 over the budget, a soft breath.
                    const offset = Math.sin(k * Math.PI) * 30;
                    window.scrollTo(0, startY + offset);
                    if (k < 1) requestAnimationFrame(step);
                    else { clearTimeout(safety); resolve(null); }
                  }
                  requestAnimationFrame(step);
                })
                """,
                ms,
            )
        except Exception:
            self.page.wait_for_timeout(ms)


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
    # Give the companies sidebar a moment to render before we try to
    # pick the demo tenant — the RPC fetch for tenants can take a few
    # hundred ms after the navigation commit.
    b.settle(900)
    b.step(lambda ms: click_safely(page, 'button:has-text("Zama Demo Corp")', timeout_ms=max(ms, 4000)), max_ms=4000)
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
    # Just hold the scroll position. Hovering on "Assigned companies"
    # (which lives near the top of the page) used to scroll the page
    # back up via Playwright's auto scroll-into-view, which left scene
    # 14's table half-loaded and the click visualizer racing the layout.
    # We let the next scene own the company-pick / Unlock click instead.
    b.tail()


def scene_auditor_unlock(page: Page, dur: float) -> None:
    """Scene 14 — fires a REAL Sepolia unlock transaction
    (PayrollVault.unlockForAudit) on the topmost 'Ready to unlock' period.
    Waits for the 'Period N unlocked' toast."""
    b = Budget(page, dur)
    # Make sure the auditor's "Zama Demo Corp" tile is selected so the
    # period table renders. /auditor doesn't always auto-select the
    # first delegated tenant on a cold load — without this click the
    # table never appears and the click_safely below would just sit on
    # wait_for_visible for the Unlock button, then race the layout
    # change once the table finally pops in (which is exactly the bug
    # that hid the Unlock ring in every prior recording).
    b.step(lambda ms: click_safely(page, 'button:has-text("Zama Demo Corp")',
                                    timeout_ms=max(ms, 2500)), max_ms=2500)
    # Give the period table its RPC budget to load AND let the page
    # settle on its final scroll position. Without this the wait_for
    # below would be the first thing that triggers a layout pass and
    # the saffron ring would land at a stale y.
    b.settle(900)
    # First active "Unlock" button. AlreadyUnlocked rows render a pill
    # ("Unlocked"), not a button, so the first <button>Unlock</button>
    # match is always the topmost ready-to-unlock period. We use
    # has-text directly (text-is was eating a 3s timeout because Playwright
    # treats "Unlock" exact matches more strictly than expected on this
    # page).
    click_safely(page, 'button:has-text("Unlock")', timeout_ms=3000)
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
        # Inject a tiny CSS+JS overlay that makes every Playwright click
        # visually obvious in the recording: a saffron pulse on the target
        # element 200 ms before the click, plus a 600 ms expanding ring at
        # the click coordinates. Without this the recorder fires invisible
        # clicks and the viewer can't tell what triggered each transition.
        # The script runs at every navigation (init script), so it survives
        # role-swap reloads.
        context.add_init_script("""
        (() => {
          if (window.__shadowpay_clickfx_installed) return;
          window.__shadowpay_clickfx_installed = true;

          const css = `
            /* Saffron ring OVERLAY — a fixed-position rectangle that
               traces the button's bounding box. We use an overlay div
               (instead of a pseudo-element on the button itself) because
               many of our card/list containers use overflow:hidden and
               would clip a class-based ring. The overlay floats above
               everything, so it's always visible. */
            .__sp-ring {
              position: fixed;
              left: 0; top: 0;
              border: 4px solid #E8A317;
              border-radius: 16px;
              pointer-events: none;
              z-index: 99998;
              box-shadow:
                0 0 0 0 rgba(232,163,23,0.95),
                0 0 28px 6px rgba(232,163,23,0.35);
              animation: __sp-ring 1300ms ease-out 1 forwards;
            }
            @keyframes __sp-ring {
              0%   { box-shadow: 0 0 0 0 rgba(232,163,23,0.95),
                                  0 0 28px 6px rgba(232,163,23,0.35);
                     opacity: 1.0; }
              35%  { box-shadow: 0 0 0 6px rgba(232,163,23,0.85),
                                  0 0 36px 10px rgba(232,163,23,0.45);
                     opacity: 1.0; }
              80%  { box-shadow: 0 0 0 22px rgba(232,163,23,0),
                                  0 0 28px 6px rgba(232,163,23,0);
                     opacity: 0.7; }
              100% { box-shadow: 0 0 0 28px rgba(232,163,23,0),
                                  0 0 28px 6px rgba(232,163,23,0);
                     opacity: 0; }
            }

            /* Big saffron ripple at the click point. Larger + brighter so
               it survives a 30 fps video capture even at small button
               sizes. */
            .__sp-ripple {
              position: fixed;
              left: 0; top: 0;
              width: 48px; height: 48px;
              margin-left: -24px;
              margin-top: -24px;
              border-radius: 9999px;
              background: radial-gradient(circle,
                rgba(232,163,23,0.85) 0%,
                rgba(232,163,23,0.35) 45%,
                rgba(232,163,23,0) 75%);
              pointer-events: none;
              z-index: 99999;
              transform: translate(0,0) scale(0.3);
              animation: __sp-ripple 1100ms ease-out 1 forwards;
            }
            @keyframes __sp-ripple {
              0%   { opacity: 1;    transform: translate(0,0) scale(0.3); }
              35%  { opacity: 0.85; transform: translate(0,0) scale(1.4); }
              100% { opacity: 0;    transform: translate(0,0) scale(4.2); }
            }

            /* A solid cursor dot that briefly anchors the eye to the
               click target. Snaps in, holds, fades. */
            .__sp-cursor {
              position: fixed;
              left: 0; top: 0;
              width: 26px; height: 26px;
              margin-left: -13px;
              margin-top: -13px;
              border-radius: 9999px;
              background: rgba(232,163,23,1.0);
              border: 3px solid #FFFFFF;
              box-shadow: 0 4px 18px rgba(26,22,17,0.45);
              pointer-events: none;
              z-index: 100000;
              animation: __sp-cursor 1100ms ease-out 1 forwards;
            }
            @keyframes __sp-cursor {
              0%   { opacity: 0; transform: scale(0.4); }
              25%  { opacity: 1; transform: scale(1.10); }
              60%  { opacity: 1; transform: scale(0.92); }
              100% { opacity: 0; transform: scale(0.7); }
            }
          `;
          const style = document.createElement('style');
          style.textContent = css;
          (document.head || document.documentElement).appendChild(style);

          // Public API the Playwright driver calls right BEFORE issuing
          // the actual click. We don't auto-decorate every native click
          // event because the page itself dispatches lots of clicks during
          // navigation (toast dismissals, focus rings, etc.) and it would
          // create noise.
          // Public API the Playwright driver calls right BEFORE issuing
          // the actual click. Accepts the click coords and an OPTIONAL
          // bounding-box rect ({x,y,width,height}) for the ring overlay.
          // We don't auto-decorate native click events because the page
          // dispatches lots of clicks during navigation (toast dismissals,
          // focus rings, etc.) which would create noise.
          window.__sp_clickfx = function(x, y, rect) {
            try {
              console.log('[__sp_clickfx]', x, y, rect ? `${rect.width}x${rect.height}@${rect.x},${rect.y}` : 'no rect');
              // Saffron ring around the target's bounding box. Floated
              // above everything so card overflow:hidden can't clip it.
              if (rect && rect.width > 0 && rect.height > 0) {
                const ring = document.createElement('div');
                ring.className = '__sp-ring';
                ring.style.left   = (rect.x - 6) + 'px';
                ring.style.top    = (rect.y - 6) + 'px';
                ring.style.width  = (rect.width  + 12) + 'px';
                ring.style.height = (rect.height + 12) + 'px';
                document.body.appendChild(ring);
                setTimeout(() => ring.remove(), 1350);
              }
              // Cursor dot — appears with the ring so the viewer's eye
              // locks on the target.
              const c = document.createElement('div');
              c.className = '__sp-cursor';
              c.style.left = x + 'px';
              c.style.top  = y + 'px';
              document.body.appendChild(c);
              setTimeout(() => c.remove(), 1150);

              // Ripple at the click point — survives 30 fps capture.
              const r = document.createElement('div');
              r.className = '__sp-ripple';
              r.style.left = x + 'px';
              r.style.top  = y + 'px';
              document.body.appendChild(r);
              setTimeout(() => r.remove(), 1150);
            } catch (e) { /* never throw into the recorder */ }
          };
        })();
        """)

        page = context.new_page()
        # 12s default timeout — generous enough for a slow Next.js
        # compile burst, short enough that a missing selector doesn't
        # kill scene budget (the Budget class will still cap the wait).
        page.set_default_timeout(12000)
        # Forward browser console to stdout so we can verify the click
        # visualizer is actually being invoked (it has been silently
        # failing in past iterations because of selector quirks).
        def _on_console(msg) -> None:
            text = msg.text or ""
            if "__sp_clickfx" in text:
                print(f"    [console] {text}", flush=True)
        page.on("console", _on_console)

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
