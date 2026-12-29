#!/usr/bin/env python3
"""Create President Sim 1.3.0 Election Night purchase and Head-to-Head leaderboard.

  python3 asc_create.py --dry-run
  python3 asc_create.py --create --review-screenshot /workspace/president-sim-1.3.0/assets/election-night-review.png

Existing items and localizations are never edited. Existing mismatched prices
or availability stop the script. Does not build or submit.
"""
import argparse
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_gc as g

PRODUCT = "com.modernlifestudio.presidentsim.electionnight"
TEXT = {
    "en-US": ("Election Night", "Pass-the-phone campaigns for 2 to 4 players"),
    "de-DE": ("Wahlnacht", "Wahlkampf für 2 bis 4 Spieler"),
    "ja": ("選挙の夜", "2～4人で楽しむ大統領選挙キャンペーン"),
    "ko": ("선거의 밤", "2~4명이 함께하는 대선 캠페인"),
}
LEADERBOARD = {
    "id": "presidentsim_head_to_head",
    "name": "Head-to-Head Score",
    "motif": "dynasty",
    "text": {
        "en-US": ("Head-to-Head Score", "points", "point"),
        "de-DE": ("Direktvergleich", "Punkte", "Punkt"),
        "ja": ("1対1の対決スコア", "ポイント", "ポイント"),
        "ko": ("1대1 대결 점수", "점", "점"),
    },
}

base_guard = g.guard
base_motif = g.motif


def guard(method, path, body):
    d = body.get("data") or {}
    kind = d.get("type")
    attrs = d.get("attributes") or {}
    if method == "POST" and kind == "inAppPurchases":
        if attrs.get("productId") == PRODUCT and attrs.get("inAppPurchaseType") == "NON_CONSUMABLE" and g.parent_id(d, "app") == g.APP:
            return
    elif method == "POST" and kind in ("inAppPurchaseLocalizations", "inAppPurchaseAppReviewScreenshots", "inAppPurchaseAppStoreReviewScreenshots"):
        p = g.parent_id(d, "inAppPurchaseV2")
        if p and p in iap_ids:
            return
    elif method == "POST" and kind in ("inAppPurchasePriceSchedules", "inAppPurchaseAvailabilities"):
        p = g.parent_id(d, "inAppPurchase")
        if p and p in iap_ids:
            if kind == "inAppPurchaseAvailabilities":
                ts = d["relationships"]["availableTerritories"]["data"]
                if any(t["id"] == "CHN" for t in ts) or attrs.get("availableInNewTerritories") is not False:
                    raise RuntimeError("Refusing incorrect purchase availability")
            return
    elif method == "PATCH" and kind == "inAppPurchaseAppStoreReviewScreenshots" and d.get("id") in g.CREATED.get(kind, set()):
        return
    return base_guard(method, path, body)


def duel(draw, name):
    if name != "duel":
        return base_motif(draw, name)
    for cx, color in ((350, g.CREAM), (674, g.GOLD)):
        draw.ellipse((cx - 80, 300, cx + 80, 460), fill=color)
        draw.rounded_rectangle((cx - 120, 660, cx + 120, 735), radius=8, fill=color)
        draw.polygon([(cx - 100, 490), (cx + 100, 490), (cx + 80, 660), (cx - 80, 660)], fill=color)
    g.star(draw, 512, 540, 62, g.RED)


iap_ids = set()
g.guard = guard
g.motif = duel
LEADERBOARD["motif"] = "duel"
g.ITEMS = [("gameCenterLeaderboards", LEADERBOARD)]
g.NEW_IDS = {LEADERBOARD["id"]}
g.ACHIEVEMENTS = []
g.ASSETS = Path("/workspace/president-sim-1.3.0/assets/game-center")


def related(obj, name):
    return (((obj or {}).get("relationships") or {}).get(name) or {}).get("data") or {}


def find_iap():
    rows = [x for x in g.listing(f"/apps/{g.APP}/inAppPurchasesV2?limit=200")
            if x["attributes"].get("productId") == PRODUCT]
    if len(rows) > 1:
        raise RuntimeError("Multiple Election Night purchases found")
    return rows[0] if rows else None


def desired():
    av = g.get(f"/apps/{g.APP}/appAvailabilityV2")["data"]
    rows = g.listing(f"{g.API}/v2/appAvailabilities/{av['id']}/territoryAvailabilities?include=territory&limit=200")
    result = {}
    for row in rows:
        t = related(row, "territory").get("id")
        if not t:
            t = g.get(f"/territoryAvailabilities/{row['id']}/territory")["data"]["id"]
        result[t] = bool(row["attributes"].get("available"))
    if "CHN" not in result or result["CHN"]:
        raise RuntimeError("China must be verified as unavailable")
    wanted = sorted(t for t, yes in result.items() if yes and t != "CHN")
    if "USA" not in wanted or "GBR" not in wanted:
        raise RuntimeError("The app must be available in the US and UK")
    return wanted


