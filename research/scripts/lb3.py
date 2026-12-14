from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3000); dismiss(p)
    t = p.evaluate(TREE_JS, "nav.header__inline-menu")
    note("liberty_menu_tree", t); print(count_tree(t)); print_tree(t)
    # hover first top-level item with children
    items = p.locator("nav.header__inline-menu > ul > li")
    for i in range(items.count()):
        try:
            items.nth(i).hover(); p.wait_for_timeout(1200)
            # mega/dropdown visible?
            sub = items.nth(i).locator("ul, .mega-menu__content, details[open]")
            if sub.count():
                shot(p, f"liberty_menu_desk_{i}")
        except Exception as e: print("hover err", i, str(e)[:80])
    b.close()
