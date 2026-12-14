from rdlib import *
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    rgo(p, "https://www.readings.com.pk/search?keyword=atomic%20habits&isbn=")
    p.locator("a[href='/book/1393401']").nth(1).click(timeout=20000)
    for i in range(30):
        p.wait_for_timeout(3000)
        if "/book/" in p.url and p.evaluate("document.body.innerText.length")>1500 and not p.locator(".loading-screen-fullscreen").is_visible(): break
    p.wait_for_timeout(4000); print("URL", p.url)
    p.evaluate("window.scrollTo(0, 99999)"); p.wait_for_timeout(4000); p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(1000)
    shot(p, "readings_pdp_atomic_desk", True); save_html(p, "readings_pdp_atomic")
    t = text(p, "body", 12000); i = t.find("Send Gift Card"); print(t[i:i+6000])
    print("HEADINGS", p.evaluate("() => [...document.querySelectorAll('h1,h2,h3,h4,h5')].map(h=>h.textContent.trim().slice(0,60))"))
    L = links(p)
    print("PDP LINKS", [(t[:40],h) for t,h in L if h and h not in ('#',) and not re.search(r'/category|/sub-menu|our-publication|high-discount|age-group|by-languages|sharer|intent/tweet|linkedin', h)][:60])
    print("BTN", p.evaluate("() => [...document.querySelectorAll('button')].map(b=>(b.textContent.trim()||b.getAttribute('aria-label')||b.title||'').slice(0,40)).filter(x=>x)"))
    # chat widget
    try:
        p.locator("div.fixed.right-3 button, div.fixed.right-3").first.click(timeout=5000); p.wait_for_timeout(3000)
        shot(p, "readings_chat_widget_desk"); print("CHAT", p.evaluate(FIXED_JS))
        print("CHATTEXT", p.evaluate("() => [...document.querySelectorAll('div.fixed')].map(e=>e.innerText.slice(0,800))"))
    except Exception as e: print("chat err", str(e)[:150])
    b.close()
