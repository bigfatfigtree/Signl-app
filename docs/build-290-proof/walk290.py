#!/usr/bin/env python3
"""Build -290 rendered walk: creator + business + partner fixture walk
at 390px and 1280px (walk285 pattern). Seeds a fixture DB in /tmp,
runs the local dev server from THIS worktree, signs in per role,
captures full-page screenshots + page text + targeted assertions
(the -290 pattern: bars, one-name labels, info popover, defect
checks), plus editor save-path checks. Output: ./shots + results.json
beside this script."""
import json, os, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build290")
OUT = os.path.join(ROOT, "docs/build-290-proof/shots")
os.makedirs(OUT, exist_ok=True)
PORT = 8900 + (int(time.time()) % 400)
BASE = f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"; PW = "fixture-pass-123"
DB = f"/tmp/signl-walk290-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""), flush=True)

def node(script):
    out = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True)
    if out.returncode != 0: raise RuntimeError(out.stderr[:2000])
    return out.stdout.strip()

seed_script = """
const auth = require("./netlify/functions/lib/auth.js"); const fs = require("fs");
const PW = "fixture-pass-123"; const TS = "2026-12-01T12:00:00.000Z";
const DAY = 86400000; const now0 = Date.now(); const iso = (ms) => new Date(ms).toISOString();
function pwUser(p){ const {salt,hash}=auth.hashPassword(PW); return {status:"approved",tester:false,market:"Virginia Beach",createdAt:TS,updatedAt:TS,reviewedAt:TS,termsVersion:"2026-10-19",termsAcceptedAt:TS,creator:null,business:null,partner:null,passwordSalt:salt,passwordHash:hash,...p}; }
const seed={};
const users=[
 pwUser({id:"creator-casey",role:"creator",email:"casey@fixtures.dev",name:"Casey Creator",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"caseycreates",totalAudience:48200,audienceStack:{instagram:39500,tiktok:8700},platformLocalPct:{instagram:62,tiktok:55},tierBand:"Locals",localAudiencePct:62,profileComplete:true,categories:["Food & Drink","Local Life"],bio:"Virginia Beach food and local life creator. I post the places locals actually go.",licensingFee:95,rate:150,paidRate:150,agreedHonestPosts:true,agreedFtcDisclosure:true,agreedPostCompliance:true}}),
 pwUser({id:"creator-2",role:"creator",email:"maya@fixtures.dev",name:"Maya Makers",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"mayamakesvb",totalAudience:22100,audienceStack:{instagram:18400,tiktok:3700},platformLocalPct:{instagram:71},tierBand:"Locals",localAudiencePct:71,profileComplete:true,categories:["Food & Drink"],bio:"VB baker and market regular.",hasPhoto:true}}),
 pwUser({id:"creator-3",role:"creator",email:"jordan@fixtures.dev",name:"Jordan Waves",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"jordanwaves",totalAudience:9800,audienceStack:{instagram:9800},platformLocalPct:{instagram:58},tierBand:"Neighbors",localAudiencePct:58,profileComplete:true,categories:["Fitness"],bio:"Sunrise workouts at the oceanfront.",hasPhoto:true}}),
 pwUser({id:"cr-vbfoodie",role:"creator",email:"vbfoodie@fixtures.dev",name:"VB Foodie",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"vbfoodie",totalAudience:12400,audienceStack:{instagram:12400},tierBand:"Locals",localAudiencePct:81,profileComplete:true,categories:["Food & Drink"],paidRate:75,hasPhoto:true,bio:"I hunt down the best bites in Virginia Beach."}}),
 pwUser({id:"cr-hamptonlens",role:"creator",email:"hamptonlens@fixtures.dev",name:"Hampton Lens",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"hamptonlens",totalAudience:96000,audienceStack:{instagram:96000},tierBand:"Headliners",localAudiencePct:38,profileComplete:true,categories:["Lifestyle"],paidRate:250,hasPhoto:true,bio:"Photographer covering Hampton Roads events."}}),
 pwUser({id:"cr-beachdays",role:"creator",email:"beachdays@fixtures.dev",name:"Beach Days",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"beachdays",totalAudience:3100,audienceStack:{instagram:3100},tierBand:"Neighbors",localAudiencePct:74,profileComplete:true,categories:["Lifestyle"],paidRate:40,hasPhoto:true,bio:"Family days out in Virginia Beach."}}),
 pwUser({id:"cr-norfolkbites",role:"creator",email:"norfolkbites@fixtures.dev",name:"Norfolk Bites",city:"Virginia Beach",state:"VA",country:"US",creator:{handle:"norfolkbites",totalAudience:22700,audienceStack:{instagram:22700},tierBand:"Locals",localAudiencePct:57,profileComplete:true,categories:["Food & Drink"],paidRate:100,hasPhoto:true,bio:"Norfolk and Virginia Beach food creator."}}),
 pwUser({id:"biz-cafe",role:"business",email:"cafe@fixtures.dev",name:"Sam Cafe Owner",business:{businessName:"Sample Cafe",category:"Coffee & Bakery",plan:"growth",planName:"Growth",planPriceMonthly:349,accessState:"active",subscription:{status:"active",planName:"Growth"}}}),
 pwUser({id:"biz-tacos",role:"business",email:"tacos@fixtures.dev",name:"Tina Taco Owner",business:{businessName:"Boardwalk Tacos",category:"Restaurant",plan:"growth",planName:"Growth",planPriceMonthly:349,accessState:"active",subscription:{status:"active",planName:"Growth"}}}),
 pwUser({id:"biz-fit",role:"business",email:"fit@fixtures.dev",name:"Fred Fit Owner",business:{businessName:"Oceanfront Fitness",category:"Fitness",plan:"launch",planName:"Launch",planPriceMonthly:199,accessState:"active",subscription:{status:"active",planName:"Launch"}}}),
 pwUser({id:"pt-acme",role:"partner",email:"acme@fixtures.dev",name:"Acme Partner",partner:{code:"acme-media",name:"Acme Media",type:"media",contactName:"Acme Partner",markets:["Virginia Beach","Richmond"],sharePct:65,status:"active",agreementStatus:"unsigned",teamAdmin:true}}),
 pwUser({id:"cr-acmeclaimed",role:"creator",email:"acmeclaimed@fixtures.dev",name:"Acme Claimed",city:"Virginia Beach",state:"VA",country:"US",signupSource:"partner-acme-media",creator:{handle:"acmeclaimed",totalAudience:8200,audienceStack:{instagram:8200},tierBand:"Locals",localAudiencePct:45,profileComplete:true,categories:["Food & Drink"],bio:"Claimed through Acme."}}),
 pwUser({id:"biz-acme",role:"business",email:"acmebiz@fixtures.dev",name:"Acme Biz Owner",signupSource:"partner-acme-media",business:{businessName:"Acme Attributed Cafe",category:"Coffee & Bakery",plan:"growth",planName:"Growth",planPriceMonthly:349,accessState:"active",subscription:{status:"active",planName:"Growth"}}})
];
for(const u of users){ seed["user:"+u.id]=u; seed["email:"+u.email]={userId:u.id}; }
seed["config:markets"]={flags:{"Virginia Beach":true}};
seed["offer:of-cafe"]={id:"of-cafe",businessId:"biz-cafe",businessName:"Sample Cafe",market:"Virginia Beach",category:"Coffee & Bakery",lane:"open",status:"open",kind:"comp",title:"Weekend pastry tasting for two",whatComped:"Pastry tasting for two",dollarCap:60,covers:2,spots:3,createdAt:iso(now0-3*DAY),publishedAt:iso(now0-3*DAY),updatedAt:iso(now0-3*DAY),deliverables:{posts:1,story:true,windowHours:48}};
seed["offer:of-tacos"]={id:"of-tacos",businessId:"biz-tacos",businessName:"Boardwalk Tacos",market:"Virginia Beach",category:"Restaurant",lane:"open",status:"open",kind:"paid",title:"Taco Tuesday launch post",cashRate:150,spots:2,createdAt:iso(now0-3*DAY),publishedAt:iso(now0-3*DAY),updatedAt:iso(now0-3*DAY),deliverables:{posts:1,story:true,windowHours:48}};
seed["offer:of-direct"]={id:"of-direct",businessId:"biz-fit",businessName:"Oceanfront Fitness",market:"Virginia Beach",category:"Fitness",lane:"direct",status:"open",kind:"comp",title:"Sunrise class visit, just for you",whatComped:"One sunrise class plus a smoothie",dollarCap:40,covers:1,spots:1,creatorId:"creator-casey",creatorHandle:"caseycreates",createdAt:iso(now0-2*DAY),publishedAt:iso(now0-2*DAY),updatedAt:iso(now0-2*DAY),deliverables:{posts:1,story:true,windowHours:48}};
seed["offer:of-bk1"]={id:"of-bk1",businessId:"biz-cafe",businessName:"Sample Cafe",market:"Virginia Beach",category:"Coffee & Bakery",lane:"direct",kind:"comp",status:"filled",title:"Comp brunch tasting",whatComped:"Brunch for two, on us",dollarCap:80,spots:1,creatorId:"creator-casey",createdAt:iso(now0-11*DAY),updatedAt:iso(now0-11*DAY)};
// Completed visit for Casey: NO postDeadline on the booking and NO
// hoursAfterRedeem on the post — the exact shape that printed
// "Post deadline: ." and "(undefinedh after redemption)" in -288.
seed["booking:bk1"]={id:"bk1",offerId:"of-bk1",businessId:"biz-cafe",businessName:"Sample Cafe",creatorId:"creator-casey",creatorName:"Casey Creator",creatorHandle:"caseycreates",market:"Virginia Beach",category:"Coffee & Bakery",kind:"comp",title:"Comp brunch tasting",whatComped:"Brunch for two, on us",covers:2,dollarCap:80,status:"completed",code:"SGNL-BK1AAA",redeemedAt:iso(now0-9*DAY),createdAt:iso(now0-10*DAY),updatedAt:iso(now0-8*DAY),redemptions:{count:7,basketTotal:210}};
seed["post:p1"]={id:"p1",bookingId:"bk1",businessId:"biz-cafe",creatorId:"creator-casey",url:"https://www.instagram.com/p/p1/",createdAt:iso(now0-8*DAY),submittedAt:iso(now0-8*DAY),reportedAt:iso(now0-8*DAY),views:5200,likes:310,shares:42,saves:64,onTime:true};
// A visit TODAY for Sample Cafe (Maya) — the Counter must join the bar.
seed["booking:bk-today"]={id:"bk-today",offerId:"of-cafe",businessId:"biz-cafe",businessName:"Sample Cafe",creatorId:"creator-2",creatorName:"Maya Makers",creatorHandle:"mayamakesvb",market:"Virginia Beach",category:"Coffee & Bakery",kind:"comp",title:"Weekend pastry tasting for two",status:"booked",code:"SGNL-TDY222",visitDate:new Date().toISOString(),createdAt:iso(now0-1*DAY),updatedAt:iso(now0-1*DAY)};
fs.writeFileSync(DBPATH, JSON.stringify(seed)); console.log("seeded "+Object.keys(seed).length);
""".replace("DBPATH", json.dumps(DB))
print(node(seed_script), flush=True)

