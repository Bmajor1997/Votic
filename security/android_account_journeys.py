"""Run the journeys that need an account, in the development app on an Android emulator.

    python3 security/android_account_journeys.py [part of a journey's name ...]

Needs the development app installed, its bundler, and security/device_server.mjs with device-state.json. The app signs
in with Firebase's own code and uses the real Votic server. The sign-in, subscription and AI services are stand-ins, so
real accounts, store purchases and the quality of AI answers are not covered here.
"""
from http.client import HTTPConnection
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import time

import android_journeys as phone
from android_journeys import (absent, add_document, agree_to_ai, choose_file, fill, find, journey, launch, open_document, open_tab, page_with,
                              restart, scroll_tap, screen, shell, shown, tap, tap_node, text_of, wait_for, wait_player)

PASSWORD = "Journey-password-1"
STATE = Path("device-state.json")
SERVER = ("127.0.0.1", 4173)
REPORT = "two-column-mixed-fonts.pdf"
SETUP = ["Skip this step", "Continue", "Start using Votic", "Done"]
phone.JOURNEYS.clear()


def services(answers=True, deletes=True, **plans):
    """What the stand-in services say from now on."""
    state = dict(answers=answers, deletes=deletes, plans={f"{name}@example.com": plan for name, plan in plans.items()})
    STATE.write_text(json.dumps(state) + "\n")


def begin():
    """A phone that has never opened Votic, at the first screen for accounts."""
    services()
    shell(f"am force-stop {phone.PACKAGE}; pm clear {phone.PACKAGE}")
    shell(f"pm grant {phone.PACKAGE} android.permission.POST_NOTIFICATIONS")
    launch()
    wait_for("I already have an account", 120)
    for _ in range(20):
        root = screen()
        if find(root, "Forgot password?") is not None or find(root, "Sign in") is not None:
            return
        node = find(root, "I already have an account")
        if node is not None:
            tap_node(node)
        time.sleep(1)
    raise AssertionError("The screen for accounts did not open")


def sign_in(name, password):
    if find(screen(), "Email") is None and find(screen(), "Password") is None:
        tap("Sign in")
    wait_for("Forgot password?")
    fields = [node for node in screen().iter("node") if node.get("class") == "android.widget.EditText"]
    assert len(fields) == 2, shown(screen())
    email = f"{name}@example.com"
    for node, text in zip(fields, (email, password)):
        for _ in range(3):
            tap_node(node)
            time.sleep(0.5)
            shell("input keyevent 123")
            shell("input keyevent " + " ".join(["67"] * 40))
            phone.keyboard(text)
            # A busy emulator can lose a key. What a password box holds can't be read.
            if text != email or find(screen(), email) is not None:
                break
    phone.back()
    time.sleep(0.5)
    tap("Sign in")


def finish_setup():
    """Answers the questions a new account gets, then opens the Documents tab."""
    for _ in range(40):
        root = screen()
        if find(root, "Add document") is not None:
            return
        node = next((node for label in ("Documents", *SETUP) if (node := find(root, label)) is not None), None)
        if node is not None:
            tap_node(node)
        time.sleep(1)
    raise AssertionError("The Documents tab did not open")


def sign_out():
    tap("Settings")
    scroll_tap("Sign out")
    wait_for("Sign out?")
    tap(re.compile("^sign out$", re.I))
    wait_for(re.compile("^(Sign in|Forgot password\\?)$"))


def save_note(text):
    """Keeps a note with the passage in front, in the open Reader."""
    tap("Save current passage")
    fill("Note about saved passage", text)
    phone.back()
    scroll_tap("Save passage")
    wait_for("Edit saved passage")


def credits_left():
    """The share of the month's AI credits that Settings shows."""
    tap("Settings")
    label = text_of(re.compile(r"^\d+% of this month's AI credits left"))
    tap("Documents")
    return int(label.split("%")[0])


def month_on_server(name, password):
    """The month's AI credits as the server counts them for this account: used, and the share that is left."""
    def post(path, headers, body):
        server = HTTPConnection(*SERVER, timeout=30)
        server.request("POST", path, json.dumps(body), {"Content-Type": "application/json", **headers})
        answer = server.getresponse()
        assert answer.status == 200, (path, answer.status)
        return json.load(answer)
    account = {"email": f"{name}@example.com", "password": password}
    token = post("/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword", {}, account)["idToken"]
    month = post("/api/ai-usage", {"Authorization": f"Bearer {token}"}, {})["monthly"]
    return month["used"], month["percentRemaining"]