def prices(iid):
    from decimal import Decimal
    schedule = g.one(f"/v2/inAppPurchases/{iid}/iapPriceSchedule")
    if not schedule:
        return None
    base = g.one(f"/inAppPurchasePriceSchedules/{schedule['id']}/baseTerritory")
    manual = {}
    path = f"/inAppPurchasePriceSchedules/{schedule['id']}/manualPrices?include=inAppPurchasePricePoint,territory&limit=200"
    while path:
        d = g.get(path)
        inc = {(x["type"], x["id"]): x for x in d.get("included") or []}
        for row in d.get("data") or []:
            point = related(row, "inAppPurchasePricePoint").get("id")
            t = related(row, "territory").get("id")
            p = inc.get(("inAppPurchasePricePoints", point))
            if not p and point:
                p = g.get(f"/inAppPurchasePricePoints/{point}")["data"]
            if not t and point:
                t = g.get(f"/inAppPurchasePricePoints/{point}/territory")["data"]["id"]
            manual[t] = str(Decimal(str(p["attributes"]["customerPrice"]))) if p else None
            a = row.get("attributes") or {}
            if a.get("startDate") or a.get("endDate"):
                manual["scheduled"] = True
        path = (d.get("links") or {}).get("next")
    if not manual:
        # Apple returns an empty schedule before any price has been set.
        return None
    return {"base": base["id"] if base else None, "manual": manual}


def availability(iid):
    av = g.one(f"/v2/inAppPurchases/{iid}/inAppPurchaseAvailability")
    if not av:
        return None
    rows = g.listing(f"/inAppPurchaseAvailabilities/{av['id']}/availableTerritories?limit=200")
    return {"territories": sorted(x["id"] for x in rows),
            "future": bool(av.get("attributes", {}).get("availableInNewTerritories"))}


def point(iid, territory):
    from decimal import Decimal
    for p in g.listing(f"/v2/inAppPurchases/{iid}/pricePoints?filter[territory]={territory}&limit=200"):
        if Decimal(str(p["attributes"]["customerPrice"])) == Decimal("0.99"):
            return p["id"]
    raise RuntimeError(f"No 0.99 price point for {territory}")


def local(name):
    return "$" + "{" + name + "}"


