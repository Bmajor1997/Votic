#!/usr/bin/env python3
"""Drive existing preview UI and the real Android file picker. No authentication bypass."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=30).decode("utf-8", errors="replace")


def nodes():
    adb("shell", "rm", "-f", "/sdcard/votic-functional.xml")
    adb("shell", "uiautomator", "dump", "/sdcard/votic-functional.xml")
    xml = adb("exec-out", "cat", "/sdcard/votic-functional.xml")
    Path("android-smoke-functional.xml").write_text(xml, encoding="utf-8")
    return list(ET.fromstring(xml).iter("node"))


def matching(items, label, package=None, prefix=False):
    for node in items:
        if package and node.get("package") != package:
            continue
        values = [node.get("text", ""), node.get("content-desc", "")]
        if any(value.startswith(label) if prefix else value == label for value in values):
            if node.get("enabled") == "true" and re.fullmatch(r"\[\d+,\d+\]\[\d+,\d+\]", node.get("bounds", "")):
                return node
    return None


def find(label, package="com.votic.app", prefix=False, tap=False):
    for attempt in range(15):
        try:
            items = nodes()
            overlay = next((node for label in ["I'll explore on my own", "Skip walkthrough"] if (node := matching(items, label, "com.votic.app")) is not None), None)
            if overlay is not None:
                left, top, right, bottom = map(int, re.findall(r"\d+", overlay.get("bounds")))
                adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))
                time.sleep(1)
                continue
            node = matching(items, label, package, prefix)
        except ET.ParseError:
            node = None
        if node is not None:
            if tap:
                left, top, right, bottom = map(int, re.findall(r"\d+", node.get("bounds")))
                if right <= left or bottom <= top:
                    raise RuntimeError("Control has no visible bounds: " + label)
                adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))
                time.sleep(1)
            return node
        if attempt in (4, 9):
            adb("shell", "input", "swipe", "500", "1400", "500", "650", "400")
        time.sleep(1)
    raise RuntimeError("Expected functional UI did not appear: " + label)


def main():
    fixture = Path(__file__).with_name("fixtures") / "Votic-smoke.txt"
    adb("push", str(fixture), "/sdcard/Download/Votic-smoke.txt")
    adb("shell", "am", "broadcast", "-a", "android.intent.action.MEDIA_SCANNER_SCAN_FILE", "-d", "file:///sdcard/Download/Votic-smoke.txt")
    find("Get started", tap=True)
    find("Ask: ", prefix=True, tap=True)
    find("Answer: ", prefix=True)  # Prepared deterministic response; no network or paid AI.
    find("Continue", tap=True)
    for _ in range(3):
        find("Skip this step", tap=True)
    find("Create my account", tap=True)
    find("Explore Votic without an account", tap=True)
    # The standard preview entry may show account personalization first.
    for _ in range(12):
        items = nodes()
        if matching(items, "Add document", "com.votic.app") is not None:
            break
        next_control = next((label for label in ["Skip this step", "Continue", "Start using Votic", "Done", "Documents"] if matching(items, label, "com.votic.app") is not None), None)
        if next_control:
            find(next_control, tap=True)
        else:
            time.sleep(2)
    find("Documents", prefix=True, tap=True)
    find("Add document", tap=True)
    find("Choose file or cloud storage", tap=True)
    # Select Download through the system provider rather than injecting private application data.
    items = nodes()
    if matching(items, "Votic-smoke.txt") is None:
        find("Show roots", package=None, tap=True)
        find("Downloads", package=None, tap=True)
    find("Votic-smoke.txt", package=None, tap=True)
    find("The Votic smoke fixture verifies local document importing.", prefix=True)
    find("Close reader", tap=True)
    find("Add document")  # Real navigation after import proves the UI still responds.
    adb("shell", "pidof", "com.votic.app")
    Path("android-smoke-functional-result.txt").write_text("Preview navigation, prepared answer, local text import, reader and return navigation passed.\n", encoding="utf-8")


if __name__ == "__main__":
    main()
