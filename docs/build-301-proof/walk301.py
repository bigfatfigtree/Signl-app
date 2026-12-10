#!/usr/bin/env python3
"""Build -301 rendered walk: the Pattison Media partner console
after the split-removal + visual rebuild (items 1-26).

Local modes seed through the real admin route in a throwaway
fixture store and sign in as Paul Kaye (pk@pattisonmedia.com).
MODE=before captures the pre-build Home for the before/after
pair (assertions relaxed). MODE=full runs the whole -301
contract. MODE=prod walks the live app with PT_EMAIL/PT_PW
from the environment (no seeding, read-only assertions).
"""
import json, os, subprocess, sys, time, urllib.request, urllib.error, http.cookiejar
sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.environ.get("ROOT", os.path.expanduser("~/workspace/signl-app-build301"))
MODE = os.environ.get("MODE", "full")
PROOF = os.path.join(ROOT, "docs", "build-301-proof")
OUT = os.path.join(PROOF, {"full": "shots", "before": "before", "prod": "prod"}[MODE])
os.makedirs(OUT, exist_ok=True)
PORT = 8944
LOCAL = MODE in ("before", "full")
BASE = "https://app.magpielocal.com" if MODE == "prod" else f"http://127.0.0.1:{PORT}"
ADMIN_EMAIL = "admin@signl.test"; ADMIN_PW = "admin-pass-123"
DB = f"/tmp/signl-walk301-{MODE}-{int(time.time())}.json"
RESULTS = []

def check(name, ok, detail=""):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail and not ok else ""), flush=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": DB, "ADMIN_EMAIL": ADMIN_EMAIL, "ADMIN_PASSWORD": ADMIN_PW, "APP_URL": BASE, "SIGNL_TEST_ALLOW_BUSINESS": "1", "SIGNL_MAIL_STUB": "1"}
server = None
if LOCAL:
    log = open(f"/tmp/walk301-{MODE}-server.log", "w")
    server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env, stdout=log, stderr=log)

def api(jar, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(req, timeout=20) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b"{}")
        except Exception: return e.code, {}

def wait_up():
    for _ in range(80):
        try:
            with urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2) as r:
                if r.status == 200: return True
        except Exception: time.sleep(0.25)
    return False

def money(v):
    s = f"{v:,.2f}"
    return s[:-3] if s.endswith(".00") else s

def derive(summary):
    """The clean gross derivation, from the partner's OWN list:
    monthly = sum of plan prices over active paying businesses;
    to date = for each, price x months from its subscription
    start month through the current month, inclusive."""
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    lst = summary["businesses"]["list"]
    paying = [b for b in lst if b["accessState"] == "active" and (b["planPriceMonthly"] or 0) > 0]
    monthly = sum(b["planPriceMonthly"] for b in paying)
    todate = 0
    bymkt = {}
    for b in paying:
        iso = b.get("subscriptionStartedAt") or b.get("createdAt")
        d0 = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        months = (now.year - d0.year) * 12 + (now.month - d0.month) + 1
        months = max(1, months)
        todate += b["planPriceMonthly"] * months
        m = bymkt.setdefault(b["market"], {"paying": 0, "monthly": 0, "todate": 0})
        m["paying"] += 1; m["monthly"] += b["planPriceMonthly"]; m["todate"] += b["planPriceMonthly"] * months
    return {"paying": len(paying), "monthly": monthly, "todate": todate, "bymkt": bymkt,
            "creators": len(summary["creators"]["roster"]), "businesses": len(lst),
            "platformCreators": summary.get("platformCreators")}

FORBIDDEN = ["65%", "Your share", "your share", "share / mo", "% share", "revenue share",
             "the split", "How your share works", "CA$35,811.75", "CA$201,156.80", "CA$9,713.60",
             "Paid & packs", "month pack", "8 markets"]
MAGGIE_LINE = "Hi, I'm Maggie, I'm here to help you with anything you need."
MONTREAL_LINE = "A cultural capital with a creator scene all its own, in English and French."
EXCL_HEAD = "Canada is yours."
EXCL_SUB = "Magpie's only partner in Canada"

