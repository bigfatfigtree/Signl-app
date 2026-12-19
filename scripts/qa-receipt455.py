#!/usr/bin/env python3
"""ROI v2 QA for the receipt engine (Jeff, 2026-12-19 13:06 ET:
never show a negative comparison; show return on investment —
extended 13:41 ET: the ONE combined figure blends register
revenue at full weight + delivered local reach value +
weighted engagement value, saves/shares above comments/likes,
views lowest, everything also shown separately).

Seeds a throwaway DB with bookings and posts in the CURRENT
record shapes and NO receipts — the engine issues the receipts
itself through the real API (the payload self-heal), so every
figure on screen was computed by the code under test.

The world:
- Maya Chen at Harbor Table, paid visit ($123.60 in). Her post
  counted reach 20,000; her frozen Charleston share is 58%, so
  11,600 local people reached and $232.00 of reach value at
  the $20 benchmark. Her engagement (24,800 views, 1,710
  likes, 129 comments, 84 shares, 61 saves, 88 profile
  actions) blends to $232.89, and a register event puts $85.50
  of real revenue on top: combined value $550.39, a 4.5x
  return ("$4.50 back for every $1 in"). The register tile
  still shows its $85.50 separately; platform-labeled profile
  actions (640 visits, 31 calls, 57 directions) ride the
  line items.
- Devon Price at Harbor Table, comped visit. Counted reach
  2,600 x 44% = 1,144 local, $22.88 of reach value plus
  $34.42 of engagement = $57.30 combined — value only,
  no multiple.
- Priya Nair at Palmetto Smokehouse, paid visit ($412.00 in)
  that UNDER-delivers: counted reach 3,000 x 50% = 1,500
  local, $30.00 of reach value plus $20.59 of engagement =
  $50.59 combined. The card shows the value and the counted
  numbers with NO multiple, NO negative figure and NO loss
  wording anywhere.
- Priya at Palmetto again, comped and completed, but the post
  carries no count yet: the card shows the booked audience as
  an unpriced fact ("Booked with") and no value at all.
- Results, Harbor: $607.69 combined across the 2 visits
  (register $85.50 + reach $254.88 + engagement $267.31) and
  the collective 4.9x return. Results, Palmetto: $50.59 and
  NO Return tile — the aggregate never grades a business
  below 1x either.
- No surface contains "Saved vs ads" or "Same reach, as ads".

Run:  python3 scripts/qa-receipt455.py
Out:  QA_OUT (default qa-renders-numbers-first/), <QA_PREFIX>*.png (default roi2-).
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("QA_OUT") or os.path.join(ROOT, "qa-renders-numbers-first")
PREFIX = os.environ.get("QA_PREFIX") or PREFIX + ""
os.makedirs(OUT, exist_ok=True)
PORT = 8897
BASE = f"http://127.0.0.1:{PORT}"
PW = "qa-pass-1234"

tmp = tempfile.mkdtemp(prefix="signl-roi-qa-")
db = os.path.join(tmp, "db.json")

seed_js = r"""
const crypto = require("crypto");
const fs = require("fs");
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("qa-pass-1234", salt, 64).toString("hex");
const DAY = 86400000, now0 = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const data = {};
const putUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };

putUser({ id: "biz-harbor", role: "business", email: "owner@harborqa.dev", name: "Sam Rivera", passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Charleston", city: "Charleston", createdAt: iso(now0 - 40 * DAY), updatedAt: iso(now0 - 40 * DAY),
  business: { businessName: "Harbor Table", category: "Restaurant", plan: "growth", planId: "growth", about: "Seafood kitchen downtown.", billingStatus: "active" } });
putUser({ id: "biz-palmetto", role: "business", email: "owner@palmettoqa.dev", name: "Jo Ellis", passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Charleston", city: "Charleston", createdAt: iso(now0 - 40 * DAY), updatedAt: iso(now0 - 40 * DAY),
  business: { businessName: "Palmetto Smokehouse", category: "Restaurant", plan: "growth", planId: "growth", about: "Slow-smoked everything.", billingStatus: "active" } });

