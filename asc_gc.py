#!/usr/bin/env python3
"""Create the President Sim 1.2.0 Legacy Game Center items.

Creates the Dynasty score leaderboard (presidentsim_dynasty_score) and the six
Legacy achievements, with en-US, de-DE, ja and ko localizations (the locales the
existing President Sim achievements use) and original 1024x1024 images.

Usage:
  PYTHONPATH=/workspace python3 asc_gc.py --dry-run
  PYTHONPATH=/workspace python3 asc_gc.py --create

Idempotent: items that already exist are reused. Existing Game Center items and
their localizations are never edited or deleted. Does not build or submit.
"""
import argparse
import hashlib
import io
import json
import math
import sys
import time
from pathlib import Path

sys.path.insert(0, "/workspace")
import asc
import requests
from PIL import Image, ImageDraw, ImageFont

APP = "6846552727"
BUNDLE = "com.modernlifestudio.presidentsim"
API = "https://api.appstoreconnect.apple.com"
ASSETS = Path("/workspace/president-sim-1.2.0/gc-assets")
LOCALES = ["en-US", "de-DE", "ja", "ko"]
EDITABLE_VERSION = {"PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW", "REJECTED", "DEVELOPER_REJECTED"}

LEADERBOARD = {
    "id": "presidentsim_dynasty_score",
    "name": "Dynasty Score",
    "motif": "dynasty",
    "text": {
        "en-US": ("Dynasty Score", "points", "point"),
        "de-DE": ("Dynastie-Punkte", "Punkte", "Punkt"),
        "ja": ("王朝スコア", "ポイント", "ポイント"),
        "ko": ("왕조 점수", "점", "점"),
    },
}

