from rdlib import *
url = sys.argv[1]; name = sys.argv[2]
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    ok = False
    for attempt in range(3):
        try:
            p.goto(url, wait_until="commit", timeout=180000); ok = True; break
        except Exception as e: print("goto err", str(e)[:100])
    for i in range(50):
        p.wait_for_timeout(3000)
        try:
            if p.evaluate("document.body.innerText.length")>1500 and not p.locator(".loading-screen-fullscreen").is_visible(): break
        except Exception: pass
    p.wait_for_timeout(5000)
    print("URL", p.url, p.title())
    p.evaluate("window.scrollTo(0, 99999)"); p.wait_for_timeout(4000); p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(1000)
    shot(p, name, True); save_html(p, name)
    t = text(p, "body", 15000); i = t.find("Send Gift Card"); j = t.find("About Us\nWho We Are"); print(t[i:j])
    L = links(p)
    print("LINKS", [(t[:40],h) for t,h in L if h and h not in ('#',) and not re.search(r'/category|/sub-menu|our-publication|high-discount|age-group|by-languages|sharer|intent/tweet|linkedin|^/$|card-discounts|advance-search|^/request$|who-we-are|outlets|careers|tel:|mailto|/placing|/payments|/packing|/tracking|/cancelling|/returns|/international|mobile-app|instagram|facebook.com/readings|twitter.com/readings|privacy|terms|/help|contact-us|about-us|manuscript', h)][:60])
    b.close()
