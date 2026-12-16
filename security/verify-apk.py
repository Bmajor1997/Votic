#!/usr/bin/env python3
"""Check the actual packaged JS and Expo profile before emulator verification."""
import hashlib
import ipaddress
from urllib.parse import urlparse
import json
import os
import re
import sys
import subprocess
import tempfile
import zipfile
from pathlib import Path


def credential_strings(bundle):
    # Hermes packs overlapping and unrelated strings into one storage buffer.
    # Decode its actual string entries instead of treating that buffer as JS text.
    if not bundle.startswith(bytes.fromhex("c61fbc03c103191f")):
        return [bundle]
    platform = "win64-bin/hermesc.exe" if sys.platform == "win32" else "osx-bin/hermesc" if sys.platform == "darwin" else "linux64-bin/hermesc"
    compiler = Path(__file__).resolve().parents[1] / "apps/mobile/node_modules/hermes-compiler/hermesc" / platform
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "bundle.hbc"
        source.write_bytes(bundle)
        result = subprocess.run([str(compiler), "-b", "-dump-bytecode", str(source)], capture_output=True, check=True)
    count = re.search(rb"String count: (\d+)", result.stdout)
    table = result.stdout.split(b"Global String Table:\n", 1)[-1].split(b"\nLiteral Value Buffer:", 1)[0]
    strings = re.findall(rb"^[is]\d+\[[^\n]*?\](?: #[0-9A-Fa-f]+)?: (.*)$", table, re.MULTILINE)
    if not count or len(strings) != int(count[1]):
        raise ValueError("Cannot completely decode packaged Hermes strings")
    return strings


def contains_private_credential(bundle):
    pattern = rb'-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|(?<![A-Za-z0-9_-])sk-(?:proj-)?[A-Za-z0-9_-]{30,}|(?<![A-Za-z0-9_-])sk_ant_[A-Za-z0-9_-]{30,}|(?<![A-Za-z0-9_-])sk_[A-Za-z0-9]{24,}|"type"\s*:\s*"service_account"'
    return any(re.search(pattern, value) for value in credential_strings(bundle))


def verify(path, profile, env):
    with zipfile.ZipFile(path) as apk:
        prefix = "base/" if path.endswith(".aab") else ""
        bundle = apk.read(prefix + "assets/index.android.bundle")
        if len(bundle) < 10000:
            raise ValueError("Packaged JavaScript is absent or truncated")
        config = json.loads(apk.read(prefix + "assets/app.config"))
        preview = config.get("extra", {}).get("previewTesting")
        if profile == "production":
            url = urlparse(env.get("EXPO_PUBLIC_VOTIC_API_URL", ""))
            host = (url.hostname or "").rstrip(".").lower()
            denied = r"(?:^|\.)(localhost|local|internal|test|invalid|exp\.direct|expo\.direct|ngrok\.io|ngrok-free\.app)$"
            if url.scheme != "https" or url.username or url.password or not host or re.search(denied, host):
                raise ValueError("Production backend is not public HTTPS")
            try:
                address = ipaddress.ip_address(host)
            except ValueError:
                if "." not in host or re.fullmatch(r"(?:0[xX][0-9a-fA-F]+|[0-9]+)(?:\.(?:0[xX][0-9a-fA-F]+|[0-9]+))*", host):
                    raise ValueError("Production backend has an invalid host")
            else:
                if not address.is_global:
                    raise ValueError("Production backend is not a public address")
            if preview is not False:
                raise ValueError("Production artifact has preview access enabled or unverifiable")
            for name in ["EXPO_PUBLIC_VOTIC_API_URL", "EXPO_PUBLIC_FIREBASE_PROJECT_ID", "EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY"]:
                value = env.get(name, "")
                if not value or value.encode() not in bundle:
                    raise ValueError("Required public configuration missing from bundle: " + name)
        elif preview is not True:
            raise ValueError("Functional smoke testing requires a marked preview artifact")
        if contains_private_credential(bundle):
            raise ValueError("Private credential pattern in packaged JavaScript")
        for name, value in env.items():
            if value and len(value) >= 16 and re.search(r"SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ACCOUNT|UPLOAD_KEY", name) and value.encode() in bundle:
                raise ValueError("Private build credential embedded in JavaScript: " + name)
        return {"commit": env.get("GITHUB_SHA", "local"), "version": config.get("version"), "profile": profile, "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest(), "javascript_bytes": len(bundle)}


if __name__ == "__main__":
    metadata = verify(sys.argv[1], os.environ.get("EAS_BUILD_PROFILE", "production"), os.environ)
    Path("android-build-metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
