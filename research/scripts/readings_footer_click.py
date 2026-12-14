"""Readings' footer items are not <a> links: click each by its text and record the destination URL + section headings."""
import json, re, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]
ITEMS = ["Who We Are", "Outlets", "Careers", "Manuscript Submissions", "Placing an Order", "Payment",
         "Packing and Shipping", "Tracking Orders", "Cancelling Orders", "Returns", "International Orders",
         "Readings Mobile App", "Privacy Policy", "Terms & Conditions", "Bank Card Discounts", "Request a Book", "Advanced Search"]
def load(p):
    for i in range(3):
        try: p.goto("https://readings.com.pk/", wait_until="domcontentloaded", timeout=90000); break
        except Exception: p.wait_for_timeout(3000)
    try: p.wait_for_load_state("networkidle", timeout=20000)
    except Exception: pass
    p.mouse.wheel(0, 20000); p.wait_for_timeout(2500)
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=["--disable-http2"])
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")
    p = ctx.new_page()
    for i, item in enumerate(ITEMS):
        r = {"item": item}
        try:
            load(p)
            el = p.get_by_text(item, exact=True).last
            r["tag"] = el.evaluate("e => e.tagName + (e.getAttribute('role') ? '[role=' + e.getAttribute('role') + ']' : '')")
            with ctx.expect_page(timeout=4000) as newp:
                el.click(timeout=5000)
            q = newp.value; q.wait_for_load_state("domcontentloaded"); target = q
            r["opened"] = "new tab"
        except Exception as e:
            target = p
            if "Timeout" not in str(e) and "expect_page" not in str(e) and "r" in locals() and "tag" not in r:
                r["error"] = str(e)[:120]
        try:
            try: target.wait_for_load_state("networkidle", timeout=12000)
            except Exception: pass
            target.wait_for_timeout(1500)
            r["url"] = target.url
            r["headings"] = target.eval_on_selector_all("h1, h2, h3, h4, strong, b",
                "els => [...new Set(els.filter(e => e.offsetParent && e.innerText.trim().length > 2 && e.innerText.trim().length < 90).map(e => e.tagName + ': ' + e.innerText.trim().replace(/\\s+/g,' ')))].slice(0, 30)")
            r["words"] = len(re.findall(r"\w+", target.inner_text("body")))
            target.screenshot(path=f"{OUT}/readings_info_{i:02d}.png")
            if target is not p: target.close()
        except Exception as e:
            r["error"] = str(e)[:120]
        res.append(r); print(json.dumps({k: r.get(k) for k in ("item", "tag", "url", "words", "error")}), flush=True)
    b.close()
json.dump(res, open(f"{OUT}/readings_info_pages.json", "w"), indent=1, ensure_ascii=False)
