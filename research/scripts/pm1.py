from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://paramountbooks.com.pk/", 4000); dismiss(p)
    print(p.title())
    shot(p, "paramount_home_desk"); save_html(p, "paramount_home_desk")
    cands = p.evaluate("""() => [...document.querySelectorAll('nav, ul, [class*=menu]')].map(e=>({tag:e.tagName, cls:e.className.toString().slice(0,70), id:e.id, n:e.querySelectorAll('a').length})).filter(x=>x.n>15).slice(0,12)""")
    for x in cands: print(x)
    for t,h in links(p):
        if h and re.search("wa.me|whatsapp|tel:|mailto|instagram|facebook|tiktok|youtube|/pages/|/blogs/|account|track|apps.apple|play.google|linkedin|twitter", h): print("  L:", repr(t[:50]), h)
    b.close()
