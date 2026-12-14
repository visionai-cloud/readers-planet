from fx import *
PDP_JS = """() => { const o={};
 o.h1=(document.querySelector('h1')||{}).textContent?.trim();
 o.main=document.querySelector('main').innerText.slice(0,6000);
 o.links=[...document.querySelectorAll('main a')].map(a=>a.textContent.trim().replace(/\\s+/g,' ').slice(0,50)+' -> '+a.getAttribute('href')).slice(0,120);
 o.headings=[...document.querySelectorAll('main h2, main h3')].map(h=>h.textContent.trim().replace(/\\s+/g,' ').slice(0,60));
 o.forms=[...document.querySelectorAll('main form')].map(f=>f.action+' '+f.id);
 o.variants=[...document.querySelectorAll('variant-radios input, variant-selects select option, fieldset input[type=radio]')].map(i=>i.value);
 o.wa=[...document.querySelectorAll('a[href*="wa.me"], a[href*="whatsapp"]')].map(a=>a.getAttribute('href'));
 o.iframes=[...document.querySelectorAll('iframe')].map(i=>i.src.slice(0,100));
 o.fixed=[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e); return s.position==='fixed' && e.offsetWidth>20 && e.offsetHeight>20}).map(e=>e.tagName+'.'+e.className.toString().slice(0,60)+' '+e.id+' '+(e.innerText||'').slice(0,40)).slice(0,15);
 return o }"""
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    for key, u in (("obo_pdp_atomic", "https://onlinebooksoutlet.com/products/buy-atomic-habits-book-pakistan"),
                   ("obo_pdp_atmi", "https://onlinebooksoutlet.com/products/atmi-aadat-atomic-habits-urdu-translation-james-clear")):
        goto(p, u, 3500); dismiss(p)
        p.evaluate("window.scrollTo(0, 99999)"); p.wait_for_timeout(2500); p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(800)
        shot(p, key + "_desk", True); save_html(p, key)
        d = p.evaluate(PDP_JS); note(key, d)
        print("=====", key); print(json.dumps(d, ensure_ascii=False, indent=0)[:9000])
    b.close()
