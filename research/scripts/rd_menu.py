from rdlib import *
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    rgo(p, "https://www.readings.com.pk/")
    print("FIXED", json.dumps(p.evaluate(FIXED_JS), ensure_ascii=False, indent=0))
    # structure of nav: find top-level items
    info = p.evaluate("""() => { const navs=[...document.querySelectorAll('nav, ul')].map(e=>({tag:e.tagName, cls:e.className.toString().slice(0,80), id:e.id, n:e.querySelectorAll('a').length})).filter(x=>x.n>30); return navs.slice(0,12) }""")
    print(json.dumps(info, indent=0))
    for lab in ["All Books", "Fiction", "Children", "Urdu Books"]:
        try:
            p.locator("a, span, li").filter(has_text=re.compile("^\\s*"+lab+"(\\s*\\(current\\))?\\s*$")).first.hover(timeout=8000, force=True); p.wait_for_timeout(2000)
            shot(p, "readings_menu_desk_" + lab.replace(" ", "_").lower())
        except Exception as e: print("hover", lab, str(e)[:120])
    save_html(p, "readings_home_menu_desk")
    b.close()
