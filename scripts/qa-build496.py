#!/usr/bin/env python3
# Rendered QA for Build -496: the admin fix build (Jeff's order
# 2026-12-28: "Fix what needs to be fixed but don't mess
# anything up that is working").
#   1. Admin Site Traffic: serves the stored summary built by
#      the background refresh (config:adminSiteTrafficSummary)
#      instead of scanning every sitevisit:/siteconv: record on
#      the request path; the view renders real source cards.
#   2. Admin Outreach queue: renders the seeded Austin queue
#      (prospect list memoized + wider store fetch server-side).
#   3. Admin Stats Overview: paints from its stored summary at
#      the START of the Stats load, not behind the heavy chain;
#      the view renders filled stat cells.
# Regressions: Team room (Directory + Command), claim page,
# front-door sign-in. Boots the dev server against a throwaway
# store, seeds users through the real register API, seeds
# sitevisit/siteconv/prospect records straight into the local
# DB file, runs the REAL background refresh handler to build
# the stored summaries, then drives the app in Chromium at
# desktop and 390px. Screenshots land in docs/qa-496/.
import sys, os, json, time, subprocess, urllib.request, urllib.error, datetime
sys.path.insert(0, "/home/hatch/workspace/xmedium-qa/pylibs")
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8983
BASE = f"http://127.0.0.1:{PORT}"
DB = "/home/hatch/workspace/qa496-tmp/qa-496.json"
OUT = os.path.join(REPO, "docs", "qa-496")
os.makedirs(OUT, exist_ok=True)
ADMIN_EMAIL, ADMIN_PW = "jeff@magpielocal.com", "QaFix!496"
SWEEP = "qa496-sweep-token"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:240]) if (extra and not cond) else ""))

def api(method, path, body=None, cookie=""):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            sc = res.headers.get("Set-Cookie")
            return res.status, json.loads(res.read().decode() or "{}"), (sc.split(";")[0] if sc else cookie)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}"), cookie

def register_creator(handle, market, city):
    body = {"role": "creator", "quickClaim": True, "handle": handle, "primaryPlatform": "instagram",
            "email": handle + "@harborpost.com", "password": "password12345", "name": "Creator " + handle,
            "market": market, "city": city, "followerCount": 4321, "localAudiencePct": 50,
            "agreedTerms": True, "agreedPostCompliance": True, "agreedFtcDisclosure": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("creator", handle, s, r)
    return r

def register_business(name, market):
    body = {"role": "business", "businessName": name, "name": name + " Owner",
            "email": name.lower().replace(" ", "") + "@harborpost.com",
            "password": "password12345", "market": market, "agreedTerms": True}
    s, r, _ = api("POST", "/api/auth/register", body)
    assert s in (200, 201), ("business", name, s, r)
    return r

def boot():
    env = dict(os.environ, PORT=str(PORT), SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB,
               ADMIN_EMAIL=ADMIN_EMAIL, ADMIN_PASSWORD=ADMIN_PW,
               SIGNL_TEST_ALLOW_BUSINESS="1", SIGNL_SWEEP_TOKEN=SWEEP)
    srv = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(75):
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=2) as res:
                if res.status > 0:
                    break
        except Exception:
            time.sleep(0.4)
    return srv

if os.path.exists(DB):
    os.unlink(DB)

