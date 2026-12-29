#!/usr/bin/env python3
"""Create President Sim 1.5.0 Endings Gallery Game Center achievements.

  PYTHONPATH=/workspace python3 asc_endings.py --dry-run   # read only (default)
  PYTHONPATH=/workspace python3 asc_endings.py --create

Thirteen achievements totaling 80 points, localized in en-US, de-DE, ja and ko.
Idempotent. Existing Game Center items are never edited or deleted.
"""
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import asc_gc as g

# id, motif, then [name, before earned, after earned] for de-DE, ja, ko.
TRANSLATIONS = {
    "campaign_win": ("library",
        ["Eine neue Regierung", "Gewinnen Sie im Kampagnenmodus die Präsidentschaftswahl.", "Präsidentschaftswahl im Kampagnenmodus gewonnen."],
        ["新たな政権", "選挙キャンペーンモードで大統領選挙に勝ちましょう。", "選挙キャンペーンモードで大統領選挙に勝ちました。"],
        ["새로운 행정부", "선거 캠페인 모드에서 대통령 선거에 승리하세요.", "선거 캠페인 모드에서 대통령 선거에 승리했습니다."]),
    "coalition": ("coalition",
        ["Eine breitere Koalition", "Beenden Sie eine Amtszeit oder ein Kapitel mit mindestens fünf Wählergruppen bei 60 % Zustimmung oder mehr.", "Mindestens fünf Wählergruppen unterstützten Sie zum Abschluss mit 60 % oder mehr."],
        ["広がる支持基盤", "少なくとも5つの有権者グループの支持率が60%以上の状態で、任期または章を終えましょう。", "5つ以上の有権者グループから60%以上の支持を得て、任期または章を終えました。"],
        ["더 넓은 지지 기반", "유권자 집단 다섯 곳 이상에서 지지율 60% 이상을 얻은 상태로 임기나 장을 마치세요.", "유권자 집단 다섯 곳 이상에서 지지율 60% 이상을 얻은 상태로 임기나 장을 마쳤습니다."]),
    "lawmaker": ("library",
        ["Im Gesetz verankert", "Bringen Sie fünf Gesetze durch und beschließen Sie zwei Programme. Beenden Sie dann eine Amtszeit oder ein Kapitel.", "Mindestens fünf Gesetze verabschiedet und mindestens zwei politische Programme beschlossen."],
        ["法律に刻まれて", "法律を5件以上成立させ、政策プログラムを2つ以上導入してから、任期または章を終えましょう。", "法律を5件以上成立させ、政策プログラムを2つ以上導入して、任期または章を終えました。"],
        ["법률로 남다", "법률 다섯 개 이상을 통과시키고 정책 프로그램 두 개 이상을 채택한 뒤 임기나 장을 마치세요.", "법률 다섯 개 이상과 정책 프로그램 두 개 이상을 남기고 임기나 장을 마쳤습니다."]),
    "fiscal": ("rebuild",
        ["Die lange Rechnung", "Beenden Sie eine Amtszeit oder ein Kapitel, nachdem die Schuldenquote um höchstens 5 Prozentpunkte gestiegen ist.", "Anstieg der Schuldenquote auf höchstens 5 Prozentpunkte begrenzt."],
        ["長い帳簿", "政府債務の対GDP比の上昇を5ポイント以内に抑えて、任期または章を終えましょう。", "政府債務の対GDP比の上昇を5ポイント以内に抑えました。"],
        ["긴 장부", "GDP 대비 부채 비율 상승을 5%포인트 이하로 억제하고 임기나 장을 마치세요.", "GDP 대비 부채 비율 상승을 5%포인트 이하로 억제했습니다."]),
    "crisis": ("torch",
        ["Nach dem Sturm", "Schließen Sie den Krisenmodus ab oder beenden Sie eine Amtszeit oder ein Kapitel nach mindestens drei gelösten Krisen.", "Das Land durch wiederholte Krisen geführt."],
        ["嵐のあとで", "危機モードをクリアするか、3件以上の危機を解決してから任期または章を終えましょう。", "幾度もの危機の中で国を導きました。"],
        ["폭풍이 지나간 뒤", "위기 모드를 완료하거나 위기 세 번 이상을 해결한 뒤 임기나 장을 마치세요.", "여러 차례의 위기 속에서 나라를 이끌었습니다."]),
    "prosperity": ("rebuild",
        ["Jahre des Wohlstands", "Beenden Sie ein Kapitel mit mindestens 2,5 % Wachstum, höchstens 3 % Inflation und höchstens 4,5 % Arbeitslosigkeit.", "Amtszeit oder Kapitel mit starkem Wachstum, niedriger Inflation und niedriger Arbeitslosigkeit beendet."],
        ["繁栄の年月", "成長率2.5%以上、インフレ率3%以下、失業率4.5%以下で任期または章を終えましょう。", "力強い成長、低いインフレ率、低い失業率で任期または章を終えました。"],
        ["번영의 세월", "성장률 2.5% 이상, 물가상승률 3% 이하, 실업률 4.5% 이하로 임기나 장을 마치세요.", "높은 성장률, 낮은 물가상승률, 낮은 실업률로 임기나 장을 마쳤습니다."]),
    "renewed": ("four",
        ["Ein erneuertes Mandat", "Gewinnen Sie die Wiederwahl und beginnen Sie eine neue Amtszeit.", "Wiederwahl gewonnen und eine neue Amtszeit begonnen."],
        ["新たなる信任", "再選を果たし、新しい任期を始めましょう。", "再選を果たし、新しい任期を始めました。"],
        ["새로운 신임", "재선에 성공하고 새 임기를 시작하세요.", "재선에 성공하고 새 임기를 시작했습니다."]),
    "handover": ("torch",
        ["Machtübergabe", "Scheiden Sie am Ende Ihrer zulässigen Amtszeiten aus oder übergeben Sie das Amt an eine Nachfolge.", "Das Amt friedlich übergeben."],
        ["政権の引き継ぎ", "任期の上限を迎えて退任するか、後継者に職を引き継ぎましょう。", "平和裏に政権を引き継ぎました。"],
        ["정권 이양", "연임 제한에 따라 퇴임하거나 후임자에게 대통령직을 넘기세요.", "평화롭게 정권을 이양했습니다."]),
    "retired": ("dynasty",
        ["Ein neues Kapitel", "Treten Sie freiwillig vom Präsidentenamt zurück.", "Freiwillig vom Präsidentenamt zurückgetreten."],
        ["新たな章", "自らの意思で大統領を退任しましょう。", "自らの意思で大統領を退任しました。"],
        ["새로운 장", "대통령직에서 자발적으로 물러나세요.", "대통령직에서 자발적으로 물러났습니다."]),
    "divided": ("coalition",
        ["Ein gespaltenes Land", "Beenden Sie eine Amtszeit oder ein Kapitel mit weniger als 38 % landesweiter Zustimmung.", "Das Land war zum Abschluss weiterhin über Ihre Führung gespalten."],
        ["分断された国", "全国の支持率が38%未満の状態で任期または章を終えましょう。", "国民の意見が分かれたまま、任期または章を終えました。"],
        ["분열된 나라", "전국 지지율이 38% 미만인 상태로 임기나 장을 마치세요.", "국민의 의견이 갈린 채 임기나 장을 마쳤습니다."]),
    "defeated": ("hall",
        ["Die Wähler entscheiden", "Verlieren Sie eine Wahl, mit der Ihr Wahlkampf, Ihre Präsidentschaft oder Ihre politische Karriere endet.", "Eine Niederlage bei einer Wahl akzeptiert."],
        ["有権者の決断", "選挙に敗れ、キャンペーン、大統領在任期間、または政治経歴を終えましょう。", "選挙での敗北を受け入れました。"],
        ["유권자의 결정", "선거에서 패배하여 캠페인, 대통령직 또는 정치 경력을 마치세요.", "선거 패배를 받아들였습니다."]),
    "removed": ("library",
        ["Des Amtes enthoben", "Werden Sie vom Senat des Amtes enthoben.", "Nach einer Verurteilung im Senat des Amtes enthoben."],
        ["大統領の罷免", "上院によって大統領職を罷免されましょう。", "弾劾の後、上院により大統領職を罷免されました。"],
        ["대통령직 파면", "상원에 의해 대통령직에서 파면되세요.", "탄핵 후 상원에 의해 대통령직에서 파면되었습니다."]),
    "all": ("four",
        ["Die vollständige Galerie", "Sammeln Sie alle Enden in der Enden-Galerie.", "Alle Enden in der Enden-Galerie gesammelt."],
        ["コンプリートギャラリー", "エンディングギャラリーですべてのエンディングを集めましょう。", "エンディングギャラリーですべてのエンディングを集めました。"],
        ["완전한 갤러리", "엔딩 갤러리에서 모든 엔딩을 모으세요.", "엔딩 갤러리에서 모든 엔딩을 모았습니다."]),
}


