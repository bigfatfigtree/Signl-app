#!/usr/bin/env python3
"""Build -464 QA renders: business two-mode booking + composer.
States, business side: Find in In person mode, Find in By
audience mode, composer in-person (unticked + extras open),
composer posts-only (unticked, ticked), confirmation panel,
business deal card. Creator side: posts-only offer card,
in-person offer card. Receipts: posts-only + in-person,
business side, posts-only creator side. Desktop 1440 + phone
390 for every state. Every <img> asserted loaded per state.
"""
import os, sys, subprocess, tempfile, time, json

sys.path.insert(0, os.path.expanduser("~/workspace/xmedium-qa/pylibs"))
from playwright.sync_api import sync_playwright

ROOT = os.path.expanduser("~/workspace/signl-app-build-464")
OUT = os.path.expanduser("~/workspace/build-two-mode-composer-2026-12-20/qa-renders")
os.makedirs(OUT, exist_ok=True)
PORT = 9265
BASE = f"http://127.0.0.1:{PORT}"
tmp = tempfile.mkdtemp(prefix="signl-b464-qa-")
db = os.path.join(tmp, "db.json")
PW = "qa-pass-1234"

seed_js = r"""
const crypto = require("crypto");
const fs = require("fs");
const PW = "qa-pass-1234";
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PW, salt, 64).toString("hex");
const DAY = 86400000, now0 = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const D1 = "2026-11-01T00:00:00.000Z";
const data = {};
const add = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const pw = { passwordSalt: salt, passwordHash: hash };
add({ id: "biz-atl464", role: "business", email: "biz@b464.dev", name: "Peachtree Owner", ...pw, status: "approved", market: "Atlanta", city: "Atlanta", createdAt: D1, updatedAt: D1,
  business: { businessName: "Peachtree Coffee", category: "Coffee", categories: ["Coffee"], scope: "market", accessState: "active", plan: "growth", planSelectedAt: D1 } });
const baseCreator = { categories: ["Food & Drink"], hasPhoto: false, agreedPostCompliance: true };
add({ id: "cr-home464", role: "creator", email: "maya@b464.dev", name: "Maya Chen", ...pw, status: "approved", market: "Atlanta", city: "Atlanta", createdAt: D1, updatedAt: D1,
  creator: { ...baseCreator, handle: "mayaeatsatl", localAudiencePct: 55, audienceStack: { instagram: 12000 }, totalAudience: 12000, followerCount: 12000, paidRate: 200 } });
add({ id: "cr-aud464", role: "creator", email: "jordan@b464.dev", name: "Jordan Ellis", ...pw, status: "approved", market: "Boston", city: "Boston", createdAt: D1, updatedAt: D1,
  creator: { ...baseCreator, handle: "jordaninbos", localAudiencePct: 40, audienceStack: { instagram: 20000 }, totalAudience: 20000, followerCount: 20000, paidRate: 150, audienceMarkets: [{ market: "Atlanta", pct: 38, active: true }] } });
add({ id: "cr-low464", role: "creator", email: "low@b464.dev", name: "Low Share", ...pw, status: "approved", market: "Boston", city: "Boston", createdAt: D1, updatedAt: D1,
  creator: { ...baseCreator, handle: "lowshare", localAudiencePct: 40, audienceStack: { instagram: 8000 }, totalAudience: 8000, followerCount: 8000, paidRate: 100, audienceMarkets: [{ market: "Atlanta", pct: 3, active: true }] } });
const snap = (total, pct, market) => ({ totalAudience: total, marketSharePct: pct, localAudience: Math.round(total * pct / 100), source: "Self-reported", market, basis: "at_booking", at: iso(now0 - 5 * DAY) });
const BK = (b) => { data[`booking:${b.id}`] = b; data[`code:${b.code}`] = { bookingId: b.id }; data[`ccode:${b.creatorCode}`] = { bookingId: b.id }; };
BK({ id: "bk-posts464", offerId: null, businessId: "biz-atl464", businessName: "Peachtree Coffee", creatorId: "cr-aud464", creatorName: "Jordan Ellis", creatorHandle: "jordaninbos",
  market: "Atlanta", category: "Coffee", title: "Post booking", kind: "paid", bookingKind: "posts_only", planCovered: true,
  kindAck: { statement: "I understand Jordan Ellis is creating a post only and will not come to my business in person.", confirmed: true, at: iso(now0 - 6 * DAY) },
  compCostActual: 154.5, paidLane: { rate: 150, businessTotal: 154.5, creatorNet: 145.5, platformFee: 9, escrowState: "released", bookedAt: iso(now0 - 6 * DAY), proofAt: iso(now0 - 3 * DAY), releasedAt: iso(now0 - 1 * DAY) },
  dollarCap: 150, code: "SGNL-POST464", codeStatus: "burned", status: "completed", creatorCode: "JORDANINBOS-P464", discountPct: 0, redemptions: null,
  visitDate: "", visitTime: "", deliverables: { posts: 2, story: true, stories: 3, photos: 2, approveBeforePost: true, runAsAd: true, bioLink: false, exclusivityDays: 30, customNote: "Please feature the oat latte.", windowHours: null },
  createdAt: iso(now0 - 6 * DAY), updatedAt: iso(now0 - 3 * DAY), redeemedAt: iso(now0 - 3 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 1 * DAY),
  audienceSnapshot: snap(20000, 38, "Atlanta") });
BK({ id: "bk-visit464", offerId: null, businessId: "biz-atl464", businessName: "Peachtree Coffee", creatorId: "cr-home464", creatorName: "Maya Chen", creatorHandle: "mayaeatsatl",
  market: "Atlanta", category: "Coffee", title: "Paid visit", kind: "paid", bookingKind: "in_person", planCovered: true,
  kindAck: { statement: "I understand Maya Chen will come to my business in person for this visit.", confirmed: true, at: iso(now0 - 6 * DAY) },
  compCostActual: 206, paidLane: { rate: 200, businessTotal: 206, creatorNet: 194, platformFee: 12, escrowState: "released", bookedAt: iso(now0 - 6 * DAY), proofAt: iso(now0 - 3 * DAY), releasedAt: iso(now0 - 1 * DAY) },
  dollarCap: 200, code: "SGNL-VISIT464", codeStatus: "burned", status: "completed", creatorCode: "MAYAEATSATL-V464", discountPct: 0, redemptions: null,
  visitDate: "2026-12-14", visitTime: "11:00", deliverables: { posts: 1, story: true, stories: 3, photos: 0, approveBeforePost: false, runAsAd: false, bioLink: false, exclusivityDays: 0, customNote: null, windowHours: null },
  createdAt: iso(now0 - 6 * DAY), updatedAt: iso(now0 - 3 * DAY), redeemedAt: iso(now0 - 3 * DAY), redeemMethod: "counter_code", postDeadline: iso(now0 - 1 * DAY),
  audienceSnapshot: snap(12000, 55, "Atlanta") });
const P = (p) => { data[`post:${p.id}`] = p; };
P({ id: "post-posts464", bookingId: "bk-posts464", creatorId: "cr-aud464", businessId: "biz-atl464", url: "https://www.instagram.com/p/POSTS464/", platform: "Instagram",
  submittedAt: iso(now0 - 3 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 3 * DAY), verifiedBy: "auto_window", caption: "#ad Peachtree Coffee oat latte, shipped to Boston and worth it.",
  views: 18400, likes: 1210, comments: 96, shares: 61, saves: 44, reach: 15000,
  reportedAt: iso(now0 - 1 * DAY), lastSnapshotAt: iso(now0 - 1 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator", reach: "creator" },
  metricSnapshots: [{ at: iso(now0 - 1 * DAY), views: 18400, likes: 1210, comments: 96, shares: 61, saved: 44, reach: 15000, source: "creator" }] });
P({ id: "post-visit464", bookingId: "bk-visit464", creatorId: "cr-home464", businessId: "biz-atl464", url: "https://www.instagram.com/p/VISIT464/", platform: "Instagram",
  submittedAt: iso(now0 - 3 * DAY), onTime: true, includesDisclosure: true, verifiedAt: iso(now0 - 3 * DAY), verifiedBy: "auto_window", caption: "#ad Saturday tasting at Peachtree Coffee.",
  views: 9800, likes: 860, comments: 71, shares: 33, saves: 28, reach: 8100,
  reportedAt: iso(now0 - 1 * DAY), lastSnapshotAt: iso(now0 - 1 * DAY),
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator", reach: "creator" },
  metricSnapshots: [{ at: iso(now0 - 1 * DAY), views: 9800, likes: 860, comments: 71, shares: 33, saved: 28, reach: 8100, source: "creator" }] });
fs.writeFileSync(process.argv[2], JSON.stringify(data));
"""
seed_path = os.path.join(tmp, "seed.cjs")
with open(seed_path, "w") as f:
    f.write(seed_js)
