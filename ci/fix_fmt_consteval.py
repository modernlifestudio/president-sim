#!/usr/bin/env python3
"""Belt-and-braces check/patch for the fmt consteval error on the Xcode 26 clang.

Run from the repository root after `pod install`. The Podfile post_install hook added by
plugins/withFmtConsteval.js normally patches ios/Pods/fmt/include/fmt/base.h already; this
script applies the same patch if it is missing, then fails the build unless base.h forces
FMT_USE_CONSTEVAL to 0 before fmt decides whether to use consteval.
"""
import sys
from pathlib import Path

BASE_H = Path("ios/Pods/fmt/include/fmt/base.h")
if not BASE_H.is_file() and Path("Pods/fmt/include/fmt/base.h").is_file():
    BASE_H = Path("Pods/fmt/include/fmt/base.h")  # run from ios/
ANCHOR = "#if FMT_USE_CONSTEVAL\n"
FORCED = "#define FMT_USE_CONSTEVAL 0 // forced"
INSERT = (
    "#undef FMT_USE_CONSTEVAL\n"
    "#define FMT_USE_CONSTEVAL 0 // forced: Xcode 26 clang rejects fmt 11 consteval\n"
)


def main() -> int:
    if not BASE_H.is_file():
        print(f"fmt consteval fix: {BASE_H} not found", file=sys.stderr)
        return 1
    text = BASE_H.read_text(encoding="utf-8")
    version = next((l for l in text.splitlines() if l.startswith("#define FMT_VERSION")), "")
    if FORCED not in text:
        if ANCHOR not in text:
            print(f"fmt consteval fix: {ANCHOR.strip()!r} not found in {BASE_H}", file=sys.stderr)
            return 1
        BASE_H.chmod(0o644)
        BASE_H.write_text(text.replace(ANCHOR, INSERT + ANCHOR, 1), encoding="utf-8")
        text = BASE_H.read_text(encoding="utf-8")
        print(f"fmt consteval fix: patched {BASE_H} after pod install")
    forced_at = text.find(FORCED)
    used_at = text.find("#if FMT_USE_CONSTEVAL")
    if forced_at < 0 or used_at < 0 or forced_at > used_at:
        print(f"fmt consteval fix: {BASE_H} does not force FMT_USE_CONSTEVAL to 0", file=sys.stderr)
        return 1
    print(f"fmt consteval fix verified: {BASE_H} ({version.strip()}) forces FMT_USE_CONSTEVAL 0")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
