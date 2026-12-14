from fx import *
FACETS_JS = """() => { const o={};
 o.facets=[...document.querySelectorAll('details summary, .facets__summary')].filter(s=>s.offsetParent||true).map(s=>s.textContent.trim().replace(/\\s+/g,' ').slice(0,60));
 o.sort=[...document.querySelectorAll('select[name=sort_by] option')].map(o=>o.textContent.trim());
 o.count=[...document.querySelectorAll('#ProductCount, #ProductCountDesktop, .product-count__text, [id*=ProductCount]')].map(e=>e.textContent.trim().replace(/\\s+/g,' '));
 o.inputs=[...document.querySelectorAll('input[name^=filter]')].slice(0,120).map(i=>i.name+'='+i.value+' | '+((i.closest('label,li')||{}).textContent||'').trim().replace(/\\s+/g,' ').slice(0,50));
 o.links=[...document.querySelectorAll('main a')].map(a=>a.textContent.trim().replace(/\\s+/g,' ').slice(0,40)+' -> '+a.getAttribute('href')).filter(x=>!x.includes('/products/')).slice(0,60);
 o.buttons=[...document.querySelectorAll('main button')].map(b=>b.textContent.trim().replace(/\\s+/g,' ').slice(0,40)).filter(t=>t).slice(0,40);
 return o }"""
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://onlinebooksoutlet.com/", 3000); dismiss(p)
    for name, lab in (("academic", "Academic"), ("authors", "Authors"), ("fiction", "Fiction")):
        try:
            p.locator("header .header__inline-menu summary, header .header__inline-menu a").filter(has_text=re.compile("^\\s*"+lab+"\\s*$")).first.hover(timeout=8000); p.wait_for_timeout(1500)
            try: p.locator("header .header__inline-menu summary").filter(has_text=re.compile("^\\s*"+lab+"\\s*$")).first.click(timeout=3000); p.wait_for_timeout(1500)
            except Exception: pass
            shot(p, f"obo_menu_desk_{name}")
        except Exception as e: print("menu", name, str(e)[:120])
        p.keyboard.press("Escape")
    goto(p, "https://onlinebooksoutlet.com/collections/fiction-books", 3000); dismiss(p)
    shot(p, "obo_cat_fiction_desk", True)
    print("CAT", json.dumps(p.evaluate(FACETS_JS), ensure_ascii=False, indent=0)[:7000])
    goto(p, "https://onlinebooksoutlet.com/search?q=atomic+habits&options%5Bprefix%5D=last", 3000); dismiss(p)
    shot(p, "obo_search_desk", True)
    print("SEARCH", json.dumps(p.evaluate(FACETS_JS), ensure_ascii=False, indent=0)[:5000])
    print([ (t[:60],h) for t,h in links(p, "main") if h and "/products/" in h][:40])
    goto(p, "https://onlinebooksoutlet.com/search?q=zzqxwv+nonexistentbook", 3000)
    shot(p, "obo_search_noresults_desk"); print("NORES", text(p, "main", 1500))
    b.close()
