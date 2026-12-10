import sys, json, time, os
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8941"
OUT = "/home/hatch/workspace/manager-portal-build/docs/proof/design310"
os.makedirs(OUT, exist_ok=True)
results = {"checks": [], "layout": {}}

def check(name, cond, extra=""):
    results["checks"].append({"name": name, "pass": bool(cond), "extra": str(extra)[:300]})
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(extra)[:200] if not cond else ""), flush=True)

def login(page):
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:'demo-manager@magpielocal.com',password:'ManagerDemo!309'})}); return {status:res.status} }""")
    print("login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(1800)
    # Build -311: the manager shell now lands on Home; the -310
    # battery walks the Roster, so navigate there explicitly.
    page.evaluate("""() => { if (typeof go === 'function') go('dashboard','Roster') }""")
    page.wait_for_timeout(1200)

def layout(page, label):
    data = page.evaluate("""() => {
      const imgs=[...document.querySelectorAll('img')];
      return { overflow: document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        imgsTotal: imgs.length, imgsBroken: imgs.filter(i=>!(i.complete&&i.naturalWidth>0)).length,
        text: document.body.innerText.slice(0, 9000) };
    }""")
    results["layout"][label] = {k: v for k, v in data.items() if k != "text"}
    print(label, json.dumps(results["layout"][label]), flush=True)
    return data

def click_text(page, text, tag="button"):
    return page.evaluate(f"""() => {{ const b=[...document.querySelectorAll('{tag}')].find(x=>x.innerText && x.innerText.trim().startsWith({json.dumps(text)})); if(b){{ b.click(); return 'clicked' }} return 'not-found' }}""")

def shot(page, name, full=True):
    page.wait_for_timeout(700)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)
    print("shot", name, flush=True)

def design_probe(page):
    """Build -310 design assertions for the currently rendered tab."""
    return page.evaluate("""() => {
      const cards=[...document.querySelectorAll('.mgrc-card')];
      const details=[...document.querySelectorAll('.mgrc-detail')];
      return {
        cards: cards.length,
        cardsWithInfo: cards.filter(c=>c.querySelector('.mgrc-info')).length,
        infoVisible: [...document.querySelectorAll('.mgrc-info')].filter(b=>b.offsetParent!==null).length,
        gradNums: [...document.querySelectorAll('.mgrc-grad')].length,
        detailsHidden: details.filter(el=>getComputedStyle(el).display==='none').length,
        detailsTotal: details.length,
        parasInCards: [...document.querySelectorAll('.mgrc-card p')].length
      };
    }""")

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chromium")

    # ---------- phone 390 (x3 = 1170px-wide exports for Jeff) ----------
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
    page = ctx.new_page()
    login(page)
    try:
        page.wait_for_selector("text=Maya Chen", timeout=12000)
    except Exception as e:
        print("roster never rendered", e, flush=True)
    d = layout(page, "phone-roster")
    check("phone roster: no horizontal overflow", not d["overflow"], d["scrollW"])
    check("phone roster: no broken images", d["imgsBroken"] == 0, f'{d["imgsBroken"]}/{d["imgsTotal"]}')
    check("phone roster: shows all four creators + invited row", all(n in d["text"] for n in ["Maya Chen", "Jordan Blake", "Priya Nair", "Sam Ortiz", "Leo Park"]), "")
    check("phone roster: Maya's local count shown as a big tile number", "31.7k" in d["text"] and "LOCAL FOLLOWERS" in d["text"], d["text"][:600])
    check("phone roster: statuses in plain words", all(n in d["text"] for n in ["Approved", "In review", "Invited"]), "")
    check("phone roster: Riley (another manager's creator) absent", "Riley Fox" not in d["text"] and "rileyinvb" not in d["text"], "")
    pr = design_probe(page)
    check("design310 roster: creator cards are mgrc-card with a visible info button", pr["cards"] >= 5 and pr["cardsWithInfo"] >= 4 and pr["infoVisible"] >= 4, json.dumps(pr))
    check("design310 roster: stat numbers carry the gradient class", pr["gradNums"] >= 12, json.dumps(pr))
    check("design310 roster: detail regions hidden by default, no <p> body text in collapsed cards", pr["detailsTotal"] >= 4 and pr["detailsHidden"] == pr["detailsTotal"] and pr["parasInCards"] == 0, json.dumps(pr))
    sumok = page.evaluate("""() => { const nums=[...document.querySelectorAll('.mgrc-summary .mgrc-bignum')].map(e=>e.innerText.trim()); return nums }""")
    check("design310 roster: summary card shows creators + offers-waiting as big gradient numbers", sumok == ["4", "4"], json.dumps(sumok))
    shot(page, "phone-01-roster")

    # creator detail via Open
    r = page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('Maya Chen')); const b=c?[...c.querySelectorAll('button')].find(x=>x.innerText.trim()==='Open'):null; if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("open maya", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-creator")
    check("creator view: switcher strip present", "SWITCH CREATOR" in d["text"] and "@samshootsnash" in d["text"], "")
    # Build -311: Maya's numbers live on her CRM home; her booked
    # visit lives under the per-creator Visits stop.
    check("creator view: Maya's numbers shown on her home", "51.1k" in d["text"], d["text"][:600])
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-cbar-btn')].find(x=>x.innerText.trim()==='Visits'); if(b) b.click() }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-creator-visits")
    check("creator view: booked visit shown under Visits", "Holiday menu preview night" in d["text"], d["text"][:600])
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-cbar-btn')].find(x=>x.innerText.trim().startsWith('M')); if(b) b.click() }""")
    page.wait_for_timeout(800)
    check("creator view: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-02-creator-maya")

    # switch to Sam via the switcher mini-card (avatar initial leads the card, so match on contained handle)
    r = page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-switch')].find(x=>x.innerText.includes('@samshootsnash')); if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("switch sam", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-creator-sam")
    # Build -311: Sam's offer lives under his per-creator Offers stop.
    page.evaluate("""() => { const b=[...document.querySelectorAll('.mgrc-cbar-btn')].find(x=>x.innerText.trim()==='Offers'); if(b) b.click() }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-creator-sam-offers")
    check("switcher: Sam's view loads without a new login", "Sam Ortiz" in d["text"] and "First look at our live-music nights" in d["text"], d["text"][:500])
    check("creator-sam: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-03-creator-sam-switcher")

    # offers inbox
    r = page.evaluate("""() => { if (typeof go === 'function') { go('dashboard','Offers'); return 'go' } return 'no-go' }""")
    print("goto offers", r, flush=True)
    page.wait_for_timeout(1600)
    d = layout(page, "phone-offers")
    wcount = page.evaluate("""() => { const e=document.querySelector('.mgrc-sectnum'); return e?e.innerText.trim():'' }""")
    check("offers: Waiting section with big highlighted count of 4, Decided below", "Waiting" in d["text"] and wcount == "4" and "Decided" in d["text"], f"count={wcount}")
    hero = page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('Weekend brunch feature')); const n=c?c.querySelector('.mgrc-heronum'):null; return n?n.innerText.trim():'' }""")
    check("offers: paid offer shows its dollars as the hero number", hero == "$400" and "paid booking" in d["text"].lower(), f"hero={hero}")
    check("offers: Riley's offer absent", "Not Dana" not in d["text"], "")
    check("offers: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    bizimg = page.evaluate("""() => { const imgs=[...document.querySelectorAll('.mgrc-offer .ava122w > img.mgrc-bizimg')]; return { n: imgs.length, loaded: imgs.filter(i=>i.complete&&i.naturalWidth>0).length } }""")
    check("offers: business tiles show the business's real photo over the initials", bizimg["n"] >= 4 and bizimg["loaded"] == bizimg["n"], json.dumps(bizimg))
    pr = design_probe(page)
    check("design310 offers: cards carry info buttons, details hidden by default, no <p> in collapsed cards", pr["cardsWithInfo"] >= 4 and pr["detailsHidden"] == pr["detailsTotal"] and pr["parasInCards"] == 0, json.dumps(pr))
    shot(page, "phone-04-offers-inbox")

    # approve Sam's offer -> waits on the creator (he has not confirmed the rules)
    r = page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('First look at our live-music nights')); const b=c?[...c.querySelectorAll('button')].find(x=>x.innerText.startsWith('Approve')):null; if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("approve sam offer", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "phone-offers-after-approve")
    check("approve Sam: state chip reads 'waiting on the creator'", "waiting on the creator" in d["text"], d["text"][:800])
    r = page.evaluate("""() => { const cards=[...document.querySelectorAll('.mgrc-card')]; const c=cards.find(x=>x.innerText.includes('First look at our live-music nights')); const b=c?c.querySelector('.mgrc-info'):null; if(b){b.click(); return 'clicked'} return 'not-found' }""")
    print("open approved offer info", r, flush=True)
    page.wait_for_timeout(600)
    d = layout(page, "phone-offers-after-approve-info")
    check("approve Sam: info expansion gives the plain-words reason", "confirms the visit rules" in d["text"], d["text"][:800])
    shot(page, "phone-05-offer-approved-waiting")

    # batch invite
    page.evaluate("""() => { go('dashboard','Invites') }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-invites")
    subnums = page.evaluate("""() => [...document.querySelectorAll('.mgrc-heronum')].map(e=>e.innerText.trim())""")
    check("invites: batch form + earlier submission shown", "Send for founding review" in d["text"] and "2" in subnums and "creators sent" in d["text"].lower(), f"heronums={subnums}")
    check("invites: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    nplat = page.evaluate("""() => { const s = document.querySelector('.mgr-inv-platform'); return s ? s.options.length : 0 }""")
    check("invites: platform is a choice, not hardcoded to Instagram", nplat >= 6, str(nplat))
    page.evaluate("""() => { const rows=document.querySelectorAll('#mgr-invite-rows .mgr-inv309'); const set=(el,v)=>{ el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})) }; set(rows[0].querySelector('.mgr-inv-name'),'Casey Rivers'); set(rows[0].querySelector('.mgr-inv-handle'),'@caseycookshtx'); set(rows[0].querySelector('.mgr-inv-market'),'Houston'); set(rows[1].querySelector('.mgr-inv-name'),'Devon Cole'); set(rows[1].querySelector('.mgr-inv-handle'),'@devondoesphilly'); set(rows[1].querySelector('.mgr-inv-market'),'Philadelphia'); }""")
    shot(page, "phone-06-add-creators-form")
    r = click_text(page, "Send for founding review")
    print("submit invites", r, flush=True)
    page.wait_for_timeout(2000)
    d = layout(page, "phone-invites-after")
    subcards = page.evaluate("""() => [...document.querySelectorAll('.mgrc-heronum')].map(e=>e.innerText.trim())""")
    check("invites: new submission listed after send", subcards.count("2") >= 2, f"heronums={subcards}")
    shot(page, "phone-07-add-creators-sent")

    # account
    page.evaluate("""() => { go('dashboard','Account') }""")
    page.wait_for_timeout(1200)
    d = layout(page, "phone-account")
    check("account: manager identity + agency shown", "Dana Whitfield" in d["text"] and "Whitfield Talent" in d["text"], d["text"][:400])
    check("account: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "phone-08-account")
    ctx.close()

    # ---------- desktop ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    login(page)
    try:
        page.wait_for_selector("text=Maya Chen", timeout=12000)
    except Exception as e:
        print("desktop roster never rendered", e, flush=True)
    d = layout(page, "desktop-roster")
    check("desktop roster: renders, no overflow, no broken images", "Maya Chen" in d["text"] and not d["overflow"] and d["imgsBroken"] == 0, "")
    shot(page, "desktop-01-roster")
    page.evaluate("""() => { go('dashboard','Offers') }""")
    page.wait_for_timeout(1500)
    d = layout(page, "desktop-offers")
    check("desktop offers: inbox renders", "Waiting" in d["text"] and "$400" in d["text"], d["text"][:300])
    check("desktop offers: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "desktop-02-offers")
    ctx.close()

    # ---------- desktop admin: manager batch review surface ----------
    ADMIN_EMAIL = os.environ.get("QA_ADMIN_EMAIL", "jeff@joinsignl.com")
    ADMIN_PW = os.environ.get("QA_ADMIN_PW", "mgr309-admin-pass-123")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded"); page.wait_for_timeout(1200)
    r = {"status": 0}
    for _try in range(3):
        r = page.evaluate("""async () => { const res = await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({email:%s,password:%s})}); return {status:res.status, body:(await res.text()).slice(0,160)} }""" % (json.dumps(ADMIN_EMAIL), json.dumps(ADMIN_PW)))
        if r.get("status") == 200: break
        page.wait_for_timeout(2500)
    print("admin login", r, flush=True)
    page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(2000)
    page.evaluate("""() => { go('dashboard','Applications') }""")
    page.wait_for_timeout(7000)
    d = layout(page, "desktop-admin-mgrinvites")
    check("admin: Manager roster submissions panel renders", "Manager roster submissions" in d["text"], d["text"][:600])
    check("admin: panel names the submitting agency and each name's state", "Whitfield Talent" in d["text"] and ("Not signed up yet" in d["text"] or "Signed up" in d["text"]), d["text"][:600])
    adm = page.evaluate("""() => ({ batchCards: [...document.querySelectorAll('#admin-mgrinvites-309 .mgrc-card')].length, miniRows: [...document.querySelectorAll('#admin-mgrinvites-309 .mgrc-minirow')].length })""")
    check("admin: batches render as cards with mini row-cards", adm["batchCards"] >= 1 and adm["miniRows"] >= 2, json.dumps(adm))
    check("admin: no broken images / no overflow", d["imgsBroken"] == 0 and not d["overflow"], "")
    shot(page, "desktop-03-admin-mgrinvites")
    ctx.close()
    browser.close()

fails = [c for c in results["checks"] if not c["pass"]]
print(f"\nqa-design310: {len(results['checks']) - len(fails)} passed, {len(fails)} failed", flush=True)
with open(f"{OUT}/qa-results.json", "w") as f:
    json.dump(results, f, indent=2)
sys.exit(1 if fails else 0)