ACHIEVEMENTS = [
    {
        "id": "presidentsim_dynasty_library", "name": "Legacy: The Library Opens", "points": 15, "motif": "library",
        "text": {
            "en-US": ("The Library Opens", "Complete a presidential term and open its presidential library record.", "Completed a presidential term and opened its presidential library record."),
            "de-DE": ("Die Bibliothek öffnet", "Schließen Sie eine Präsidentschaftsamtszeit ab und eröffnen Sie deren Eintrag in der Präsidentenbibliothek.", "Eine Präsidentschaftsamtszeit abgeschlossen und deren Eintrag in der Präsidentenbibliothek eröffnet."),
            "ja": ("図書館の開館", "大統領の任期を1期終え、大統領図書館に記録を残しましょう。", "大統領の任期を1期終え、大統領図書館に記録を残しました。"),
            "ko": ("도서관 개관", "대통령 임기를 마치고 대통령 도서관에 기록을 남기세요.", "대통령 임기를 마치고 대통령 도서관에 기록을 남겼습니다."),
        },
    },
    {
        "id": "presidentsim_dynasty_handover", "name": "Legacy: Passing the Torch", "points": 15, "motif": "torch",
        "text": {
            "en-US": ("Passing the Torch", "Continue your political dynasty with a successor.", "Continued your political dynasty with a successor."),
            "de-DE": ("Stabübergabe", "Führen Sie Ihre politische Dynastie mit einem Nachfolger fort.", "Ihre politische Dynastie mit einem Nachfolger fortgeführt."),
            "ja": ("次世代への引き継ぎ", "後継者として政治王朝を続けましょう。", "後継者として政治王朝を続けました。"),
            "ko": ("후계자에게 정권 이양", "후계자로 정치 왕조를 이어 가세요.", "후계자로 정치 왕조를 이어 갔습니다."),
        },
    },
    {
        "id": "presidentsim_dynasty_historian", "name": "Legacy: Historians' Hall", "points": 20, "motif": "hall",
        "text": {
            "en-US": ("Historians' Hall", "Earn a presidential library score of 75 or higher.", "Earned a presidential library score of 75 or higher."),
            "de-DE": ("Ruhmeshalle der Historiker", "Erreichen Sie mindestens 75 Punkte in der Präsidentenbibliothek.", "Mindestens 75 Punkte in der Präsidentenbibliothek erreicht."),
            "ja": ("歴史家の殿堂", "大統領図書館スコアで75点以上を獲得しましょう。", "大統領図書館スコアで75点以上を獲得しました。"),
            "ko": ("역사가들의 전당", "대통령 도서관 점수 75점 이상을 달성하세요.", "대통령 도서관 점수 75점 이상을 달성했습니다."),
        },
    },
    {
        "id": "presidentsim_dynasty_both_paths", "name": "Legacy: A Broad Coalition", "points": 20, "motif": "coalition",
        "text": {
            "en-US": ("A Broad Coalition", "Lead as both a former Vice President and a party heir in one dynasty.", "Led as both a former Vice President and a party heir in one dynasty."),
            "de-DE": ("Breite Koalition", "Regieren Sie in einer Dynastie sowohl als ehemaliger Vizepräsident als auch als Parteierbe.", "In einer Dynastie sowohl als ehemaliger Vizepräsident als auch als Parteierbe regiert."),
            "ja": ("幅広い連合", "1つの王朝で、前副大統領としても党の後継者としても主導権を握りましょう。", "1つの王朝で、前副大統領としても党の後継者としても主導権を握りました。"),
            "ko": ("폭넓은 연합", "한 왕조에서 전 부통령과 당의 후계자로 모두 이끌어 보세요.", "한 왕조에서 전 부통령과 당의 후계자로 모두 이끌었습니다."),
        },
    },
    {
        "id": "presidentsim_dynasty_rebuilder", "name": "Legacy: Restoring the Nation", "points": 20, "motif": "rebuild",
        "text": {
            "en-US": ("Restoring the Nation", "Finish a successor's term with less debt relative to GDP than you inherited.", "Finished a successor's term with less debt relative to GDP than you inherited."),
            "de-DE": ("Wiederaufbau der Nation", "Beenden Sie die Amtszeit eines Nachfolgers mit einer niedrigeren Schuldenquote als zu Beginn.", "Die Amtszeit eines Nachfolgers mit einer niedrigeren Schuldenquote als zu Beginn beendet."),
            "ja": ("国家再建", "後継者として、引き継いだ時点よりGDP比債務を減らして任期を終えましょう。", "後継者として、引き継いだ時点よりGDP比債務を減らして任期を終えました。"),
            "ko": ("국가 재건", "후계자로서 물려받았을 때보다 GDP 대비 부채를 줄이고 임기를 마치세요.", "후계자로서 물려받았을 때보다 GDP 대비 부채를 줄이고 임기를 마쳤습니다."),
        },
    },
    {
        "id": "presidentsim_dynasty_four_terms", "name": "Legacy: Four Terms, One Dynasty", "points": 30, "motif": "four",
        "text": {
            "en-US": ("Four Terms, One Dynasty", "Complete four linked presidential terms.", "Completed four linked presidential terms."),
            "de-DE": ("Vier Amtszeiten, eine Dynastie", "Schließen Sie vier verbundene Präsidentschaftsamtszeiten ab.", "Vier verbundene Präsidentschaftsamtszeiten abgeschlossen."),
            "ja": ("4期にわたる1つの王朝", "連続する4回の大統領任期を完了しましょう。", "連続する4回の大統領任期を完了しました。"),
            "ko": ("4번의 임기, 하나의 왕조", "4번의 연속 대통령 임기를 완료하세요.", "4번의 연속 대통령 임기를 완료했습니다."),
        },
    },
]

ITEMS = [("gameCenterLeaderboards", LEADERBOARD)] + [("gameCenterAchievements", a) for a in ACHIEVEMENTS]
NEW_IDS = {item["id"] for _, item in ITEMS}
DRY_RUN = True
CREATED = {}  # kind -> ids created or found for NEW_IDS only
RETRYABLE = {429, 500, 502, 503, 504}


