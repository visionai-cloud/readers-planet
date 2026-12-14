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
    p.locator("button, a", has_text=re.compile("^\\s*Checkout\\s*$")).first.click(timeout=10000)
    wait_ready(p, 800); p.wait_for_timeout(3000)
    print("CHECKOUT URL", p.url)
    shot(p, "readings_checkout_step1_desk", True)
    t = text(p, "body", 8000); i = t.find("Send Gift Card"); j = t.find("About Us\nWho We Are"); print(t[i:j])
    print("MODALS", p.evaluate("() => [...document.querySelectorAll('.modal.show')].map(m=>m.innerText.slice(0,600))"))
    c2 = rctx(b); p2 = c2.new_page()
    for a in range(3):
        try: p2.goto("https://www.readings.com.pk/order-cart", wait_until="commit", timeout=180000); break
        except Exception as e: print("goto err", str(e)[:80])
    wait_ready(p2, 600)
    shot(p2, "readings_cart_empty_desk")
    t = text(p2, "body", 6000); i = t.find("Send Gift Card"); j = t.find("About Us\nWho We Are"); print("EMPTY:", t[i:j])
    b.close()
