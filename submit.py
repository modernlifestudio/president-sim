#!/usr/bin/env python3
"""Submit President Sim 1.4.0 (18) to App Review with automatic release.

Usage:
  PYTHONPATH=/workspace python3 submit.py --dry-run
  PYTHONPATH=/workspace python3 submit.py --submit [18 | ASC_BUILD_ID]

Without --submit this is a read-only dry run. Refuses until 1.3.0 is READY_FOR_SALE.
Does not build, upload, modify territories or cancel any review submission.
"""
import argparse
from datetime import datetime, timezone
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, "/workspace")
import asc
import requests

BASE = Path("/workspace/president-sim-1.4.0")
APP = "6846552727"
BUNDLE = "com.modernlifestudio.presidentsim"
VERSION = "1.4.0"
BUILD = "18"
PREVIOUS = "1.3.0"
PROTECTED_SUBMISSIONS = {
    "6853726885",  # App Store in-app event owned by IOS Optimisation
    "2121976c-cef6-4125-ac8b-cabf125e3d64",  # President Sim, 25 Dec 2026
    "7a1c21bc-24ca-4298-b24c-989809e3bf97",  # Prayer Life, 25 Dec 2026
}
STATE = BASE / "submit.state.json"
API = "https://api.appstoreconnect.apple.com"
# Owned by IOS Optimisation: never write metadata for these locales; leave URLs alone everywhere.
IOSOPT_LOCALES = {"en-AU", "en-CA", "de-DE", "ja", "ko"}
WRITABLE_LOCALES = ("en-US", "en-GB")
URL_ATTRS = ("supportUrl", "marketingUrl", "privacyPolicyUrl", "privacyChoicesUrl", "privacyPolicyText")
WHATS_NEW = "Take on free limited-time crisis sets in Debate Night, from the State of the Union to primary and presidential debates, and compare your daily score on Game Center."
LEADERBOARD = "presidentsim_debate_night_daily"
PRODUCT = "com.modernlifestudio.presidentsim.electionnight"
ACHIEVEMENTS = [
    "presidentsim_dynasty_library",
    "presidentsim_dynasty_handover",
    "presidentsim_dynasty_historian",
    "presidentsim_dynasty_both_paths",
    "presidentsim_dynasty_rebuilder",
    "presidentsim_dynasty_four_terms",
]
EDITABLE = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"}
DRY_RUN = True

_original = requests.sessions.Session.request

def _request(self, *args, **kwargs):
    method = str(kwargs.get("method", args[0] if args else "GET")).upper()
    if DRY_RUN and method != "GET":
        raise RuntimeError("Dry run blocked a write request")
    kwargs["timeout"] = 60
    attempts = 4 if method == "GET" else 1
    for i in range(attempts):
        try:
            response = _original(self, *args, **kwargs)
        except (requests.ConnectionError, requests.Timeout):
            if i + 1 == attempts:
                raise
        else:
            if method != "GET" or response.status_code not in (429, 500, 502, 503, 504) or i + 1 == attempts:
                return response
        time.sleep(2 ** i)

requests.sessions.Session.request = _request

def get(path):
    if path.startswith(API + "/v1/"):
        path = path[len(API + "/v1"):]
    elif path.startswith(API + "/"):
        path = path[len(API):]
        # ASC helper prefixes /v1; use v2 directly.
        for i in range(4):
            try:
                r = requests.get(API + path[3:] if path.startswith("/v1") else API + path, headers=asc.h())
                if r.status_code < 300:
                    return r.json() if r.text else {}
                raise RuntimeError(f"GET {path}: {r.status_code} {r.text}")
            except RuntimeError:
                raise
        raise RuntimeError(f"GET {path} failed")
    d = asc.get(path)
    if not isinstance(d, dict) or d.get("errors"):
        raise RuntimeError(f"GET {path}: {json.dumps(d)}")
    return d

def listing(path):
    result = []
    while path:
        d = get(path)
        data = d.get("data") or []
        result.extend(data if isinstance(data, list) else [data])
        path = (d.get("links") or {}).get("next")
    return result

WRITABLE_IDS = set()

