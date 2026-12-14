from rdlib import *
with sync_playwright() as pw:
    b = browser(pw); c = rctx(b); p = c.new_page()
    rgo(p, "https://www.readings.com.pk/")
    box = p.locator("input[placeholder*='Keyword']").first
    box.click(); box.press_sequentially("atomic hab", delay=150); p.wait_for_timeout(6000)
    shot(p, "readings_autosuggest_desk")
    sug = p.evaluate("""() => [...document.querySelectorAll('ul, div')].filter(e=>{const s=getComputedStyle(e); return (s.position==='absolute') && e.offsetHeight>60 && e.innerText.trim().length>20}).map(e=>e.className.toString().slice(0,60)+' :: '+e.innerText.slice(0,1500)).slice(0,4)""")
    print("SUG", json.dumps(sug, ensure_ascii=False, indent=0))
    box.press("Enter"); p.wait_for_timeout(3000)
    for i in range(20):
        if "atomic" in p.evaluate("document.body.innerText").lower() and p.url != "https://www.readings.com.pk/": break
        p.wait_for_timeout(3000)
    p.wait_for_timeout(3000)
    print("SEARCH URL", p.url)
    shot(p, "readings_search_desk", True)
    print(text(p, "body", 3500)[600:])
    print("FORM", p.evaluate(FORM_JS, "body"))
    b.close()
