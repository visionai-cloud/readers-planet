from rdlib import *
def wait_ready(p, n=600):
    for i in range(50):
        p.wait_for_timeout(3000)
        try:
            if p.evaluate("document.body.innerText.length")>n and not p.locator(".loading-screen-fullscreen").is_visible(): break
        except Exception: pass
    p.wait_for_timeout(3000)
def go(p, u):
    for a in range(3):
        try: p.goto(u, wait_until="commit", timeout=180000); break
        except Exception as e: print("goto err", str(e)[:80])
    wait_ready(p)
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b, True); p = c.new_page()
    go(p, "https://www.readings.com.pk/")
    shot(p, "readings_home_mob"); print("FIXED", p.evaluate(FIXED_JS))
    try:
        p.locator("button.navbar-toggler, button[aria-label*='navigation' i]").first.click(timeout=8000); p.wait_for_timeout(2000)
        shot(p, "readings_menu_mob_l1")
        print("MENU VISIBLE", p.evaluate("() => [...document.querySelectorAll('.navbar-nav > li')].filter(l=>l.offsetParent).map(l=>l.innerText.split('\\n')[0].trim()).slice(0,20)"))
        p.locator(".navbar-nav > li").filter(has_text=re.compile("^\\s*Fiction")).first.locator("a").first.click(timeout=8000); p.wait_for_timeout(2000)
        shot(p, "readings_menu_mob_l2")
        print("AFTER TAP", text(p, ".navbar-collapse", 1200))
    except Exception as e: print("menu err", str(e)[:150])
    go(p, "https://www.readings.com.pk/category/level1/13/A/instock")
    shot(p, "readings_cat_fiction_mob", True)
    print("MOB CAT TOP", text(p, "body", 1500)[-900:])
    print("BTNS", p.evaluate("() => [...document.querySelectorAll('button, select')].filter(b=>b.offsetParent).map(b=>(b.textContent.trim()||b.getAttribute('aria-label')||'').slice(0,40)).filter(x=>x).slice(0,30)"))
    b.close()
