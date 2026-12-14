"""python3 shop_flow.py SITE KEY COLLECTION_PATH [mob]  - predictive search, add 1 item, cart, checkout step 1 (view only), account page."""
from fx import *
from rdlib import FIXED_JS, FORM_JS
site, key, coll = sys.argv[1], sys.argv[2], sys.argv[3]; mob = len(sys.argv) > 4
sfx = "_mob" if mob else "_desk"
def closepop(p):
    dismiss(p)
    for sel in ["#halo-newsletter-popup [class*=close]", "text=/No, Thanks/", ".klaviyo-close-form", "button[aria-label='Close dialog']"]:
        try:
            l = p.locator(sel).first
            if l.is_visible(timeout=400): l.click(timeout=2000); p.wait_for_timeout(500)
        except Exception: pass
def chal(p): 
    t = p.title(); return ("Verify" in t) or ("security check" in (p.locator("body").inner_text()[:300]).lower())
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b, mob); block_trackers(c); p = c.new_page()
    goto(p, f"https://{site}/", 3000); closepop(p)
    # predictive search
    try:
        try: p.locator("header [aria-label='Search' i]:visible, header summary:has(.icon-search):visible, header .header__icon--search:visible, header [class*=search-toggle]:visible, header [data-search]:visible, header a[href*='/search']:visible").first.click(timeout=5000); p.wait_for_timeout(1500)
        except Exception as e: print("search open err", str(e)[:80])
        box = p.locator("input[type=search]:visible, input[name=q]:visible").first
        box.click(timeout=5000); box.press_sequentially("atomic hab", delay=150); p.wait_for_timeout(5000)
        shot(p, f"{key}_autosuggest{sfx}")
        print("SUGGEST", p.evaluate("() => { const e=document.querySelector('predictive-search [id*=predictive-search-results], #predictive-search-results, .predictive-search, [class*=predictive], [class*=search-result]'); return e? e.innerText.replace(/\\n+/g,' | ').slice(0,1500) : null }"))
        print("SUGGEST IMGS", p.evaluate("() => document.querySelectorAll('[id*=predictive-search] img, .predictive-search img').length"))
    except Exception as e: print("search err", str(e)[:150])
    # collection + add to cart
    goto(p, f"https://{site}{coll}", 3000); closepop(p)
    print("COLL", p.title(), "challenge" if chal(p) else "")
    if not chal(p):
        try:
            btn = p.locator("form[action*='/cart/add'] button[type=submit]:not([disabled]):visible, button[name=add]:not([disabled]):visible, .card button:has-text('Add to cart'):not([disabled]):visible").first
            btn.scroll_into_view_if_needed(timeout=5000); btn.click(timeout=8000); p.wait_for_timeout(4000)
            shot(p, f"{key}_cartdrawer{sfx}")
            print("AFTER ADD URL", p.url)
            print("DRAWER", p.evaluate("() => { const e=document.querySelector('cart-drawer, #CartDrawer, .cart-drawer, [id*=cart-drawer], [class*=cart-drawer], cart-notification, #cart-notification, .halo-sidebar_cart, [class*=sidebar-cart], [class*=mini-cart]'); return e ? (e.className+' :: '+e.innerText.replace(/\\n+/g,' | ').slice(0,1500)) : null }"))
        except Exception as e: print("add err", str(e)[:150])
    goto(p, f"https://{site}/cart", 3000); closepop(p)
    print("CART", p.title(), "challenge" if chal(p) else "")
    shot(p, f"{key}_cart{sfx}", True)
    print("CART TEXT", text(p, "main", 2500).replace("\n", " | "))
    print("CART FORM", p.evaluate(FORM_JS, "main"))
    try:
        p.get_by_role("button", name=re.compile("check ?out", re.I)).filter(visible=True).first.click(timeout=8000)
        p.wait_for_load_state("domcontentloaded"); p.wait_for_timeout(7000)
        print("CHECKOUT URL", p.url.split('?')[0][:80], p.title())
        shot(p, f"{key}_checkout_step1{sfx}", True)
        print("CHECKOUT TEXT", text(p, "body", 3000).replace("\n", " | "))
    except Exception as e: print("checkout err", str(e)[:150])
    b.close()