def types(kind):
    if kind == "gameCenterLeaderboards":
        return {"single": "leaderboard", "versions": "gameCenterLeaderboardVersions",
                "locs": "gameCenterLeaderboardLocalizations", "images": "gameCenterLeaderboardImages"}
    return {"single": "achievement", "versions": "gameCenterAchievementVersions",
            "locs": "gameCenterAchievementLocalizations", "images": "gameCenterAchievementImages"}


def request(method, path, data=None):
    url = path if path.startswith("http") else API + ("/v1" + path if not path.startswith("/v") else path)
    for i in range(4):
        r = requests.request(method, url, headers=asc.h(), data=json.dumps(data) if data is not None else None, timeout=60)
        if method == "GET" and (r.status_code in RETRYABLE or (r.status_code == 401 and i == 0)) and i < 3:
            time.sleep(2 ** i)
            continue
        return r


def get(path, optional=False):
    r = request("GET", path)
    if optional and r.status_code == 404:
        return {}
    if r.status_code >= 300:
        raise RuntimeError(f"GET {path}: {r.status_code} {r.text[:500]}")
    return r.json() if r.text else {}


def listing(path):
    out = []
    while path:
        d = get(path)
        data = d.get("data") or []
        out.extend(data if isinstance(data, list) else [data])
        path = (d.get("links") or {}).get("next")
    return out


def one(path):
    return get(path, optional=True).get("data")


def rel(kind, ident):
    return {"data": {"type": kind, "id": ident}}


def parent_id(body, name):
    return ((((body.get("relationships") or {}).get(name) or {}).get("data")) or {}).get("id")


def guard(method, path, body):
    """Only allow creating our own new Game Center items and their children."""
    if method not in ("POST", "PATCH"):
        raise RuntimeError(f"Refusing {method}")
    d = body.get("data") or {}
    kind = d.get("type")
    if method == "PATCH":
        if kind not in ("gameCenterLeaderboardImages", "gameCenterAchievementImages") or d.get("id") not in CREATED.get(kind, set()):
            raise RuntimeError(f"Refusing to edit {kind}/{d.get('id')}")
        return
    if kind in ("gameCenterLeaderboards", "gameCenterAchievements"):
        if (d.get("attributes") or {}).get("vendorIdentifier") not in NEW_IDS:
            raise RuntimeError("Refusing to create an unrelated Game Center item")
        return
    parents = {
        "gameCenterLeaderboardVersions": ("leaderboard", "gameCenterLeaderboards"),
        "gameCenterAchievementVersions": ("achievement", "gameCenterAchievements"),
        "gameCenterLeaderboardLocalizations": ("version", "gameCenterLeaderboardVersions"),
        "gameCenterAchievementLocalizations": ("version", "gameCenterAchievementVersions"),
        "gameCenterLeaderboardImages": ("localization", "gameCenterLeaderboardLocalizations"),
        "gameCenterAchievementImages": ("localization", "gameCenterAchievementLocalizations"),
    }
    if kind not in parents:
        raise RuntimeError(f"Refusing to create {kind}")
    name, pkind = parents[kind]
    if parent_id(d, name) not in CREATED.get(pkind, set()):
        raise RuntimeError(f"Refusing to create {kind} under an existing item")


def write(method, path, body):
    if DRY_RUN:
        raise RuntimeError("Dry run blocked a write request")
    guard(method, path, body)
    for i in range(4):
        r = request(method, path, body)
        if r.status_code == 429 and i < 3:
            time.sleep(2 ** i)
            continue
        break
    if r.status_code >= 300:
        raise RuntimeError(f"{method} {path}: {r.status_code} {r.text[:800]}")
    result = r.json() if r.text else {}
    created = result.get("data")
    if method == "POST" and isinstance(created, dict):
        CREATED.setdefault(created["type"], set()).add(created["id"])
    return result


def create(path, kind, attrs, relationships, included=None):
    body = {"data": {"type": kind, "relationships": relationships}}
    if attrs is not None:
        body["data"]["attributes"] = attrs
    if included is not None:
        body["included"] = included
    return write("POST", path, body)["data"]


