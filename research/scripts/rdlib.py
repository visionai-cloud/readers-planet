from fx import *
def rgo(p, url, min_text=300, settle=2500):
    goto(p, url, 1000)
    for i in range(40):
        try:
            if p.evaluate("document.body.innerText.length") > min_text and not p.locator(".loading-screen-fullscreen").is_visible(): break
        except Exception: pass
        p.wait_for_timeout(3000)
    p.wait_for_timeout(settle)
FIXED_JS = """() => [...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e); return s.position==='fixed' && e.offsetWidth>20 && e.offsetHeight>20 && s.display!=='none' && s.visibility!=='hidden'}).map(e=>{const r=e.getBoundingClientRect(); return e.tagName+'.'+e.className.toString().slice(0,50)+'#'+e.id+' @'+Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+(e.innerText||'').trim().replace(/\\s+/g,' ').slice(0,40)+' '+([...e.querySelectorAll('a')].map(a=>a.getAttribute('href')).join(' ')).slice(0,200)}).slice(0,20)"""
FORM_JS = """(sel) => [...document.querySelectorAll((sel||'body')+' input, '+(sel||'body')+' select, '+(sel||'body')+' textarea')].filter(i=>i.type!=='hidden').map(i=>{const l=(i.labels&&i.labels[0]&&i.labels[0].textContent)||i.placeholder||i.name||i.id||i.getAttribute('aria-label'); return i.tagName.toLowerCase()+'['+i.type+'] '+(l||'').trim().replace(/\\s+/g,' ').slice(0,60)+(i.required?' *':'')+(i.tagName==='SELECT'?' opts:'+[...i.options].map(o=>o.textContent.trim()).slice(0,25).join('|'):'')})"""
def rctx(b, mobile=False):
    c = ctx(b, mobile); block_trackers(c); cache_static(c); return c