def verify_iap(report_only=False):
    import json
    wanted = desired()
    iap = find_iap()
    if not iap:
        raise RuntimeError("Election Night purchase is missing")
    iid = iap["id"]
    a = g.get(f"/v2/inAppPurchases/{iid}")["data"]["attributes"]
    locs = {x["attributes"]["locale"]: x for x in g.listing(f"/v2/inAppPurchases/{iid}/inAppPurchaseLocalizations?limit=200")}
    pr, av = prices(iid), availability(iid)
    shot = None
    for _ in range(10):
        shot = g.one(f"/v2/inAppPurchases/{iid}/appStoreReviewScreenshot")
        if g.asset_state(shot) == "COMPLETE":
            break
        time.sleep(3)
    problems = []
    if a.get("productId") != PRODUCT or a.get("inAppPurchaseType") != "NON_CONSUMABLE" or a.get("familySharable"):
        problems.append("Unexpected purchase attributes")
    for loc, (name, desc) in TEXT.items():
        la = locs.get(loc, {}).get("attributes", {})
        if (la.get("name"), la.get("description")) != (name, desc):
            problems.append(f"Missing or different localization: {loc}")
    if not pr or pr["base"] != "USA" or set(pr["manual"]) != {"USA", "GBR"} or any(pr["manual"][t] not in ("0.99",) for t in pr["manual"]):
        problems.append("Prices differ from $0.99 and £0.99")
    if not av or av["territories"] != wanted or av["future"] or "CHN" in av["territories"]:
        problems.append("Availability differs")
    if g.asset_state(shot) != "COMPLETE":
        problems.append("Review screenshot is not complete")
    print(json.dumps({"purchase": iid, "productId": PRODUCT, "state": a.get("state"),
                      "localizations": {k: v["id"] for k, v in locs.items()}, "prices": pr,
                      "availableTerritories": len(av["territories"]) if av else 0,
                      "china": bool(av and "CHN" in av["territories"]),
                      "screenshot": {"id": shot["id"], "state": g.asset_state(shot)} if shot else None,
                      "problems": problems}, indent=2))
    if problems:
        raise RuntimeError("Election Night read-back found problems")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--create", action="store_true")
    parser.add_argument("--review-screenshot", type=Path, default=Path("/workspace/president-sim-1.3.0/assets/election-night-review.png"))
    args = parser.parse_args()
    g.DRY_RUN = not args.create
    app = g.get(f"/apps/{g.APP}")["data"]
    if app["attributes"]["bundleId"] != g.BUNDLE:
        raise RuntimeError("Unexpected app bundle identifier")
    wanted = desired()
    iap = find_iap()

    import hashlib, io
    from PIL import Image
    image = None
    if args.review_screenshot.is_file():
        data = args.review_screenshot.read_bytes()
        with Image.open(io.BytesIO(data)) as im:
            if im.format != "PNG":
                raise RuntimeError("Review screenshot must be a PNG")
            im.verify()
        image = {"path": args.review_screenshot, "data": data, "md5": hashlib.md5(data).hexdigest()}
    elif args.create:
        raise RuntimeError(f"Review screenshot not found: {args.review_screenshot}")
    for loc, (name, desc) in TEXT.items():
        if len(name) > 30 or len(desc) > 45:
            raise RuntimeError(f"Purchase text too long for {loc}")

    print(f"{PRODUCT}: {'exists ' + iap['id'] if iap else 'missing; will create'}")
    print(f"Non-consumable; $0.99 USA, £0.99 GBR; {len(wanted)} territories; China off.")
    if iap:
        iid = iap["id"]
        a = iap["attributes"]
        if a.get("inAppPurchaseType") != "NON_CONSUMABLE" or a.get("familySharable"):
            raise RuntimeError("Existing Election Night purchase has unexpected settings")
        pr, av = prices(iid), availability(iid)
        if pr and (pr["base"] != "USA" or pr["manual"] != {"USA": "0.99", "GBR": "0.99"}):
            raise RuntimeError("Existing purchase price differs; leaving it unchanged")
        if av and (av["territories"] != wanted or av["future"]):
            raise RuntimeError("Existing purchase availability differs; leaving it unchanged")

    if not args.create:
        print("Would add missing localizations:", ", ".join(TEXT))
        print("Would set missing prices and availability, and upload:", args.review_screenshot, "(present)" if image else "(not present)")
        sys.argv = [sys.argv[0], "--dry-run"]
        g.main()
        return

    if not iap:
        iap = g.create("/v2/inAppPurchases", "inAppPurchases", {
            "name": "Election Night Party Mode", "productId": PRODUCT,
            "inAppPurchaseType": "NON_CONSUMABLE", "familySharable": False,
            "reviewNote": "One-time non-consumable purchase. Open Play with friends from the title screen, then Election Night. After the free first round, this unlocks all four rounds and the election results.",
        }, {"app": g.rel("apps", g.APP)})
        print("Created purchase:", iap["id"])
    iid = iap["id"]
    iap_ids.add(iid)

    locs = {x["attributes"]["locale"]: x for x in g.listing(f"/v2/inAppPurchases/{iid}/inAppPurchaseLocalizations?limit=200")}
    for loc, (name, desc) in TEXT.items():
        if loc not in locs:
            g.create("/inAppPurchaseLocalizations", "inAppPurchaseLocalizations",
                     {"locale": loc, "name": name, "description": desc},
                     {"inAppPurchaseV2": g.rel("inAppPurchases", iid)})
    if not availability(iid):
        g.create("/inAppPurchaseAvailabilities", "inAppPurchaseAvailabilities",
                 {"availableInNewTerritories": False},
                 {"inAppPurchase": g.rel("inAppPurchases", iid),
                  "availableTerritories": {"data": [{"type": "territories", "id": t} for t in wanted]}})
    if not prices(iid):
        included, links = [], []
        for key, territory in (("us", "USA"), ("gb", "GBR")):
            ident = local(key)
            links.append({"type": "inAppPurchasePrices", "id": ident})
            included.append({"type": "inAppPurchasePrices", "id": ident,
                             "attributes": {"startDate": None, "endDate": None},
                             "relationships": {
                                 "inAppPurchasePricePoint": g.rel("inAppPurchasePricePoints", point(iid, territory)),
                                 "inAppPurchaseV2": g.rel("inAppPurchases", iid)}})
        g.write("POST", "/inAppPurchasePriceSchedules", {
            "data": {"type": "inAppPurchasePriceSchedules", "relationships": {
                "inAppPurchase": g.rel("inAppPurchases", iid),
                "baseTerritory": g.rel("territories", "USA"),
                "manualPrices": {"data": links}}},
            "included": included})

    shot = g.one(f"/v2/inAppPurchases/{iid}/appStoreReviewScreenshot")
    if shot:
        g.CREATED.setdefault("inAppPurchaseAppStoreReviewScreenshots", set()).add(shot["id"])
    g.upload(shot, image, "election-night-review",
             {"images": "inAppPurchaseAppStoreReviewScreenshots", "locs": "inAppPurchases"},
             iid, "Election Night review screenshot")

    sys.argv = [sys.argv[0], "--create"]
    g.main()
    verify_iap()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