try:
    paul_pw = os.environ.get("PT_PW", "pattison-walk-pass-301")
    paul_email = os.environ.get("PT_EMAIL", "pk@pattisonmedia.com")
    exp = None
    if LOCAL:
        check("server up", wait_up())
        jar = http.cookiejar.CookieJar()
        st, _ = api(jar, "POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
        check("admin login", st == 200)
        st, pre = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
        check("pre-seed totals respond", st == 200)
        st, seeded = api(jar, "POST", "/api/admin/partners/demo-pattison")
        check("pattison seed created", st == 200 and seeded.get("created") is True, seeded)
        uid = seeded["partner"]["id"]
        st, link = api(jar, "POST", f"/api/admin/users/{uid}/send-signin-link", {})
        check("signin link issued", st == 200 and link.get("email") == "pk@pattisonmedia.com", link)
        jar2 = http.cookiejar.CookieJar()
        st, _ = api(jar2, "POST", "/api/auth/reset", {"token": link["devResetToken"], "password": paul_pw})
        check("reset sets Paul's password", st == 200)
        st, post = api(http.cookiejar.CookieJar(), "GET", "/api/public/totals")
        strip = lambda t: json.dumps({k: v for k, v in t.items() if k != "asOf"}, sort_keys=True)
        check("public totals fence identical pre/post seed", strip(pre) == strip(post))
        st, boot = api(http.cookiejar.CookieJar(), "GET", "/api/bootstrap")
        check("zero markets live in bootstrap", '"marketLive":true' not in json.dumps(boot))
        # Independent derivation from the payload itself.
        pjar = http.cookiejar.CookieJar()
        st, _ = api(pjar, "POST", "/api/auth/login", {"email": paul_email, "password": paul_pw})
        check("paul api login", st == 200)
        st, summary = api(pjar, "GET", "/api/partner/summary")
        check("summary loads", st == 200)
        exp = derive(summary)
        with open(os.path.join(OUT, "derivation.json"), "w") as f: json.dump(exp, f, indent=2, default=str)
        if MODE == "full":
            check("derivation: 135 paying businesses", exp["paying"] == 135, exp["paying"])
            check("derivation: monthly gross CA$55,095", exp["monthly"] == 55095, exp["monthly"])
            check("derivation: 279 creators on the roster", exp["creators"] == 279, exp["creators"])
            check("derivation: total to date is clean (below the polluted 309,472 territory gross)", exp["todate"] < 309472, exp["todate"])
        # Seeded creator + business for the Settings audit (item 21).
        store = json.load(open(DB))
        users = [v for v in store.values() if isinstance(v, dict) and v.get("role") in ("creator", "business") and str(v.get("email", "")).endswith("@sample.signl.demo")]
        side = {}
        for role in ("creator", "business"):
            cand = next((u for u in users if u["role"] == role), None)
            if not cand: continue
            st, lk = api(jar, "POST", f"/api/admin/users/{cand['id']}/send-signin-link", {})
            if st == 200 and lk.get("devResetToken"):
                jj = http.cookiejar.CookieJar()
                st2, _ = api(jj, "POST", "/api/auth/reset", {"token": lk["devResetToken"], "password": f"{role}-walk-pass-301"})
                if st2 == 200: side[role] = cand["email"]
        with open(os.path.join(OUT, "side-accounts.json"), "w") as f: json.dump(side, f)
    else:
        pjar = http.cookiejar.CookieJar()
        st, _ = api(pjar, "POST", "/api/auth/login", {"email": paul_email, "password": paul_pw})
        check("prod: paul api login", st == 200)
        st, summary = api(pjar, "GET", "/api/partner/summary")
        check("prod: summary loads", st == 200)
        exp = derive(summary)
        with open(os.path.join(OUT, "derivation.json"), "w") as f: json.dump(exp, f, indent=2, default=str)
        st, html = api(http.cookiejar.CookieJar(), "GET", "/")
        side = {}

    RED_AUDIT_JS = """() => {
      const out = [];
      const vis = e => !!(e.offsetParent !== null || e.getClientRects().length);
      document.querySelectorAll('button, a.btn, [role="button"], input[type="submit"]').forEach(e => {
        if (!vis(e)) return;
        const cs = getComputedStyle(e);
        const bg = cs.backgroundColor; const img = cs.backgroundImage || '';
        const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
        if (m) {
          const r = +m[1], g = +m[2], b = +m[3], a = m[4] === undefined ? 1 : +m[4];
          if (a > 0.25 && r >= 150 && g <= 125 && b <= 125 && r - g >= 55 && !img.includes('gradient')) {
            out.push({tag: e.tagName, cls: e.className && e.className.baseVal !== undefined ? '' : String(e.className), text: (e.textContent || '').trim().slice(0, 40), bg});
          }
        }
      });
      return out;
    }"""

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        widths = [(1280, "1280", 1), (390, "390", 3)] if MODE != "before" else [(390, "390", 3), (1280, "1280", 1)]
        for width, wname, dsf in widths:
            ctx = browser.new_context(viewport={"width": width, "height": 900}, device_scale_factor=dsf)
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            r = page.request.post(BASE + "/api/auth/login", data={"email": paul_email, "password": paul_pw})
            check(f"{wname}: Paul login", r.ok)
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1300)
            def goto_tab(tab):
                page.evaluate(f"go('dashboard','{tab}')")
                page.wait_for_timeout(950)
            def shot(name):
                try:
                    page.screenshot(path=os.path.join(OUT, f"pattison-{name}-{wname}.png"), full_page=True, timeout=45000)
                except Exception:
                    page.screenshot(path=os.path.join(OUT, f"pattison-{name}-{wname}.png"), timeout=45000)
                txt = page.inner_text("body")
                open(os.path.join(OUT, f"pattison-{name}-{wname}.txt"), "w").write(txt)
                ov = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                check(f"{wname}: {name} no page-level horizontal overflow", ov <= 1, ov)
                bad = page.evaluate("() => [...document.querySelectorAll('img')].filter(i => i.offsetParent !== null && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src') || i.className)")
                check(f"{wname}: {name} every visible image loaded", len(bad) == 0, bad)
                return txt
            def sweep(name, txt):
                if MODE == "before": return
                for f in FORBIDDEN:
                    check(f"{wname}: {name} free of '{f}'", f not in txt, txt[:200])
                reds = page.evaluate(RED_AUDIT_JS)
                check(f"{wname}: {name} zero filled-red buttons", len(reds) == 0, reds)
            def hero():
                return page.evaluate("""() => [...document.querySelectorAll('.pt301-hero-card')].map(e => {
                  const n = e.querySelector('.pt301-hero-num');
                  return {label: e.querySelector('.pt301-hero-lbl') ? e.querySelector('.pt301-hero-lbl').textContent.trim() : '',
                          value: n ? n.textContent.trim() : '', sw: n ? n.scrollWidth : 0, cw: n ? n.clientWidth : 0};
                })""")

            goto_tab("Home")
            t = shot("home")
            sweep("Home", t)
            if MODE == "before":
                el = page.query_selector(".ga292-card")
                if el: el.screenshot(path=os.path.join(OUT, f"pattison-dealcard-{wname}.png"))
                continue
            hv = hero()
            check(f"{wname}: Home hero has 4 cards", len(hv) == 4, hv)
            if exp:
                want = [str(exp["paying"]), "CA$" + money(exp["monthly"]), "CA$" + money(exp["todate"]), str(exp["creators"])]
                got = [c["value"] for c in hv]
                check(f"{wname}: Home hero values match the clean derivation {want}", got == want, got)
            check(f"{wname}: Home hero numbers fully visible (no truncation)", all(c["sw"] <= c["cw"] + 1 for c in hv), hv)
            check(f"{wname}: Home greeting reads 'Hi, Pattison Media'", "Hi, Pattison Media" in t)
            check(f"{wname}: Home line is Kamloops, BC + Canada-wide", "Kamloops, BC" in t and "Canada-wide" in t)
            check(f"{wname}: Maggie line is the exact new greeting", MAGGIE_LINE in t)
            check(f"{wname}: Home keeps the platform creators line", "creators have signed up with Magpie" in t or (exp and exp.get("platformCreators") == 0))
            check(f"{wname}: Home keeps the Sample pill", "Sample data" in t)
            check(f"{wname}: deal card shows totals framing", "Revenue in your markets" in t and "Paid out to you" in t and "Still to come" in t)
            # Recent activity: markers + collapse persistence.
            act = page.evaluate("""() => {
              const card = document.querySelector('.pt301-activity');
              if (!card) return null;
              const rows = card.querySelectorAll('.pt301-act-row').length;
              const kinds = new Set([...card.querySelectorAll('.pt301-act-row')].map(r => r.getAttribute('data-kind')));
              return {rows, kinds: [...kinds]};
            }""")
            check(f"{wname}: activity card renders rows with per-type markers", bool(act) and act["rows"] >= 6 and len(act["kinds"]) >= 3, act)
            page.evaluate("() => { const b = document.querySelector('.pt301-act-toggle'); if (b) b.click(); }")
            page.wait_for_timeout(350)
            collapsed = page.evaluate("() => { const l = document.querySelector('.pt301-act-list'); return l ? getComputedStyle(l).display === 'none' : null; }")
            check(f"{wname}: activity collapse hides the list", collapsed is True, collapsed)
            goto_tab("Earnings")
            tw = shot("wallet")
            goto_tab("Home")
            page.wait_for_timeout(400)
            still = page.evaluate("() => { const l = document.querySelector('.pt301-act-list'); return l ? getComputedStyle(l).display === 'none' : null; }")
            check(f"{wname}: activity stays collapsed across tab switches (session)", still is True, still)
            page.evaluate("() => { const b = document.querySelector('.pt301-act-toggle'); if (b) b.click(); }")
            page.wait_for_timeout(300)
            t = page.inner_text("body")
            # Wallet assertions on the wallet text captured above.
            sweep("Wallet", tw)
            wv = None
            goto_tab("Earnings")
            reds_w = page.evaluate(RED_AUDIT_JS)
            check(f"{wname}: Wallet zero filled-red buttons", len(reds_w) == 0, reds_w)
            wv = hero()
            wlabels = [c["label"] for c in wv]
            check(f"{wname}: Wallet hero is the money-owed set", set(wlabels) == {"Built up to date", "Added this month", "Paid out to you", "Still to come"}, wlabels)
            check(f"{wname}: Wallet tabs are plain words", "Building up" in tw and "Paid out" in tw)
            check(f"{wname}: Wallet offers the monthly statement", "Download your monthly statement" in tw)
            step = page.evaluate("""() => {
              const s = document.querySelector('[data-pt301-stepper]');
              if (!s) return null;
              const before = s.querySelector('.pt301-step-name').textContent.trim();
              s.querySelector('.pt301-step-next').click();
              return {before};
            }""")
            page.wait_for_timeout(500)
            step2 = page.evaluate("""() => {
              const s = document.querySelector('[data-pt301-stepper]');
              if (!s) return null;
              const name = s.querySelector('.pt301-step-name').textContent.trim();
              const panel = document.querySelector('.pt301-wallet-market');
              return {name, panel: panel ? panel.textContent : ''};
            }""")
            check(f"{wname}: Wallet city stepper steps to a city", bool(step) and bool(step2) and step2["name"] != step["before"] and step2["name"] != "All markets", (step, step2))
            if exp and step2:
                mk = exp["bymkt"].get(step2["name"])
                if mk: check(f"{wname}: Wallet market panel shows {step2['name']} revenue/mo CA$" + money(mk["monthly"]), ("CA$" + money(mk["monthly"])) in step2["panel"], step2["panel"][:200])
            shot("wallet-city")
            # Sales
            goto_tab("Sales")
            ts = shot("sales")
            sweep("Sales", ts)
            sv = hero()
            slabels = [c["label"] for c in sv]
            check(f"{wname}: Sales hero leads with revenue (labels differ from Wallet)", len(slabels) >= 3 and not (set(slabels) & set(wlabels)), (slabels, wlabels))
            secs = page.evaluate("() => document.querySelectorAll('.pt301-sec').length")
            check(f"{wname}: Sales sections use the shared pattern (rollup + market teams)", secs >= 5, secs)
            secnums = page.evaluate("() => [...document.querySelectorAll('.pt301-sec .pt301-sec-num')].every(e => e.textContent.trim().length > 0)")
            check(f"{wname}: every Sales section leads with highlight numbers", secnums)
            # Custom range drives Sales numbers.
            before_txt = page.inner_text("body")
            page.evaluate("() => { const b = [...document.querySelectorAll('.pt301-seg')].find(x => x.textContent.trim() === 'Custom'); if (b) b.click(); }")
            page.wait_for_timeout(400)
            page.evaluate("""() => {
              const f = document.getElementById('pt301-from'); const u = document.getElementById('pt301-to');
              if (f && u) { f.value = '2026-11-01'; u.value = '2026-11-07';
                const a = document.getElementById('pt301-apply'); if (a) a.click(); }
            }""")
            page.wait_for_timeout(700)
            after_txt = page.inner_text("body")
            check(f"{wname}: Sales custom range changes the numbers", before_txt != after_txt and "Nov 1" in after_txt, after_txt[:200])
            shot("sales-custom")
            page.evaluate("() => { const b = [...document.querySelectorAll('.pt301-seg')].find(x => x.textContent.trim() === 'All'); if (b) b.click(); }")
            page.wait_for_timeout(500)
            # Seller detail carries no share.
            page.evaluate("() => { const c = document.querySelector('.ga292-seller'); if (c) c.click(); }")
            page.wait_for_timeout(700)
            tsd = shot("seller-detail")
            sweep("Seller detail", tsd)
            page.evaluate("() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Back to the sales team')); if (b) b.click(); }")
            page.wait_for_timeout(500)
            # Markets
            goto_tab("Markets")
            tm = shot("markets")
            sweep("Markets", tm)
            check(f"{wname}: Markets leads with the exclusivity headline", EXCL_HEAD in tm and EXCL_SUB in tm and "coast to coast" in tm)
            mcards = page.evaluate("() => document.querySelectorAll('.ga292-mkt-card').length")
            check(f"{wname}: Markets renders 16 cards (8 modelled + 8 Canada-wide)", mcards == 16, mcards)
            soon = page.evaluate("() => [...document.querySelectorAll('.ga292-mkt-card')].filter(c => c.textContent.includes('Launching soon')).length")
            check(f"{wname}: the 8 added cities carry the founding 'Launching soon' framing", soon == 8, soon)
            check(f"{wname}: Montreal card carries the new plain line", MONTREAL_LINE in tm)
            mimgs = page.evaluate("() => [...document.querySelectorAll('img[src*=\"markets292\"]')].map(i => ({src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0}))")
            check(f"{wname}: all 16 market images loaded", len(mimgs) == 16 and all(x["ok"] for x in mimgs), mimgs)
            # Montreal profile: sections + creator cards + click-through.
            page.evaluate("pt292OpenMarket('Montreal')")
            page.wait_for_timeout(800)
            tmp = shot("montreal-profile")
            sweep("Montreal profile", tmp)
            check(f"{wname}: Montreal profile has the section pattern", page.evaluate("() => document.querySelectorAll('.pt301-sec').length") >= 2)
            ccards = page.evaluate("() => document.querySelectorAll('.pt301-ccard').length")
            check(f"{wname}: Montreal profile creators are cards, not rows", ccards >= 4, ccards)
            first_creator = page.evaluate("""() => {
              const c = document.querySelector('.pt301-ccard');
              if (!c) return null;
              const name = c.querySelector('.pt301-ccard-name').textContent.trim();
              c.click(); return {name};
            }""")
            page.wait_for_timeout(800)
            tcp = shot("creator-profile")
            sweep("Creator profile (from market)", tcp)
            check(f"{wname}: creator card click opens that creator's profile", bool(first_creator) and first_creator["name"] in tcp, first_creator)
            check(f"{wname}: creator profile shows followers prominently", "followers" in tcp.lower())
            page.evaluate("() => { const b = document.querySelector('.pt301-back'); if (b) b.click(); }")
            page.wait_for_timeout(700)
            page.evaluate("pt292OpenMarket('Vancouver')")
            page.wait_for_timeout(800)
            tvp = shot("vancouver-profile")
            sweep("Vancouver profile", tvp)
            page.evaluate("pt292BackMarket()")
            page.wait_for_timeout(500)
            # Businesses: card grid + click-through.
            goto_tab("Businesses")
            tb = shot("businesses")
            sweep("Businesses", tb)
            bcards = page.evaluate("() => document.querySelectorAll('.pt301-bcard').length")
            if exp: check(f"{wname}: Businesses renders one card per business ({exp['businesses']})", bcards == exp["businesses"], bcards)
            first_biz = page.evaluate("""() => {
              const c = document.querySelector('.pt301-bcard');
              if (!c) return null;
              const name = c.querySelector('.pt301-bcard-name').textContent.trim();
              c.click(); return {name};
            }""")
            page.wait_for_timeout(800)
            tbp = shot("business-profile")
            sweep("Business profile", tbp)
            check(f"{wname}: business card click opens that business's profile", bool(first_biz) and first_biz["name"] in tbp, first_biz)
            page.evaluate("() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Back to your businesses')); if (b) b.click(); }")
            page.wait_for_timeout(600)
            # Creators page grid.
            goto_tab("Creators")
            tc = shot("creators")
            sweep("Creators", tc)
            grcards = page.evaluate("() => document.querySelectorAll('.pt301-ccard').length")
            if exp: check(f"{wname}: Creators grid renders one card per creator ({exp['creators']})", grcards == exp["creators"], grcards)
            fc = page.evaluate("""() => {
              const c = document.querySelector('.pt301-ccard');
              if (!c) return null;
              return {name: c.querySelector('.pt301-ccard-name').textContent.trim(),
                      meta: c.textContent, hasFollowers: /followers/.test(c.textContent)};
            }""")
            check(f"{wname}: creator cards show name, location and total followers", bool(fc) and fc["hasFollowers"], fc)
            page.evaluate("() => { const c = document.querySelector('.pt301-ccard'); if (c) c.click(); }")
            page.wait_for_timeout(800)
            tcp2 = shot("creator-profile-page")
            check(f"{wname}: Creators page card click opens the matching profile", bool(fc) and fc["name"] in tcp2, fc)
            page.evaluate("() => { const b = document.querySelector('.pt301-back'); if (b) b.click(); }")
            page.wait_for_timeout(600)
            # Performance: hero + custom range panel.
            goto_tab("Performance")
            tp = shot("performance")
            sweep("Performance", tp)
            check(f"{wname}: Performance leads with visual number cards", page.evaluate("() => document.querySelectorAll('.pt301-hero-card, .cc-tile').length") >= 4)
            page.evaluate("""() => {
              const f = document.getElementById('pt301-perf-from'); const u = document.getElementById('pt301-perf-to');
              if (f && u) { f.value = '2026-11-01'; u.value = '2026-11-30';
                const a = document.getElementById('pt301-perf-apply'); if (a) a.click(); }
            }""")
            page.wait_for_timeout(700)
            tpc = page.inner_text("body")
            check(f"{wname}: Performance custom range renders its own numbers", "Nov 1" in tpc and "signed in this range" in tpc, tpc[:200])
            shot("performance-custom")
            # Links / Marketing / Team / Account / Help
            goto_tab("Links")
            tl = shot("links")
            sweep("Links", tl)
            check(f"{wname}: Links explains credit in plain words", "How credit works" in tl)
            goto_tab("Marketing")
            try: page.wait_for_function("() => [...document.querySelectorAll('img[src*=\"marketing292\"]')].every(i => i.complete && i.naturalWidth > 0)", timeout=8000)
            except Exception: pass
            tmk = shot("marketing")
            sweep("Marketing", tmk)
            deck = page.evaluate("() => [...document.querySelectorAll('.ga292-deck-page img')].map(i => i.getAttribute('src'))")
            check(f"{wname}: Marketing previews 6 deck pages", len(deck) == 6, deck)
            check(f"{wname}: Marketing deck preview is the Canada deck set", any('deck-p22' in (x or '') for x in deck) and any('deck-p01' in (x or '') for x in deck), deck)
            goto_tab("Team")
            tt = shot("team")
            sweep("Team", tt)
            goto_tab("Account")
            ta = shot("account")
            sweep("Account", ta)
            check(f"{wname}: Account is sectioned (profile / agreement / sign-in)", "Partner profile" in ta and "Agreement" in ta and "Your account" in ta)
            goto_tab("Help")
            th = shot("help")
            sweep("Help", th)
            check(f"{wname}: Help carries the exact Maggie greeting", MAGGIE_LINE in th)
            goto_tab("Sig")
            tsg = shot("sig")
            sweep("Maggie tab", tsg)
            check(f"{wname}: no page errors during the walk", len(errors) == 0, errors[:3])
            ctx.close()

        # Item 21: creator + business Settings audit (local only).
        if LOCAL and MODE == "full":
            for role in ("creator", "business"):
                email = side.get(role)
                if not email:
                    check(f"settings audit: {role} side account seeded", False, side)
                    continue
                ctx = browser.new_context(viewport={"width": 1280, "height": 900})
                page = ctx.new_page()
                r = page.request.post(BASE + "/api/auth/login", data={"email": email, "password": f"{role}-walk-pass-301"})
                check(f"settings audit: {role} login", r.ok)
                page.goto(BASE + "/", wait_until="networkidle")
                page.wait_for_timeout(1200)
                page.evaluate("go('dashboard','Settings')")
                page.wait_for_timeout(1100)
                page.screenshot(path=os.path.join(OUT, f"{role}-settings-1280.png"), full_page=True)
                txt = page.inner_text("body")
                open(os.path.join(OUT, f"{role}-settings-1280.txt"), "w").write(txt)
                panels = page.evaluate("() => document.querySelectorAll('#tab-body .panel, #tab-body .wcard').length")
                toggles = page.evaluate("() => document.querySelectorAll('#tab-body input.sw, #tab-body input[type=\"checkbox\"]').length")
                check(f"settings audit: {role} Settings is sectioned panels ({panels}) with real controls ({toggles} toggles/checkboxes)", panels >= 3 and toggles >= 1, (panels, toggles))
                reds = page.evaluate(RED_AUDIT_JS)
                check(f"settings audit: {role} Settings zero filled-red buttons", len(reds) == 0, reds)
                ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
                page2 = ctx2.new_page()
                page2.request.post(BASE + "/api/auth/login", data={"email": email, "password": f"{role}-walk-pass-301"})
                page2.goto(BASE + "/", wait_until="networkidle")
                page2.wait_for_timeout(1200)
                page2.evaluate("go('dashboard','Settings')")
                page2.wait_for_timeout(1100)
                page2.screenshot(path=os.path.join(OUT, f"{role}-settings-390.png"), full_page=True)
                ctx.close(); ctx2.close()
        browser.close()
finally:
    if server:
        try: server.terminate()
        except Exception: pass
    with open(os.path.join(OUT, "walk-results.json"), "w") as f:
        json.dump({"passed": sum(1 for r in RESULTS if r["ok"]), "failed": sum(1 for r in RESULTS if not r["ok"]), "results": RESULTS}, f, indent=2)
    print(f"\nwalk301[{MODE}]: {sum(1 for r in RESULTS if r['ok'])} passed, {sum(1 for r in RESULTS if not r['ok'])} failed")
