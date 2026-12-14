from fx import *
import time
urls = sys.argv[1:] or ["https://www.readings.com.pk/"]
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); cache_static(c)
    p = c.new_page(); t=time.time()
    for u in urls:
        goto(p, u, 1000)
        for i in range(40):
            n = p.evaluate("document.body.innerText.length")
            if n > 500: break
            p.wait_for_timeout(5000)
        print(u, round(time.time()-t), n, flush=True)
    b.close()
