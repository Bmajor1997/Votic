#!/usr/bin/env python3
"""Check the actual packaged JS and Expo profile before emulator verification."""
import hashlib
import ipaddress
from urllib.parse import urlparse
import json
import os
import re
import sys
import zipfile
from pathlib import Path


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
            if url.scheme != "https" or url.username or url.password or not host or host == "localhost" or host.endswith((".local", ".internal", ".exp.direct", ".expo.direct", ".ngrok.io", ".ngrok-free.app")):
                raise ValueError("Production backend is not public HTTPS")
            try:
                address = ipaddress.ip_address(host)
            except ValueError:
                if "." not in host:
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
        if re.search(rb"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-(?:proj-)?[A-Za-z0-9_-]{30,}|sk_ant_[A-Za-z0-9_-]{30,}|sk_[A-Za-z0-9]{24,}|\"type\"\s*:\s*\"service_account\"", bundle):
            raise ValueError("Private credential pattern in packaged JavaScript")
        for name, value in env.items():
            if value and len(value) >= 16 and re.search(r"SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ACCOUNT|UPLOAD_KEY", name) and value.encode() in bundle:
                raise ValueError("Private build credential embedded in JavaScript: " + name)
        return {"commit": env.get("GITHUB_SHA", "local"), "version": config.get("version"), "profile": profile, "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest(), "javascript_bytes": len(bundle)}


if __name__ == "__main__":
    metadata = verify(sys.argv[1], os.environ.get("EAS_BUILD_PROFILE", "production"), os.environ)
    Path("android-build-metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
