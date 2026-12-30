#!/usr/bin/env python3
"""Configure and verify manual App Store signing for the Codemagic build.

Same approach as Catholic Prayer Life ci/codemagic_signing.py:
- the Apple Distribution certificate G928MYN9NG is installed by Codemagic from
  Code signing identities (reference hkc_dist_certificate);
- the App Store provisioning profile is checked (team, bundle, App Store type,
  expiry, certificate) and installed into both provisioning profile folders;
- after the build the IPA is checked: signature, bundle, version, build number,
  distribution signing, certificate G928MYN9NG and required entitlements.

Unlike Prayer Life, the profile is downloaded from App Store Connect with the
API key that the "HKC ASC Key" integration injects (APP_STORE_CONNECT_*), so no
profile has to be uploaded to Codemagic. Only read-only API calls are made;
nothing is created or changed in the Apple developer account.
"""
import base64
import datetime
import hashlib
import json
import os
import plistlib
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

TEAM = "S9T6GF59C6"
# SHA-256 of the existing Apple Distribution certificate G928MYN9NG.
CERT_SHA256 = "6c2926bdf7d1597f3fa93a0dc9d0805b46596c491bceab11511be3596bb11659"

# ---- per-app settings ----
APP_NAME = "President Sim"
BUNDLE = "com.modernlifestudio.presidentsim"
VERSION = "1.7.1"
BUILD = "23"
PROFILE_NAME = "GHA President Sim AppStore GameCenter"
PROFILE_UUID = "85433254-79dc-4ff0-8e4e-d3afc2fa91ce"
REQUIRED_ENTITLEMENTS = ["com.apple.developer.game-center","com.apple.developer.ubiquity-kvstore-identifier"]
URL_SCHEME = "com.modernlifestudio.presidentsim"
STICKER_BUNDLE = BUNDLE + ".Stickers"
STICKER_PROFILE_NAME = "GHA President Sim In-App Stickers AppStore"
STICKER_PROFILE_UUID = "13babb3c-69c6-4aad-ab2f-4414ae6e9069"
LIVE_ACTIVITY_BUNDLE = BUNDLE + ".LiveActivity"
LIVE_ACTIVITY_PROFILE_NAME = "GHA President Sim Live Activity AppStore"
LIVE_ACTIVITY_PROFILE_UUID = "54f6efb3-e1bd-4b7d-9c39-073689181044"
# -------------------------

PROFILE_DIRS = [
    Path.home() / "Library/MobileDevice/Provisioning Profiles",
    Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles",
]


def decode(data):
    start = data.find(b"<?xml")
    end = data.find(b"</plist>", start)
    if start < 0 or end < 0:
        raise SystemExit("Could not decode provisioning profile")
    return plistlib.loads(data[start:end + 8])


def signing_settings(stickers):
    """stickers may be False (app), True (sticker pack) or "live" (Live Activity extension)."""
    if stickers == "live":
        return LIVE_ACTIVITY_BUNDLE, LIVE_ACTIVITY_PROFILE_NAME, LIVE_ACTIVITY_PROFILE_UUID, []
    if stickers:
        return STICKER_BUNDLE, STICKER_PROFILE_NAME, STICKER_PROFILE_UUID, []
    return BUNDLE, PROFILE_NAME, PROFILE_UUID, REQUIRED_ENTITLEMENTS


def check_profile(data, stickers=False):
    bundle, name, uuid, required = signing_settings(stickers)
    p = decode(data)
    assert p.get("UUID", "").lower() == uuid, "unexpected profile UUID"
    assert p["Name"] == name, "unexpected profile name"
    assert p["TeamIdentifier"] == [TEAM], "unexpected team"
    e = p["Entitlements"]
    assert e["application-identifier"] == f"{TEAM}.{bundle}", "unexpected bundle"
    assert not e.get("get-task-allow", False), "not a distribution profile"
    assert "ProvisionedDevices" not in p and not p.get("ProvisionsAllDevices", False), "not an App Store profile"
    assert p["ExpirationDate"] > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None), "profile expired"
    certs = [hashlib.sha256(c).hexdigest() for c in p.get("DeveloperCertificates", [])]
    assert CERT_SHA256 in certs, "profile does not include certificate G928MYN9NG"
    for key in required:
        assert key in e, f"profile lacks entitlement {key}"
    return p


