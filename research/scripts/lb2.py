from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://libertybooks.com/", 3000); dismiss(p)
    cands = p.evaluate("""() => [...document.querySelectorAll('nav, ul')].map((e,i)=>({i, tag:e.tagName, cls:e.className.toString().slice(0,80), id:e.id, n:e.querySelectorAll('a').length, vis: !!e.offsetParent})).filter(x=>x.n>15)""")
    for x in cands: print(x)
    b.close()
