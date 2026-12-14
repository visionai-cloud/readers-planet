from fx import *
from rdlib import FIXED_JS
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3500); dismiss(p)
    for sel in ["#halo-newsletter-popup [class*=close]", "text=/No, Thanks/"]:
        try:
            l=p.locator(sel).first
            if l.is_visible(timeout=500): l.click(timeout=2000)
        except Exception: pass
    print("FIXED", p.evaluate(FIXED_JS))
    box = p.locator("input[type=search]:visible, input[name=q]:visible").first
    box.click(timeout=8000); box.press_sequentially("atomic hab", delay=150); p.wait_for_timeout(5000)
    shot(p, "liberty_autosuggest_desk")
    print("SUG", p.evaluate("() => { const e=document.querySelector('predictive-search [id*=predictive-search-results], #predictive-search-results, .predictive-search, [class*=predictive], [class*=quickSearch], [class*=search-result]'); return e? e.innerText.replace(/\\n+/g,' | ').slice(0,1500) : null }"))
    b.close()
