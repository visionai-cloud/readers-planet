from fx import *
import time
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); cache_static(c)
    p = c.new_page(); t0=time.time(); log=[]
    p.on("request", lambda r: log.append(["req", round(time.time()-t0), r.resource_type, r.url[:160]]) if r.resource_type in ("xhr","fetch","document") else None)
    p.on("requestfinished", lambda r: log.append(["fin", round(time.time()-t0), r.resource_type, r.url[:160]]) if r.resource_type in ("xhr","fetch","document") else None)
    goto(p, "https://www.readings.com.pk/", 1000)
    for i in range(40):
        if p.evaluate("document.body.innerText.length") > 500: break
        p.wait_for_timeout(4000)
    p.wait_for_timeout(5000)
    for l in log: print(*l)
    shot(p, "readings_home_desk"); save_html(p, "readings_home_desk")
    print(text(p, limit=2500))
    L = links(p); print(len(L))
    for t, h in L[:300]: print(repr(t[:50]), h)
    b.close()
