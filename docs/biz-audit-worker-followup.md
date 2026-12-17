# Business Tools: ops worker follow-up (Build -434)

Status: NOT applied anywhere. This is the exact, minimal patch for the
ops-side business audit worker, to be applied on the ops side only. The
app side (Build -434) is already built and ready for it:

- `POST /.netlify/functions/biz-audit-api/report` accepts an optional
  `data` object next to `{ id, token, fragment }`. When present, the
  server whitelist-slims it (`sanitizeBizDashData` in
  `netlify/functions/lib/biz-audit-pipe.js`) and stores it on the audit
  record. When absent, nothing changes.
- The dashboard (`GET /api/me/business-tools`) serves that stored
  `data` when a record has it.

The worker this patches is the one in `~/workspace/biz-audit-instant/`
(`build_biz_outputs.py` builds the fragment and the delivery email
from the evidence JSON; `post_biz_report.py` posts the fragment back).

## What changes on the ops side

Two small changes, nothing else:

1. `post_biz_report.py` gains an optional `--data` argument carrying
   the slimmed dashboard JSON built from the audit evidence (function
   below). It is added to the POST body only when the argument is
   given.
2. The worker step that calls `post_biz_report.py` builds that JSON
   from the evidence it already holds and passes `--data` on the call.

## 1. post_biz_report.py: the --data argument

Add the argument next to the existing ones:

```python
parser.add_argument("--data", default=None,
                    help="Optional slimmed dashboard JSON (see dash_data_from_evidence)")
```

Build the dashboard shape from the evidence dict with this function
(add it to `post_biz_report.py`, or to the worker module that calls
it). Every field comes from the evidence the worker already assembled
for `build_biz_outputs.py`; nothing is re-run and nothing is parsed
back out of the built HTML.

