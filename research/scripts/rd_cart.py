from rdlib import *
def wait_ready(p, n=1500):
    for i in range(50):
        p.wait_for_timeout(3000)
        try:
            if p.evaluate("document.body.innerText.length")>n and not p.locator(".loading-screen-fullscreen").is_visible(): break
        except Exception: pass
    p.wait_for_timeout(3000)
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    for a in range(3):
        try: p.goto("https://www.readings.com.pk/book/1393401", wait_until="commit", timeout=180000); break
        except Exception as e: print("goto err", str(e)[:80])
    wait_ready(p)
    # login + register modals (view only)
    for lab, nm in (("Login", "readings_login_modal_desk"), ("Register", "readings_register_modal_desk")):
        try:
            p.locator("a", has_text=re.compile("^\\s*"+lab+"\\s*$")).first.click(timeout=8000); p.wait_for_timeout(2500)
            shot(p, nm)
            print(lab, "MODAL", p.evaluate("() => [...document.querySelectorAll('.modal.show, .modal[style*=block]')].map(m=>m.innerText.slice(0,800))"))
            p.keyboard.press("Escape"); p.wait_for_timeout(800)
            p.locator(".modal.show button.close, .modal.show [aria-label=Close]").first.click(timeout=3000)
        except Exception as e: print(lab, "err", str(e)[:120])
        p.wait_for_timeout(1000)
    p.locator("button, a", has_text=re.compile("^\\s*Add to Cart\\s*$", re.I)).first.click(timeout=10000); p.wait_for_timeout(5000)
    shot(p, "readings_addtocart_desk")
    print("AFTER ADD", p.url, p.evaluate(FIXED_JS))
    print("TOASTS", p.evaluate("() => [...document.querySelectorAll('.iziToast, [class*=toast], .modal.show')].map(e=>e.innerText.slice(0,300))"))
    # go to cart
    try:
        p.locator("a:has-text('ORDERS'), [class*=cart] a, a[href*=cart]").first.click(timeout=8000)
    except Exception as e: print("cart click err", str(e)[:100])
    wait_ready(p, 800)
    print("CART URL", p.url)
    shot(p, "readings_cart_desk", True)
    t = text(p, "body", 8000); i = t.find("Send Gift Card"); j = t.find("About Us\nWho We Are"); print(t[i:j])
    print("CART FORM", p.evaluate(FORM_JS, "main") )
    print("CART BTN", p.evaluate("() => [...document.querySelectorAll('button, a.btn')].filter(b=>b.offsetParent).map(b=>(b.textContent.trim()||b.getAttribute('aria-label')||'').slice(0,40)).filter(x=>x)"))
    b.close()
