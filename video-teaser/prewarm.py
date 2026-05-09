"""Pre-warm Next.js dev routes so the actual recording doesn't hit
first-compile latency on every page transition. Loads / /employer
/employee /auditor through Playwright, prints per-route compile time."""
import os, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("SHADOWPAY_BASE_URL", "http://localhost:4013")
ROUTES = ["/", "/employer", "/employee", "/auditor"]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_context().new_page()
    for r in ROUTES:
        t0 = time.time()
        try:
            page.goto(BASE + r, wait_until="commit", timeout=120000)
            page.wait_for_timeout(2000)  # let the React tree mount
            print(f"  warm {r:10s}  {time.time()-t0:5.1f}s")
        except Exception as e:
            print(f"  fail {r:10s}  {e}")
    browser.close()