```python
import json
import re

_TAG_RE = re.compile(r"<[^>]*>")
_STRONG_RE = re.compile(r"\s*<strong>(.*?)</strong>\s*(.*)", re.S)

def _strip_html(s):
    return _TAG_RE.sub("", str(s or "")).strip()

def _int(v):
    try:
        return max(0, int(v))
    except (TypeError, ValueError):
        return 0

def _split_fix(fx):
    # The same split build_biz_outputs.py's split_fix performs on
    # the worker-authored fix strings ("<strong>Title.</strong>
    # Body"): the title is the strong lead, the body is the rest,
    # both as plain text.
    m = _STRONG_RE.match(str(fx or ""))
    if m:
        return _strip_html(m.group(1)), _strip_html(m.group(2))
    return "", _strip_html(fx)

def dash_data_from_evidence(ev):
    b = ev.get("business") or {}
    ai = (ev.get("ai") or {}).get("business") or {}
    prompts = ai.get("prompts") or []
    total_named = _int(ai.get("total_named"))
    total_runs_ok = _int(ai.get("total_runs_ok"))
    g = ev.get("google") or {}
    queries = g.get("queries") or []  # 3 category queries, control LAST
    google_found = sum(1 for q in queries if q.get("appears"))

    per_question = [
        {
            "prompt": str(p.get("prompt") or "")[:200],
            "namedIn": _int(p.get("named_in_runs")),
            "runs": _int(p.get("runs_ok")),
        }
        for p in prompts
    ]

    # Winners: the businesses named instead of this one, aggregated
    # from the per-question named lists the builder already cleans
    # for the "Who gets recommended" section (named_clean when the
    # worker recorded it, else the captured named list). Each name
    # counts once per question it was named in; "of" is the number
    # of questions. The business itself is excluded.
    self_name = str(b.get("business") or "").strip().lower()
    counts = {}
    first_seen = {}
    for p in prompts:
        named_list = p.get("named_clean")
        if named_list is None:
            named_list = p.get("named") or []
        seen_here = set()
        for raw in named_list:
            name = str(raw or "").strip()
            key = name.lower()
            if not key or key == self_name or key in seen_here:
                continue
            seen_here.add(key)
            counts[key] = counts.get(key, 0) + 1
            if key not in first_seen:
                first_seen[key] = name
    winners = [
        {"name": first_seen[key], "count": n, "of": len(prompts)}
        for key, n in sorted(counts.items(), key=lambda kv: -kv[1])[:6]
    ]

    # Basics, as structured items, computed from the same captures
    # the builder's basics section is written from (its four checks:
    # own-name, website, reviews and directories, category). Status
    # words are the dashboard's: "pass", "fix", or "unknown" when a
    # capture is missing. Notes are the plain evidence sentences,
    # written here from the numbers, never lifted out of the HTML.
    control = queries[-1] if queries else {}
    website = str(b.get("website") or "").strip()
    control_note = _strip_html(g.get("control_short") or g.get("control_note") or "")
    directory_words = ("yelp", "tripadvisor", "google", "opentable",
                       "facebook", "chamber", "bbb", "yellow pages",
                       "foursquare", "zomato", "thefork")
    on_a_listing = any(
        q.get("appears") and any(
            w in str(t or "").lower() for t in (q.get("tops") or []) for w in directory_words
        )
        for q in queries
    )
    basics = [
        {
            "key": "own-name",
            "label": "Your own name, searched exactly",
            "status": "unknown" if not queries else ("pass" if control.get("appears") else "fix"),
            "note": control_note[:600],
        },
        {
            "key": "website",
            "label": "Your website",
            "status": "pass" if website else "fix",
            "note": (
                f"Your audit request carried {website}." if website else
                "Your audit request carried no website, and none appeared in the searches we ran."
            )[:600],
        },
        {
            "key": "reviews-directories",
            "label": "Reviews and directories",
            "status": "unknown" if not queries else ("pass" if on_a_listing else "fix"),
            "note": (
                "Your business shows up on a review or directory result in the searches we ran."
                if on_a_listing else
                "No review or directory result for your business appeared in the searches we ran."
            ),
        },
        {
            "key": "category",
            "label": "The category conversation",
            "status": "pass" if (total_named > 0 or google_found > 0) else "fix",
            "note": (
                f"Your business was named in {total_named} of {total_runs_ok} AI answers "
                f"and found in {google_found} of {len(queries)} Google searches."
            ),
        },
    ]

    # Market: the runbook figures, printed only under the same
    # threshold the builder prints them under (include_section).
    # Below the threshold the dashboard gets null, never a number
    # the report itself would not print.
    mkt = ev.get("market") or {}
    market = None
    if mkt.get("include_section"):
        market = {
            "found": _int(mkt.get("creators_found")),
            "verified": _int(mkt.get("verified_count")),
            "audience": _int(mkt.get("combined_audience")),
        }

    fixes = []
    for fx in (ev.get("fixes") or [])[:6]:
        title, body = _split_fix(fx)
        fixes.append({"title": title[:200], "body": body[:600]})

    return {
        "named": total_named,
        "runsOk": total_runs_ok,
        "googleFound": google_found,
        "googleSearches": len(queries),
        "winners": winners,
        "perQuestion": per_question,
        "basics": basics,
        "market": market,
        "gap": [_strip_html(s)[:600] for s in (ev.get("gap") or [])[:6]],
        "fixes": fixes,
        "controlNote": _strip_html(g.get("control_note") or "")[:600] or None,
    }
```

Then include the data in the POST body when the argument is given:

```python
body = {"id": args.id, "token": args.token, "fragment": fragment}
if args.data:
    body["data"] = json.loads(args.data)
data = json.dumps(body).encode("utf-8")
```

## 2. The worker step: pass --data

Where the business audit worker builds the report and calls
`post_biz_report.py`, build the JSON from the same evidence dict used
for the fragment and add it to the call:

```python
dash = dash_data_from_evidence(evidence)
cmd += ["--data", json.dumps(dash)]
```

That is the whole patch. No new endpoints, no new credentials, no
change to the fragment, the token flow, or the delivery email.

## Until this lands

Until this ops patch is applied, new audit runs post no `data`, so:

- The dashboard serves the report fragment fallback for those runs
  (the same report HTML the site has always shown).
- The basics view shows its honest pre-breakdown state: no invented
  breakdown, and no basics rows are reconstructed from the report
  HTML. The four structured basics items arrive only with the first
  run posted after this patch lands.

Nothing breaks and nothing is faked in the meantime.