@journey("a wrong password opens nothing, and one account's documents never reach the next account")
def two_accounts():
    begin()
    sign_in("ada", "Wrong-password-1")
    wait_for(re.compile("^That email and password don.t match"))
    absent("Documents")
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    tap("Close reader")
    wait_for(re.compile("^Open .*Votic.journey", re.I))
    sign_out()
    sign_in("ben", PASSWORD)
    finish_setup()
    wait_for("No documents yet")
    absent(re.compile("Votic.journey", re.I))
    sign_out()
    sign_in("ada", PASSWORD)
    finish_setup()
    open_document("Read")
    # The session is kept too: an ended app opens on the same account.
    tap("Close reader")
    restart()
    wait_for(re.compile("^Open .*Votic.journey", re.I))


@journey("a PDF read by the server opens with its columns in order and is still there after a restart")
def server_pdf():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document(REPORT)
    in_order = ("Section 1.", "Paragraph 1", "Short end 1.", "Section 2.")
    page = page_with("Page 1 of", "Section 1.")
    turned = 0
    while in_order[-1] not in page and turned < 3:
        turned += 1
        tap("Next page")
        page += page_with(f"Page {turned + 1} of")
    missing = [words for words in in_order if words not in page]
    assert not missing, f"Expected {missing} in the first pages:\n{page}"
    places = [page.index(words) for words in in_order]
    assert places == sorted(places), page
    for number in range(turned, 0, -1):
        tap("Previous page")
        page_with(f"Page {number} of")
    tap("Close reader")
    restart()
    open_document("Read", "two.column.mixed.fonts")
    page_with("Section 1.")


@journey("a question that failed stays on the screen, is answered when asked again and costs credits once")
def ask_again():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    tap("Close reader")
    before, whole = month_on_server("ada", PASSWORD)
    assert credits_left() == whole
    services(answers=False)
    open_document("Read")
    question = "How does it begin?"
    tap("Ask about this part")
    fill("Ask Votic a question", question)
    tap("Send question")
    agree_to_ai()
    wait_for(re.compile("(could not|couldn.t|unavailable|try again)", re.I), 60)
    wait_for(question)
    absent(re.compile("It begins with"))
    assert month_on_server("ada", PASSWORD) == (before, whole), "A question that failed was charged"
    services(answers=True)
    fill("Ask Votic a question", question)
    tap("Send question")
    wait_for(re.compile("It begins with: The Votic journey document"), 60)
    tap("Close Ask Votic")
    tap("Close reader")
    after, left = month_on_server("ada", PASSWORD)
    assert after == before + 1, (before, after)
    assert credits_left() == left < whole, (whole, left)


def keep_picture(name):
    """What the screen looks like, for the person who reviews the change."""
    Path(f"device-screen-{name}.png").write_bytes(
        subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=30, check=True).stdout)


@journey("an answer on the Ask tab names its document and is heard from its passage")
def ask_tab():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    tap("Close reader")
    tap("Ask")
    wait_for(re.compile("^Asking about "))
    wait_for("Change document")
    fill("Ask Votic a question", "How does it begin?")
    keep_picture("ask-typing")
    tap("Send question")
    agree_to_ai()
    wait_for(re.compile("It begins with: The Votic journey document"), 60)
    keep_picture("ask")
    scroll_tap(re.compile("^Hear it in the document, Passage 1"))
    wait_player(("3", "PLAYING"), 60)
    keep_picture("listen")
    tap("Pause")
    tap("Close reader")
    # The conversation is still there.
    wait_for(re.compile("It begins with: The Votic journey document"))


@journey("the plan and its allowance follow the verified subscription, not the phone")
def verified_plan():
    begin()
    sign_in("ben", PASSWORD)
    finish_setup()
    tap("Settings")
    tap(re.compile(r"^\d+% of this month's AI credits left"))
    wait_for(re.compile("^VOTIC FREE"))
    services(ben="plus")
    shell("input keyevent 3")
    time.sleep(2)
    shell(f"am start -W -n {phone.PACKAGE}/.MainActivity")
    wait_for(re.compile("^VOTIC PLUS"))
    wait_for("100% remaining")
    services()