# ---------- images ----------

NAVY = (16, 32, 64)
NAVY2 = (26, 48, 92)
GOLD = (214, 176, 84)
CREAM = (244, 236, 214)
RED = (168, 42, 52)


def star(draw, cx, cy, r, fill, points=5):
    pts = []
    for i in range(points * 2):
        ang = -math.pi / 2 + i * math.pi / points
        rr = r if i % 2 == 0 else r * 0.42
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    draw.polygon(pts, fill=fill)


def motif(draw, name):
    if name == "dynasty":
        for i, x in enumerate((332, 512, 692)):
            h = (250, 330, 250)[i]
            draw.rectangle((x - 62, 700 - h, x + 62, 700), fill=CREAM)
            draw.polygon([(x - 80, 700 - h), (x, 640 - h), (x + 80, 700 - h)], fill=GOLD)
            draw.rectangle((x - 14, 640, x + 14, 700), fill=NAVY)
        draw.rectangle((250, 700, 774, 736), fill=GOLD)
        star(draw, 512, 250, 70, GOLD)
    elif name == "library":
        draw.polygon([(250, 420), (512, 270), (774, 420)], fill=GOLD)
        draw.rectangle((240, 420, 784, 452), fill=CREAM)
        for x in (300, 410, 520, 630):
            draw.rectangle((x, 452, x + 56, 690), fill=CREAM)
        draw.rectangle((240, 690, 784, 730), fill=GOLD)
    elif name == "torch":
        draw.polygon([(470, 470), (554, 470), (580, 740), (444, 740)], fill=CREAM)
        draw.rectangle((440, 440, 584, 480), fill=GOLD)
        draw.polygon([(512, 200), (590, 330), (560, 430), (464, 430), (434, 330)], fill=GOLD)
        draw.polygon([(512, 280), (552, 360), (512, 420), (472, 360)], fill=RED)
    elif name == "hall":
        draw.ellipse((372, 250, 652, 530), outline=GOLD, width=26)
        star(draw, 512, 390, 92, GOLD)
        draw.polygon([(420, 500), (480, 520), (450, 760), (380, 740)], fill=RED)
        draw.polygon([(604, 500), (544, 520), (574, 760), (644, 740)], fill=CREAM)
    elif name == "coalition":
        draw.arc((230, 330, 560, 760), 200, 20, fill=CREAM, width=34)
        draw.arc((464, 330, 794, 760), 160, 340, fill=GOLD, width=34)
        star(draw, 512, 300, 64, GOLD)
        draw.ellipse((300, 640, 380, 720), fill=CREAM)
        draw.ellipse((644, 640, 724, 720), fill=GOLD)
    elif name == "rebuild":
        for i, (x, h) in enumerate(((300, 180), (420, 270), (540, 360), (660, 450))):
            draw.rectangle((x, 720 - h, x + 80, 720), fill=GOLD if i == 3 else CREAM)
        draw.line((290, 560, 700, 250), fill=RED, width=22)
        draw.polygon([(700, 250), (640, 262), (690, 312)], fill=RED)
    elif name == "four":
        for i, (x, y) in enumerate(((360, 380), (664, 380), (360, 660), (664, 660))):
            draw.ellipse((x - 110, y - 110, x + 110, y + 110), outline=GOLD, width=14)
            star(draw, x, y, 70, CREAM)
        draw.line((470, 380, 554, 380), fill=GOLD, width=12)
        draw.line((470, 660, 554, 660), fill=GOLD, width=12)
        draw.line((360, 490, 360, 550), fill=GOLD, width=12)
        draw.line((664, 490, 664, 550), fill=GOLD, width=12)


