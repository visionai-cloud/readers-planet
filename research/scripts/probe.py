"""Generic probe: python3 probe.py NAME URL [--mobile] [--full] [--wait ms] [--text N] [--links PATTERN] [--js CODE] [--steps JSON]
steps: list of ["click", sel] | ["hover", sel] | ["fill", sel, text] (search boxes only) | ["press", key] | ["wait", ms] | ["shot", name] | ["fullshot", name] | ["js", code] | ["text", sel] | ["goto", url] | ["scroll", y]"""
import argparse
from fx import *
ap = argparse.ArgumentParser()
ap.add_argument("name"); ap.add_argument("url")
ap.add_argument("--mobile", action="store_true"); ap.add_argument("--full", action="store_true")
ap.add_argument("--wait", type=int, default=2500); ap.add_argument("--text", type=int, default=0)
ap.add_argument("--links", default=None); ap.add_argument("--js", default=None); ap.add_argument("--steps", default="[]")
ap.add_argument("--noshot", action="store_true"); ap.add_argument("--html", action="store_true")
a = ap.parse_args()
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, a.mobile); block_trackers(c)
    if "readings" in a.url: cache_static(c)
    p = c.new_page()
    goto(p, a.url, a.wait)
    if "readings" in a.url:
        for i in range(30):
            try:
                if p.evaluate("document.body.innerText.length") > 300: break
            except Exception: pass
            p.wait_for_timeout(3000)
        p.wait_for_timeout(2000)
    dismiss(p)
    print("URL:", p.url, "| TITLE:", p.title())
    if not a.noshot: shot(p, a.name, a.full)
    if a.html: save_html(p, a.name)
    for st in json.loads(a.steps):
        k = st[0]
        try:
            if k == "click": p.locator(st[1]).first.click(timeout=10000); p.wait_for_timeout(1500)
            elif k == "hover": p.locator(st[1]).first.hover(timeout=10000, force=True); p.wait_for_timeout(1200)
            elif k == "fill": p.locator(st[1]).first.fill(st[2], timeout=10000); p.wait_for_timeout(2500)
            elif k == "type": p.locator(st[1]).first.press_sequentially(st[2], delay=120, timeout=20000); p.wait_for_timeout(3500)
            elif k == "press": p.keyboard.press(st[1]); p.wait_for_timeout(3000)
            elif k == "wait": p.wait_for_timeout(st[1])
            elif k == "shot": shot(p, st[1])
            elif k == "fullshot": shot(p, st[1], True)
            elif k == "goto": goto(p, st[1], a.wait); print("URL:", p.url)
            elif k == "scroll": p.evaluate(f"window.scrollTo(0,{st[1]})"); p.wait_for_timeout(1000)
            elif k == "js": print("JS:", json.dumps(p.evaluate(st[1]), ensure_ascii=False)[:6000])
            elif k == "text": print("TEXT[", st[1], "]:", text(p, st[1], st[2] if len(st) > 2 else 3000))
            elif k == "html": save_html(p, st[1])
            print("step ok:", st[:2])
        except Exception as e:
            print("STEP ERR", st[:2], str(e)[:200])
    if a.text: print(text(p, limit=a.text))
    if a.js: print("JS:", json.dumps(p.evaluate(a.js), ensure_ascii=False)[:8000])
    if a.links is not None:
        for t, h in links(p):
            if h and re.search(a.links, h + " " + t, re.I): print("  L:", repr(t[:60]), h)
    b.close()
