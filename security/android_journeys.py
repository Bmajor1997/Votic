"""Run complete Votic journeys in the installed preview app on an Android emulator.

    python3 security/android_journeys.py [part of a journey's name ...]

Needs the preview release installed, on an emulator image with Android's own reading voice. Every journey starts from
a cleared app, uses "Explore Votic without an account" and the same controls a person does, and reads the result off
the screen. Nothing reaches a server. android_account_journeys.py covers signed-in accounts.
"""
import json
from pathlib import Path
import re
import subprocess
import sys
import time
import traceback
import xml.etree.ElementTree as ET

PACKAGE = "com.votic.app"
DOCUMENT = "Votic-journey"
RESULTS = Path("device-results.json")
DUMP = "/sdcard/votic-journey.xml"
JOURNEYS = []


def journey(name):
    def add(run):
        JOURNEYS.append((name, run))
        return run
    return add


def adb(*args, timeout=30):
    return subprocess.run(["adb", *args], check=True, capture_output=True, text=True, timeout=timeout).stdout


def shell(command, timeout=30):
    return adb("shell", command, timeout=timeout)


def words(node):
    return [value for value in (node.get("content-desc"), node.get("text")) if value]


def fits(value, label):
    return bool(label.search(value)) if isinstance(label, re.Pattern) else value == label