def b64url(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def asc_token():
    key = os.environ.get("APP_STORE_CONNECT_PRIVATE_KEY", "")
    kid = os.environ.get("APP_STORE_CONNECT_KEY_IDENTIFIER", "")
    iss = os.environ.get("APP_STORE_CONNECT_ISSUER_ID", "")
    if not (key and kid and iss):
        raise SystemExit("App Store Connect API credentials missing: the workflow needs integrations.app_store_connect")
    if "\\n" in key and "\n" not in key:
        key = key.replace("\\n", "\n")
    now = int(time.time())
    head = b64url(json.dumps({"alg": "ES256", "kid": kid, "typ": "JWT"}).encode())
    body = b64url(json.dumps({"iss": iss, "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1"}).encode())
    signing_input = f"{head}.{body}".encode()
    with tempfile.NamedTemporaryFile("w", suffix=".p8") as kf:
        kf.write(key.strip() + "\n")
        kf.flush()
        der = subprocess.run(["openssl", "dgst", "-sha256", "-sign", kf.name], input=signing_input,
                             capture_output=True, check=True).stdout
    # DER ECDSA signature -> raw R||S (64 bytes) for JWS ES256.
    assert der[0] == 0x30
    i = 2 if der[1] < 0x80 else 3
    assert der[i] == 0x02
    lr = der[i + 1]
    r = der[i + 2:i + 2 + lr]
    j = i + 2 + lr
    assert der[j] == 0x02
    ls = der[j + 1]
    s = der[j + 2:j + 2 + ls]
    raw = r.lstrip(b"\x00").rjust(32, b"\x00") + s.lstrip(b"\x00").rjust(32, b"\x00")
    return f"{head}.{body}.{b64url(raw)}"


def asc_get(path, token):
    req = urllib.request.Request("https://api.appstoreconnect.apple.com" + path,
                                 headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())


def download_profile(stickers=False):
    _, name, uuid, _ = signing_settings(stickers)
    token = asc_token()
    q = urllib.parse.urlencode({"filter[name]": name, "limit": "50"})
    data = asc_get("/v1/profiles?" + q, token).get("data", [])
    matches = [p for p in data if p["attributes"].get("uuid", "").lower() == uuid]
    if len(matches) != 1:
        raise SystemExit(f"Expected profile {name} ({uuid}) not found in App Store Connect")
    a = matches[0]["attributes"]
    if a.get("profileState") != "ACTIVE":
        raise SystemExit(f"Profile {name} is {a.get('profileState')}")
    return base64.b64decode(a["profileContent"])


def installed_profile(stickers=False):
    """Return the expected profile if Codemagic already installed it, else None."""
    _, _, uuid, _ = signing_settings(stickers)
    cands = [f for d in PROFILE_DIRS if d.is_dir() for f in d.glob("*.mobileprovision")]
    cands += [Path(v) for k, v in os.environ.items() if k.startswith("CM_PROVISIONING_PROFILE") and v and Path(v).is_file()]
    for f in cands:
        try:
            if decode(f.read_bytes()).get("UUID", "").lower() == uuid:
                return f.read_bytes()
        except Exception:
            continue
    return None


def check_certificate_installed():
    pems = subprocess.run(["security", "find-certificate", "-a", "-p", "-c", "Apple Distribution"],
                          capture_output=True, text=True).stdout
    found = False
    for block in pems.split("-----END CERTIFICATE-----"):
        if "-----BEGIN CERTIFICATE-----" not in block:
            continue
        der = base64.b64decode(block.split("-----BEGIN CERTIFICATE-----")[1].replace("\n", "").strip())
        if hashlib.sha256(der).hexdigest() == CERT_SHA256:
            found = True
    ids = subprocess.run(["security", "find-identity", "-v", "-p", "codesigning"], capture_output=True, text=True).stdout
    names = [line.split('"')[1] for line in ids.splitlines() if '"' in line]
    print("Code signing identities in keychain:", ", ".join(names) or "none")
    if not found:
        raise SystemExit("Distribution certificate G928MYN9NG is not installed; check the ios_signing certificate reference hkc_dist_certificate")
    print("Distribution certificate G928MYN9NG is installed")


def configure():
    check_certificate_installed()
    data = installed_profile()
    source = "Codemagic code signing identities"
    if data is None:
        data = download_profile()
        source = "App Store Connect API"
    check_profile(data)
    for d in PROFILE_DIRS:
        d.mkdir(parents=True, exist_ok=True)
        (d / (PROFILE_UUID + ".mobileprovision")).write_bytes(data)
    print(f"Profile {PROFILE_NAME} ({PROFILE_UUID}) installed from {source}")
    sticker_data = installed_profile(stickers=True)
    sticker_source = "Codemagic code signing identities"
    if sticker_data is None:
        sticker_data = download_profile(stickers=True)
        sticker_source = "App Store Connect API"
    check_profile(sticker_data, stickers=True)
    for d in PROFILE_DIRS:
        d.mkdir(parents=True, exist_ok=True)
        (d / (STICKER_PROFILE_UUID + ".mobileprovision")).write_bytes(sticker_data)
    print(f"Profile {STICKER_PROFILE_NAME} ({STICKER_PROFILE_UUID}) installed from {sticker_source}")
    live_data = installed_profile(stickers="live")
    live_source = "Codemagic code signing identities"
    if live_data is None:
        live_data = download_profile(stickers="live")
        live_source = "App Store Connect API"
    check_profile(live_data, stickers="live")
    for d in PROFILE_DIRS:
        d.mkdir(parents=True, exist_ok=True)
        (d / (LIVE_ACTIVITY_PROFILE_UUID + ".mobileprovision")).write_bytes(live_data)
    print(f"Profile {LIVE_ACTIVITY_PROFILE_NAME} ({LIVE_ACTIVITY_PROFILE_UUID}) installed from {live_source}")
    opts = plistlib.loads(Path("ci/ExportOptions.plist").read_bytes())
    assert opts["provisioningProfiles"] == {BUNDLE: PROFILE_NAME, STICKER_BUNDLE: STICKER_PROFILE_NAME, LIVE_ACTIVITY_BUNDLE: LIVE_ACTIVITY_PROFILE_NAME}, "ci/ExportOptions.plist profile mismatch"
    opts["testFlightInternalTestingOnly"] = False
    # ci/ExportOptions.plist uses method app-store-connect for xcodebuild (GitHub Actions).
    # xcode-project build-ipa rejects that value and reports the file as not a valid property list.
    # app-store is the value Codemagic's exporter accepts, and xcodebuild still treats it as App Store export.
    if opts.get("method") == "app-store-connect":
        opts["method"] = "app-store"
    assert opts.get("method") == "app-store", "unexpected export method for Codemagic"
    (Path.home() / "export_options.plist").write_bytes(plistlib.dumps(opts))
    written = plistlib.loads((Path.home() / "export_options.plist").read_bytes())
    assert written.get("testFlightInternalTestingOnly") is False, "export options must not be limited to internal TestFlight"
    print("Export options written (App Store, manual signing, not limited to internal TestFlight)")


def verify(check):
    check = Path(check)
    apps = list((check / "Payload").glob("*.app"))
    assert len(apps) == 1, "expected exactly one app in IPA"
    app = apps[0]
    subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
    info_path = app / "Info.plist"
    info = plistlib.loads(info_path.read_bytes())
    assert info.get("CFBundleIdentifier") == BUNDLE, "wrong bundle identifier"
    assert info.get("CFBundleShortVersionString") == VERSION, "wrong version"
    assert str(info.get("CFBundleVersion")) == BUILD, "wrong build number"
    assert info.get("ITSAppUsesNonExemptEncryption") is False, "ITSAppUsesNonExemptEncryption is not false"
    check_profile((app / "embedded.mobileprovision").read_bytes())

    ent = subprocess.run(["codesign", "-d", "--entitlements", "-", "--xml", str(app)], capture_output=True, check=True).stdout
    e = plistlib.loads(ent)
    assert e.get("application-identifier") == f"{TEAM}.{BUNDLE}", "wrong application-identifier"
    assert e.get("com.apple.developer.team-identifier") == TEAM, "wrong team identifier"
    assert e.get("get-task-allow", False) is False, "debuggable build"
    for key in REQUIRED_ENTITLEMENTS:
        assert key in e, f"signed app lacks entitlement {key}"

    with tempfile.TemporaryDirectory() as tmp:
        prefix = Path(tmp) / "cert"
        subprocess.run(["codesign", "-d", "--extract-certificates=" + str(prefix), str(app)], check=True, capture_output=True)
        leaf = Path(str(prefix) + "0").read_bytes()
        assert hashlib.sha256(leaf).hexdigest() == CERT_SHA256, "signed with an unexpected certificate"

    sticker = app / "PlugIns/PresidentSimStickers.appex"
    assert sticker.is_dir(), "Sticker pack extension missing from IPA"
    si = plistlib.loads((sticker / "Info.plist").read_bytes())
    assert si.get("CFBundleIdentifier") == STICKER_BUNDLE, "wrong sticker bundle identifier"
    assert si.get("CFBundleShortVersionString") == VERSION, "wrong sticker version"
    assert str(si.get("CFBundleVersion")) == BUILD, "wrong sticker build number"
    assert si.get("CFBundleDisplayName") == "President Sim Stickers", "wrong sticker display name"
    assert si.get("NSExtension", {}).get("NSExtensionPointIdentifier") == "com.apple.message-payload-provider", "Sticker extension point missing"
    check_profile((sticker / "embedded.mobileprovision").read_bytes(), stickers=True)
    se = plistlib.loads(subprocess.run(["codesign", "-d", "--entitlements", "-", "--xml", str(sticker)], capture_output=True, check=True).stdout)
    assert se.get("application-identifier") == f"{TEAM}.{STICKER_BUNDLE}", "wrong sticker application-identifier"
    assert se.get("com.apple.developer.team-identifier") == TEAM, "wrong sticker team identifier"
    assert se.get("get-task-allow", False) is False, "debuggable sticker extension"
    with tempfile.TemporaryDirectory() as tmp:
        prefix = Path(tmp) / "cert"
        subprocess.run(["codesign", "-d", "--extract-certificates=" + str(prefix), str(sticker)], check=True, capture_output=True)
        assert hashlib.sha256(Path(str(prefix) + "0").read_bytes()).hexdigest() == CERT_SHA256, "sticker extension signed with an unexpected certificate"
    print(f"Verified {STICKER_BUNDLE} {VERSION} ({BUILD}), signed with G928MYN9NG, profile {STICKER_PROFILE_NAME}")

    live = app / "PlugIns/PresidentSimLiveActivity.appex"
    assert live.is_dir(), "Live Activity extension missing from IPA"
    li = plistlib.loads((live / "Info.plist").read_bytes())
    assert li.get("CFBundleIdentifier") == LIVE_ACTIVITY_BUNDLE, "wrong Live Activity bundle identifier"
    assert li.get("CFBundleShortVersionString") == VERSION, "wrong Live Activity version"
    assert str(li.get("CFBundleVersion")) == BUILD, "wrong Live Activity build number"
    assert li.get("NSExtension", {}).get("NSExtensionPointIdentifier") == "com.apple.widgetkit-extension", "Live Activity extension point missing"
    assert li.get("NSSupportsLiveActivities") is True, "Live Activity extension does not support Live Activities"
    assert info.get("NSSupportsLiveActivities") is True, "App Info.plist does not enable Live Activities"
    check_profile((live / "embedded.mobileprovision").read_bytes(), stickers="live")
    le = plistlib.loads(subprocess.run(["codesign", "-d", "--entitlements", "-", "--xml", str(live)], capture_output=True, check=True).stdout)
    assert le.get("application-identifier") == f"{TEAM}.{LIVE_ACTIVITY_BUNDLE}", "wrong Live Activity application-identifier"
    assert le.get("com.apple.developer.team-identifier") == TEAM, "wrong Live Activity team identifier"
    assert le.get("get-task-allow", False) is False, "debuggable Live Activity extension"
    with tempfile.TemporaryDirectory() as tmp:
        prefix = Path(tmp) / "cert"
        subprocess.run(["codesign", "-d", "--extract-certificates=" + str(prefix), str(live)], check=True, capture_output=True)
        assert hashlib.sha256(Path(str(prefix) + "0").read_bytes()).hexdigest() == CERT_SHA256, "Live Activity extension signed with an unexpected certificate"
    print(f"Verified {LIVE_ACTIVITY_BUNDLE} {VERSION} ({BUILD}), signed with G928MYN9NG, profile {LIVE_ACTIVITY_PROFILE_NAME}")

    schemes = [s for u in info.get("CFBundleURLTypes", []) for s in u.get("CFBundleURLSchemes", [])]
    assert URL_SCHEME in schemes, f"URL scheme {URL_SCHEME} missing"
    assert (app / "main.jsbundle").is_file(), "main.jsbundle missing"
    print(f"Verified {BUNDLE} {VERSION} ({BUILD}), signed with G928MYN9NG, profile {PROFILE_NAME}")


if __name__ == "__main__":
    if sys.argv[1:] == ["configure"]:
        configure()
    elif len(sys.argv) == 3 and sys.argv[1] == "verify":
        verify(sys.argv[2])
    else:
        raise SystemExit("Usage: codemagic_signing.py configure | verify EXTRACTED_IPA")