def write(method, path, data):
    if DRY_RUN:
        raise RuntimeError("Dry run blocked a write request")
    payload = json.dumps(data)
    if any(f'"{k}"' in payload for k in URL_ATTRS):
        raise RuntimeError(f"Refusing to write support, marketing or privacy URLs: {method} {path}")
    if any(p in path or p in payload for p in PROTECTED_SUBMISSIONS):
        raise RuntimeError("Refusing to modify a protected submission")
    require_previous()
    d = data.get("data") or {}
    attrs = d.get("attributes") or {}
    allowed = False
    if method == "POST" and path == "/appStoreVersions":
        allowed = set(attrs) <= {"platform", "versionString", "releaseType", "copyright"} and attrs.get("versionString") == VERSION and attrs.get("releaseType") == "AFTER_APPROVAL"
    elif method == "PATCH" and re.fullmatch(r"/appStoreVersions/[^/]+", path):
        allowed = path.split("/")[2] in WRITABLE_IDS and attrs == {"releaseType": "AFTER_APPROVAL"}
    elif method == "PATCH" and re.fullmatch(r"/appStoreVersions/[^/]+/relationships/build", path):
        allowed = path.split("/")[2] in WRITABLE_IDS
    elif method == "PATCH" and re.fullmatch(r"/appStoreVersionLocalizations/[^/]+", path):
        ident = path.split("/")[2]
        loc = get(path)["data"]["attributes"].get("locale")
        allowed = (
            ident in WRITABLE_IDS
            and loc in WRITABLE_LOCALES and loc not in IOSOPT_LOCALES
            and set(attrs) == {"whatsNew"}
        )
    elif method == "POST" and path == "/reviewSubmissions":
        allowed = attrs == {"platform": "IOS"}
    elif method == "POST" and path == "/reviewSubmissionItems":
        rels = d.get("relationships") or {}
        owner = ((rels.get("reviewSubmission") or {}).get("data") or {}).get("id")
        allowed = owner in WRITABLE_IDS and len(rels) == 2 and bool(set(rels) - {"reviewSubmission"} <= {
            "appStoreVersion", "inAppPurchaseVersion", "gameCenterLeaderboardVersion", "gameCenterAchievementVersion"})
    elif method == "PATCH" and re.fullmatch(r"/reviewSubmissions/[^/]+", path):
        allowed = path.split("/")[2] in WRITABLE_IDS and attrs == {"submitted": True}
    if not allowed:
        raise RuntimeError(f"Refusing disallowed App Store Connect write: {method} {path}")
    for i in range(4):
        code, body = asc.send(method, path, data)
        if code == 429 and i < 3:
            time.sleep(2 ** i)
            continue
        if not 200 <= code < 300:
            raise RuntimeError(f"{method} {path}: {code} {json.dumps(body)}")
        return body

def rel(kind, ident):
    return {"data": {"type": kind, "id": ident}}

def patch(kind, ident, attrs):
    return write("PATCH", f"/{kind}/{ident}", {"data": {"type": kind, "id": ident, "attributes": attrs}})

def create(kind, attrs, parent_kind, parent_name, parent_id):
    return write("POST", f"/{kind}", {"data": {
        "type": kind,
        "attributes": attrs,
        "relationships": {parent_name: rel(parent_kind, parent_id)},
    }})["data"]

def by_locale(path):
    return {l["attributes"]["locale"]: l for l in listing(path)}

def territories():
    availability = get(f"/apps/{APP}/appAvailabilityV2").get("data")
    if not availability:
        raise RuntimeError("Could not read app availability")
    rows = listing(f"{API}/v2/appAvailabilities/{availability['id']}/territoryAvailabilities?include=territory&limit=200")
    result = {}
    for row in rows:
        territory = (((row.get("relationships") or {}).get("territory") or {}).get("data") or {}).get("id")
        if not territory:
            territory = get(f"/territoryAvailabilities/{row['id']}/territory")["data"]["id"]
        result[territory] = bool(row["attributes"].get("available"))
    if "CHN" not in result:
        raise RuntimeError("China availability could not be verified")
    if result["CHN"]:
        raise RuntimeError("China availability is unexpectedly enabled; stopping without changing territories")
    return result

REVIEW_KEYS = ("appStoreVersion", "inAppPurchaseVersion", "gameCenterLeaderboardVersion", "gameCenterAchievementVersion")

