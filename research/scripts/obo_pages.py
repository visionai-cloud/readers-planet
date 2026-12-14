from fx import *
from rdlib import FORM_JS
pages = sys.argv[1:]
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://onlinebooksoutlet.com/", 2500); dismiss(p)
    for u in pages:
        name = "obo_page_" + u.rstrip('/').split('/')[-1][:40]
        goto(p, "https://onlinebooksoutlet.com" + u, 2500); dismiss(p)
        print("=====", u, "|", p.title())
        shot(p, name, True)
        print(text(p, "main", int(os.environ.get("TL","7000"))))
        f = p.evaluate(FORM_JS, "main")
        if f: print("FORM", f)
        print("LINKS", [(t[:40], h) for t, h in links(p, "main") if h and ("wa.me" in h or "/pages/" in h or "youtube" in h or "/blogs/" in h)][:30])
        print("MEDIA", p.evaluate("() => ({imgs: document.querySelectorAll('main img').length, videos: document.querySelectorAll('main video, main iframe[src*=youtube]').length})"))
    b.close()