def bounds(node):
    found = re.fullmatch(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", node.get("bounds", ""))
    x1, y1, x2, y2 = map(int, found.groups()) if found else (0, 0, 0, 0)
    return (x1, y1, x2, y2) if x2 > x1 and y2 > y1 else None


def answer_android(root):
    """Lets one of Android's own apps carry on when a busy emulator says it isn't responding. Votic itself fails."""
    title = next((text for node in root.iter("node") for text in words(node) if re.search(r"isn.t responding", text)), None)
    if not title:
        return False
    if "Votic" in title:
        raise AssertionError("Votic stopped responding")
    for node in root.iter("node"):
        if node.get("resource-id") == "android:id/aerr_wait" and bounds(node):
            tap_node(node)
            return True
    return False


def screen():
    """What is on the screen now. An old copy is never read again when Android can't make a new one."""
    for _ in range(20):
        try:
            text = shell(f"rm -f {DUMP}; uiautomator dump {DUMP} >/dev/null 2>&1; cat {DUMP}", timeout=40)
            root = ET.fromstring(text)
        except (subprocess.SubprocessError, ET.ParseError):
            time.sleep(0.5)
            continue
        if not answer_android(root) and not dismiss_tour(root):
            return root
    raise AssertionError("Android could not describe the screen")


def shown(root):
    return [text for node in root.iter("node") if bounds(node) for text in words(node)]


def find(root, label):
    """The matching control in front: Android lists a screen that is covered before the one that covers it."""
    found = [node for node in root.iter("node") if bounds(node) and any(fits(text, label) for text in words(node))]
    return found[-1] if found else None


def wait_for(label, seconds=30):
    end = time.monotonic() + seconds
    while True:
        root = screen()
        node = find(root, label)
        if node is not None:
            return node
        if time.monotonic() > end:
            raise AssertionError(f"Expected {label!r} on the screen")
        time.sleep(0.3)


def wait_gone(label, seconds=20):
    end = time.monotonic() + seconds
    while find(screen(), label) is not None:
        if time.monotonic() > end:
            raise AssertionError(f"Expected {label!r} to leave the screen")
        time.sleep(0.3)


def absent(*labels):
    root = screen()
    for label in labels:
        assert find(root, label) is None, f"{label!r} should not be on the screen"


def tap_node(node):
    x1, y1, x2, y2 = bounds(node)
    shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")


def tap(label, seconds=30):
    tap_node(wait_for(label, seconds))


def scroll_to(label, up=False, limit=14):
    """Brings a control into the middle of the screen, clear of bars pinned to its edges."""
    for _ in range(limit):
        root = screen()
        height = max(box[3] for node in root.iter("node") if (box := bounds(node)))
        node = find(root, label)
        if node is not None:
            middle = (bounds(node)[1] + bounds(node)[3]) / 2 / height
            if 0.12 < middle < 0.78:
                return node
            up = middle <= 0.12
        start, end = (0.4, 0.65) if up else (0.65, 0.4)
        shell(f"input swipe 540 {int(height * start)} 540 {int(height * end)} 400")
        time.sleep(0.5)
    if node is not None:
        return node
    raise AssertionError(f"Expected {label!r} somewhere on the page")


def scroll_tap(label, up=False):
    tap_node(scroll_to(label, up))


def keyboard(text):
    lines = text.split("\n")
    for index, line in enumerate(lines):
        if index:
            shell("input keyevent 66")
        safe = line.replace(" ", "%s")
        assert re.fullmatch(r"[\w%.,/@?-]+", safe), line
        shell(f"input text '{safe}'")


def fill(label, text, scroll=False):
    tap_node(scroll_to(label) if scroll else wait_for(label))
    time.sleep(0.5)
    keyboard(text)


def back():
    shell("input keyevent 4")


def dismiss_tour(root):
    """Closes the optional walkthrough and the one-time tips that can cover a screen."""
    node = find(root, re.compile("^(I'll explore on my own|Skip walkthrough|Got it)$"))
    if node is None:
        return False
    tap_node(node)
    return True


def launch():
    shell(f"am force-stop {PACKAGE}")
    shell(f"am start -W -n {PACKAGE}/.MainActivity", timeout=90)


def open_tab(tab, sign, seconds=60):
    """Opens a tab, known by a control only it has. The bar shows before a starting app takes taps, so one can be lost."""
    end = time.monotonic() + seconds
    while True:
        root = screen()
        if find(root, sign) is not None:
            return
        node = find(root, tab)
        if node is not None:
            tap_node(node)
        assert time.monotonic() < end, f"The {tab} tab did not open: {shown(root)}"
        time.sleep(1)


def restart():
    """Ends the app's process, then opens it again on the Documents tab."""
    launch()
    open_tab("Documents", "Add document")


def begin():
    """A phone that has never opened Votic, taken to the Documents tab without an account."""
    shell(f"am force-stop {PACKAGE}; pm clear {PACKAGE}")
    shell(f"pm grant {PACKAGE} android.permission.POST_NOTIFICATIONS")
    launch()
    tap("Get started", 60)
    steps = ["Explore Votic without an account", "Create my account", "Skip this step", "Continue", "Start using Votic",
             "Done"]
    for _ in range(40):
        root = screen()
        if find(root, "Add document") is not None:
            return
        control = next((node for label in steps if (node := find(root, label)) is not None), None)
        if control is None:
            control = find(root, "Documents")
        if control is not None:
            tap_node(control)
        time.sleep(1)
    raise AssertionError("The Documents tab did not open")


def choose_file(name):
    """Chooses a downloaded file in Android's own file picker, as a person would."""
    file = re.compile(rf"^{re.escape(name)}")
    wait_for(re.compile(rf"^({re.escape(name)}|Show roots)"))
    if find(screen(), file) is None:
        tap("Show roots")
        tap("Downloads")
    tap(file)


def add_document(name=f"{DOCUMENT}.txt"):
    tap("Add document")
    tap("Choose file or cloud storage")
    choose_file(name)
    if not name.endswith(".txt"):
        agree_to_ai()
    wait_for("Close reader", 60)


def agree_to_ai():
    """A PDF is read by the server and a question is answered there, so the app asks first. It asks an account once."""
    if find(screen(), "Agree to AI sharing") is None:
        wait_for(re.compile("^(Agree to AI sharing|Close reader)$"), 60)
    if find(screen(), "Agree to AI sharing") is not None:
        tap("Agree to AI sharing")


def open_document(mode, name=DOCUMENT):
    tap(re.compile(rf"^Open .*{name.replace('-', '.')}", re.I))
    if mode:
        tap(re.compile(rf"^{mode}\b"))
    wait_for("Close reader")


READ = re.compile(r"^\d+% read$")


def progress():
    return int(text_of(READ).split("%")[0])


def page_with(*expected, seconds=30):
    """The words on the screen once every expected one is there. A document's header appears before its pages do."""
    end = time.monotonic() + seconds
    while True:
        page = "\n".join(shown(screen()))
        missing = [text for text in expected if text not in page]
        if not missing:
            return page
        assert time.monotonic() < end, f"Expected {missing} on the page:\n{page}"
        time.sleep(0.3)


def passages_on_page():
    """The numbered passages on the page in front. One that began on the page before still counts."""
    page = next(text for text in shown(screen())[::-1] if re.search(r"Passage \d+ describes", text))
    numbers = [int(number) for number in re.findall(r"Passage (\d+) describes", page)]
    return numbers if page.startswith("Passage") else [numbers[0] - 1, *numbers]


def text_of(label):
    return next(text for text in words(wait_for(label)) if fits(text, label))


def checked(label):
    """Whether a switch or choice is on, as a screen reader is told."""
    wait_for(label)
    return any(node.get("checked") == "true" or node.get("selected") == "true" for node in screen().iter("node")
               if bounds(node) and any(fits(text, label) for text in words(node)))


def player():
    """What Android's media controls say Votic's narration is doing."""
    report = shell("dumpsys media_session")
    ours = report[report.find(PACKAGE):]
    found = re.search(r"state=(?:PlaybackState \{state=)?(\w+)", ours)
    return found[1] if found else "none"


def wait_player(states, seconds=30):
    end = time.monotonic() + seconds
    while (now := player()) not in states:
        assert time.monotonic() < end, f"Android's media controls say {now!r}, expected one of {states}"
        time.sleep(0.5)


@journey("an imported document keeps every language's words and is still in the library after a restart")
def import_and_reopen():
    begin()
    add_document()
    page_with("Η γρήγορη αλεπού διαβάζει ένα βιβλίο", "静かな朝に本を読みます", "القراءة نافذة على العالم",
              "L’été, Zoé dévora un gâteau exquis")
    tap("Close reader")
    wait_for("Add document")
    restart()
    open_document("Read")
    page_with("静かな朝に本を読みます")


@journey("large text, high contrast and the reading position are kept after a restart")
def reader_settings():
    begin()
    add_document()
    tap("Show reading tools")
    tap("Text")
    tap("A++")
    tap("Close reader controls")
    tap("Color")
    assert not checked("High contrast")
    tap("High contrast")
    assert checked("High contrast")
    tap("Close reader controls")
    for _ in range(4):
        tap("Next page")
        time.sleep(0.5)
    reached = progress()
    assert reached > 0
    reading = passages_on_page()[0]
    tap("Close reader")
    restart()
    open_document("Read")
    assert abs(progress() - reached) <= 1, (reached, progress())
    assert reading in passages_on_page(), (reading, passages_on_page())
    tap("Show reading tools")
    tap("Color")
    assert checked("High contrast")
    tap("Close reader controls")
    tap("Text")
    assert checked("A++") and not checked("A")


@journey("pausing from Android's media controls while Votic is in the background keeps the place after a restart")
def background_pause():
    begin()
    add_document()
    tap("Close reader")
    open_document("Listen")
    if player() not in ("3", "PLAYING"):
        tap("Play")
    wait_player(("3", "PLAYING"), 60)
    time.sleep(25)
    shell("input keyevent 3")
    time.sleep(5)
    wait_player(("3", "PLAYING"))
    shell("cmd statusbar expand-notifications")
    tap("Pause")
    wait_player(("2", "PAUSED"))
    shell("cmd statusbar collapse")
    shell(f"am start -W -n {PACKAGE}/.MainActivity")
    wait_for("Play")
    time.sleep(3)
    reached = progress()
    assert reached > 0
    restart()
    open_document("Read")
    kept = progress()
    assert abs(kept - reached) <= 1, (reached, kept)
    tap("Listen")
    if player() not in ("3", "PLAYING"):
        tap("Play")
    wait_player(("3", "PLAYING"), 60)
    time.sleep(15)
    tap("Pause")
    wait_player(("2", "PAUSED"))
    assert progress() > reached


def main(wanted):
    chosen = [(name, run) for name, run in JOURNEYS if not wanted or any(part in name for part in wanted)]
    assert chosen, "No journey has that name"
    # The signed-in journeys add to the results of the others.
    results = json.loads(RESULTS.read_text()) if RESULTS.exists() else []
    for name, run in chosen:
        started = time.monotonic()
        error = None
        try:
            run()
        except (AssertionError, subprocess.SubprocessError, StopIteration) as problem:
            error = f"{type(problem).__name__}: {problem}"
            traceback.print_exc()
            # A crash of native code: its reason and first frames, which the general log below would push out.
            crash = adb("logcat", "-d", "-b", "crash", "-v", "time").splitlines()
            print("Android's crash log:", *[line[:260] for line in crash if re.search(r"signal \d|Abort message|Cause:|FATAL|Exception|name: |#[01]\d pc", line)][:40], sep="\n")
            log = adb("logcat", "-d", "-v", "time", "-s", "ActivityManager:I", "AndroidRuntime:E", "ReactNativeJS:W", "libc:F", "DEBUG:F")
            print("Android's log:", *[line for line in log.splitlines() if re.search(PACKAGE + "|FATAL|ReactNativeJS|signal", line)][-25:], sep="\n")
            try:
                # The picture first: a screen that never holds still can be seen, but not read.
                Path(f"device-failure-{len(results) + 1}.png").write_bytes(
                    subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=30).stdout)
                print("On screen:", json.dumps(shown(screen()), ensure_ascii=False))
            except (AssertionError, subprocess.SubprocessError) as other:
                print("The screen could not be read:", other)
        print(f"{'FAILED' if error else 'passed'} {name} ({time.monotonic() - started:.0f} s)", flush=True)
        results.append({"path": f"security/{Path(sys.argv[0]).name}", "name": name, "ok": error is None, "error": error})
        RESULTS.write_text(json.dumps(results, indent=2) + "\n")
    if any(not result["ok"] for result in results[-len(chosen):]):
        raise SystemExit(1)


if __name__ == "__main__":
    main(sys.argv[1:])
