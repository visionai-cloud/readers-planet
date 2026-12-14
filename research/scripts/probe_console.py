"""Print console errors and failed requests while loading a URL (headless or headed)."""
import sys
from playwright.sync_api import sync_playwright
url, headless = sys.argv[1], sys.argv[2] == "headless"
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=headless, args=sys.argv[3:])
    ctx = b.new_context(viewport={"width": 1366, "height": 860}, locale="en-PK",
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")
    p = ctx.new_page()
    p.on("console", lambda m: m.type in ("error", "warning") and print("CONSOLE", m.type, m.text[:300]))
    p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:400]))
    p.on("requestfailed", lambda r: print("REQFAIL", r.url[:120], r.failure))
    p.on("response", lambda r: r.status >= 400 and print("HTTP", r.status, r.url[:120]))
    p.goto(url, wait_until="domcontentloaded", timeout=90000)
    try: p.wait_for_load_state("networkidle", timeout=20000)
    except Exception: pass
    p.wait_for_timeout(3000)
    print("TITLE", p.title(), "| H1:", [h.inner_text()[:60] for h in p.query_selector_all("h1")][:3])
    b.close()
