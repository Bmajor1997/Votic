"""Regression tests for the Android smoke check, including the recorded launcher ANR."""
import importlib.util
import os
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("smoke_screen", ROOT / "security/android-smoke-screen.py")
screen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(screen)

WELCOME = '''<hierarchy><node package="com.votic.app" content-desc="Votic logo"/>
<node package="com.votic.app" text="Sign in"/></hierarchy>'''
LAUNCHER = '''<hierarchy><node package="android" resource-id="android:id/alertTitle" text="Quickstep isn't responding"/>
<node package="android" resource-id="android:id/aerr_close" enabled="true" bounds="[70,1143][1010,1269]"/></hierarchy>'''


class ScreenTests(unittest.TestCase):
    def test_only_the_known_launcher_dialog_is_recoverable(self):
        self.assertEqual(screen.classify_screen(LAUNCHER), "launcher-anr 540 1206")
        for other in ("Votic", "System UI", "Unknown app"):
            self.assertEqual(screen.classify_screen(LAUNCHER.replace("Quickstep", other)), "blocked")
        self.assertEqual(screen.classify_screen(LAUNCHER.replace('enabled="true"', 'enabled="false"')), "blocked")
        self.assertEqual(screen.classify_screen(LAUNCHER.replace("[70,1143][1010,1269]", "invalid")), "blocked")

    def test_readiness_requires_votic_ui_and_valid_xml(self):
        self.assertEqual(screen.classify_screen(WELCOME), "ready")
        self.assertEqual(screen.classify_screen(WELCOME.replace("com.votic.app", "another.app")), "wait")
        self.assertEqual(screen.classify_screen(WELCOME.replace("Sign in", "Loading")), "wait")
        for malformed in ("", "not XML", "<hierarchy>"):
            self.assertEqual(screen.classify_screen(malformed), "wait")


class FunctionalTests(unittest.TestCase):
    def test_first_run_explore_dialog_is_dismissed_before_document_actions(self):
        spec = importlib.util.spec_from_file_location("functional", ROOT / "security/android-functional-smoke.py")
        functional = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(functional)
        def tree(label, bounds):
            return list(functional.ET.fromstring(f'<hierarchy><node package="com.votic.app" text="{label}" enabled="true" bounds="{bounds}"/></hierarchy>').iter("node"))
        overlay = tree("I'll explore on my own", "[10,10][50,50]")
        document = tree("Add document", "[100,100][120,120]")
        with patch.object(functional, "nodes", side_effect=[overlay, document]), patch.object(functional, "adb") as adb, patch.object(functional.time, "sleep"):
            functional.find("Add document", tap=True)
        self.assertEqual([call.args for call in adb.call_args_list], [("shell", "input", "tap", "30", "30"), ("shell", "input", "tap", "110", "110")])

    def test_missing_document_action_still_fails_the_functional_check(self):
        spec = importlib.util.spec_from_file_location("functional", ROOT / "security/android-functional-smoke.py")
        functional = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(functional)
        with patch.object(functional, "nodes", return_value=[]), patch.object(functional, "adb"), patch.object(functional.time, "sleep"):
            with self.assertRaisesRegex(RuntimeError, "Add document"):
                functional.find("Add document", tap=True)


