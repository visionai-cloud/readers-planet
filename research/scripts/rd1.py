from fx import *
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); p = c.new_page()
    goto(p, "https://www.readings.com.pk/", 6000); dismiss(p)
    print(p.url, p.title())
    print(text(p, limit=3000))
    shot(p, "readings_home_desk"); save_html(p, "readings_home_desk")
    L = links(p)
    print(len(L))
    for t, h in L[:400]: print(repr(t[:60]), h)
    b.close()