def make_image(item):
    ASSETS.mkdir(parents=True, exist_ok=True)
    path = ASSETS / f"{item['id']}.png"
    img = Image.new("RGB", (1024, 1024), NAVY)
    d = ImageDraw.Draw(img)
    for y in range(1024):
        t = y / 1023
        d.line((0, y, 1024, y), fill=tuple(int(NAVY[i] * (1 - t) + NAVY2[i] * t) for i in range(3)))
    d.ellipse((62, 62, 962, 962), outline=GOLD, width=18)
    d.ellipse((104, 104, 920, 920), outline=CREAM, width=4)
    for i in range(13):
        ang = math.pi * (1.08 + 0.84 * i / 12)
        star(d, 512 + 380 * math.cos(ang), 512 + 380 * math.sin(ang), 16, GOLD)
    motif(d, item["motif"])
    img.save(path, "PNG", optimize=True)
    data = path.read_bytes()
    with Image.open(io.BytesIO(data)) as im:
        if im.size != (1024, 1024) or im.format != "PNG":
            raise RuntimeError(f"{path} is not a 1024x1024 PNG")
    return {"path": path, "data": data, "md5": hashlib.md5(data).hexdigest()}


def asset_state(asset):
    return (((asset or {}).get("attributes") or {}).get("assetDeliveryState") or {}).get("state")


def upload(existing, image, filename, t, lid, label):
    kind = t["images"]
    endpoint = f"/{kind}" if kind == "inAppPurchaseAppStoreReviewScreenshots" else f"/v2/{kind}"
    if existing and asset_state(existing) == "COMPLETE":
        print(f"  {label}: image already uploaded")
        return
    if existing:
        if existing["id"] not in CREATED.get(kind, set()):
            raise RuntimeError(f"{label}: an incomplete image exists that this script did not create; leaving it unchanged")
        asset = get(f"{endpoint}/{existing['id']}")["data"]
        if asset_state(asset) in ("UPLOAD_COMPLETE", "PROCESSING"):
            print(f"  {label}: Apple is processing the image")
            return
        if not (asset.get("attributes") or {}).get("uploadOperations"):
            raise RuntimeError(f"{label}: existing upload cannot be resumed; leaving it unchanged")
    else:
        asset = create(endpoint, kind, {"fileName": filename + ".png", "fileSize": len(image["data"])},
                       {"inAppPurchaseV2" if kind == "inAppPurchaseAppStoreReviewScreenshots" else "localization": rel(t["locs"], lid)})
    for op in (asset.get("attributes") or {}).get("uploadOperations") or []:
        headers = {x["name"]: x["value"] for x in op.get("requestHeaders") or []}
        chunk = image["data"][op["offset"]:op["offset"] + op["length"]]
        code = None
        for attempt in range(4):
            try:
                code = requests.request(op["method"], op["url"], headers=headers, data=chunk, timeout=120).status_code
            except requests.RequestException:
                code = None
            if code is not None and 200 <= code < 300:
                break
            if attempt == 3:
                raise RuntimeError(f"{label}: image upload failed ({code})")
            time.sleep(2 ** attempt)
    uploaded = {"uploaded": True}
    if kind == "inAppPurchaseAppStoreReviewScreenshots":
        uploaded["sourceFileChecksum"] = image["md5"]
    write("PATCH", f"{endpoint}/{asset['id']}", {"data": {"type": kind, "id": asset["id"], "attributes": uploaded}})
    print(f"  {label}: image uploaded")


# ---------- reading ----------

def latest(versions):
    return max(versions, key=lambda v: (v.get("attributes") or {}).get("version") or 0) if versions else None


def snapshot(detail):
    """Full read of every Game Center item, version, localization and image."""
    jobs = []
    for kind in ("gameCenterLeaderboards", "gameCenterAchievements"):
        for row in listing(f"/gameCenterDetails/{detail}/{kind}?limit=200"):
            jobs.append((kind, row))

    def read_item(job):
        kind, row = job
        t = types(kind)
        vendor = row["attributes"]["vendorIdentifier"]
        entry = {"id": row["id"], "attributes": row["attributes"], "versions": {}}
        for v in listing(f"/v2/{kind}/{row['id']}/versions?limit=200"):
            locs = {}
            for l in listing(f"/v2/{t['versions']}/{v['id']}/localizations?limit=200"):
                img = one(f"/v2/{t['locs']}/{l['id']}/image")
                ia = (img or {}).get("attributes") or {}
                locs[l["attributes"]["locale"]] = {
                    "id": l["id"], "attributes": l["attributes"],
                    "image": None if not img else {"id": img["id"], "state": asset_state(img),
                                                   "checksum": ia.get("sourceFileChecksum"),
                                                   "size": [(ia.get("imageAsset") or {}).get("width"), (ia.get("imageAsset") or {}).get("height")]},
                }
            entry["versions"][v["id"]] = {"attributes": v["attributes"], "locs": locs}
        return vendor, entry

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(read_item, jobs))


