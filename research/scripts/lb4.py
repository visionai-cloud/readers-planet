from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3000); dismiss(p)
    info = p.evaluate("""() => [...document.querySelectorAll('nav.header__inline-menu ul.list-menu--inline > li')].map(li => {
        const top = li.querySelector('a,summary,span'); 
        const as=[...li.querySelectorAll('a')].map(a=>[a.textContent.trim().replace(/\\s+/g,' ').slice(0,50), a.getAttribute('href')]);
        const heads=[...li.querySelectorAll('h2,h3,h4,h5,.mega-menu__link--level-2, [class*=heading], [class*=title]')].map(h=>h.textContent.trim().replace(/\\s+/g,' ').slice(0,40));
        return {top: top && top.textContent.trim().replace(/\\s+/g,' ').slice(0,40), n: as.length, heads: heads.slice(0,30), links: as}; })""")
    note("liberty_menu_full", info)
    for x in info:
        print("==", x["top"], x["n"], "heads:", x["heads"][:20])
        for t,h in x["links"]: print("    ", t, h)
    tops = p.locator("nav.header__inline-menu ul.list-menu--inline > li")
    for i in [2,3,4,5]:
        try:
            tops.nth(i).locator("summary, a").first.hover(timeout=5000, force=True); p.wait_for_timeout(1500)
            shot(p, f"liberty_menu_desk_{i}")
        except Exception as e: print("hov", i, str(e)[:100])
    b.close()
