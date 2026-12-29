#!/usr/bin/env python3
"""Make expo-localization's Calendar.Identifier switch exhaustive for the Xcode 26 iOS SDK.

expo-localization 16.0.1 (Expo SDK 52) maps calendar.identifier in
ios/LocalizationModule.swift with a switch that has no default. The iOS 26 SDK
added Calendar.Identifier cases (bangla, dangi, gujarati, vietnamese and others),
so Xcode 26 fails with
  LocalizationModule.swift:93:5: error: switch must be exhaustive
expo-localization 16.1.0 and later fix this with an "@unknown default:" case, but
16.1.x is the SDK 53 release (it drops getLocalizationAsync and uses UIApplication),
so SDK 52 stays on 16.0.1 and this script applies the same "@unknown default:" fix
to the installed source instead.

Run from the repository root after "npm ci" (and again after "pod install").
Expo modules are compiled from node_modules, so patching node_modules is enough.
If expo-localization is not installed (Pontifex, Spread the Gospel), there is
nothing to patch and the script succeeds. If it is installed, the script fails
the build unless the switch ends with a default case afterwards.
"""
import json
import re
import sys
from pathlib import Path

PKG = Path("node_modules/expo-localization")
SWIFT = PKG / "ios/LocalizationModule.swift"
FALLBACK = (
    "    @unknown default: // added by ci/fix_expo_localization_switch.py\n"
    '      return "iso8601"\n'
)

SWITCH_RE = re.compile(r"switch\s+calendar\.identifier\s*\{")


def find_switch_block(text: str):
    m = SWITCH_RE.search(text)
    if not m:
        return None
    depth = 0
    i = m.end() - 1
    while i < len(text):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                return m.end(), i
        i += 1
    return None


def main() -> int:
    if not PKG.is_dir():
        print("expo-localization switch fix: expo-localization is not installed; nothing to patch")
        return 0
    if not SWIFT.is_file():
        print(f"expo-localization switch fix: {SWIFT} not found", file=sys.stderr)
        return 1
    try:
        version = json.loads((PKG / "package.json").read_text(encoding="utf-8")).get("version", "?")
    except Exception:
        version = "?"
    text = SWIFT.read_text(encoding="utf-8")
    block = find_switch_block(text)
    if block is None:
        print(f"expo-localization switch fix: 'switch calendar.identifier' not found in {SWIFT} ({version})", file=sys.stderr)
        return 1
    start, end = block
    body = text[start:end]
    if not re.search(r"^\s*(@unknown\s+)?default\s*:", body, re.M):
        if not re.search(r"case\s+\.iso8601\s*:", body):
            print(f"expo-localization switch fix: unexpected switch body in {SWIFT} ({version}); not patching", file=sys.stderr)
            return 1
        # Insert before the closing brace of the switch, keeping its indentation.
        close_line_start = text.rfind("\n", 0, end) + 1
        patched = text[:close_line_start] + FALLBACK + text[close_line_start:]
        SWIFT.chmod(SWIFT.stat().st_mode | 0o200)
        SWIFT.write_text(patched, encoding="utf-8")
        print(f"expo-localization switch fix: added '@unknown default' to {SWIFT} ({version})")
        text = SWIFT.read_text(encoding="utf-8")
        block = find_switch_block(text)
        if block is None:
            print("expo-localization switch fix: switch lost after patching", file=sys.stderr)
            return 1
        body = text[block[0]:block[1]]
    if not re.search(r"^\s*(@unknown\s+)?default\s*:", body, re.M):
        print(f"expo-localization switch fix: {SWIFT} ({version}) still has no default case", file=sys.stderr)
        return 1
    print(f"expo-localization switch fix verified: {SWIFT} ({version}) calendar switch has a default case")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