def build():
    source = (ROOT / "src/engine/endings.ts").read_text()
    pattern = re.compile(r"def\('(\w+)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'(\w+)'\)")
    result = []
    for key, title, description, hint, _ in pattern.findall(source):
        de, ja, ko = TRANSLATIONS[key][1:]
        if key == "prosperity":
            hint = "Finish a term or chapter with growth of at least 2.5%, inflation of 3% or less and unemployment of 4.5% or less."
        result.append({"id": "presidentsim_ending_" + key, "name": "Ending: " + title, "points": 5,
                       "motif": TRANSLATIONS[key][0],
                       "text": {"en-US": [title, hint, description], "de-DE": de, "ja": ja, "ko": ko}})
    de, ja, ko = TRANSLATIONS["all"][1:]
    result.append({"id": "presidentsim_ending_all", "name": "Ending: The Complete Gallery", "points": 20,
                   "motif": "four",
                   "text": {"en-US": ["The Complete Gallery", "Collect every ending in the Endings Gallery.",
                                      "Collected every ending in the Endings Gallery."],
                            "de-DE": de, "ja": ja, "ko": ko}})
    if len(result) != 13 or sum(a["points"] for a in result) > 80:
        raise RuntimeError("Unexpected ending achievements")
    for a in result:
        for loc, (name, before, after) in a["text"].items():
            if not (0 < len(name) <= 100 and 0 < len(before) <= 120 and 0 < len(after) <= 120):
                raise RuntimeError(f"Text too long: {a['id']} {loc}")
    return result


