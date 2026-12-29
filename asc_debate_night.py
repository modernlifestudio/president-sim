#!/usr/bin/env python3
"""Create the reusable Debate Night daily Game Center leaderboard.

  python3 asc_debate_night.py --dry-run   # read only (default)
  python3 asc_debate_night.py --create

Reuses an existing matching leaderboard. Never changes existing items,
in-app events or App Store versions.
"""
import copy
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import asc_gc as g

LEADERBOARD_ID = "presidentsim_debate_night_daily"
LEADERBOARD = {
    "id": LEADERBOARD_ID,
    "name": "Debate Night Daily Score",
    "motif": "podium",
    "text": {
        "en-US": ("Debate Night Daily Score", "points", "point"),
        "de-DE": ("Debattenabend: Tageswertung", "Punkte", "Punkt"),
        "ja": ("討論会ナイト 毎日のスコア", "ポイント", "ポイント"),
        "ko": ("토론의 밤 일일 점수", "점", "점"),
    },
}
EVENTS = json.loads((ROOT / "src/content/debateNight.json").read_text())["events"]
for event in EVENTS:
    if event["leaderboardId"] != LEADERBOARD_ID:
        raise RuntimeError("Unexpected event leaderboard: " + event["id"])

FIRST = min(e["startUtc"] for e in EVENTS)
base_create = g.create
base_snapshot = g.snapshot
base_motif = g.motif


def parse(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def initial_start():
    now = datetime.now(timezone.utc)
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    # Start early so a corrected event date can move forward without replacing the leaderboard.
    return tomorrow.strftime("%Y-%m-%dT%H:%M:%SZ")


def check(attrs):
    problems = []
    expected = {
        "vendorIdentifier": LEADERBOARD_ID,
        "defaultFormatter": "INTEGER",
        "scoreSortType": "DESC",
        "submissionType": "BEST_SCORE",
        "recurrenceDuration": "PT24H",
        "recurrenceRule": "FREQ=DAILY;INTERVAL=1",
        "scoreRangeStart": "0",
        "scoreRangeEnd": "100",
    }
    for k, v in expected.items():
        if str(attrs.get(k)) != v:
            problems.append(f"{k}: expected {v}, got {attrs.get(k)}")
    start = attrs.get("recurrenceStartDate")
    if not start:
        problems.append("recurrenceStartDate is missing")
    else:
        dt = parse(start).astimezone(timezone.utc)
        if (dt.hour, dt.minute, dt.second) != (0, 0, 0):
            problems.append("leaderboard does not reset at midnight UTC")
        if dt > parse(FIRST):
            problems.append("leaderboard starts after the first event")
    if attrs.get("archived"):
        problems.append("leaderboard is archived")
    return problems


def create(path, kind, attrs, relationships, included=None):
    if kind == "gameCenterLeaderboards":
        start = initial_start()
        if parse(start) <= datetime.now(timezone.utc):
            raise RuntimeError("The first event has already started; choose a future recurrence start")
        attrs = dict(attrs or {})
        attrs.update({
            "scoreRangeStart": "0",
            "scoreRangeEnd": "100",
            "recurrenceStartDate": start,
            "recurrenceDuration": "PT24H",
            "recurrenceRule": "FREQ=DAILY;INTERVAL=1",
        })
    return base_create(path, kind, attrs, relationships, included)


def snapshot(detail):
    result = base_snapshot(detail)
    row = result.get(LEADERBOARD_ID)
    if row:
        problems = check(row["attributes"])
        if problems:
            raise RuntimeError("Existing Debate Night leaderboard differs; leaving it unchanged: " + "; ".join(problems))
    return result


def motif(draw, name):
    if name != "podium":
        return base_motif(draw, name)
    draw.rounded_rectangle((462, 250, 562, 420), radius=48, fill=g.CREAM)
    draw.arc((410, 300, 614, 490), 0, 180, fill=g.CREAM, width=18)
    draw.line((512, 488, 512, 545), fill=g.CREAM, width=18)
    draw.rounded_rectangle((302, 535, 722, 585), radius=12, fill=g.GOLD)
    draw.polygon([(345, 590), (679, 590), (640, 790), (384, 790)], fill=g.GOLD)
    g.star(draw, 512, 687, 55, g.NAVY)


base_request = g.request

def request(method, path, data=None):
    for attempt in range(3):
        try:
            return base_request(method, path, data)
        except (g.requests.ConnectionError, g.requests.Timeout):
            if method != "GET" or attempt == 2:
                raise
            g.time.sleep(2 ** attempt)

g.request = request
g.create = create
g.snapshot = snapshot
g.motif = motif
g.ITEMS = [("gameCenterLeaderboards", copy.deepcopy(LEADERBOARD))]
g.NEW_IDS = {LEADERBOARD_ID}
g.ACHIEVEMENTS = []
g.ASSETS = Path("/workspace/president-sim-1.4.0/assets/game-center")


def main():
    detail = g.get(f"/apps/{g.APP}/gameCenterDetail")["data"]["id"]
    g.main()
    rows = [r for r in g.listing(f"/gameCenterDetails/{detail}/gameCenterLeaderboards?limit=200")
            if r["attributes"].get("vendorIdentifier") == LEADERBOARD_ID]
    if not rows:
        if "--create" in sys.argv:
            raise RuntimeError("Leaderboard missing on read-back")
        print("Would use recurrence starting " + initial_start() + ", PT24H, FREQ=DAILY;INTERVAL=1")
        return
    row = g.get(f"/v2/gameCenterLeaderboards/{rows[0]['id']}")["data"]
    problems = check(row["attributes"])
    print(json.dumps({"leaderboard": {"id": row["id"], "attributes": row["attributes"]}}, indent=2, ensure_ascii=False))
    if problems:
        raise RuntimeError("; ".join(problems))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
