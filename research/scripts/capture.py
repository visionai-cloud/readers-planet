"""Capture competitor pages with Playwright Chromium (headless) for the competitor study.
Usage: python3 capture.py <out_dir> '<json {key: {url, name}}>'  — saves desktop+mobile shots and a section outline."""
import json, sys, time
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; pages = json.loads(sys.argv[2])
MOBILE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
              user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")
DESK = dict(viewport={"width": 1366, "height": 860},
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")
CLOSE = ["button[aria-label*='close' i]", "[aria-label*='close' i]", "text=/^No,? thanks/i", ".mfp-close", ".popup-close", ".close-popup"]
OUTLINE_JS = """() => [...document.querySelectorAll('h1,h2,h3,[class*=section-title],[class*=heading]')]
  .filter(e => e.offsetParent && e.innerText.trim() && e.innerText.trim().length < 80)
  .map(e => ({tag: e.tagName, text: e.innerText.trim().replace(/\\s+/g,' '), y: Math.round(e.getBoundingClientRect().top + scrollY)}))"""

def goto(p, url):
    for attempt in range(3):
        try:
            p.goto(url, wait_until="domcontentloaded", timeout=90000); break
        except Exception as e:
            if attempt == 2: return f"ERR {str(e)[:120]}"
            p.wait_for_timeout(4000)
    try: p.wait_for_load_state("networkidle", timeout=15000)
    except Exception: pass
    p.wait_for_timeout(2000)
    return "ok"

def dismiss(p):
    p.keyboard.press("Escape")
    for sel in CLOSE:
        try:
            loc = p.locator(sel)
            for i in range(min(loc.count(), 3)):
                if loc.nth(i).is_visible(timeout=300): loc.nth(i).click(timeout=1500); p.wait_for_timeout(300)
        except Exception: pass

def scroll_through(p):
    # trigger lazy-loaded sections before a full-page shot
    h = p.evaluate("document.documentElement.scrollHeight")
    for y in range(0, min(h, 12000), 700):
        p.evaluate(f"window.scrollTo(0, {y})"); p.wait_for_timeout(250)
    p.evaluate("window.scrollTo(0, 0)"); p.wait_for_timeout(800)

report = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=["--disable-http2"])
    for key, s in pages.items():
        r = report[key] = {"url": s["url"]}
        for mode, args in (("desk", DESK), ("mob", MOBILE)):
            ctx = b.new_context(**args, ignore_https_errors=True, locale="en-PK"); p = ctx.new_page()
            try:
                r[f"{mode}_status"] = goto(p, s["url"])
                dismiss(p); scroll_through(p); dismiss(p)
                p.screenshot(path=f"{OUT}/{key}_{mode}.png")
                h = min(p.evaluate("document.documentElement.scrollHeight"), 12000)
                p.screenshot(path=f"{OUT}/{key}_{mode}_full.png", full_page=True, clip={"x": 0, "y": 0, "width": p.viewport_size["width"], "height": h})
                r[f"{mode}_height"] = h
                if mode == "desk": r["outline"] = p.evaluate(OUTLINE_JS)
            except Exception as e:
                r[f"{mode}_error"] = str(e)[:200]
            ctx.close()
        print(key, json.dumps({k: v for k, v in r.items() if k != "outline"}), flush=True)
    b.close()
json.dump(report, open(f"{OUT}/capture_{'_'.join(pages)}.json", "w"), indent=1, ensure_ascii=False)
