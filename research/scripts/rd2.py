from fx import *
import time
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=["--disable-http2","--disable-blink-features=AutomationControlled"])
    c = ctx(b); p = c.new_page()
    reqs={}; 
    p.on("request", lambda r: reqs.__setitem__(r.url, "pending"))
    p.on("requestfinished", lambda r: reqs.__setitem__(r.url, "done"))
    p.on("requestfailed", lambda r: reqs.__setitem__(r.url, "FAIL "+str(r.failure)))
    t=time.time()
    goto(p, "https://www.readings.com.pk/", 2000)
    for i in range(12):
        n = p.evaluate("document.body.innerText.length")
        print(round(time.time()-t), n, sum(1 for v in reqs.values() if v=="pending"))
        if n>500: break
        p.wait_for_timeout(5000)
    for u,v in reqs.items():
        if v!="done": print(v, u[:120])
    print(text(p, limit=1500))
    b.close()