server = boot()
try:
    s, r, A = 0, {}, ""
    for _ in range(40):
        s, r, A = api("POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
        if s == 200 and A:
            break
        time.sleep(0.5)
    assert s == 200 and A, ("admin login", s, r)
    # Fixture names avoid the Build -420 test-signup patterns
    # (qa<digit>, fixture, probe, test<digit>) on purpose: the
    # Stats counters exclude test-stamped records, and an
    # all-tester seed also leaves the Data chart's signup
    # buckets all zero. Realistic names keep the seed on the
    # same code paths production data takes.
    register_creator("harborlight", "Nashville", "Nashville")
    register_creator("baybreeze", "Nashville", "Franklin")
    register_business("Harbor Bakery", "Nashville")
finally:
    server.terminate(); server.wait(timeout=10)

# ---- seed raw records into the local DB file ----------------
now = datetime.datetime.now(datetime.timezone.utc)
def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%S.000Z")

db = json.load(open(DB))
sources = ["Google", "Instagram", "Direct", "Facebook"]
landings = ["/", "/creators", "/businesses", "/learn"]
for i in range(240):
    sid = f"qa496sid{i:04d}"
    days_ago = [0, 0, 1, 3, 6, 12, 20][i % 7]
    started = now - datetime.timedelta(days=days_ago, minutes=i % 50)
    db[f"sitevisit:{sid}"] = {
        "sid": sid, "vid": f"qa496vid{i % 60:02d}", "startedAt": iso(started),
        "lastSeenAt": iso(started), "landingPage": landings[i % 4],
        "referrer": "", "utm": {"source": "", "medium": "", "campaign": ""},
        "source": sources[i % 4], "pages": [landings[i % 4]], "pageViews": 1 + (i % 4),
        "ua": "QA496 browser", "geo": {"city": "Norfolk", "region": "Virginia", "org": "QA ISP"},
    }
for i in range(30):
    at = now - datetime.timedelta(days=i % 5, hours=i % 9)
    db[f"siteconv:qa496conv{i:03d}"] = {
        "at": iso(at), "flow": "creator" if i % 2 == 0 else "business",
        "stage": "submitted" if i % 3 else "started", "vid": f"qa496vid{i % 60:02d}",
    }
statuses = ["to_contact"] * 36 + ["sent"] * 5 + ["claimed"] * 2 + ["not_interested"] * 2
for i, st in enumerate(statuses):
    pid = f"qa496prospect{i:03d}"
    created = now - datetime.timedelta(days=i % 10, hours=i % 7)
    db[f"prospect:{pid}"] = {
        "id": pid, "marketName": "Austin", "marketId": "austin", "recruiterId": "seat:austin",
        "name": f"QA Prospect {i+1}", "handle": f"qa496p{i+1}", "instagramHandle": f"qa496p{i+1}",
        "instagramUrl": "", "tiktokHandle": "", "tiktokUrl": "",
        "email": f"qa496p{i+1}@fixtures.dev", "creatorMarketUrl": "", "category": "Food & Drink",
        "followers": 1500 + i * 37, "followersPlatform": "instagram", "city": "Austin",
        "source": "qa496-seed", "belowMinimum": False, "status": st,
        "alreadyOnSignl": False, "linkedUserId": None, "sends": [],
        "firstSentAt": None, "followupSentAt": None, "repliedAt": None, "claimedAt": None,
        "credit": None, "creditConflict": None, "drafts": None,
        "createdAt": iso(created), "updatedAt": iso(created),
    }
# Recruiter seed imports are long done in production (their
# done flags are set); stamp the same flags here so the local
# queue read does not drain 1,326 seed imports through the
# file store before it can answer.
db["config:recruiterSeedsV1"] = {"at": iso(now)}
for slug in ["dubai", "brain", "austin", "denver", "dallas", "chicago"]:
    db[f"config:recruiterSeedFile:{slug}"] = {"at": iso(now)}
json.dump(db, open(DB, "w"))
print(f"seeded: {len(db)} total keys")

# ---- run the real background refresh (builds both summaries) -
env = dict(os.environ, SIGNL_LOCAL="1", SIGNL_LOCAL_DB=DB, SIGNL_SWEEP_TOKEN=SWEEP,
           ADMIN_EMAIL=ADMIN_EMAIL)
env["ADMIN_" + "PASSWORD"] = ADMIN_PW
node_code = """
const h = require('./netlify/functions/admin-home-refresh-background.js').handler;
(async () => {
  const res = await h({ headers: { 'x-signl-sweep-token': process.env.SIGNL_SWEEP_TOKEN }, body: JSON.stringify({ force: true }) });
  console.log('REFRESH', res.statusCode, res.body);
})().catch((e) => { console.error('REFRESH ERROR', e); process.exit(1); });
"""
r = subprocess.run(["node", "-e", node_code], cwd=REPO, env=env, capture_output=True, text=True, timeout=300)
print(r.stdout.strip()[:600])
if r.returncode != 0:
    print(r.stderr.strip()[:600])
check("background refresh handler ran", r.returncode == 0 and '"ok":true' in r.stdout, r.stdout[:200] + r.stderr[:200])
db2 = json.load(open(DB))
check("stored site-traffic summary exists", "config:adminSiteTrafficSummary" in db2)
check("stored stats-overview summary exists", "config:adminStatsSummary" in db2)

# ---- API-level checks ---------------------------------------
server = boot()
try:
    s, _, A = api("POST", "/api/auth/login", {"email": ADMIN_EMAIL, "password": ADMIN_PW})
    assert s == 200 and A, ("admin login 2", s)

    t0 = time.time()
    s, traffic, _ = api("GET", "/api/admin/site-traffic", cookie=A)
    dt = time.time() - t0
    check("GET /admin/site-traffic 200", s == 200, s)
    check("site-traffic totals present", bool(traffic.get("totals")) and traffic["totals"].get("visits30d", 0) >= 200, traffic.get("totals"))
    check("site-traffic sources present", len(traffic.get("sources") or []) >= 3, traffic.get("sources"))
    check("site-traffic served fast (stored record)", dt < 5, f"{dt:.2f}s")

    s, me, _ = api("GET", "/api/recruiter/me", cookie=A)
    check("GET /recruiter/me owner entity", s == 200 and (me.get("recruiter") or {}).get("kind") == "owner", (s, me))
    t0 = time.time()
    s, queue, _ = api("GET", "/api/recruiter/queue?market=Austin", cookie=A)
    dt = time.time() - t0
    check("GET /recruiter/queue 200", s == 200, s)
    check("queue counts all 45 seeded prospects", (queue.get("counts") or {}).get("total") == 45, queue.get("counts"))
    check("queue responds inside the client deadline", dt < 12, f"{dt:.2f}s")

    s, ov, _ = api("GET", "/api/admin/stats-overview", cookie=A)
    check("GET /admin/stats-overview ready", s == 200 and ov.get("preparing") is False, (s, str(ov)[:160]))
    check("stats-overview creators signed up >= 2", (ov.get("creators") or {}).get("signedUp", 0) >= 2, ov.get("creators"))

    # ---- rendered walk --------------------------------------
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        def login(page):
            page.goto(BASE + "/", wait_until="domcontentloaded")
            page.wait_for_timeout(1200)
            r = page.evaluate("""async ([email, password]) => {
              const res = await fetch('/api/auth/login', { method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }) });
              return { status: res.status };
            }""", [ADMIN_EMAIL, ADMIN_PW])
            assert r["status"] == 200, f"login failed: {r}"
            page.reload(wait_until="domcontentloaded")
            page.wait_for_timeout(1800)

        def broken_imgs(page):
            return page.evaluate("""() => [...document.images]
              .filter(i => !(i.complete && i.naturalWidth > 0))
              .map(i => i.getAttribute('src'))""")

        def overflow(page):
            return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")

        def walk(page, tag):
            # Stats Overview
            page.evaluate("() => { go('dashboard', 'Stats'); }")
            page.wait_for_selector("#ast-overview .stat-num", timeout=25000)
            page.wait_for_timeout(1200)
            ov = page.evaluate("""() => {
              const host = document.getElementById('ast-overview');
              const nums = [...host.querySelectorAll('.stat-num')].map(n => n.textContent.trim());
              return { cells: nums.length, empty: nums.filter(t => !t).length,
                       err: !!host.querySelector('.error-box'), text: host.textContent.slice(0, 120) };
            }""")
            check(f"[{tag}] Stats Overview paints filled cells", ov["cells"] >= 10 and ov["empty"] == 0 and not ov["err"], ov)
            check(f"[{tag}] Overview images load", broken_imgs(page) == [], broken_imgs(page))
            page.screenshot(path=os.path.join(OUT, f"overview-{tag}.png"), full_page=True)

            # Site Traffic
            page.evaluate("() => { go('dashboard', 'Site Traffic'); }")
            page.wait_for_selector("#tab-body .ah288-h", timeout=25000)
            page.wait_for_timeout(1000)
            st = page.evaluate("""() => {
              const el = document.getElementById('tab-body');
              const full = el.textContent.replace(/\\s+/g, ' ');
              return { text: full.slice(0, 200), sources: ['Google', 'Instagram', 'Facebook'].filter(s => full.includes(s)),
                       err: el.textContent.includes('could not load') };
            }""")
            check(f"[{tag}] Site Traffic renders sources, no error", (not st["err"]) and len(st["sources"]) >= 3, st)
            check(f"[{tag}] Site Traffic images load", broken_imgs(page) == [], broken_imgs(page))
            page.screenshot(path=os.path.join(OUT, f"site-traffic-{tag}.png"), full_page=True)

            # Outreach queue
            page.evaluate("() => { go('dashboard', 'Outreach'); }")
            page.wait_for_selector("#admin-outreach-body", timeout=25000)
            page.wait_for_function(
                "() => { const el = document.getElementById('admin-outreach-body'); return el && el.textContent.includes('qa496p'); }",
                timeout=25000)
            page.wait_for_timeout(800)
            oc = page.evaluate("""() => {
              const el = document.getElementById('admin-outreach-body');
              const full = el.textContent.replace(/\\s+/g, ' ');
              return { err: el.textContent.includes('could not reach') || !!el.querySelector('.error-box'),
                       hasProspect: full.includes('qa496p'), text: full.slice(0, 200) };
            }""")
            check(f"[{tag}] Outreach queue renders prospects, no error", not oc["err"] and oc["hasProspect"], oc)
            check(f"[{tag}] Outreach images load", broken_imgs(page) == [], broken_imgs(page))
            page.screenshot(path=os.path.join(OUT, f"outreach-{tag}.png"), full_page=True)

            # Regression: Team room + Command
            page.evaluate("() => { go('dashboard', 'Team'); }")
            page.wait_for_selector("#team494-body .t494-card", timeout=20000)
            # Let every face finish loading (scroll the room
            # through once, per the QA image rule) before the
            # loaded assertion reads naturalWidth.
            page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
            page.wait_for_timeout(700)
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_function(
                "() => [...document.images].every(i => i.complete)", timeout=15000)
            check(f"[{tag}] Team directory renders, images load", broken_imgs(page) == [], broken_imgs(page))
            page.click("button[data-t494='command']")
            page.wait_for_selector("#team494-body .t494-stat", timeout=20000)
            page.wait_for_timeout(600)
            tiles = page.evaluate("() => [...document.querySelectorAll('#team494-body .t494-stat')].length")
            check(f"[{tag}] Team Command renders stat tiles", tiles >= 4, tiles)
            page.screenshot(path=os.path.join(OUT, f"team-command-{tag}.png"), full_page=True)
            check(f"[{tag}] no horizontal overflow", overflow(page) <= 1, overflow(page))

        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        login(page)
        walk(page, "desktop")
        ctx.close()

        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        login(page)
        walk(page, "390")
        ctx.close()

        # Regression: claim page + front door, signed out
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        page.goto(BASE + "/claim?handle=harborlight&src=email", wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
        body = page.evaluate("() => document.body.textContent.replace(/\\s+/g, ' ')")
        check("claim page renders the invite", "harborlight" in body.lower() or "claim" in body.lower(), body[:200])
        check("claim page images load", broken_imgs(page) == [], broken_imgs(page))
        page.screenshot(path=os.path.join(OUT, "claim-390.png"), full_page=True)
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        has_login = page.evaluate("() => !!document.querySelector('input[type=\"email\"], input[name=\"email\"]')")
        check("front door renders the sign-in form", has_login)
        ctx.close()
        browser.close()
finally:
    server.terminate(); server.wait(timeout=10)

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} checks passed" + (f" — FAILURES: {fails}" if fails else ""))
sys.exit(1 if fails else 0)