class ShellTests(unittest.TestCase):
    def run_smoke(self, scenario):
        with tempfile.TemporaryDirectory(prefix="votic-smoke-") as directory:
            root = Path(directory)
            bin_dir = root / "bin"
            bin_dir.mkdir()
            adb = bin_dir / "adb"
            adb.write_text('''#!/usr/bin/env python3
import os, sys
from pathlib import Path
args = sys.argv[1:]
scenario = os.environ["SMOKE_SCENARIO"]
root = Path(os.environ["SMOKE_ROOT"])
with (root / "commands.txt").open("a") as f: f.write(" ".join(args) + "\\n")
if args[:2] == ["exec-out", "cat"]:
    count_file = root / "dumps"
    count = int(count_file.read_text()) if count_file.exists() else 0
    count_file.write_text(str(count + 1))
    if scenario in ("launcher", "repeated") and (count == 0 or scenario == "repeated"):
        print(os.environ["LAUNCHER_XML"])
    elif scenario == "app-anr":
        print(os.environ["LAUNCHER_XML"].replace("Quickstep", "Votic"))
    elif scenario == "missing-ui":
        print("<hierarchy/>")
    elif scenario == "malformed" and count == 0:
        print("incomplete dump")
    else:
        print(os.environ["WELCOME_XML"])
elif args[:3] == ["shell", "dumpsys", "package"]:
    print("com.votic.widgets.ContinueWidgetProvider")
    if scenario != "missing-widget": print("com.votic.widgets.WeekWidgetProvider")
elif args[:2] == ["shell", "pidof"]:
    if scenario == "dead-process": sys.exit(1)
    print("1234")
elif args[:1] == ["logcat"] and "-d" in args and scenario == "fatal":
    print("FATAL EXCEPTION: main\\nProcess: com.votic.app")
''')
            adb.chmod(0o755)
            sleep = bin_dir / "sleep"
            sleep.write_text("#!/usr/bin/env bash\nexit 0\n")
            sleep.chmod(0o755)
            result = subprocess.run(
                ["bash", str(ROOT / "security/android-smoke.sh"), "fixture.apk"],
                cwd=root, text=True, capture_output=True, timeout=15,
                env={**os.environ, "PATH": str(bin_dir) + os.pathsep + os.environ["PATH"],
                     "SMOKE_ROOT": str(root), "SMOKE_SCENARIO": scenario,
                     "LAUNCHER_XML": LAUNCHER, "WELCOME_XML": WELCOME},
            )
            commands = (root / "commands.txt").read_text()
            # Failure evidence must survive every outcome, including an early blocked-dialog exit.
            for name in ("android-smoke-screen.png", "android-smoke-diagnostics.txt", "android-smoke-anr.txt", "android-smoke-runtime.txt"):
                self.assertTrue((root / name).exists(), name)
            return result, commands

    def test_recovers_launcher_once_and_checks_the_actual_app(self):
        result, commands = self.run_smoke("launcher")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(commands.count("shell input tap 540 1206"), 1)
        self.assertEqual(commands.count("shell am start -W"), 2)
        self.assertIn("shell pidof com.votic.app", commands)
        self.assertIn("shell dumpsys package com.votic.app", commands)

    def test_healthy_app_and_transient_bad_dump_pass_without_tapping(self):
        for scenario in ("healthy", "malformed"):
            with self.subTest(scenario=scenario):
                result, commands = self.run_smoke(scenario)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertNotIn("shell input tap", commands)

    def test_real_failures_are_not_hidden_by_recovery(self):
        for scenario in ("repeated", "app-anr", "fatal", "missing-widget", "missing-ui", "dead-process"):
            with self.subTest(scenario=scenario):
                result, commands = self.run_smoke(scenario)
                self.assertNotEqual(result.returncode, 0)
                self.assertLessEqual(commands.count("shell input tap"), 1)
                if scenario != "repeated": self.assertNotIn("shell input tap", commands)


class RestartTests(unittest.TestCase):
    """Votic opened again on a phone whose first tap can be lost, with or without a message about an app in front."""

    def restart(self, message=None, lost=False):
        spec = importlib.util.spec_from_file_location("journeys", ROOT / "security/android_journeys.py")
        journeys = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(journeys)
        phone = {"tab": "Home", "message": None, "taps": 0}
        box, wait = 'bounds="[0,0][100,100]"', 'bounds="[200,200][300,300]"'

        def shell(command, timeout=30):
            if "uiautomator" in command:
                if phone["message"]:
                    return (f'<h><node text="{phone["message"]} isn\'t responding" {box}/>'
                            f'<node resource-id="android:id/aerr_wait" text="Wait" {wait}/></h>')
                return f'<h><node text="{phone["tab"]} is open" {box}/><node content-desc="Documents" {box}/></h>'
            if command == "input tap 250 250":
                phone["message"] = None
            elif command == "input tap 50 50":
                phone["taps"] += 1
                if phone["taps"] == 1 and (message or lost):
                    phone["message"] = message
                elif not phone["message"]:
                    phone["tab"] = "Documents"
            return ""

        with patch.object(journeys, "shell", shell), patch.object(journeys.time, "sleep"):
            journeys.restart()
        return phone["tab"], phone["taps"]

    def test_documents_opens_after_an_android_message_took_the_tap(self):
        self.assertEqual(self.restart(), ("Documents", 1))
        self.assertEqual(self.restart(message="Pixel Launcher"), ("Documents", 2))

    def test_a_tap_lost_without_a_message_is_not_repeated(self):
        self.assertEqual(self.restart(lost=True), ("Home", 1))

    def test_votic_not_responding_still_fails(self):
        with self.assertRaisesRegex(AssertionError, "Votic stopped responding"):
            self.restart(message="Votic")


if __name__ == "__main__":
    unittest.main()
