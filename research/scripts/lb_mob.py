from fx import *
from rdlib import FIXED_JS
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, True); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3000); dismiss(p)
    print(p.title()); shot(p, "liberty_home_mob"); print("FIXED", p.evaluate(FIXED_JS))
    try:
        p.locator("header summary.header__icon--menu, header details > summary[aria-label*=enu]").first.click(timeout=8000); p.wait_for_timeout(1500)
        shot(p, "liberty_menu_mob_l1")
        p.locator("#menu-drawer summary").filter(has_text=re.compile("^\\s*Fiction")).first.click(timeout=8000); p.wait_for_timeout(1200)
        shot(p, "liberty_menu_mob_l2")
        print("DRAWER", text(p, "#menu-drawer", 1500))
    except Exception as e: print("menu err", str(e)[:150])
    for u, nm in (("https://libertybooks.com/collections/fantasy", "liberty_cat_fantasy_mob"), ("https://libertybooks.com/search?q=atomic+habits", "liberty_search_mob")):
        goto(p, u, 3000); dismiss(p); print("=====", u, p.title())
        shot(p, nm)
        print(p.evaluate("() => ({count:[...document.querySelectorAll('[id*=ProductCount]')].map(e=>e.textContent.trim()), facets:[...new Set([...document.querySelectorAll('input[name^=filter]')].map(i=>i.name))], sort:[...document.querySelectorAll('select[name=sort_by] option')].map(o=>o.textContent.trim()).slice(0,12), summaries:[...document.querySelectorAll('.mobile-facets summary, .facets summary')].map(s=>s.textContent.trim().replace(/\\s+/g,' ')).slice(0,20)})"))
    b.close()