def submission_items(sid):
    items = listing(f"/reviewSubmissions/{sid}/items?include={','.join(REVIEW_KEYS)}&limit=200")
    result = []
    for item in items:
        found = []
        for key, value in (item.get("relationships") or {}).items():
            data = (value or {}).get("data")
            if key != "reviewSubmission" and isinstance(data, dict) and data.get("id"):
                found.append((key, data["type"], data["id"]))
        if len(found) != 1:
            # Other submissions may contain custom product pages or other item types.
            # Treat those as unexpected if they appear in this release's submission.
            found = [("other", "reviewSubmissionItems", item["id"])]
        result.append(found[0])
    return result

def save_state(state):
    if DRY_RUN:
        raise RuntimeError("Dry run blocked a local state write")
    BASE.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2))
    tmp.replace(STATE)

def versions_list():
    return listing(f"/apps/{APP}/appStoreVersions?filter[platform]=IOS&limit=200")

def previous_problem(versions=None):
    versions = versions_list() if versions is None else versions
    previous = next((v for v in versions if v["attributes"]["versionString"] == PREVIOUS), None)
    if not previous:
        return f"previous version {PREVIOUS} was not found; it must be READY_FOR_SALE"
    state = previous["attributes"].get("appStoreState")
    if state != "READY_FOR_SALE":
        return f"previous version {PREVIOUS} ({previous['id']}) is {state}, not READY_FOR_SALE"
    return None

def require_previous():
    problem = previous_problem()
    if problem:
        raise RuntimeError("Refusing to submit: " + problem)

def game_center_plan(existing=()):
    """Read Legacy Game Center items; only attach existing ones to this review."""
    detail = get(f"/apps/{APP}/gameCenterDetail").get("data")
    if not detail:
        raise RuntimeError("Game Center is not enabled for this app")
    plan, blockers = [], []
    present = {(key, ident) for key, _, ident in existing}
    for kind, wanted, key in (
        ("gameCenterLeaderboards", [LEADERBOARD, "presidentsim_head_to_head", "presidentsim_dynasty_score"], "gameCenterLeaderboardVersion"),
        ("gameCenterAchievements", ACHIEVEMENTS, "gameCenterAchievementVersion"),
    ):
        rows = listing(f"/gameCenterDetails/{detail['id']}/{kind}?limit=200")
        by_id = {x["attributes"]["vendorIdentifier"]: x for x in rows}
        for vendor in wanted:
            row = by_id.get(vendor)
            if not row:
                blockers.append(f"Game Center {vendor} has not been created")
                continue
            if row["attributes"].get("archived"):
                blockers.append(f"Game Center {vendor} is archived")
                continue
            if vendor == LEADERBOARD:
                a = row["attributes"]
                start = a.get("recurrenceStartDate")
                events = json.loads((Path(__file__).resolve().parent / "src/content/debateNight.json").read_text())["events"]
                first = min(e["startUtc"] for e in events)
                parse = lambda x: datetime.fromisoformat(x.replace("Z", "+00:00")).astimezone(timezone.utc)
                if (a.get("recurrenceDuration") != "PT24H" or a.get("recurrenceRule") != "FREQ=DAILY;INTERVAL=1"
                        or not start or parse(start) > parse(first)
                        or parse(start).strftime("%H:%M:%S") != "00:00:00"):
                    blockers.append(f"Game Center {vendor} does not have the expected daily UTC reset")
                    continue
            vs = listing(f"{API}/v2/{kind}/{row['id']}/versions?limit=200")
            v = max(vs, key=lambda x: (x.get("attributes") or {}).get("version") or 0) if vs else None
            if not v:
                blockers.append(f"Game Center {vendor} has no reviewable version")
                continue
            state = v["attributes"].get("state")
            if (key, v["id"]) in present:
                plan.append((key, v["type"], v["id"], vendor))
            elif state in ("LIVE", "ACCEPTED"):
                print(f"Game Center {vendor}: already {state}")
            elif state in ("PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW", "REJECTED", "DEVELOPER_REJECTED"):
                plan.append((key, v["type"], v["id"], vendor))
            else:
                blockers.append(f"Game Center {vendor} is {state} and is not part of this review submission")
    return plan, blockers

