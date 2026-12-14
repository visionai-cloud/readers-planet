from fx import *
site, path, name = sys.argv[1], sys.argv[2], sys.argv[3]
J = """() => { const o={};
 o.count=[...document.querySelectorAll('[id*=ProductCount], .product-count, .toolbar-count, [class*=product-count]')].map(e=>e.textContent.trim().replace(/\\s+/g,' ')).slice(0,3);
 const byName={}; for (const i of document.querySelectorAll('input[name^=filter]')) { const lab=((i.closest('label,li')||{}).textContent||'').trim().replace(/\\s+/g,' ').slice(0,40); (byName[i.name]=byName[i.name]||new Set()).add(i.value? i.value+' | '+lab : lab); }
 o.facets=Object.fromEntries(Object.entries(byName).map(([k,v])=>[k,[...v].slice(0,8).concat(v.size>8?['... total '+v.size]:[])]));
 o.facetTypes=[...new Set([...document.querySelectorAll('input[name^=filter]')].map(i=>i.name+':'+i.type))];
 o.sort=[...new Set([...document.querySelectorAll('select[name=sort_by] option, [data-sort], .sort-by li')].map(o=>o.textContent.trim()))].slice(0,12);
 o.cardBtns=[...new Set([...document.querySelectorAll('.card-wrapper button, .product-item button, .card button, .product-card button, [class*=card] a[class*=quick], [class*=quick]')].map(b=>(b.textContent.trim()||b.getAttribute('aria-label')||b.className.toString()).replace(/\\s+/g,' ').slice(0,40)))].slice(0,20);
 o.chips=[...document.querySelectorAll('main a[href*="/collections/"]')].filter(a=>!a.href.includes('/products/')).map(a=>a.textContent.trim().replace(/\\s+/g,' ').slice(0,30)).filter(t=>t).slice(0,30);
 o.h1=(document.querySelector('h1')||{}).textContent?.trim();
 return o }"""
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, os.environ.get("MOB")=="1"); block_trackers(c); p = c.new_page()
    goto(p, f"https://{site}/", 2500); dismiss(p)
    goto(p, f"https://{site}{path}", 3500); dismiss(p)
    print(p.title())
    shot(p, name, True)
    print(json.dumps(p.evaluate(J), ensure_ascii=False, indent=0)[:6000])
    b.close()
