from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://onlinebooksoutlet.com/", 3000); dismiss(p)
    shot(p, "obo_home_desk")
    t = p.evaluate(TREE_JS, "nav.menu-drawer__navigation")
    note("obo_menu_tree", t); print("drawer", count_tree(t)); print_tree(t)
    d = p.evaluate("""() => { const n=document.querySelector('header nav:not(.menu-drawer__navigation), header .header__inline-menu'); return n ? {cls:n.className, n:n.querySelectorAll('a').length, tops:[...n.querySelectorAll(':scope ul > li')].length} : null }""")
    print("desk nav", d)
    b.close()