env = {**os.environ, "SIGNL_LOCAL":"1","SIGNL_LOCAL_DB":DB,"ADMIN_EMAIL":ADMIN_EMAIL,"ADMIN_PASSWORD":ADMIN_PW,"APP_URL":BASE,"SIGNL_TEST_ALLOW_BUSINESS":"1","SIGNL_MAIL_STUB":"1"}
log = open("/tmp/walk290-server.log","w")
server = subprocess.Popen(["node","scripts/dev-server.mjs",str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)
def wait_up():
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE+"/api/bootstrap", timeout=2) as r:
                if r.status==200: return True
        except Exception: time.sleep(0.25)
    return False
print("server up:", wait_up(), flush=True)
boot = json.loads(urllib.request.urlopen(BASE+"/api/bootstrap", timeout=5).read())
live = [k for k,v in (boot.get("markets") or {}).items() if isinstance(v, dict) and v.get("live")] if isinstance(boot.get("markets"), dict) else []
print("bootstrap keys:", list(boot.keys())[:12], flush=True)

def sign_in(page, email, pw=PW):
    page.goto(BASE+"/", wait_until="domcontentloaded")
    page.wait_for_selector("a.nav-signin", timeout=15000)
    page.evaluate("""() => { try { go('signin'); } catch(e) { document.querySelector('a.nav-signin').click(); } }""")
    page.wait_for_selector("#si-email", timeout=8000)
    page.fill("#si-email", email); page.fill("#si-password", pw)
    page.click("button[type=submit]", force=True)
    page.wait_for_timeout(3200)

