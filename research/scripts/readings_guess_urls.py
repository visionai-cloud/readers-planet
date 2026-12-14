"""Probe likely Readings info-page slugs; report the page title, main headings and word count (structure only)."""
import json, re, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]
SLUGS = ["privacy-policy", "terms-conditions", "terms-and-conditions", "terms", "who-we-are", "about-us", "outlets",
         "careers", "manuscript-submissions", "payment", "payments", "cancelling-order", "cancelling-orders",
         "international-orders", "international-order", "request-a-book", "request-book", "contact-us", "faq", "faqs"]
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=["--disable-http2"])
    p = b.new_page(viewport={"width": 1366, "height": 900}, user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")
    for s in SLUGS:
        url = "https://readings.com.pk/" + s; r = {"slug": s}
        for i in range(3):
            try: resp = p.goto(url, wait_until="domcontentloaded", timeout=60000); r["status"] = resp.status if resp else None; break
            except Exception as e: r["error"] = str(e)[:80]; p.wait_for_timeout(2000)
        try: p.wait_for_load_state("networkidle", timeout=12000)
        except Exception: pass
        p.wait_for_timeout(1200)
        r["final"] = p.url
        hs = p.eval_on_selector_all("h1, h2, h3, b, strong", "els => [...new Set(els.filter(e => e.offsetParent && e.innerText.trim().length > 2 && e.innerText.trim().length < 90).map(e => e.tagName + ': ' + e.innerText.trim().replace(/\\s+/g,' ')))]")
        r["headings"] = [h for h in hs if not re.search(r"New Releases|New at Readings|Publications|Coming Soon|International Bestsellers|About Us$|Contact Us$|Help$|Social Media", h)][:25]
        r["words"] = len(re.findall(r"\w+", p.inner_text("body")))
        r["home_like"] = any("New Releases" in h for h in hs)
        res.append(r); print(json.dumps({k: r.get(k) for k in ("slug", "status", "words", "home_like")}), flush=True)
    b.close()
json.dump(res, open(f"{OUT}/readings_info_guess.json", "w"), indent=1, ensure_ascii=False)