def main():
    global DRY_RUN
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Read only (default)")
    mode.add_argument("--create", action="store_true", help="Create missing Legacy Game Center items")
    args = p.parse_args()
    DRY_RUN = not args.create

    app = get(f"/apps/{APP}")["data"]
    if app["attributes"]["bundleId"] != BUNDLE:
        raise RuntimeError("Unexpected app bundle identifier")
    detail = get(f"/apps/{APP}/gameCenterDetail")["data"]["id"]

    images = {item["id"]: make_image(item) for _, item in ITEMS}
    before = snapshot(detail)
    existing_points = sum((e["attributes"].get("points") or 0) for v, e in before.items() if v.startswith("presidentsim_") and "points" in e["attributes"])
    new_points = sum(a["points"] for a in ACHIEVEMENTS if a["id"] not in before)
    print(f"Achievement points: {existing_points} now, {existing_points + new_points} after setup (limit 1000)")
    if existing_points + new_points > 1000:
        raise RuntimeError("Achievement points would exceed 1000")

    for kind, item in ITEMS:
        row = before.get(item["id"])
        if row:
            print(f"{item['id']}: exists ({row['id']})")
        else:
            print(f"{item['id']}: {'would create' if DRY_RUN else 'creating'}")
        if DRY_RUN:
            have = set()
            if row:
                for v in row["versions"].values():
                    have |= set(v["locs"])
            print(f"  localizations present: {', '.join(sorted(have)) or 'none'}; wanted: {', '.join(LOCALES)}")
            continue

        t = types(kind)
        if row:
            resource_id = row["id"]
            a = row["attributes"]
            if a.get("archived"):
                raise RuntimeError(f"{item['id']} is archived")
            if kind == "gameCenterAchievements" and (a.get("points") != item["points"] or a.get("repeatable")):
                raise RuntimeError(f"{item['id']} exists with different points or repeat settings; leaving it unchanged")
            if kind == "gameCenterLeaderboards" and (a.get("scoreSortType") != "DESC" or a.get("submissionType") != "BEST_SCORE"):
                raise RuntimeError(f"{item['id']} exists with different scoring; leaving it unchanged")
        else:
            if kind == "gameCenterLeaderboards":
                attrs = {"referenceName": item["name"], "vendorIdentifier": item["id"], "defaultFormatter": "INTEGER",
                         "submissionType": "BEST_SCORE", "scoreSortType": "DESC"}
            else:
                attrs = {"referenceName": item["name"], "vendorIdentifier": item["id"], "points": item["points"],
                         "showBeforeEarned": True, "repeatable": False}
            initial = "${version1}"
            resource = create(f"/v2/{kind}", kind, attrs, {
                "gameCenterDetail": rel("gameCenterDetails", detail),
                "versions": {"data": [{"type": t["versions"], "id": initial}]},
            }, included=[{"type": t["versions"], "id": initial}])
            resource_id = resource["id"]
            print(f"  created {resource_id}")
        CREATED.setdefault(kind, set()).add(resource_id)

        version = None
        for _ in range(6):
            version = latest(listing(f"/v2/{kind}/{resource_id}/versions?limit=200"))
            if version:
                break
            time.sleep(2)
        if not version:
            version = create(f"/v2/{t['versions']}", t["versions"], None, {t["single"]: rel(kind, resource_id)})
        CREATED.setdefault(t["versions"], set()).add(version["id"])
        state = version["attributes"].get("state")

        for loc in LOCALES:
            current = {l["attributes"]["locale"]: l for l in listing(f"/v2/{t['versions']}/{version['id']}/localizations?limit=200")}
            if loc in current:
                l = current[loc]
                CREATED.setdefault(t["locs"], set()).add(l["id"])
            else:
                if state not in EDITABLE_VERSION:
                    raise RuntimeError(f"{item['id']} version is {state}; cannot add {loc}")
                text = item["text"][loc]
                if kind == "gameCenterLeaderboards":
                    attrs = {"locale": loc, "name": text[0], "formatterOverride": "INTEGER",
                             "formatterSuffix": text[1], "formatterSuffixSingular": text[2]}
                else:
                    attrs = {"locale": loc, "name": text[0], "beforeEarnedDescription": text[1], "afterEarnedDescription": text[2]}
                l = create(f"/v2/{t['locs']}", t["locs"], attrs, {"version": rel(t["versions"], version["id"])})
                print(f"  added {loc} localization {l['id']}")
            existing = one(f"/v2/{t['locs']}/{l['id']}/image")
            if existing:
                CREATED.setdefault(t["images"], set()).add(existing["id"])
            upload(existing, images[item["id"]], item["id"], t, l["id"], f"{item['id']} {loc}")

    if DRY_RUN:
        print("Dry run complete; no changes made.")
        return

    # Read everything back and confirm existing items are unchanged.
    after = None
    for _ in range(10):
        after = snapshot(detail)
        pending = [f"{v} {loc}" for v in NEW_IDS for ver in after.get(v, {}).get("versions", {}).values()
                   for loc, l in ver["locs"].items() if not l["image"] or l["image"]["state"] != "COMPLETE"]
        if not pending:
            break
        time.sleep(6)
    problems = []
    for vendor, old in before.items():
        if vendor in NEW_IDS:
            continue
        if json.dumps(after.get(vendor), sort_keys=True) != json.dumps(old, sort_keys=True):
            problems.append(f"existing item {vendor} changed")
    report = {}
    for kind, item in ITEMS:
        e = after.get(item["id"])
        if not e:
            problems.append(f"{item['id']} missing after create")
            continue
        v = latest([{"id": k, "attributes": x["attributes"]} for k, x in e["versions"].items()])
        ver = e["versions"][v["id"]]
        locs = {}
        for loc in LOCALES:
            l = ver["locs"].get(loc)
            if not l:
                problems.append(f"{item['id']} missing {loc}")
                continue
            text = item["text"][loc]
            a = l["attributes"]
            if kind == "gameCenterLeaderboards":
                ok = a.get("name") == text[0] and a.get("formatterSuffix") == text[1]
            else:
                ok = (a.get("name"), a.get("beforeEarnedDescription"), a.get("afterEarnedDescription")) == tuple(text)
            if not ok:
                problems.append(f"{item['id']} {loc} text differs")
            img = l["image"]
            if not img or img["state"] != "COMPLETE" or img["size"] != [1024, 1024]:
                problems.append(f"{item['id']} {loc} image not complete 1024x1024: {img}")
            locs[loc] = {"id": l["id"], "name": a.get("name"), "image": img}
        if kind == "gameCenterAchievements" and e["attributes"].get("points") != item["points"]:
            problems.append(f"{item['id']} points differ")
        report[item["id"]] = {"id": e["id"], "version": v["id"], "state": v["attributes"].get("state"),
                              "points": e["attributes"].get("points"), "localizations": locs}
    total = sum((e["attributes"].get("points") or 0) for e in after.values() if "points" in e["attributes"])
    print(json.dumps({"items": report, "achievementPoints": total, "existingItemsUnchanged": not any("changed" in x for x in problems),
                      "problems": problems}, indent=2, ensure_ascii=False))
    if problems:
        raise RuntimeError("Read-back found problems")
    print("Read-back verified.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
