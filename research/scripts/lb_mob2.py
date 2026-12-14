from fx import *
from rdlib import FIXED_JS
def closepop(p):
    for sel in ["#halo-newsletter-popup [class*=close]", "#halo-newsletter-popup button[aria-label]", "#halo-newsletter-popup .halo-popup-close", "text=/No, Thanks/"]:
        try:
            l = p.locator(sel).first
            if l.is_visible(timeout=500): l.click(timeout=2000); p.wait_for_timeout(600); break
        except Exception: pass
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, True); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 2500); dismiss(p)
    goto(p, "https://libertybooks.com/collections/fantasy", 3000); dismiss(p); closepop(p); print("popup vis", p.locator("#halo-newsletter-popup").is_visible())
    print(p.title())
    try:
        btn = p.locator("text=/^\\s*Filter/i").first; btn.click(timeout=8000, force=True); p.wait_for_timeout(1800)
        shot(p, "liberty_filters_mob")
        print("FILTER UI", p.evaluate(FIXED_JS)[:4])
        p.keyboard.press("Escape"); p.wait_for_timeout(500)
        p.locator(".halo-sidebar .close, [class*=sidebar] [class*=close], button[aria-label*=lose]").first.click(timeout=3000)
    except Exception as e: print("filter err", str(e)[:140])
    goto(p, "https://libertybooks.com/collections/fantasy", 2500); dismiss(p); closepop(p)
    try:
        q = p.locator("[data-product-quick-view], a:has-text('Quick view'), button:has-text('Quick view')").first
        q.click(timeout=8000, force=True); p.wait_for_timeout(3500)
        shot(p, "liberty_quickview_mob")
        print("QV", p.evaluate("() => { const m=document.querySelector('.halo-quick-view-popup, [class*=quick-view]'); return m? m.innerText.slice(0,1500):null }"))
    except Exception as e: print("qv err", str(e)[:140])
    b.close()