const C = (id, email, name, handle, total, pct, rate) => putUser({ id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Charleston", city: "Charleston", createdAt: iso(now0 - 60 * DAY), updatedAt: iso(now0 - 60 * DAY),
  creator: { handle, localAudiencePct: pct, totalAudience: total, followerCount: total, paidRate: rate, categories: ["Food & Drink"], compCategories: ["Restaurant meals"], localAudienceSource: "Self-reported" } });
C("cr-maya", "maya@harborqa.dev", "Maya Chen", "mayaeatschs", 20000, 58, 120);
C("cr-devon", "devon@harborqa.dev", "Devon Price", "devoneatschs", 9000, 44, 120);
C("cr-priya", "priya@palmettoqa.dev", "Priya Nair", "priyaplateschs", 6000, 50, 400);

const snap = (total, pct, days) => ({ totalAudience: total, marketSharePct: pct, localAudience: Math.round(total * pct / 100), source: "Self-reported", market: "Charleston", basis: "at_booking", at: iso(now0 - days * DAY) });
const BK = (b) => { data[`booking:${b.id}`] = b; data[`code:${b.code}`] = { bookingId: b.id }; data[`ccode:${b.creatorCode}`] = { bookingId: b.id }; };
BK({ id: "bk-paid", offerId: null, businessId: "biz-harbor", businessName: "Harbor Table", creatorId: "cr-maya", creatorName: "Maya Chen", creatorHandle: "mayaeatschs",
  market: "Charleston", category: "Restaurant", title: "Harbor Table dinner feature", whatComped: "Dinner for two", kind: "paid",
  compCostActual: 123.6, paidLane: { rate: 120, businessTotal: 123.6, creatorNet: 116.4, platformFee: 7.2, escrowState: "released", bookedAt: iso(now0 - 6 * DAY), proofAt: iso(now0 - 4 * DAY), releasedAt: iso(now0 - 2 * DAY) },
  dollarCap: 120, code: "SGNL-PAIDROI", codeStatus: "burned", status: "completed", creatorCode: "MAYAEATSCHS-ROIA", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 6 * DAY), updatedAt: iso(now0 - 4 * DAY), redeemedAt: iso(now0 - 4 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 2 * DAY),
  audienceSnapshot: snap(20000, 58, 6) });
BK({ id: "bk-comp", offerId: null, businessId: "biz-harbor", businessName: "Harbor Table", creatorId: "cr-devon", creatorName: "Devon Price", creatorHandle: "devoneatschs",
  market: "Charleston", category: "Restaurant", title: "Weekend brunch tasting", whatComped: "Brunch for two", kind: "comp",
  compCostActual: 75, dollarCap: 75, covers: 2, code: "SGNL-COMPROI", codeStatus: "burned", status: "completed", creatorCode: "DEVONEATSCHS-ROIB", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 9 * DAY), updatedAt: iso(now0 - 7 * DAY), redeemedAt: iso(now0 - 7 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 5 * DAY),
  audienceSnapshot: snap(9000, 44, 9) });
BK({ id: "bk-under", offerId: null, businessId: "biz-palmetto", businessName: "Palmetto Smokehouse", creatorId: "cr-priya", creatorName: "Priya Nair", creatorHandle: "priyaplateschs",
  market: "Charleston", category: "Restaurant", title: "Smokehouse supper feature", whatComped: "Supper for two", kind: "paid",
  compCostActual: 412, paidLane: { rate: 400, businessTotal: 412, creatorNet: 388, platformFee: 24, escrowState: "released", bookedAt: iso(now0 - 5 * DAY), proofAt: iso(now0 - 3 * DAY), releasedAt: iso(now0 - 1 * DAY) },
  dollarCap: 400, code: "SGNL-UNDERROI", codeStatus: "burned", status: "completed", creatorCode: "PRIYAPLATESCHS-ROIC", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 5 * DAY), updatedAt: iso(now0 - 3 * DAY), redeemedAt: iso(now0 - 3 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 1 * DAY),
  audienceSnapshot: snap(6000, 50, 5) });