def change_storage(change):
    """Ends the app and changes what it stored. `change` gets the rows as {key: value} and edits them."""
    shell(f"am force-stop {phone.PACKAGE}")
    names = ("RKStorage", "RKStorage-wal")
    with tempfile.TemporaryDirectory() as folder:
        for name in names:
            copy = subprocess.run(["adb", "exec-out", f"run-as {phone.PACKAGE} cat databases/{name} 2>/dev/null"],
                                  capture_output=True, timeout=60).stdout
            (Path(folder) / name).write_bytes(copy) if copy else None
        file = Path(folder) / names[0]
        data = sqlite3.connect(file)
        rows = dict(data.execute("SELECT key, value FROM catalystLocalStorage"))
        assert rows, "The app stored nothing"
        changed = dict(rows)
        change(changed)
        with data:
            data.executemany("UPDATE catalystLocalStorage SET value = ? WHERE key = ?",
                             [(value, key) for key, value in changed.items() if rows[key] != value])
        data.execute("PRAGMA journal_mode=DELETE")
        data.close()
        phone.adb("push", str(file), "/data/local/tmp/RKStorage")
    shell(f"chmod 644 /data/local/tmp/RKStorage; run-as {phone.PACKAGE} sh -c "
          "'cat /data/local/tmp/RKStorage > databases/RKStorage && rm -f databases/RKStorage-*'; rm /data/local/tmp/RKStorage")
    return rows


@journey("a library that can't be read is left as it was, one damaged text hides no other, and a repair brings all back")
def damaged_library():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    tap("Close reader")
    add_document(REPORT)
    tap("Close reader")
    kept = {}

    def damage_list(rows):
        key = next(key for key in rows if "journey-ada:votic.mobile.library.v2" in key and "Votic" in rows[key])
        kept[key] = rows[key]
        rows[key] = rows[key][:-20]

    def repair(rows):
        for key, value in kept.items():
            # The app was used while this was damaged, and must not have written over it.
            assert rows[key] != value and (value.startswith(rows[key]) or not rows[key]), key
            rows[key] = value
        kept.clear()

    def damage_text(rows):
        key = next(key for key in rows if "journey-ada:votic.mobile.document-text" in key and "Votic journey" in rows[key])
        kept[key] = rows[key]
        # Longer than any part that Votic writes, so it can't be a text of its own.
        rows[key] = "x" * 500_001

    change_storage(damage_list)
    restart()
    wait_for(re.compile("could not read its saved library"))
    absent(re.compile("^Open .*Votic.journey", re.I))
    change_storage(repair)
    restart()
    wait_for(re.compile("^Open .*Votic.journey", re.I))
    wait_for(re.compile("^Open .*two.column", re.I))
    original = change_storage(damage_text)
    restart()
    wait_for(re.compile("could not be opened, so it is hidden"))
    wait_for(re.compile("^Open .*two.column", re.I))
    absent(re.compile("^Open .*Votic.journey", re.I))
    text = {key: original[key] for key in kept}
    change_storage(lambda rows: rows.update(text))
    restart()
    open_document("Read")


@journey("a saved passage keeps its edited note after a restart, opens the Reader, and comes back after it was deleted")
def notes():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    save_note("First thought")
    tap("Close reader")
    notebook = re.compile("^Open Votic.journey notebook$", re.I)
    note = re.compile(r"^Note\. .*From Votic.journey, ", re.I)
    tap("Notes")
    wait_for("Quick Note")
    keep_picture("notes")
    scroll_tap(notebook)
    scroll_tap(note)
    wait_for("Edit this note")
    keep_picture("note")
    scroll_tap("Edit this note")
    fill("Note text", " and a second")
    phone.back()
    scroll_tap("Save note")
    edited = re.compile("First thought and a second")
    wait_for(edited)
    # Changes are saved within two seconds of being made.
    time.sleep(2)
    launch()
    open_tab("Notes", "Quick Note")
    scroll_tap(notebook)
    scroll_tap(note)
    wait_for(edited)
    scroll_tap("Open this passage in Reader")
    wait_for("Edit saved passage")
    tap("Close reader")
    tap("Notes")
    scroll_tap("Select notes")
    scroll_tap(re.compile("^Select note from Votic.journey$", re.I))
    scroll_tap("Delete 1 note", up=True)
    tap(re.compile("^Remove$", re.I))
    phone.wait_gone(edited)
    tap("Settings")
    wait_for(re.compile("^Appearance"))
    keep_picture("settings")
    scroll_tap(re.compile("Backups, deleted items, drafts"))
    scroll_tap(re.compile("^Recently Deleted"))
    wait_for(re.compile("^Restore "))
    keep_picture("recently-deleted")
    tap(re.compile("^Restore "))
    phone.back()
    tap("Back to Settings")
    tap("Notes")
    phone.scroll_to(edited)


