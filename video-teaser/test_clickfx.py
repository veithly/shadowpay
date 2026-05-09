"""Quick smoke test: verify the inline click visualizer produces a ring."""
from __future__ import annotations

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


sys.path.insert(0, str(Path(__file__).resolve().parent))
from record_walkthrough import _CLICKFX_INVOKE  # noqa: E402


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = context.new_page()
        page.on("console", lambda msg: print(f"  [browser:{msg.type}] {msg.text}", flush=True))

        page.goto("http://localhost:4013/employer", wait_until="commit", timeout=30000)
        page.wait_for_load_state("domcontentloaded", timeout=30000)
        page.wait_for_timeout(3000)

        # Invoke the visualizer with a known coord + rect (centred on screen).
        page.evaluate(_CLICKFX_INVOKE, [960, 540, {"x": 800, "y": 460, "width": 320, "height": 80}])
        page.wait_for_timeout(400)

        ring_count = page.evaluate("() => document.querySelectorAll('.__sp-ring').length")
        cursor_count = page.evaluate("() => document.querySelectorAll('.__sp-cursor').length")
        ripple_count = page.evaluate("() => document.querySelectorAll('.__sp-ripple').length")
        print(f"  ring={ring_count} cursor={cursor_count} ripple={ripple_count}", flush=True)

        out = Path("video-teaser/_frames/clickfx-test.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out), full_page=False)
        print(f"  screenshot: {out}", flush=True)

        browser.close()
    return 0 if (ring_count and cursor_count and ripple_count) else 1


if __name__ == "__main__":
    sys.exit(main())
