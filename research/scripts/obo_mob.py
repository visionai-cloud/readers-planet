from fx import *
from rdlib import FIXED_JS
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, True); block_trackers(c); p = c.new_page()
    goto(p, "https://onlinebooksoutlet.com/", 3000); dismiss(p)
    shot(p, "obo_home_mob"); print("FIXED", p.evaluate(FIXED_JS))
    try:
        p.locator("header summary.header__icon--menu, header details#Details-menu-drawer-container > summary").first.click(timeout=8000); p.wait_for_timeout(1500)
        shot(p, "obo_menu_mob_l1")
        p.locator("#menu-drawer summary").filter(has_text=re.compile("^\\s*Academic", re.I)).first.click(timeout=8000); p.wait_for_timeout(1200)
        shot(p, "obo_menu_mob_l2")
        p.locator("#menu-drawer summary").filter(has_text=re.compile("Medical & Dental", re.I)).first.click(timeout=8000); p.wait_for_timeout(1200)
        shot(p, "obo_menu_mob_l3")
    except Exception as e: print("menu err", str(e)[:150])
    goto(p, "https://onlinebooksoutlet.com/collections/urdu-novels", 3000); dismiss(p)
    shot(p, "obo_cat_urdunovels_mob")
    print("COUNT", p.evaluate("() => [...document.querySelectorAll('[id*=ProductCount]')].map(e=>e.textContent.trim())"))
    try:
        p.locator("summary").filter(has_text=re.compile("Filter", re.I)).first.click(timeout=8000); p.wait_for_timeout(1500)
        shot(p, "obo_filters_mob")
        print("FILTER DRAWER", text(p, "menu-drawer.mobile-facets__wrapper, .mobile-facets", 2500))
    except Exception as e: print("filter err", str(e)[:150])
    print("INPUTS", p.evaluate("() => [...new Set([...document.querySelectorAll('input[name^=filter]')].map(i=>i.name))]"))
    print("INPUTVALS", p.evaluate("() => [...document.querySelectorAll('input[name^=filter]')].slice(0,40).map(i=>i.name.replace('filter.','')+'='+i.value)"))
    b.close()
