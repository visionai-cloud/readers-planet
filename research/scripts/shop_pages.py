"""python3 shop_pages.py SITE KEY mob|desk TEXTLEN path1 path2 ... -> shot + main text per page (view only)"""
from fx import *
from rdlib import FIXED_JS, FORM_JS
site, key, mode, tl = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]); paths = sys.argv[5:]
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, mode == "mob"); block_trackers(c); p = c.new_page()
    goto(p, f"https://{site}/", 2500); dismiss(p)
    for u in paths:
        full = u if u.startswith("http") else f"https://{site}{u}"
        goto(p, full, 3000); dismiss(p)
        nm = key + "_" + re.sub(r"[^a-z0-9]+", "_", u.lower().split("?")[0].strip("/"))[-40:] + "_" + mode
        print("=====", u, "->", p.url[:90], "|", p.title()[:90])
        shot(p, nm, True)
        sel = "main" if p.locator("main").count() else "body"
        print(text(p, sel, tl).replace("\n\n", "\n"))
        f = p.evaluate(FORM_JS, sel)
        if f: print("FORM", f[:25])
        if os.environ.get("LINKS"): print("LINKS", [(t[:35], h) for t, h in links(p, sel) if h and re.search(os.environ["LINKS"], h)][:40])
    b.close()