def download(name, text):
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder, name)
        file.write_text(text, encoding="utf-8")
        phone.adb("push", str(file), f"/sdcard/Download/{name}")
    shell(f"am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/{name}")


def open_backups():
    tap("Settings")
    scroll_tap(re.compile("Backups, deleted items, drafts"))
    scroll_tap(re.compile("^Library backup & restore"))


@journey("a backup brings a document and its note into another account without a sign-in, and a damaged one changes nothing")
def backup():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    save_note("Kept in the backup")
    tap("Close reader")
    open_backups()
    scroll_tap("Save library backup")
    # Saving it is up to the app that is chosen here. Votic's part ends with the file it hands over.
    files = f"run-as {phone.PACKAGE} sh -c 'cat cache/LibraryBackups/*.json'"
    end = time.monotonic() + 60
    while not (raw := shell(f"{files} 2>/dev/null || true")).strip().endswith("}"):
        assert time.monotonic() < end, "Votic made no backup"
        time.sleep(1)
    json.loads(raw)
    assert "Votic journey" in raw and not re.search(f"{PASSWORD}|@example.com|eyJ", raw), "The backup holds a sign-in"
    download("damaged-backup.json", raw[:len(raw) // 2])
    download("whole-backup.json", raw)
    # Android's share sheet covers Votic.
    phone.wait_gone("Save library backup", 60)
    restart()
    sign_out()
    sign_in("ben", PASSWORD)
    finish_setup()
    wait_for("No documents yet")
    open_backups()
    scroll_tap("Choose backup to restore")
    choose_file("damaged-backup.json")
    wait_for(re.compile("not a supported, complete Votic library backup"))
    absent("Review backup")
    scroll_tap("Choose backup to restore")
    choose_file("whole-backup.json")
    scroll_tap("Restore this backup")
    wait_for("Restore library?")
    tap(re.compile("^restore$", re.I))
    wait_for("Library restored", 60)
    restart()
    open_document("Read")
    tap("Close reader")
    tap("Notes")
    scroll_tap(re.compile("^Open Votic.journey notebook$", re.I))
    scroll_tap(re.compile(r"^Note\. .*From Votic.journey, ", re.I))
    wait_for(re.compile("Kept in the backup"))


@journey("deleting an account ends its sign-in, leaves nothing of it on the phone and keeps the other person's documents")
def delete_account():
    begin()
    sign_in("ada", PASSWORD)
    finish_setup()
    add_document()
    tap("Close reader")
    sign_out()
    sign_in("cam", PASSWORD)
    finish_setup()
    add_document(REPORT)
    tap("Close reader")
    tap("Settings")
    tap(re.compile("^Account & Membership"))
    scroll_tap(re.compile("^Delete account"))
    for _ in range(3):
        root = screen()
        if find(root, "Keep account") is not None:
            break
        tap(re.compile("^(Continue|Delete my account|Continue to delete account)$"))
        time.sleep(1)
    wait_for("Keep account")
    services(deletes=False)
    scroll_tap("Delete account")
    wait_for("Finish account deletion", 60)
    services()
    tap("Retry deletion")
    wait_for(re.compile("^(Sign in|Forgot password\\?)$"), 60)
    sign_in("cam", PASSWORD)
    wait_for(re.compile("^That email and password don.t match"))
    rows = change_storage(lambda rows: None)
    assert not [key for key in rows if "journey-cam" in key], sorted(rows)
    assert not [key for key, value in rows.items() if "Paragraph 1" in (value or "")], "The deleted account's text is still stored"
    launch()
    wait_for(re.compile("^(Sign in|Forgot password\\?|Get started)$"), 60)
    sign_in("ada", PASSWORD)
    finish_setup()
    wait_for(re.compile("^Open .*Votic.journey", re.I))


if __name__ == "__main__":
    phone.main(sys.argv[1:])
