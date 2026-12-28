#!/usr/bin/env python3
"""One-time market correction runner: Baghada Mohammed (@baghada_).

WHY: Baghada was invited under a "Casablanca" market string and told
us 2026-12-28 he is based in Malta, not Casablanca. Jeff's
create-the-city rule (2026-12-28): create the market and set the
creator to it. Build -497 added the Malta market to the roster and
the sanctioned POST /api/admin/repairs/market endpoint this script
calls (the file-market endpoint files only UNLISTED records, and
the refile loaders move records only where the typed city resolves,
so neither could make a move like this).

PROD OUTCOME (2026-12-28, after the -497 deploy): the dry run
returned 404 "Record not found" — and that is the truthful end of
this item. Verified three ways: the endpoint's email-index lookup
and its full handle scan over every user record both miss; he is
absent from the 2026-12-28 signup register (907 creators); campaign
state shows his invite SENT 2026-12-28 12:18 ET (team@ lane,
results-2026-12-28-fresh5.jsonl). He has NOT signed up yet, and
"Casablanca" is a campaign-side string only — it is not, and never
was, an app market (no roster market contains it). There is no
stored record to move. With Malta in the live roster, a claim link
carrying market=Malta files him under Malta the moment he signs up
(the claim parser resolves the market string against the bootstrap
roster) — that corrected link is the reply-side fix, handled with
his reply, not by this script.

This runner stays for the day a filed record ever needs the same
move: it is dry-run-first, and the real run aborts unless the
response reads the record back as Malta.

AUTH: the app sweep token travels through the custom.magpie-app
connection surrogate (add_surrogate_to_request), exactly like
bin/import_outside.py — the real token is never readable here.

USAGE:
  python3 scripts/set-baghada-malta-2026-12-28.py --dry-run
  python3 scripts/set-baghada-malta-2026-12-28.py
"""
import json
import sys
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://app.magpielocal.com"
HOSTS = ["app.magpielocal.com"]
DRY = "--dry-run" in sys.argv

PAYLOAD = {
    "handle": "baghada_",
    "email": "baghada.mohamm@gmail.com",
    "market": "Malta",
    "dryRun": DRY,
}
EXPECT_AFTER = "Malta"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def main():
    body = json.dumps(PAYLOAD)
    req = urllib.request.Request(
        BASE + "/api/admin/repairs/market",
        data=body.encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    add_surrogate_to_request(req, "custom.magpie-app", allowed_hosts=HOSTS)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=120) as resp:
            status, data = resp.status, read_json_response(resp)
    except urllib.error.HTTPError as e:
        try:
            status, data = e.code, read_json_response(e)
        except Exception:
            status, data = e.code, {"error": "unreadable error body"}
    print(f"POST {BASE}/api/admin/repairs/market -> {status}")
    print(json.dumps(data, indent=2))
    if status == 404:
        print("No app record exists for Baghada yet (he has not signed up). "
              "Nothing to move: with Malta in the roster, his corrected "
              "claim link files him under Malta at signup.")
        return 0 if DRY else 1
    if status != 200 or not data or data.get("ok") is not True:
        print("Correction did not land; see the response above.")
        return 1
    if DRY:
        print("Dry run OK: before/after shown above, nothing written.")
        return 0
    read_back = (data.get("readBack") or {}).get("market")
    if read_back != EXPECT_AFTER:
        print(f"Read-back does not match the plan (expected market {EXPECT_AFTER!r}, got {read_back!r}). Investigate before doing anything else.")
        return 1
    print("Correction verified in the read-back: the record now reads Malta.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