def shot(page, name):
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, name+".png"), full_page=True)
    txt = page.evaluate("() => document.body.innerText")
    open(os.path.join(OUT, name+".txt"), "w").write(txt)
    return txt

def goto_tab(page, tab):
    page.evaluate(f"() => go('dashboard', '{tab}')")
    page.wait_for_timeout(1800)

def bar_labels(page):
    # Visual order (rect.x), displayed text (innerText respects the
    # CSS that hides the full/short label spans per width).
    return page.evaluate("""() => {
      const items = [...document.querySelectorAll('#tabbar .tab-item')];
      return items.filter(el => el.offsetParent !== null)
        .map(el => { const lab = el.querySelector('.tab-label'); return {label: (lab ? lab.innerText : el.innerText).trim().split(String.fromCharCode(10))[0], on: el.classList.contains('on'), x: el.getBoundingClientRect().x}; })
        .sort((a, b) => a.x - b.x);
    }""")

def img_check(page, tag):
    bad = page.evaluate("""() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
    check(f"images loaded [{tag}]", len(bad) == 0, f"broken: {bad[:4]}")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium")
    # ---------------- CREATOR ----------------
    for width, wtag in [(390, "390"), (1280, "1280")]:
        ctx = browser.new_context(viewport={"width": width, "height": 844}, device_scale_factor=3 if width == 390 else 1, has_touch=width == 390)
        page = ctx.new_page()
        sign_in(page, "casey@fixtures.dev")
        txt = shot(page, f"creator-home-{wtag}")
        if width == 390:
            bl = bar_labels(page)
            labels = [b["label"] for b in bl]
            check("creator mobile bar = Home/Find/Maggie/My offers/Menu", labels[:5] == ["Home", "Find", "Maggie", "My offers", "Menu"], labels)
        goto_tab(page, "My Visits")
        txt = shot(page, f"creator-visits-{wtag}")
        check(f"creator Visits: no 'Post deadline: .' [{wtag}]", "Post deadline: ." not in txt)
        check(f"creator Visits: no 'undefined' [{wtag}]", "undefined" not in txt)
        goto_tab(page, "Numbers")
        txt = shot(page, f"creator-stats-{wtag}")
        if width == 390:
            overlap = page.evaluate("""() => {
              const rows = [...document.querySelectorAll('.lb-row')];
              for (const r of rows) {
                const n = r.querySelector('.lb-name'), m = r.querySelector('.lb-num');
                if (!n || !m) continue;
                const a = n.getBoundingClientRect(), b = m.getBoundingClientRect();
                if (a.bottom > b.top + 2 && a.top < b.bottom - 2 && a.right > b.left + 2 && a.left < b.right - 2) return {name: n.textContent, a: [a.top,a.bottom], b: [b.top,b.bottom]};
              }
              return null;
            }""")
            check("creator Stats mobile: no lb-row text overlap", overlap is None, overlap)
        goto_tab(page, "Offers")
        txt = shot(page, f"creator-my-offers-{wtag}")
        if width == 1280:
            ov = page.evaluate("""() => {
              const de = document.documentElement;
              const wide = [...document.querySelectorAll('#tab-body *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > de.clientWidth + 2 || r.left < -2); }).slice(0,5).map(el => el.className + ' [' + Math.round(el.getBoundingClientRect().left) + ',' + Math.round(el.getBoundingClientRect().right) + ']');
              return {docWide: de.scrollWidth > de.clientWidth + 2, wide};
            }""")
            check("creator My offers desktop: no horizontal overflow", not ov["docWide"] and not ov["wide"], ov)
        goto_tab(page, "Profile")
        txt = shot(page, f"creator-profile-{wtag}")
        check(f"creator Profile: no Your-account block [{wtag}]", "Change password" not in txt and "Your account" not in txt.split("Your rating")[0][-2000:] if True else True, "")
        vis = page.evaluate("""() => { const g = id => { const el = document.getElementById(id); return el ? getComputedStyle(el).display !== 'none' : null; };
          return {basics: g('profile-basics'), about: g('pf-about'), links: g('pf-links'), audience: g('pf-audience'), create: g('pf-create')}; }""")
        check(f"creator Profile tabs: only Basics visible first [{wtag}]", vis.get("basics") and not vis.get("links") and not vis.get("audience"), vis)
        # segment switch to Your links
        page.evaluate("() => profileSegGo119('links')")
        page.wait_for_timeout(600)
        vis2 = page.evaluate("""() => { const g = id => { const el = document.getElementById(id); return el ? getComputedStyle(el).display !== 'none' : null; };
          return {basics: g('profile-basics'), links: g('pf-links')}; }""")
        check(f"creator Profile tabs: Links segment isolates [{wtag}]", vis2.get("links") and not vis2.get("basics"), vis2)
        page.evaluate("() => profileSegGo119('basics')")
        page.wait_for_timeout(400)
        img_check(page, f"creator profile {wtag}")
        ctx.close()
    # creator save-path (desktop ctx)
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    sign_in(page, "casey@fixtures.dev")
    goto_tab(page, "Profile")
    page.fill("#p-stack-tiktok", "8800")
    page.evaluate("() => profileSegGo119('links')"); page.wait_for_timeout(500)
    page.fill("#p-tiktok", "caseytiktok290")
    page.evaluate("() => profileSegGo119('create')"); page.wait_for_timeout(500)
    page.fill("#p-bio", "Bio updated by the Build 290 walk.")
    page.click(".save-bar button[type=submit]")
    page.wait_for_timeout(2500)
    goto_tab(page, "Profile")
    vals = page.evaluate("() => ({stk: document.getElementById('p-stack-tiktok')?.value, tt: document.getElementById('p-tiktok')?.value, bio: document.getElementById('p-bio')?.value})")
    check("creator Profile save-path: basics+links+bio persist after reload", vals.get("stk") == "8800" and vals.get("tt") == "caseytiktok290" and vals.get("bio") == "Bio updated by the Build 290 walk.", vals)
    # Settings account block: password change works from Settings (its only home now)
    goto_tab(page, "Settings")
    page.wait_for_selector("#acct-current", timeout=8000)
    page.fill("#acct-current", PW); page.fill("#acct-new", "fixture-pass-456")
    page.click("form:has(#acct-new) button[type=submit]")
    page.wait_for_timeout(2000)
    okmsg = page.evaluate("() => document.getElementById('acct-ok')?.textContent || ''")
    check("creator Settings: change password works (account block's home)", "Saved" in okmsg or "changed" in okmsg.lower(), okmsg)
    ctx.close()
    # ---------------- BUSINESS ----------------
    for width, wtag in [(390, "390"), (1280, "1280")]:
        ctx = browser.new_context(viewport={"width": width, "height": 844}, device_scale_factor=3 if width == 390 else 1, has_touch=width == 390)
        page = ctx.new_page()
        sign_in(page, "cafe@fixtures.dev")
        page.wait_for_timeout(2500)  # let the Sig queue compute waitCounts
        txt = shot(page, f"business-home-{wtag}")
        if width == 390:
            bl = bar_labels(page)
            labels = [b["label"] for b in bl]
            check("business mobile bar has Counter while a visit is upcoming", "Counter" in labels, labels)
        goto_tab(page, "Discover")
        page.wait_for_timeout(1200)
        txt = shot(page, f"business-discover-{wtag}")
        shell = page.evaluate("() => ({takeover: document.body.classList.contains('shop-takeover'), railKids: (document.getElementById('tabbar')?.querySelectorAll('.tab-item')?.length || 0)})")
        check(f"business Discover keeps the shell [{wtag}]", not shell["takeover"], shell)
        tag = page.evaluate("""() => { const t = document.querySelector('.u226-card .top-match-tag'); if (!t) return null; const card = t.closest('.u226-card'); const a = t.getBoundingClientRect(), c = card.getBoundingClientRect(); const b = card.querySelector('.u226-matchbadge'); const br = b ? b.getBoundingClientRect() : null; const overlap = br ? (a.left < br.right - 2 && a.right > br.left + 2 && a.top < br.bottom - 2 && a.bottom > br.top + 2) : false; return {tagTop: a.top, cardTop: c.top, tagH: a.height, badgeOverlap: overlap}; }""")
        if tag: check(f"business Discover: TOP MATCH tag inside card, clear of the match badge [{wtag}]", tag["tagTop"] >= tag["cardTop"] - 1 and not tag["badgeOverlap"], tag)
        goto_tab(page, "Block")
        txt = shot(page, f"business-block-{wtag}")
        dangling = page.evaluate("""() => [...document.querySelectorAll('.btb-name')].filter(el => /@\\s*$/.test(el.textContent.trim())).length""")
        check(f"business Block: no dangling '@' rows [{wtag}]", dangling == 0, dangling)
        goto_tab(page, "Counter")
        txt = shot(page, f"business-counter-{wtag}")
        check(f"business Counter: code field present, wall gone [{wtag}]", "counter-code" in page.content() and "Camera first: scan the creator's QR and the visit looks itself up. No QR? Type the short code — it looks up" not in txt, "")
        goto_tab(page, "Analytics")
        txt = shot(page, f"business-stats-{wtag}")
        goto_tab(page, "Plan")
        txt = shot(page, f"business-wallet-{wtag}")
        goto_tab(page, "Profile")
        txt = shot(page, f"business-profile-{wtag}")
        city = page.evaluate("() => document.getElementById('bp-city')?.value")
        check(f"business Profile: City pre-filled from market [{wtag}]", city == "Virginia Beach", city)
        img_check(page, f"business profile {wtag}")
        ctx.close()
    # business save-path
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    sign_in(page, "cafe@fixtures.dev")
    goto_tab(page, "Profile")
    page.fill("#bp-neighborhood", "Oceanfront 290")
    page.click("button[onclick=\"saveBusinessProfile('basics')\"]")
    page.wait_for_timeout(2000)
    goto_tab(page, "Profile")
    nb = page.evaluate("() => document.getElementById('bp-neighborhood')?.value")
    check("business Profile save-path: basics persist after reload", nb == "Oceanfront 290", nb)
    goto_tab(page, "Settings")
    page.wait_for_timeout(1500)
    if page.query_selector("#staff-pin-new"):
        page.fill("#staff-pin-new", "2901"); page.fill("#staff-pin-confirm", "2901")
        page.click("button[onclick='saveStaffPin()']")
        page.wait_for_timeout(2000)
        badge = page.evaluate("() => document.body.innerText.includes('Staff PIN is set')")
        check("business Settings save-path: staff PIN sets and persists", badge, "")
    else:
        check("business Settings save-path: staff PIN sets and persists", False, "staff settings did not render")
    ctx.close()
    # ---------------- PARTNER ----------------
    for width, wtag in [(390, "390"), (1280, "1280")]:
        ctx = browser.new_context(viewport={"width": width, "height": 844}, device_scale_factor=3 if width == 390 else 1, has_touch=width == 390)
        page = ctx.new_page()
        sign_in(page, "acme@fixtures.dev")
        txt = shot(page, f"partner-home-{wtag}")
        if width == 390:
            bl = bar_labels(page)
            labels = [b["label"] for b in bl]
            check("partner mobile bar = Home/Wallet/Maggie/Links/Menu", labels[:5] == ["Home", "Wallet", "Maggie", "Links", "Menu"], labels)
        goto_tab(page, "Earnings")
        txt = shot(page, f"partner-wallet-{wtag}")
        check(f"partner Wallet: cents format [{wtag}]", "$349.00" in txt and "$226.85" in txt and "$0.00" in txt, txt[txt.find('Your share'):txt.find('Your share')+300] if 'Your share' in txt else txt[:200])
        on = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item.on')].filter(el => el.offsetParent !== null).map(el => { const lab = el.querySelector('.tab-label'); return (lab ? lab.innerText : el.innerText).trim().split(String.fromCharCode(10))[0]; })""")
        check(f"partner nav highlight: Wallet open -> Wallet highlighted [{wtag}]", on == ["Wallet"], on)
        goto_tab(page, "Performance")
        txt = shot(page, f"partner-performance-{wtag}")
        check(f"partner Performance: no Wallet clone tiles [{wtag}]", "Subscription revenue / mo" not in txt and "same figures your Wallet shows" not in txt, "")
        check(f"partner Performance: activity tiles present [{wtag}]", "Businesses joined" in txt or "BUSINESSES JOINED" in txt or "Nothing has come through" in txt or "Visits booked" in txt or "VISITS BOOKED" in txt, txt[:160])
        on2 = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item.on')].filter(el => el.offsetParent !== null).map(el => { const lab = el.querySelector('.tab-label'); return (lab ? lab.innerText : el.innerText).trim().split(String.fromCharCode(10))[0]; })""")
        on2dom = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item.on')].map(el => { const f = el.querySelector('.lbl-full'); return f ? f.textContent.trim() : el.textContent.trim(); })""")
        check(f"partner nav highlight: Performance open -> Performance highlighted [{wtag}]", on2 == ["Performance"] or (on2 == [] and on2dom == ["Performance"]), f"visible={on2} dom={on2dom}")
        goto_tab(page, "Messages")
        on3 = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item.on')].filter(el => el.offsetParent !== null).map(el => { const lab = el.querySelector('.tab-label'); return (lab ? lab.innerText : el.innerText).trim().split(String.fromCharCode(10))[0]; })""")
        check(f"partner nav highlight: Messages open [{wtag}]", on3 == (["Messages"] if width == 1280 else []), on3)
        goto_tab(page, "Creators")
        txt = shot(page, f"partner-creators-{wtag}")
        check(f"partner Creators: tier paragraph behind (i) [{wtag}]", "The bands, by followers" not in txt, "")
        pop = page.evaluate("""() => { const b = document.querySelector('.info-btn290'); if (!b) return null; b.click(); const p = document.getElementById('info-pop290'); return {disp: p ? getComputedStyle(p).display : null, title: document.getElementById('info290-title')?.textContent}; }""")
        check(f"partner Creators: info popover opens [{wtag}]", pop and pop["disp"] != "none" and pop["title"] == "Creator tiers", pop)
        page.evaluate("() => closeInfo290()")
        goto_tab(page, "Links")
        txt = shot(page, f"partner-links-{wtag}")
        check(f"partner Links: share essay collapsed [{wtag}]", "Creators cost you nothing and earn you nothing directly" not in txt, "")
        goto_tab(page, "Account")
        txt = shot(page, f"partner-account-{wtag}")
        on4 = page.evaluate("""() => [...document.querySelectorAll('#tabbar .tab-item.on')].filter(el => el.offsetParent !== null).map(el => { const lab = el.querySelector('.tab-label'); return (lab ? lab.innerText : el.innerText).trim().split(String.fromCharCode(10))[0]; })""")
        check(f"partner nav highlight: Account open [{wtag}]", on4 == (["Account"] if width == 1280 else []), on4)
        check(f"partner Account: agreement is a status row [{wtag}]", "Agreement:" in txt and "Not signed yet" in txt, "")
        goto_tab(page, "Markets")
        txt = shot(page, f"partner-markets-{wtag}")
        img_check(page, f"partner {wtag}")
        ctx.close()
    browser.close()

server.terminate()
fails = [r for r in RESULTS if not r["ok"]]
print(f"\n==== {len(RESULTS) - len(fails)}/{len(RESULTS)} checks passed ====")
json.dump(RESULTS, open(os.path.join(ROOT, "docs/build-290-proof/walk-results.json"), "w"), indent=1)
sys.exit(1 if fails else 0)