def purchase_plan(existing=()):
    """Read the Election Night purchase and attach it to review without editing it."""
    rows = listing(f"/apps/{APP}/inAppPurchasesV2?limit=200")
    iap = next((x for x in rows if x["attributes"].get("productId") == PRODUCT), None)
    if not iap:
        return [], ["Election Night purchase has not been created"]
    a = iap["attributes"]
    if a.get("inAppPurchaseType") != "NON_CONSUMABLE" or a.get("familySharable"):
        return [], ["Election Night purchase has unexpected settings"]
    iid = iap["id"]
    av = get(f"{API}/v2/inAppPurchases/{iid}/inAppPurchaseAvailability").get("data")
    if not av:
        return [], ["Election Night purchase availability is missing"]
    ts = {x["id"] for x in listing(f"/inAppPurchaseAvailabilities/{av['id']}/availableTerritories?limit=200")}
    blockers = []
    if "CHN" in ts or not {"USA", "GBR"} <= ts:
        blockers.append("Election Night purchase availability is incorrect")
    schedule = get(f"{API}/v2/inAppPurchases/{iid}/iapPriceSchedule").get("data")
    prices = {}
    if schedule:
        d = get(f"/inAppPurchasePriceSchedules/{schedule['id']}/manualPrices?include=inAppPurchasePricePoint,territory&limit=200")
        included = {(x["type"], x["id"]): x for x in d.get("included") or []}
        for row in d.get("data") or []:
            rels = row.get("relationships") or {}
            point_id = ((rels.get("inAppPurchasePricePoint") or {}).get("data") or {}).get("id")
            territory = ((rels.get("territory") or {}).get("data") or {}).get("id")
            point = included.get(("inAppPurchasePricePoints", point_id))
            if point_id and not point:
                point = get(f"/inAppPurchasePricePoints/{point_id}")["data"]
            if point_id and not territory:
                territory = get(f"/inAppPurchasePricePoints/{point_id}/territory")["data"]["id"]
            if point:
                prices[territory] = str(point["attributes"].get("customerPrice"))
    if prices != {"USA": "0.99", "GBR": "0.99"}:
        blockers.append("Election Night purchase prices are not $0.99 and £0.99")
    if a.get("state") == "APPROVED":
        print("Election Night purchase: already APPROVED")
        return [], blockers

    versions = listing(f"{API}/v2/inAppPurchases/{iid}/versions?limit=200")
    v = max(versions, key=lambda x: (x.get("attributes") or {}).get("version") or 0) if versions else None
    if not v:
        return [], blockers + ["Election Night purchase has no reviewable version"]
    state = v["attributes"].get("state")
    present = {(key, ident) for key, _, ident in existing}
    if ("inAppPurchaseVersion", v["id"]) in present or (
        a.get("state") in ("READY_TO_SUBMIT", "REJECTED", "DEVELOPER_REJECTED")
        and state in ("PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW", "REJECTED", "DEVELOPER_REJECTED")
    ):
        return [("inAppPurchaseVersion", "inAppPurchaseVersions", v["id"], PRODUCT)], blockers
    return [], blockers + [f"Election Night purchase is {a.get('state')}, not ready for review"]

def review_plan(existing=()):
    plan, blockers = game_center_plan(existing)
    purchase, purchase_blockers = purchase_plan(existing)
    return plan + purchase, blockers + purchase_blockers

def find_build(given):
    builds = listing(
        f"/builds?filter[app]={APP}&filter[version]={BUILD}"
        f"&filter[preReleaseVersion.version]={VERSION}"
        "&filter[preReleaseVersion.platform]=IOS&limit=20"
    )
    if len(builds) > 1:
        raise RuntimeError("Multiple builds matched 1.4.0 (18)")
    build = builds[0] if builds else None
    if build:
        pre = get(f"/builds/{build['id']}/preReleaseVersion")["data"]["attributes"]
        if pre.get("version") != VERSION or pre.get("platform") != "IOS" or build["attributes"].get("version") != BUILD:
            raise RuntimeError("Build does not match iOS 1.4.0 (18)")
        if given not in (BUILD, build["id"]):
            raise RuntimeError("The given build is not 1.4.0 (18)")
    elif given != BUILD:
        raise RuntimeError("The given build was not found; only 1.4.0 (18) can be submitted")
    return build