BK({ id: "bk-pre", offerId: null, businessId: "biz-palmetto", businessName: "Palmetto Smokehouse", creatorId: "cr-priya", creatorName: "Priya Nair", creatorHandle: "priyaplateschs",
  market: "Charleston", category: "Restaurant", title: "Pitmaster preview night", whatComped: "Preview plates", kind: "comp",
  compCostActual: 60, dollarCap: 60, covers: 2, code: "SGNL-PREROI", codeStatus: "burned", status: "completed", creatorCode: "PRIYAPLATESCHS-ROID", discountPct: 0, redemptions: null,
  createdAt: iso(now0 - 2 * DAY), updatedAt: iso(now0 - 1 * DAY), redeemedAt: iso(now0 - 1 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 + 1 * DAY),
  audienceSnapshot: snap(6000, 50, 2) });
const P = (p) => { data[`post:${p.id}`] = p; };
P({ id: "post-paid", bookingId: "bk-paid", creatorId: "cr-maya", businessId: "biz-harbor", url: "https://www.instagram.com/p/HARBORROI/", platform: "Instagram",
  submittedAt: iso(now0 - 4 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 4 * DAY), verifiedBy: "auto_window", caption: "#ad Dinner at Harbor Table was unreal.",
  views: 24800, likes: 1710, comments: 129, shares: 84, saves: 61, reach: 20000, profileVisits: 640,
  profileActions: { total: 88, calls: 31, directions: 57, emails: 0, texts: 0, linkTaps: 0 },
  reportedAt: iso(now0 - 1 * DAY), lastSnapshotAt: iso(now0 - 1 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator", reach: "creator", profileVisits: "platform", profileActions: "platform" },
  metricSnapshots: [
    { at: iso(now0 - 2 * DAY), views: 9100, likes: 640, comments: 48, shares: 31, saved: 22, reach: 7600, source: "creator" },
    { at: iso(now0 - 1 * DAY), views: 24800, likes: 1710, comments: 129, shares: 84, saved: 61, reach: 20000, source: "creator" } ] });
P({ id: "post-comp", bookingId: "bk-comp", creatorId: "cr-devon", businessId: "biz-harbor", url: "https://www.instagram.com/p/BRUNCHROI/", platform: "Instagram",
  submittedAt: iso(now0 - 7 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 7 * DAY), verifiedBy: "auto_window", caption: "#ad Brunch at Harbor Table.",
  views: 3900, likes: 402, comments: 51, shares: 17, saves: 29, reach: 2600,
  reportedAt: iso(now0 - 4 * DAY), lastSnapshotAt: iso(now0 - 4 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator", reach: "creator" },
  metricSnapshots: [
    { at: iso(now0 - 4 * DAY), views: 3900, likes: 402, comments: 51, shares: 17, saved: 29, reach: 2600, source: "creator" } ] });
P({ id: "post-under", bookingId: "bk-under", creatorId: "cr-priya", businessId: "biz-palmetto", url: "https://www.instagram.com/p/SUPPERROI/", platform: "Instagram",
  submittedAt: iso(now0 - 3 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 3 * DAY), verifiedBy: "auto_window", caption: "#ad Supper at Palmetto Smokehouse.",
  views: 3200, likes: 260, comments: 19, shares: 12, saves: 9, reach: 3000,
  reportedAt: iso(now0 - 1 * DAY), lastSnapshotAt: iso(now0 - 1 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator", reach: "creator" },
  metricSnapshots: [
    { at: iso(now0 - 1 * DAY), views: 3200, likes: 260, comments: 19, shares: 12, saved: 9, reach: 3000, source: "creator" } ] });
P({ id: "post-pre", bookingId: "bk-pre", creatorId: "cr-priya", businessId: "biz-palmetto", url: "https://www.instagram.com/p/PREVIEWROI/", platform: "Instagram",
  submittedAt: iso(now0 - 1 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 1 * DAY), verifiedBy: "auto_window", caption: "#ad Preview night at Palmetto Smokehouse." });
data["redevent:qa1"] = { id: "qa1", bookingId: "bk-paid", creatorId: "cr-maya", businessId: "biz-harbor", amount: 85.5, kind: "sale", at: iso(now0 - 1 * DAY) };
fs.writeFileSync(process.argv[2], JSON.stringify(data));
"""
seed_file = os.path.join(tmp, "seed.cjs")
open(seed_file, "w").write(seed_js)
subprocess.run(["node", seed_file, db], check=True)

env = dict(os.environ, SIGNL_LOCAL="1", SIGNL_LOCAL_DB=db, SIGNL_TEST_ALLOW_BUSINESS="1", APP_URL=BASE,
           ADMIN_EMAIL="admin@signl.test", ADMIN_PASSWORD="test-admin-password-123")
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2)
            break
        except Exception:
            time.sleep(0.25)
    else:
        raise RuntimeError("server did not come up")

    fails = []

    def proof(name, cond, extra=""):
        print(("PASS " if cond else "FAIL ") + name + ((" :: " + str(extra)[:300]) if not cond else ""))
        if not cond:
            fails.append(name)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-proxy-server"])

        adm = browser.new_context()
        r = adm.request.post(BASE + "/api/auth/login", data={"email": "admin@signl.test", "password": "test-admin-password-123"})
        assert r.status == 200, f"admin login: {r.status}"
        for uid in ("biz-harbor", "biz-palmetto"):
            r = adm.request.post(BASE + "/api/admin/businesses/activate", data={"userId": uid})
            assert r.status == 200, f"activate {uid}: {r.status} {r.text()[:200]}"
        adm.close()

        def login(email):
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3,
                                      is_mobile=True, has_touch=True)
            r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
            assert r.status == 200, f"login {email}: {r.status}"
            return ctx

        def open_app(ctx):
            page = ctx.new_page()
            page.goto(BASE + "/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            page.evaluate("() => { if (typeof ob342WelcomeClose === 'function') ob342WelcomeClose(false); }")
            page.wait_for_timeout(400)
            return page

        def hide_fixed(page):
            page.evaluate("""() => { for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position === 'fixed' || cs.position === 'sticky') el.style.visibility = 'hidden'; } }""")

        def shot(page, name):
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(OUT, name))
            print("shot", name)

        def shot_el(page, selector, name):
            # Element capture: the render IS the surface under
            # review (the receipt card / results card), not the
            # top of the page it sits on.
            page.wait_for_timeout(400)
            page.locator(selector).first.scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            page.locator(selector).first.screenshot(path=os.path.join(OUT, name))
            print("shot", name)

        def imgcheck(page, label):
            bad = page.evaluate("""() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
            print(f"IMGCHECK {label}: {'OK all images loaded' if not bad else 'BROKEN ' + json.dumps(bad)}")
            return bad

        def card_text(page):
            return page.evaluate("() => { const c = document.querySelector('.rc455'); return c ? c.innerText : ''; }").upper()

        def results_text(page):
            return page.evaluate("() => { const c = document.querySelector('.rc455d-results'); return c ? c.innerText : ''; }").upper()

        def eng_tiles(page, scope):
            # The engagement section's tiles, as "NUMBER LABEL"
            # strings in render order — the exact proof that
            # each metric stands as its own counted number.
            return page.evaluate("""(scope) => { const root = document.querySelector(scope); if (!root) return []; return [...root.querySelectorAll('.rc455d-eng .rc455d-tile')].map(t => t.innerText.replace(/\\s+/g, ' ').trim().toUpperCase()); }""", scope)

        # ---------- Harbor Table ----------
        biz = login("owner@harborqa.dev")
        r = biz.request.get(BASE + "/api/bookings")
        got = {b["id"]: b.get("receipt") for b in r.json().get("bookings", [])}
        assert got.get("bk-paid") and got.get("bk-comp"), f"engine did not issue receipts: {got}"
        roi_paid = (got["bk-paid"] or {}).get("roi") or {}
        comb_paid = roi_paid.get("combined") or {}
        proof("engine ROI on Maya's paid visit: 11,600 local reached, $232.00 reach value; combined $550.39 (register $85.50 + reach $232 + engagement $232.89), 4.5x on $123.60 in",
              roi_paid.get("deliveredLocalReach") == 11600 and roi_paid.get("valueDelivered") == 232
              and comb_paid.get("value") == 550.39 and comb_paid.get("registerRevenue") == 85.5
              and comb_paid.get("reachValue") == 232 and comb_paid.get("engagementValue") == 232.89
              and comb_paid.get("multiple") == 4.5,
              json.dumps(roi_paid))

        page = open_app(biz)
        page.evaluate("go('dashboard','Analytics')")
        page.wait_for_function("() => { const c = document.querySelector('.rc455d-results'); return c && c.innerText.toUpperCase().includes('COST PER 1,000 LOCAL'); }", timeout=25000)
        page.wait_for_timeout(400)
        rt = results_text(page)
        proof("Results leads with counted delivery: 12,744 local people reached across the 2 counted visits",
              "12,744" in rt and "LOCAL PEOPLE REACHED" in rt, rt[:400])
        proof("Results shows the combined value $607.69 with its components in figures (Register $85.50 + Reach $254.88 + Engagement $267.31) and the collective return 4.9x ($4.90 back for every $1 in)",
              "$607.69" in rt and "REGISTER $85.50 + REACH $254.88 + ENGAGEMENT $267.31" in rt and "4.9×" in rt and "$4.90 BACK FOR EVERY $1 IN" in rt, rt[:700])
        proof("Results carries the register tile: $85.50 counted at the register, 1 code redemption",
              "COUNTED AT THE REGISTER" in rt and "$85.50" in rt, rt[:600])
        et = eng_tiles(page, ".rc455d-results")
        proof("Results shows the engagement counts as their own number tiles: 90 saves, 101 shares, 180 comments, 2,112 likes across the 2 visits (61+29, 84+17, 129+51, 1,710+402)",
              et[:4] == ["90 SAVES", "101 SHARES", "180 COMMENTS", "2,112 LIKES"], json.dumps(et))
        proof("Results shows the profile action counts as their own tiles too: 640 profile visits, 31 calls, 57 directions",
              et[4:] == ["640 PROFILE VISITS", "31 CALLS FROM POSTS", "57 DIRECTIONS FROM POSTS"], json.dumps(et))
        proof("Results has no saved figure and no old comparison labels anywhere",
              "SAVED" not in rt and "SAME REACH, AS ADS" not in rt, rt[:600])
        imgcheck(page, "harbor-results")
        shot_el(page, ".rc455d-results", PREFIX + "results-phone.png")

        page.evaluate("openBizComplete226('bk-paid')")
        page.wait_for_selector(".rc455", timeout=25000)
        page.wait_for_timeout(600)
        txt = card_text(page)
        proof("paid card leads with the counted truth: 11,600 local people reached (20,000 counted reach x 58%)",
              "11,600" in txt and "LOCAL PEOPLE REACHED" in txt, txt[:400])
        proof("paid card shows the combined value delivered $550.39 with its components in figures (Register $85.50 + Reach $232 + Engagement $232.89)",
              "$550.39" in txt and "VALUE DELIVERED" in txt and "REGISTER $85.50 + REACH $232 + ENGAGEMENT $232.89" in txt, txt[:700])
        proof("paid card shows the return in the one format: 4.5x and $4.50 back for every $1 in",
              "4.5×" in txt and "$4.50 BACK FOR EVERY $1 IN" in txt and "RETURN" in txt, txt[:700])
        proof("paid card carries the register tile ($85.50, 1 code redemption) and the profile action rows (640 profile visits, 31 calls, 57 directions)",
              "COUNTED AT THE REGISTER" in txt and "$85.50" in txt and "PROFILE VISITS" in txt and "640" in txt
              and "CALLS FROM THE POST" in txt and "DIRECTIONS FROM THE POST" in txt, txt[:900])
        et = eng_tiles(page, ".rc455")
        proof("paid card shows the engagement counts as their own number tiles: 61 saves, 84 shares, 129 comments, 1,710 likes",
              et == ["61 SAVES", "84 SHARES", "129 COMMENTS", "1,710 LIKES"], json.dumps(et))
        proof("paid card keeps the booked audience as a fact row and the all-in paid figure ($123.60)",
              "BOOKED WITH" in txt and "$123.60" in txt, txt[:900])
        proof("paid card has no saved figure, no old labels, no minus-signed money",
              "SAVED" not in txt and "SAME REACH, AS ADS" not in txt and "−$" not in txt and "-$" not in txt, txt[:900])
        imgcheck(page, "harbor-paid-card")
        hide_fixed(page)
        shot_el(page, ".rc455", PREFIX + "business-paid-phone.png")
        page.evaluate("""() => {
          const tiles = [...document.querySelectorAll('.rc455 .rc455d-tile')];
          const t = tiles.find(x => x.innerText.toUpperCase().includes('VALUE DELIVERED'));
          const b = t && t.querySelector('.rc455d-info-btn');
          if (b) b.click();
        }""")
        page.wait_for_timeout(600)
        pop = page.evaluate("() => { const p = document.querySelector('.rc455d-pop'); return p ? p.innerText : ''; }")
        proof("the Value delivered info text states the blend in plain words: register revenue counts most, reach priced at $20 per 1,000, saves and shares above likes, views least, boost never counts — and no per-action prices anywhere",
              "real revenue counts most" in pop and "$20 per 1,000 local people reached" in pop and "saves and shares mean intent" in pop and "views count least" in pop
              and "Boost spend never counts here" in pop and "$0.25" not in pop and "$0.03" not in pop and "$1.00" not in pop,
              pop[:400])
        # Viewport shot with the tile at the top and its pop
        # open in the flow beneath it.
        page.evaluate("""() => {
          const tiles = [...document.querySelectorAll('.rc455 .rc455d-tile')];
          const t = tiles.find(x => x.innerText.toUpperCase().includes('VALUE DELIVERED'));
          if (t) window.scrollTo(0, t.getBoundingClientRect().top + window.scrollY - 90);
        }""")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, PREFIX + "business-paid-info-phone.png"))
        print("shot " + PREFIX + "business-paid-info-phone.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        page.evaluate("openBizComplete226('bk-comp')")
        page.wait_for_selector(".rc455", timeout=25000)
        page.wait_for_timeout(600)
        txt = card_text(page)
        proof("comped card shows value only: $57.30 combined ($22.88 reach + $34.42 engagement), no Return tile, no multiple",
              "$57.30" in txt and "VALUE DELIVERED" in txt and "RETURN" not in txt, txt[:500])
        proof("comped card leads with its counted delivery (1,144 local people reached)",
              "1,144" in txt and "LOCAL PEOPLE REACHED" in txt, txt[:400])
        et = eng_tiles(page, ".rc455")
        proof("comped card shows its engagement counts as tiles too: 29 saves, 17 shares, 51 comments, 402 likes",
              et == ["29 SAVES", "17 SHARES", "51 COMMENTS", "402 LIKES"], json.dumps(et))
        hide_fixed(page)
        shot_el(page, ".rc455", PREFIX + "business-comp-phone.png")
        imgcheck(page, "harbor-comp-card")
        biz.close()

        # ---------- Palmetto Smokehouse ----------
        pal = login("owner@palmettoqa.dev")
        r = pal.request.get(BASE + "/api/bookings")
        got = {b["id"]: b.get("receipt") for b in r.json().get("bookings", [])}
        assert got.get("bk-under") and got.get("bk-pre"), f"engine did not issue Palmetto receipts: {got}"
        page = open_app(pal)
        page.evaluate("go('dashboard','Analytics')")
        page.wait_for_function("() => { const c = document.querySelector('.rc455d-results'); return c && c.innerText.toUpperCase().includes('COST PER 1,000 LOCAL'); }", timeout=25000)
        page.wait_for_timeout(400)
        rt = results_text(page)
        proof("Palmetto Results shows the combined value $50.59 with NO Return tile and no saved figure (the aggregate never grades below 1x)",
              "$50.59" in rt and "RETURN" not in rt and "SAVED" not in rt, rt[:600])
        et = eng_tiles(page, ".rc455d-results")
        proof("Palmetto Results shows the engagement tiles from the one counted post (9 saves, 12 shares, 19 comments, 260 likes) and NO profile tiles — no post reported profile actions, so none are invented",
              et == ["9 SAVES", "12 SHARES", "19 COMMENTS", "260 LIKES"], json.dumps(et))
        imgcheck(page, "palmetto-results")
        shot_el(page, ".rc455d-results", PREFIX + "results-under-phone.png")

        page.evaluate("openBizComplete226('bk-under')")
        page.wait_for_selector(".rc455", timeout=25000)
        page.wait_for_timeout(600)
        txt = card_text(page)
        proof("under-delivering card shows the counted truth: 1,500 local people reached, $50.59 of combined value ($30 reach + $20.59 engagement)",
              "1,500" in txt and "$50.59" in txt and "VALUE DELIVERED" in txt, txt[:500])
        et = eng_tiles(page, ".rc455")
        proof("under-delivering card shows its engagement counts as tiles too: 9 saves, 12 shares, 19 comments, 260 likes",
              et == ["9 SAVES", "12 SHARES", "19 COMMENTS", "260 LIKES"], json.dumps(et))
        proof("under-delivering card has NO multiple, NO negative figure and NO loss wording anywhere on it",
              "RETURN" not in txt and "−" not in txt and "-$" not in txt
              and "LOST" not in txt and "LOSS" not in txt and "UNDER" not in txt
              and "SHORT" not in txt and "SAVED" not in txt, txt[:900])
        imgcheck(page, "palmetto-under-card")
        hide_fixed(page)
        shot_el(page, ".rc455", PREFIX + "business-under-phone.png")

        page.evaluate("openBizComplete226('bk-pre')")
        page.wait_for_selector(".rc455", timeout=25000)
        page.wait_for_timeout(600)
        txt = card_text(page)
        proof("pre-count card shows the booked audience as an unpriced fact (Booked with 3,000 local followers) and NO value or multiple",
              "BOOKED WITH" in txt and "3,000" in txt and "VALUE DELIVERED" not in txt and "RETURN" not in txt, txt[:600])
        proof("pre-count card has NO engagement tiles — nothing has been counted, so no count is shown",
              eng_tiles(page, ".rc455") == [], json.dumps(eng_tiles(page, ".rc455")))
        hide_fixed(page)
        shot_el(page, ".rc455", PREFIX + "business-precount-phone.png")
        imgcheck(page, "palmetto-precount-card")
        pal.close()

        # ---------- Maya (creator side) ----------
        maya = login("maya@harborqa.dev")
        page = open_app(maya)
        page.evaluate("openTracked226('bk-paid')")
        page.wait_for_selector(".rc455", timeout=25000)
        page.wait_for_timeout(600)
        txt = card_text(page)
        proof("creator card shows the same combined value and return: $550.39 delivered, 4.5x, $4.50 back for every $1 they put in",
              "$550.39" in txt and "4.5×" in txt and "$4.50 BACK FOR EVERY $1 THEY PUT IN" in txt, txt[:600])
        et = eng_tiles(page, ".rc455")
        proof("creator card shows the same engagement counts as tiles: 61 saves, 84 shares, 129 comments, 1,710 likes — both sides read the same numbers",
              et == ["61 SAVES", "84 SHARES", "129 COMMENTS", "1,710 LIKES"], json.dumps(et))
        proof("creator card has no saved figure either",
              "SAVED" not in txt and "SAME REACH, AS ADS" not in txt, txt[:600])
        imgcheck(page, "maya-creator-card")
        hide_fixed(page)
        shot_el(page, ".rc455", PREFIX + "creator-paid-phone.png")
        maya.close()
        browser.close()

    if fails:
        print(f"\n{len(fails)} DOM PROOF(S) FAILED")
        sys.exit(1)
    print("\nall ROI DOM proofs passed")
finally:
    server.terminate()
