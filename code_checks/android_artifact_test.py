"""Packaged-artifact regression tests, independent of Android build tools."""
import importlib.util
import json
import tempfile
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
        for url in ("http://api.example.com", "https://localhost", "https://10.0.2.2", "https://preview.exp.direct"):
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


if __name__ == "__main__":
    unittest.main()
