from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3000); dismiss(p)
    save_html(p, "liberty_home_desk")
    hdr = p.evaluate("""() => { const h=document.querySelector('header')||document.body; return h.outerHTML.length }""")
    print("header html len", hdr)
    L = links(p, "header")
    print(len(L))
    for t, h in L: print(repr(t[:50]), h)
    print("---- body link domains / special")
    for t,h in links(p):
        if h and any(k in h for k in ("wa.me","whatsapp","tel:","mailto:","instagram","facebook","tiktok","youtube","pages/","blogs/","account","track","apps.apple","play.google")): print(repr(t[:40]), h)
    b.close()
