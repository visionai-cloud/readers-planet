from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://paramountbooks.com.pk/", 4000); dismiss(p)
    t = p.evaluate(TREE_JS, "nav.menu-drawer__navigation")
    note("paramount_menu_tree", t); print("drawer", count_tree(t)); print_tree(t)
    print("FOOTER", [(a,h) for a,h in links(p, "footer")][:60])
    try:
        p.locator("nav.header__inline-menu summary, nav.header__inline-menu a").filter(has_text=re.compile("Categor", re.I)).first.hover(timeout=8000); p.wait_for_timeout(1000)
        p.locator("nav.header__inline-menu summary").filter(has_text=re.compile("Categor", re.I)).first.click(timeout=4000); p.wait_for_timeout(1500)
    except Exception as e: print("hov", str(e)[:100])
    shot(p, "paramount_menu_desk")
    print("FIXED", p.evaluate("""() => [...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e); return s.position==='fixed' && e.offsetWidth>20 && e.offsetHeight>20 && s.display!=='none' && s.visibility!=='hidden'}).map(e=>{const r=e.getBoundingClientRect(); return e.tagName+'.'+e.className.toString().slice(0,50)+'#'+e.id+' @'+Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+(e.innerText||'').trim().slice(0,40)+' '+[...e.querySelectorAll('a')].map(a=>a.href).join(' ').slice(0,200)})"""))
    b.close()