subprocess.run(["node", seed_path, db], check=True)

env = {**os.environ, "SIGNL_LOCAL": "1", "SIGNL_LOCAL_DB": db, "SIGNL_MAIL_STUB": "1", "SIGNL_TEST_ALLOW_BUSINESS": "1",
       "APP_URL": BASE, "ADMIN_EMAIL": "admin@qa.dev", "ADMIN_PASSWORD": PW, "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"}
for k in ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "RESEND_API_KEY", "META_APP_ID", "META_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "SIG_AI_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"]:
    env.pop(k, None)
server = subprocess.Popen(["node", "scripts/dev-server.mjs", str(PORT)], cwd=ROOT, env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
problems = []
try:
    import urllib.request
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + "/api/bootstrap", timeout=2)
            break
        except Exception:
            time.sleep(0.25)

    def dismiss(page):
        page.evaluate("""() => {
          if (typeof ob342WelcomeClose === 'function') { try { ob342WelcomeClose(false); } catch (e) {} }
          const w = document.getElementById('ob342-welcome'); if (w) w.style.display = 'none';
        }""")
        got = page.get_by_text("Got it")
        if got.count():
            try:
                got.first.click(timeout=1200)
            except Exception:
                pass
        page.wait_for_timeout(300)

    def imgcheck(page, label):
        bad = page.evaluate("""() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'))""")
        print(f"IMGCHECK {label}: {'OK' if not bad else 'BROKEN ' + json.dumps(bad)}")
        if bad:
            problems.append(f"imgcheck {label}: {bad}")
        return bad

    def shot(page, name):
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(OUT, name))
        print("shot", name)

    def el_shot(page, selector, name):
        page.wait_for_timeout(350)
        loc = page.locator(selector).first
        loc.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        loc.screenshot(path=os.path.join(OUT, name))
        print("shot", name)

    def proof(name, cond, extra=""):
        print(("  ok - " if cond else "FAIL - ") + name + ("" if cond else " :: " + str(extra)[:240]))
        if not cond:
            problems.append(name)

    def login(ctx, email):
        r = ctx.request.post(BASE + "/api/auth/login", data={"email": email, "password": PW})
        assert r.ok, f"login {email}: {r.status}"

    with sync_playwright() as pw:
        for suffix, vp in [("desktop", {"width": 1440, "height": 1000}), ("mobile", {"width": 390, "height": 844})]:
            ctx = pw.chromium.launch().new_context(viewport=vp)
            page = ctx.new_page()
            # ---------- business: Find, both modes ----------
            login(ctx, "biz@b464.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(1200)
            dismiss(page)
            page.evaluate("go('dashboard','Discover')")
            page.wait_for_selector("#discover-results .u226-card", timeout=20000)
            page.wait_for_timeout(600)
            txt = page.evaluate("() => document.getElementById('tab-body').innerText")
            proof(f"[{suffix}] in-person Find: mode switch + Maya home card + Book a visit", "In person" in txt and "By audience" in txt and "Maya Chen" in txt and "Book a visit" in txt, txt[:200])
            proof(f"[{suffix}] in-person Find: no creator count line", "creators in Atlanta" not in txt and "bookable here" not in txt, txt[:200])
            imgcheck(page, f"find-inperson-{suffix}")
            shot(page, f"find-inperson-{suffix}.png")
            page.locator(".fm464-seg", has_text="By audience").click()
            page.wait_for_selector(".aud464-card", timeout=20000)
            page.wait_for_timeout(500)
            txt = page.evaluate("() => document.getElementById('tab-body').innerText")
            proof(f"[{suffix}] audience Find: Jordan posts-only card, Low Share absent", "Jordan Ellis" in txt and "POSTS ONLY" in txt and "Posts only · no visit" in txt and "7,600" in txt and "Low Share" not in txt, txt[:300])
            imgcheck(page, f"find-audience-{suffix}")
            shot(page, f"find-audience-{suffix}.png")
            # ---------- composer posts-only ----------
            page.locator(".aud464-card .u226-primary", has_text="Book posts").first.click()
            page.wait_for_selector(".bk464-sheet", timeout=15000)
            page.wait_for_timeout(500)
            cps = page.evaluate("() => document.querySelector('.bk464-sheet').innerText")
            proof(f"[{suffix}] composer posts-only: pale hero, no-visit copy, ready bar corrected", "POSTS ONLY — THE CREATOR DOES NOT COME IN" in cps and "No visit." in cps and "Ready as-is:" in cps and "covered by your plan" in cps and "you see it before it posts" not in cps, cps[:300])
            proof(f"[{suffix}] composer posts-only: ZERO visit fields", page.locator("#bk464-visit-date").count() == 0 and page.locator("#bk464-win-from").count() == 1)
            page.locator("#bk464-note").fill("Please feature the oat latte.")
            page.wait_for_timeout(200)
            dis = page.locator(".bk464-send").is_disabled()
            proof(f"[{suffix}] composer posts-only: send disabled until ticked", dis)
            imgcheck(page, f"composer-postsonly-{suffix}")
            el_shot(page, ".bk464-sheet", f"composer-postsonly-{suffix}.png")
            page.locator(".bk464-check input").click()
            page.wait_for_timeout(400)
            proof(f"[{suffix}] composer posts-only: send enabled after tick", not page.locator(".bk464-send").is_disabled())
            el_shot(page, ".bk464-sheet", f"composer-postsonly-ticked-{suffix}.png")
            page.locator(".bk464-send").click()
            page.wait_for_selector(".bk464-done", timeout=20000)
            page.wait_for_timeout(500)
            conf = page.evaluate("() => document.querySelector('.bk464-done').innerText")
            proof(f"[{suffix}] confirmation posts-only: badge + Visit None + plan slot, no charge line", "POSTS ONLY" in conf and "None — posts only" in conf and "counts as 1 of your" in conf and "Charge" not in conf, conf[:300])
            imgcheck(page, f"confirm-postsonly-{suffix}")
            el_shot(page, ".bk464-sheet", f"confirm-postsonly-{suffix}.png")
            page.locator(".bk464-done .bk464-send").click()
            page.wait_for_timeout(400)
            # ---------- composer in-person ----------
            page.evaluate("setFindMode464('inperson')")
            page.wait_for_selector("#discover-results .u226-card", timeout=20000)
            page.wait_for_timeout(500)
            page.locator("#discover-results .u226-primary", has_text="Book a visit").first.click()
            page.wait_for_selector(".bk464-sheet", timeout=15000)
            page.wait_for_timeout(500)
            cip = page.evaluate("() => document.querySelector('.bk464-sheet').innerText")
            proof(f"[{suffix}] composer in-person: dark hero + creator comes to you", "IN PERSON — THE CREATOR COMES TO YOU" in cip and "visits your business" in cip, cip[:240])
            # extras open: approval + ad + photos on, exclusivity 30, note typed
            sws = page.locator(".bk464-sw")
            sws.nth(0).click(); page.wait_for_timeout(250)
            sws.nth(1).click(); page.wait_for_timeout(250)
            sws.nth(3).click(); page.wait_for_timeout(250)
            page.locator(".bk464-seg3 button", has_text="30 days").click()
            page.wait_for_timeout(250)
            page.locator("#bk464-note").fill("Please feature the oat latte.")
            page.wait_for_timeout(300)
            cix = page.evaluate("() => document.querySelector('.bk464-sheet').innerText")
            proof(f"[{suffix}] composer in-person extras open: toggles on + photos stepper + guardrail", "How many photos" in cix and "The standard terms always apply and a note can't change them" in cix, cix[:240])
            imgcheck(page, f"composer-inperson-{suffix}")
            el_shot(page, ".bk464-sheet", f"composer-inperson-{suffix}.png")
            page.evaluate("closeBook464()")
            page.wait_for_timeout(300)
            # in-person deal sent over the real API for the creator-side shot
            r = ctx.request.post(BASE + "/api/deals", data={"creatorId": "cr-home464", "kind": "paid", "cashRate": 200, "bookingKind": "in_person",
                "kindAck": {"confirmed": True, "statement": "I understand Maya Chen will come to my business in person for this visit."},
                "timingWindow": "day", "visitDate": "2026-12-23", "visitTime": "11:00", "postingTerms": {"type": "standard"},
                "deliverables": {"posts": 1, "stories": 3, "photos": 0, "approveBeforePost": False, "runAsAd": False, "bioLink": True, "exclusivityDays": 7, "customNote": "The holiday menu launches that week."}, "expiresInHours": 48})
            proof(f"[{suffix}] in-person deal sent for creator view", r.ok, str(r.status))
            # ---------- business deal card (posts-only) ----------
            page.evaluate("go('dashboard','My Offers')")
            page.wait_for_timeout(600)
            page.evaluate("state.offersSeg = 'deals'; if (typeof loadMyOffers === 'function') loadMyOffers();")
            page.wait_for_selector(".slot-name", timeout=20000)
            page.wait_for_timeout(600)
            dtxt = page.evaluate("() => document.getElementById('tab-body').innerText")
            proof(f"[{suffix}] business deal card: POSTS ONLY badge + posts only — no visit + plan line", "POSTS ONLY" in dtxt and "No — posts only, no visit" in dtxt and "Covered by your plan" in dtxt, dtxt[:300])
            imgcheck(page, f"deal-business-postsonly-{suffix}")
            el_shot(page, ".card.mb", f"deal-business-postsonly-{suffix}.png")
            # ---------- receipts (business) ----------
            page.evaluate("openBizComplete226('bk-posts464')")
            page.wait_for_selector(".rc455", timeout=20000)
            page.wait_for_timeout(600)
            rtxt = page.evaluate("() => { const c = document.querySelector('.rc455'); return c ? c.innerText : ''; }")
            proof(f"[{suffix}] receipt posts-only: Post receipt + POSTS ONLY + Visit None — posts only", "POST RECEIPT" in rtxt.upper() and "POSTS ONLY" in rtxt and "None — posts only" in rtxt, rtxt[:300])
            imgcheck(page, f"receipt-postsonly-business-{suffix}")
            el_shot(page, ".rc455", f"receipt-postsonly-business-{suffix}.png")
            page.evaluate("openBizComplete226('bk-visit464')")
            page.wait_for_selector(".rc455", timeout=20000)
            page.wait_for_timeout(600)
            rtxt2 = page.evaluate("() => { const c = document.querySelector('.rc455'); return c ? c.innerText : ''; }")
            proof(f"[{suffix}] receipt in-person: Visit receipt, no posts-only line", "VISIT RECEIPT" in rtxt2.upper() and "None — posts only" not in rtxt2, rtxt2[:300])
            el_shot(page, ".rc455", f"receipt-inperson-business-{suffix}.png")
            ctx.close()
            # ---------- creator: Jordan (posts-only offer + receipt) ----------
            ctx = pw.chromium.launch().new_context(viewport=vp)
            page = ctx.new_page()
            login(ctx, "jordan@b464.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(1200)
            dismiss(page)
            page.evaluate("go('dashboard','Offers')")
            page.wait_for_timeout(800)
            page.evaluate("if (typeof crOffersSetSeg === 'function') crOffersSetSeg('deals');")
            page.wait_for_selector("#cr-deals .slot-name", timeout=20000)
            page.wait_for_timeout(600)
            otxt = page.evaluate("() => document.getElementById('tab-body').innerText")
            proof(f"[{suffix}] creator offer posts-only: badge + not-expected line + extras rows + quote block", "POSTS ONLY" in otxt and "not" in otxt and "expected to travel or visit in person" in otxt and "IN THE BUSINESS'S WORDS" in otxt and "Please feature the oat latte." in otxt, otxt[:400])
            imgcheck(page, f"deal-creator-postsonly-{suffix}")
            el_shot(page, ".card.mb", f"deal-creator-postsonly-{suffix}.png")
            page.evaluate("openTracked226('bk-posts464')")
            page.wait_for_selector(".rc455", timeout=20000)
            page.wait_for_timeout(600)
            ctxt = page.evaluate("() => { const c = document.querySelector('.rc455'); return c ? c.innerText : ''; }")
            proof(f"[{suffix}] creator receipt posts-only: your post receipt + Visit None", "YOUR POST RECEIPT" in ctxt.upper() and "None — posts only" in ctxt, ctxt[:300])
            el_shot(page, ".rc455", f"receipt-postsonly-creator-{suffix}.png")
            ctx.close()
            # ---------- creator: Maya (in-person offer) ----------
            ctx = pw.chromium.launch().new_context(viewport=vp)
            page = ctx.new_page()
            login(ctx, "maya@b464.dev")
            page.goto(BASE + "/")
            page.wait_for_timeout(1200)
            dismiss(page)
            page.evaluate("go('dashboard','Offers')")
            page.wait_for_timeout(800)
            page.evaluate("if (typeof crOffersSetSeg === 'function') crOffersSetSeg('deals');")
            page.wait_for_selector("#cr-deals .slot-name", timeout=20000)
            page.wait_for_timeout(600)
            mtxt = page.evaluate("() => document.getElementById('tab-body').innerText")
            proof(f"[{suffix}] creator offer in-person: IN PERSON badge + visit timing with time", "IN PERSON" in mtxt and "11:00 AM" in mtxt, mtxt[:300])
            imgcheck(page, f"deal-creator-inperson-{suffix}")
            el_shot(page, ".card.mb", f"deal-creator-inperson-{suffix}.png")
            ctx.close()
    print("\nQA problems:", problems if problems else "none")
    sys.exit(1 if problems else 0)
finally:
    server.kill()
