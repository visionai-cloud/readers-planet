"""List Readings' footer/legal pages and each page's section headings (structure only, no body text)."""
import json, sys, re
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
def goto(p, url):
    for i in range(3):
        try:
            p.goto(url, wait_until="domcontentloaded", timeout=90000); break
        except Exception:
            if i == 2: return False
            p.wait_for_timeout(3000)
    try: p.wait_for_load_state("networkidle", timeout=15000)
    except Exception: pass
    p.wait_for_timeout(1500); return True
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=["--disable-http2"])
    p = b.new_page(user_agent=UA, viewport={"width": 1366, "height": 900})
    goto(p, "https://readings.com.pk/")
    links = p.eval_on_selector_all("footer a[href], a[href*='privacy' i], a[href*='terms' i]",
        "els => els.map(e => ({text: e.innerText.trim().replace(/\\s+/g,' '), href: e.href}))")
    seen, pages = set(), []
    for l in links:
        h = l["href"].split("#")[0]
        if not h.startswith("https://readings.com.pk") or h in seen or h.rstrip("/") == "https://readings.com.pk": continue
        seen.add(h); pages.append(l | {"href": h})
    res = []
    for pg in pages:
        ok = goto(p, pg["href"])
        info = {"text": pg["text"], "url": p.url if ok else pg["href"], "loaded": ok}
        if ok:
            info["title"] = p.title()
            info["headings"] = p.eval_on_selector_all("main h1, main h2, main h3, h1, h2, h3, strong, b",
                "els => [...new Set(els.filter(e => e.offsetParent && e.innerText.trim().length > 2 && e.innerText.trim().length < 90).map(e => e.tagName + ': ' + e.innerText.trim().replace(/\\s+/g,' ')))].slice(0, 40)")
            info["words"] = len(re.findall(r"\w+", p.inner_text("body")))
            p.screenshot(path=f"{OUT}/readings_info_{len(res):02d}.png", full_page=False)
        res.append(info); print(json.dumps({k: info[k] for k in ("text", "url", "loaded")}), flush=True)
    json.dump(res, open(f"{OUT}/readings_info_pages.json", "w"), indent=1, ensure_ascii=False)
    b.close()
