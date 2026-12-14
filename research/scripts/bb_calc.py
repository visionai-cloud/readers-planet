from fx import *
combos = [
 dict(paperQuality="Off Set 70 Gsm", paperSize="A5 US (6 x 9 inch)", color="Black & White", binding="Perfect Binding", lamination="Matte Lamination"),
 dict(paperQuality="Off Set 80 Gsm", paperSize="A5 US (6 x 9 inch)", color="Black & White", binding="Perfect Binding", lamination="None"),
 dict(paperQuality="Off Set 70 Gsm", paperSize="A4 (8.27 x 11.69 inch)", color="Black & White", binding="Perfect Binding", lamination="None"),
 dict(paperQuality="Off Set 70 Gsm", paperSize="A5 US (6 x 9 inch)", color="Color", binding="Perfect Binding", lamination="None"),
 dict(paperQuality="Off Set 70 Gsm", paperSize="A5 US (6 x 9 inch)", color="Mixed (Color Cover Only)", binding="Perfect Binding", lamination="None"),
 dict(paperQuality="Art Paper 130 Gsm", paperSize="A5 US (6 x 9 inch)", color="Color", binding="Hardcover Binding", lamination="Glossy Lamination"),
 dict(paperQuality="Off Set 70 Gsm", paperSize="A5 US (6 x 9 inch)", color="Black & White", binding="Spiral Binding", lamination="None"),
 dict(paperQuality="Off Set 70 Gsm", paperSize="A5 US (6 x 9 inch)", color="Black & White", binding="Saddle Stitch", lamination="None"),
]
with sync_playwright() as pw:
    b = browser(pw); c = ctx(b); block_trackers(c); p = c.new_page()
    goto(p, "https://www.bookberry.pk/custom-book-printing", 4000); dismiss(p)
    for pages, qty in ((200, 1), (250, 5)):
        p.locator("input[placeholder='E.g. 250']").fill(str(pages)); p.locator("input[placeholder='E.g. 5']").fill(str(qty)); p.wait_for_timeout(500)
        for cb in combos:
            for k, v in cb.items(): p.locator(f"select[name={k}], select#{k}").select_option(label=v)
            p.wait_for_timeout(700)
            t = p.locator("body").inner_text()
            i = t.find("TOTAL COST"); seg = t[i:t.find("Submit Order")].replace("\n", " | ")
            print(pages, qty, cb, "=>", seg)
    shot(p, "bookberry_calc_example_desk")
    b.close()
