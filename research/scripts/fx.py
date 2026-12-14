"""Helpers for the competitor feature study (headless Playwright Chromium).
Import from per-site scripts: from fx import *"""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright

OUT = "/Users/mac/Desktop/readers-planet/research/raw/features"
MOBILE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
              user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")
DESK = dict(viewport={"width": 1366, "height": 860},
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")
CLOSE = ["button[aria-label*='close' i]", "[aria-label*='close' i]", "text=/^No,? thanks/i", ".mfp-close", ".popup-close", ".close-popup", ".needsclick.klaviyo-close-form"]

def browser(pw):
    return pw.chromium.launch(headless=True, args=["--disable-http2"])

def ctx(b, mobile=False):
    c = b.new_context(**(MOBILE if mobile else DESK), ignore_https_errors=True, locale="en-PK")
    c.set_default_timeout(20000)
    return c

def goto(p, url, settle=2000):
    for attempt in range(3):
        try:
            p.goto(url, wait_until="domcontentloaded", timeout=90000); break
        except Exception as e:
            if attempt == 2: print("GOTO ERR", url, str(e)[:150]); return False
            p.wait_for_timeout(4000)
    try: p.wait_for_load_state("networkidle", timeout=12000)
    except Exception: pass
    p.wait_for_timeout(settle)
    return True

def dismiss(p):
    try: p.keyboard.press("Escape")
    except Exception: pass
    for sel in CLOSE:
        try:
            loc = p.locator(sel)
            for i in range(min(loc.count(), 3)):
                if loc.nth(i).is_visible(timeout=300): loc.nth(i).click(timeout=1500); p.wait_for_timeout(300)
        except Exception: pass

def shot(p, name, full=False):
    path = f"{OUT}/{name}.png"
    try:
        if full:
            h = min(p.evaluate("document.documentElement.scrollHeight"), 9000)
            p.screenshot(path=path, timeout=8000, full_page=True, clip={"x": 0, "y": 0, "width": p.viewport_size["width"], "height": h})
        else:
            p.screenshot(path=path, timeout=8000)
    except Exception as e:
        try:
            import base64
            cdp = p.context.new_cdp_session(p)
            prm = {"format": "png"}
            if full:
                h = min(p.evaluate("document.documentElement.scrollHeight"), 9000)
                prm.update(captureBeyondViewport=True, clip={"x":0,"y":0,"width":p.viewport_size["width"],"height":h,"scale":1})
            d = cdp.send("Page.captureScreenshot", prm)
            open(path, "wb").write(base64.b64decode(d["data"]))
        except Exception as e2:
            print("SHOT ERR", name, str(e)[:80], str(e2)[:80])
    return path

def save_html(p, name):
    try: open(f"{OUT}/{name}.html", "w").write(p.content())
    except Exception as e: print("HTML ERR", e)

def text(p, sel="body", limit=4000):
    try: return p.locator(sel).first.inner_text(timeout=5000)[:limit]
    except Exception as e: return f"ERR {e}"[:200]

def links(p, sel="body"):
    return p.evaluate("""(sel) => [...document.querySelectorAll(sel + ' a')].map(a => [a.innerText.trim().replace(/\\s+/g,' '), a.getAttribute('href')])""", sel)

def note(name, obj):
    with open(f"{OUT}/{name}.json", "w") as f: json.dump(obj, f, indent=1, ensure_ascii=False)

def fetch_json(c, url):
    for i in range(3):
        try:
            r = c.request.get(url, timeout=60000)
            return r.json() if r.ok else {"_status": r.status}
        except Exception as e:
            err = str(e)[:150]; time.sleep(3)
    return {"_error": err}

CACHE = "/private/tmp/claude-501/-Users-mac-Desktop-readers-planet/63d87154-ca7e-4142-b49b-f27044011c83/scratchpad/rcache"
STATIC_RE = re.compile(r"/(_next/static|_next/image|js|css|images|fonts)/|\.(woff2?|ttf|svg|png|jpe?g|webp|gif|css|js)(\?|$)")

def cache_static(c, hosts=("readings.com.pk",)):
    """Serve static assets from a disk cache (readings is very slow from here); fetch+store on miss."""
    import hashlib
    os.makedirs(CACHE, exist_ok=True)
    def handler(route):
        u = route.request.url
        if route.request.method != "GET" or not any(h in u for h in hosts) or not STATIC_RE.search(u):
            return route.continue_()
        k = hashlib.md5(u.encode()).hexdigest()
        fp = f"{CACHE}/{k}"
        if os.path.exists(fp):
            meta = json.load(open(fp + ".meta"))
            return route.fulfill(status=200, headers={"content-type": meta["ct"], "access-control-allow-origin": "*"}, body=open(fp, "rb").read())
        for i in range(3):
            try:
                r = route.fetch(timeout=120000)
                body = r.body()
                if r.status == 200:
                    open(fp, "wb").write(body); json.dump({"ct": r.headers.get("content-type", ""), "u": u}, open(fp + ".meta", "w"))
                return route.fulfill(response=r, body=body)
            except Exception as e:
                last = e
        try: route.abort()
        except Exception: pass
    c.route("**/*", handler)

def block_trackers(c):
    bad = ("facebook.net", "googletagmanager", "google-analytics", "doubleclick", "hotjar", "clarity.ms", "tiktok", "snapchat")
    c.route(re.compile("|".join(re.escape(x) for x in bad)), lambda r: r.abort())

TREE_JS = """(sel) => {
  const root = document.querySelector(sel); if (!root) return null;
  function walk(ul, d) {
    const out = [];
    for (const li of ul.querySelectorAll(':scope > li')) {
      const a = li.querySelector(':scope > a, :scope > div > a, :scope > span > a, :scope > details > summary, :scope > button, :scope > summary, :scope > div > button, :scope > span');
      const sub = li.querySelector('ul');
      out.push({t: (a ? a.textContent : li.firstChild && li.firstChild.textContent || '').trim().replace(/\\s+/g,' ').slice(0,60), h: a && a.getAttribute && a.getAttribute('href'), c: sub ? walk(sub, d+1) : undefined});
    }
    return out;
  }
  const ul = root.tagName === 'UL' ? root : root.querySelector('ul');
  return ul ? walk(ul, 0) : null;
}"""

def count_tree(t, d=1, acc=None):
    acc = acc if acc is not None else {}
    for n in t or []:
        acc[d] = acc.get(d, 0) + 1
        if n.get("c"): count_tree(n["c"], d + 1, acc)
    return acc

def print_tree(t, ind=0, maxc=999):
    for n in (t or [])[:maxc]:
        print("  " * ind + f"- {n['t']}  [{n.get('h')}]")
        if n.get("c"): print_tree(n["c"], ind + 1, maxc)
