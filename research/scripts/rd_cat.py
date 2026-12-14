from rdlib import *
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    rgo(p, "https://www.readings.com.pk/category/level1/13/A/instock")
    p.evaluate("window.scrollTo(0, 1500)"); p.wait_for_timeout(1500); p.evaluate("window.scrollTo(0,0)")
    shot(p, "readings_cat_fiction_desk", True); save_html(p, "readings_cat_fiction_desk")
    print(text(p, "body", 5000))
    print("FORM", p.evaluate(FORM_JS, "body"))
    print("BUTTONS", p.evaluate("() => [...document.querySelectorAll('button, select')].map(b=>b.textContent.trim().replace(/\\s+/g,' ').slice(0,50)).filter(t=>t).slice(0,60)"))
    b.close()