def build_problem(b):
    if not b:
        return "no build 18 for iOS 1.4.0 was found"
    a = b["attributes"]
    if a.get("processingState") != "VALID":
        return f"build 18 is {a.get('processingState')}, not VALID"
    if a.get("expired"):
        return "build 18 has expired"
    if a.get("buildAudienceType") not in (None, "APP_STORE_ELIGIBLE"):
        return "build 18 is not eligible for the App Store"
    if a.get("usesNonExemptEncryption") is True:
        return "build 18 unexpectedly uses non-exempt encryption"
    return None

def select_info(infos, editable_only=False):
    for i in infos:
        a = i["attributes"]
        if a.get("state") in EDITABLE or a.get("appStoreState") in EDITABLE:
            return i
    if editable_only:
        return None
    return next((i for i in infos if i["attributes"].get("appStoreState") == "READY_FOR_SALE"), infos[0] if infos else None)

def main():
    global DRY_RUN
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("build", nargs="?", default=BUILD, help="Build number 18 or its App Store Connect build ID")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Read and validate only; make no changes (default)")
    mode.add_argument("--submit", action="store_true", help="Submit to App Review with automatic release")
    parser.add_argument("--wait-for-previous", type=int, default=0, metavar="SECONDS",
                        help="With --submit, wait up to this long for 1.3.0 to become live")
    parser.add_argument("--wait", type=int, default=0, metavar="SECONDS", help="Wait for Apple to finish processing the build")
    args = parser.parse_args()
    DRY_RUN = not args.submit

    app = get(f"/apps/{APP}")["data"]
    if app["attributes"]["bundleId"] != BUNDLE:
        raise RuntimeError("Unexpected app bundle identifier")
    versions = versions_list()
    if not DRY_RUN and args.wait_for_previous > 0:
        previous_deadline = time.time() + args.wait_for_previous
        while previous_problem(versions) and time.time() < previous_deadline:
            print(previous_problem(versions) + "; waiting...", flush=True)
            time.sleep(min(60, max(1, previous_deadline - time.time())))
            versions = versions_list()
    if not DRY_RUN:
        require_problem = previous_problem(versions)
        if require_problem:
            raise RuntimeError("Refusing to submit: " + require_problem)

    deadline = time.time() + args.wait
    while True:
        build = find_build(args.build)
        status = build["attributes"].get("processingState") if build else "NOT_FOUND"
        if status in ("VALID", "FAILED", "INVALID") or time.time() >= deadline:
            break
        print(f"Build {VERSION} ({BUILD}): {status}; waiting...", flush=True)
        time.sleep(min(30, max(1, deadline - time.time())))

    if not DRY_RUN:
        require_previous()
    versions = versions_list()
    previous = next((v for v in versions if v["attributes"]["versionString"] == PREVIOUS), None)
    current = next((v for v in versions if v["attributes"]["versionString"] == VERSION), None)
    if not previous and not DRY_RUN:
        raise RuntimeError(f"Previous version {PREVIOUS} not found")
    # For a dry run before 1.3.0 exists, show current metadata without treating it as 1.3.0.
    source = current or previous or (versions[0] if versions else None)
    if not source:
        raise RuntimeError("No existing App Store version found")
    source_locs = by_locale(f"/appStoreVersions/{source['id']}/appStoreVersionLocalizations?limit=200")

    before = territories()
    print(f"Territories verified: {sum(before.values())} available; China (CHN) off.")
    submissions = listing(f"/apps/{APP}/reviewSubmissions?filter[platform]=IOS&limit=200")
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    own = state.get("submission") if current and state.get("version") == current["id"] else None
    if own in PROTECTED_SUBMISSIONS:
        own = None

    problem = build_problem(build)
    blockers = [x for x in (previous_problem(versions), problem) if x]
    open_submissions = []
    existing = []
    for s in submissions:
        st = s["attributes"].get("state")
        if current and s["id"] not in PROTECTED_SUBMISSIONS and st in ("WAITING_FOR_REVIEW", "IN_REVIEW", "COMPLETING", "COMPLETE"):
            items = submission_items(s["id"])
            if any(key == "appStoreVersion" and ident == current["id"] for key, _, ident in items):
                attached = get(f"/appStoreVersions/{current['id']}/build").get("data")
                if not build or not attached or attached["id"] != build["id"] or current["attributes"].get("releaseType") != "AFTER_APPROVAL":
                    raise RuntimeError(f"Version {VERSION} is already submitted, but its build or release type differs")
                print(f"Already submitted. Review submission ID: {s['id']}")
                return
        if st not in ("COMPLETE", "COMPLETING"):
            open_submissions.append(s)
            ours = s["id"] == own and s["id"] not in PROTECTED_SUBMISSIONS and st == "READY_FOR_REVIEW"
            if ours:
                existing = submission_items(s["id"])
            else:
                blockers.append(f"another review submission is open: {s['id']} ({st})")

    if current:
        if current["attributes"].get("appStoreState") not in EDITABLE:
            blockers.append(f"version {VERSION} is not editable: {current['attributes'].get('appStoreState')}")
    else:
        conflicts = [v["attributes"]["versionString"] for v in versions if v["attributes"].get("appStoreState") in EDITABLE]
        if conflicts:
            blockers.append("another editable App Store version exists: " + ", ".join(conflicts))

    required_locales = set(source_locs) | set(WRITABLE_LOCALES) | IOSOPT_LOCALES
    for loc in sorted(required_locales):
        if loc not in source_locs:
            blockers.append(f"store localization {loc} is missing")
    plan, gc_blockers = review_plan(existing)
    blockers.extend(gc_blockers)

    def planned(vid):
        return {("appStoreVersion", vid)} | {(key, ident) for key, _, ident, _ in plan}

    def check_items(items, vid):
        wanted = planned(vid)
        for key, _, ident in items:
            if (key, ident) not in wanted:
                raise RuntimeError(f"Review submission contains an unexpected item: {key} {ident}")

    if current and existing:
        check_items(existing, current["id"])

    if DRY_RUN:
        print(f"Previous version {PREVIOUS}: {previous['attributes'].get('appStoreState') if previous else 'NOT_FOUND'}")
        print(f"Build {VERSION} ({BUILD}): {status}")
        print(f"Existing {VERSION} version:", current["id"] if current else f"none; would create {VERSION}")
        print(f"Current localization metadata read from version {source['attributes']['versionString']}.")
        for loc in sorted(required_locales):
            if loc in WRITABLE_LOCALES and loc not in IOSOPT_LOCALES:
                print(f"{loc}: preserve keywords; set What's New: {WHATS_NEW}")
            elif loc in IOSOPT_LOCALES:
                print(f"{loc}: skipped; managed by IOS Optimisation (keywords and What's New unchanged)")
            else:
                print(f"{loc}: unchanged")
        for key, _, _, vendor in plan:
            label = "in-app purchase" if key == "inAppPurchaseVersion" else "Game Center item"
            print(f"Would include existing {label} {vendor} in this review.")
        print(f"Would attach build {BUILD} and set releaseType AFTER_APPROVAL, then submit for review.")
        for s in open_submissions:
            label = " (protected submission; leave alone)" if s["id"] in PROTECTED_SUBMISSIONS else ""
            print("Open review submission:", s["id"], s["attributes"].get("state"), label)
        for b in blockers:
            print("Would refuse to submit:", b)
        print("URLs: supportUrl, marketingUrl and privacyPolicyUrl are never written on any locale.")
        print("In-app purchase and Game Center localisations are never created, edited or deleted.")
        print("Dry run complete; no changes made.")
        return

    if blockers:
        raise RuntimeError("Refusing to submit: " + "; ".join(str(b) for b in blockers))

    if not current:
        attrs = {"platform": "IOS", "versionString": VERSION, "releaseType": "AFTER_APPROVAL"}
        if previous["attributes"].get("copyright"):
            attrs["copyright"] = previous["attributes"]["copyright"]
        current = create("appStoreVersions", attrs, "apps", "app", APP)
    vid = current["id"]
    WRITABLE_IDS.add(vid)
    print("App Store version:", VERSION, vid, flush=True)
    patch("appStoreVersions", vid, {"releaseType": "AFTER_APPROVAL"})

    current_locs = by_locale(f"/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=200")
    missing = required_locales - set(current_locs)
    if missing:
        raise RuntimeError("New version is missing inherited localizations: " + ", ".join(sorted(missing)))
    preserved = {
        loc: {k: v for k, v in l["attributes"].items() if not (k == "whatsNew" and loc in WRITABLE_LOCALES)}
        for loc, l in current_locs.items()
    }
    for loc in WRITABLE_LOCALES:
        l = current_locs[loc]
        WRITABLE_IDS.add(l["id"])
        if l["attributes"].get("whatsNew") != WHATS_NEW:
            patch("appStoreVersionLocalizations", l["id"], {"whatsNew": WHATS_NEW})

    fresh = find_build(args.build)
    problem = build_problem(fresh)
    if problem:
        raise RuntimeError("Refusing to submit: " + problem)
    write("PATCH", f"/appStoreVersions/{vid}/relationships/build", rel("builds", fresh["id"]))

    def verify():
        require_previous()
        verified = get(f"/appStoreVersions/{vid}")["data"]["attributes"]
        attached = get(f"/appStoreVersions/{vid}/build").get("data")
        if verified.get("releaseType") != "AFTER_APPROVAL" or not attached or attached["id"] != fresh["id"]:
            raise RuntimeError("Version verification failed before review submission")
        final_locs = by_locale(f"/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=200")
        for loc, old in preserved.items():
            a = final_locs.get(loc, {}).get("attributes", {})
            if loc not in final_locs:
                raise RuntimeError(f"Localization missing for {loc}")
            for k, v in old.items():
                if a.get(k) != v:
                    raise RuntimeError(f"Preserved metadata changed for {loc}: {k}")
            if loc in WRITABLE_LOCALES and a.get("whatsNew") != WHATS_NEW:
                raise RuntimeError(f"Metadata verification failed for {loc}")
        if territories() != before:
            raise RuntimeError("Territory availability changed unexpectedly; stopping before review submission")
        problem = build_problem(find_build(args.build))
        if problem:
            raise RuntimeError("Refusing to submit: " + problem)

    verify()
    latest_submissions = listing(f"/apps/{APP}/reviewSubmissions?filter[platform]=IOS&limit=200")
    for s in latest_submissions:
        st = s["attributes"].get("state")
        ours = s["id"] == own and s["id"] not in PROTECTED_SUBMISSIONS and st == "READY_FOR_REVIEW"
        if st not in ("COMPLETE", "COMPLETING") and not ours:
            raise RuntimeError(f"Refusing to submit: another review submission is open: {s['id']} ({st})")

    sid = None
    if own and any(s["id"] == own and s["attributes"].get("state") == "READY_FOR_REVIEW" for s in latest_submissions):
        sid = own
    if not sid:
        sid = create("reviewSubmissions", {"platform": "IOS"}, "apps", "app", APP)["id"]
        save_state({"version": vid, "submission": sid})
    WRITABLE_IDS.add(sid)
    print("Review submission ID:", sid, flush=True)

    items = submission_items(sid)
    check_items(items, vid)
    present = {(key, ident) for key, _, ident in items}
    wanted = [("appStoreVersion", "appStoreVersions", vid)] + [(key, kind, ident) for key, kind, ident, _ in plan]
    for key, kind, ident in wanted:
        if (key, ident) not in present:
            write("POST", "/reviewSubmissionItems", {"data": {
                "type": "reviewSubmissionItems",
                "relationships": {
                    "reviewSubmission": rel("reviewSubmissions", sid),
                    key: rel(kind, ident),
                },
            }})
    final_items = submission_items(sid)
    check_items(final_items, vid)
    if {(key, ident) for key, _, ident in final_items} != planned(vid):
        raise RuntimeError("Review submission is missing required items")

    verify()
    final_plan, final_blockers = review_plan(final_items)
    if final_blockers:
        raise RuntimeError("Refusing to submit: " + "; ".join(final_blockers))
    patch("reviewSubmissions", sid, {"submitted": True})
    submitted = get(f"/reviewSubmissions/{sid}")["data"]["attributes"].get("state")
    if submitted not in ("WAITING_FOR_REVIEW", "IN_REVIEW", "COMPLETE"):
        raise RuntimeError(f"Review submission {sid} has unexpected state: {submitted}")
    if territories() != before:
        raise RuntimeError(f"Review submission {sid} was sent, but territory availability changed")
    print(f"Submitted {VERSION} ({BUILD}); state={submitted}; releaseType=AFTER_APPROVAL")
    print(sid)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        print("No existing unrelated review submission was modified.", file=sys.stderr)
        sys.exit(1)
