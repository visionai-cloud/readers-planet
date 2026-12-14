from rdlib import *
def wait_ready(p, n=600):
    for i in range(50):
        p.wait_for_timeout(3000)
        try:
            if p.evaluate("document.body.innerText.length")>n and not p.locator(".loading-screen-fullscreen").is_visible(): break
        except Exception: pass
    p.wait_for_timeout(3000)
def go(p, u):
    for a in range(3):
        try: p.goto(u, wait_until="commit", timeout=180000); break
        except Exception as e: print("goto err", str(e)[:80])
    wait_ready(p)
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    for u, nm in (("https://www.readings.com.pk/tracking-order", "readings_track_desk"), ("https://www.readings.com.pk/request", "readings_request_desk"), ("https://www.readings.com.pk/readings-mobile-app", "readings_app_desk"), ("https://www.readings.com.pk/card-discounts", "readings_carddiscounts_desk")):
        go(p, u); shot(p, nm, True)
        t = text(p, "body", 6000); i = t.find("Send Gift Card"); j = t.find("About Us\nWho We Are"); print("=====", u, "\n", t[i+14:j][:1800])
        f = p.evaluate("""() => [...document.querySelectorAll('main input, main select, main textarea, .container input, .container textarea, .container select')].filter(i=>i.offsetParent && i.type!=='hidden').map(i=>i.tagName.toLowerCase()+'['+i.type+'] '+(i.placeholder||i.name||i.id||'')+(i.required?' *':''))""")
        print("VISIBLE FIELDS", f)
        print("LINKS", [(a[:30],h) for a,h in links(p, "body") if h and re.search("apps.apple|play.google|wa.me|whatsapp", h)])
    b.close()
