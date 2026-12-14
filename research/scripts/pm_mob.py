from fx import *
from rdlib import FIXED_JS
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, True); block_trackers(c); p = c.new_page()
    goto(p, "https://paramountbooks.com.pk/", 3500); dismiss(p)
    shot(p, "paramount_home_mob"); print("FIXED", p.evaluate(FIXED_JS))
    try:
        p.locator("header summary.header__icon--menu, header details#Details-menu-drawer-container > summary, header .menu-drawer-container > summary").first.click(timeout=8000); p.wait_for_timeout(1500)
        shot(p, "paramount_menu_mob_l1")
        p.locator("#menu-drawer summary").filter(has_text=re.compile("Our Categories", re.I)).first.click(timeout=8000); p.wait_for_timeout(1200)
        shot(p, "paramount_menu_mob_l2")
        print("DRAWER", text(p, "#menu-drawer", 900).replace("\n", " | "))
    except Exception as e: print("menu err", str(e)[:150])
    b.close()