def main():
    g.ACHIEVEMENTS = build()
    g.ITEMS = [("gameCenterAchievements", a) for a in g.ACHIEVEMENTS]
    g.NEW_IDS = {a["id"] for a in g.ACHIEVEMENTS}
    g.ASSETS = Path("/workspace/president-sim-1.5.0-gc-assets")
    base_snapshot = g.snapshot

    def snapshot(detail):
        result = base_snapshot(detail)
        # Count every achievement, whatever its vendor identifier.
        achievements = g.listing(f"/gameCenterDetails/{detail}/gameCenterAchievements?limit=200")
        total = sum((a["attributes"].get("points") or 0) for a in achievements)
        present = {a["attributes"].get("vendorIdentifier") for a in achievements}
        missing = sum(a["points"] for a in g.ACHIEVEMENTS if a["id"] not in present)
        if total + missing > 1000:
            raise RuntimeError(f"Achievement points would exceed 1000: {total} + {missing}")
        for a in g.ACHIEVEMENTS:
            row = result.get(a["id"])
            if row:
                for v in row["versions"].values():
                    for loc, l in v["locs"].items():
                        if loc in a["text"]:
                            attrs = l["attributes"]
                            actual = [attrs.get("name"), attrs.get("beforeEarnedDescription"), attrs.get("afterEarnedDescription")]
                            if actual != a["text"][loc]:
                                raise RuntimeError(f"{a['id']} {loc} differs; leaving it unchanged")
        return result

    g.snapshot = snapshot
    g.main()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
