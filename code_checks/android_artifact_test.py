"""Packaged-artifact regression tests, independent of Android build tools."""
import importlib.util
import json
import tempfile
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("apk", ROOT / "security/verify-apk.py")
apk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(apk)


class ArtifactTests(unittest.TestCase):
    def check(self, preview, profile, bundle=None, env=None, aab=False):
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / ("app.aab" if aab else "app.apk"))
            with zipfile.ZipFile(path, "w") as archive:
                prefix = "base/" if aab else ""
                archive.writestr(prefix + "assets/app.config", json.dumps({"version": "1.0", "extra": {"previewTesting": preview}}))
                archive.writestr(prefix + "assets/index.android.bundle", bundle if bundle is not None else b"x" * 10001)
            return apk.verify(path, profile, env or {})

    def test_preview_must_be_explicit_and_bundle_present(self):
        self.assertEqual(self.check(True, "preview")["profile"], "preview")
        for value in (False, None, "true"):
            with self.assertRaises(ValueError):
                self.check(value, "preview")
        with self.assertRaises(ValueError):
            self.check(True, "preview", b"")

    def test_production_requires_real_public_configuration_and_no_preview_access(self):
        env = {"EXPO_PUBLIC_VOTIC_API_URL": "https://api.example.com", "EXPO_PUBLIC_FIREBASE_PROJECT_ID": "project-id", "EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY": "goog_fixture"}
        bundle = b"x" * 10001 + " ".join(env.values()).encode()
        self.assertEqual(self.check(False, "production", bundle, env, True)["version"], "1.0")
        for url in ("http://api.example.com", "https://localhost", "https://10.0.2.2", "https://preview.exp.direct", "https://127.1", "https://10.1", "https://0x7f.1", "https://api.invalid", "https://api.test", "https://exp.direct", "https://ngrok.io"):
            with self.assertRaises(ValueError):
                self.check(False, "production", bundle + url.encode(), {**env, "EXPO_PUBLIC_VOTIC_API_URL": url})
        with self.assertRaises(ValueError):
            self.check(True, "production", bundle, env)
        with self.assertRaises(ValueError):
            self.check(False, "production", bundle, {**env, "EXPO_PUBLIC_VOTIC_API_URL": "https://different.example.com"})
        with self.assertRaises(ValueError):
            self.check(True, "preview", b"x" * 10001 + b"-----BEGIN PRIVATE KEY-----")
        with self.assertRaises(ValueError):
            self.check(True, "preview", b"x" * 10001 + b"a-private-secret-value", {"UPLOAD_KEY_PASSWORD": "a-private-secret-value"})

    def test_secret_patterns_reject_real_keys_without_matching_icon_names(self):
        for prefix in (b"sk-", b"sk-proj-", b"sk_ant_", b"sk_"):
            with self.assertRaises(ValueError):
                self.check(True, "preview", b"x" * 10001 + b'"' + prefix + b"A" * 40 + b'"')
        self.check(True, "preview", b"x" * 10001 + b'"flask-' + b"A" * 40 + b'"')

    def test_compiled_hermes_preserves_key_detection_and_string_boundaries(self):
        platform = "win64-bin/hermesc.exe" if sys.platform == "win32" else "osx-bin/hermesc" if sys.platform == "darwin" else "linux64-bin/hermesc"
        compiler = ROOT / "apps/mobile/node_modules/hermes-compiler/hermesc" / platform
        with tempfile.TemporaryDirectory() as directory:
            source, binary = Path(directory) / "input.js", Path(directory) / "output.hbc"
            for value, expected in [("flask-" + "A" * 50, False), ("sk-proj-" + "A" * 50, True)]:
                source.write_text("print(" + json.dumps(value) + ");", encoding="utf-8")
                subprocess.run([str(compiler), "-emit-binary", "-out", str(binary), str(source)], check=True, capture_output=True)
                self.assertEqual(apk.contains_private_credential(binary.read_bytes()), expected)

    def test_hermes_string_decode_failures_are_not_accepted(self):
        with self.assertRaises(Exception):
            apk.credential_strings(bytes.fromhex("c61fbc03c103191f") + b"invalid")


if __name__ == "__main__":
    unittest.main()
