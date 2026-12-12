"""Exercise the installed Pi CLI in a temporary workspace with a scripted provider."""

import argparse
import errno
import fcntl
import os
import pty
import select
import struct
import subprocess
import tempfile
import termios
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(pi, raw_output, alternate):
    with tempfile.TemporaryDirectory(prefix="pi-classic-diff-") as temp:
        base = Path(temp).resolve()
        cwd = base / "workspace"
        cwd.mkdir()
        notes = "Build a rocket\nCheck the weather\nBring a friend\nSchedule: Monday\n"
        (cwd / "notes.txt").write_text(notes)
        (cwd / "blocked-edit.txt").write_text("BLOCKED_EDIT_CONTENT\n")
        (cwd / "blocked-write.txt").write_text("unchanged\n")
        (cwd / "binary.txt").write_text("HIDDEN_BINARY_OLD\0\n")
        (cwd / "overwritten.txt").write_text("HIDDEN_PREVIOUS_CONTENT\n")
        (cwd / "visible-read.txt").write_text("HIDDEN_READ_BYTES\n")
        (cwd / "truncated.txt").write_bytes(b"HIDDEN_TRUNCATED\n" + b"x" * (256 * 1024))
        (cwd / "invalid-utf8.txt").write_bytes(b"HIDDEN_INVALID_UTF8\xff\n")
        (cwd / "alias-target.txt").write_text("HIDDEN_ALIAS_OLD\n")
        (cwd / "alias.txt").symlink_to("alias-target.txt")
        (base / "outside.txt").write_text("HIDDEN_OUTSIDE_OLD\n")
        env = {"PATH": os.environ["PATH"], "TERM": "xterm-256color", "PI_OFFLINE": "1"}
        for name in ("HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "PI_CODING_AGENT_DIR", "TMPDIR"):
            folder = base / name.lower()
            folder.mkdir()
            env[name] = str(folder)
        if alternate:
            env["SMOKE_ALTERNATE_WRITE"] = "1"
        master, slave = pty.openpty()
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 45, 100, 0, 0))
        command = [pi, "--offline", "--no-session", "--no-approve", "--tui-mode", "regular",
                   "--provider", "diff-smoke", "--model", "local", "--tools", "edit,write,read",
                   "-e", str(ROOT), "-e", str(ROOT / "scripts/smoke-fixture.ts"), "Update the sample files."]
        proc = subprocess.Popen(command, cwd=cwd, env=env, stdin=slave, stdout=slave, stderr=slave)
        os.close(slave)
        output = bytearray()
        try:
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if select.select([master], [], [], 0.2)[0]:
                    try:
                        output.extend(os.read(master, 65536))
                    except OSError as error:
                        if error.errno != errno.EIO:
                            raise
                        break
                elif b"Smoke complete." in output or proc.poll() is not None:
                    break
            if raw_output:
                raw_output.write_bytes(output)
            for text in (b"--- notes.txt", b"+++ notes.txt", b"@@ -1,4 +1,4 @@", b"-Build a rocket", b"+Build a kite",
                         b"-Schedule: Monday", b"+Schedule: Friday", b"Final redacted read",
                         b"edit denied by smoke gate", b"write denied by smoke gate", b"Could not edit file", b"Smoke complete."):
                assert text in output, f"TUI did not show {text!r}:\n{output[-10000:].decode(errors='replace')}"
            for text in (b"HIDDEN_", b"BLOCKED_EDIT_CONTENT", b"Intermediate read", b"last seen", b"Extension load error"):
                assert text not in output, f"TUI should not show {text!r}"
            assert (cwd / "notes.txt").read_text() == notes.replace("rocket", "kite").replace("Monday", "Friday")
            assert (cwd / "blocked-edit.txt").read_text() == "BLOCKED_EDIT_CONTENT\n"
            assert (cwd / "blocked-write.txt").read_text() == "unchanged\n"
            assert (cwd / "alias-target.txt").read_text() == "HIDDEN_ALIAS_NEW\n"
            assert (cwd / "binary.txt").read_text() == "HIDDEN_BINARY_NEW\0\n"
            assert (base / "outside.txt").read_text() == "HIDDEN_OUTSIDE_NEW\n"
            if alternate:
                assert b"Alternate write renderer" in output
                assert b"Proposed write text" not in output
                assert (cwd / "overwritten.txt").read_text() == "HIDDEN_PREVIOUS_CONTENT\n"
                assert not (cwd / "subdir/new.txt").exists()
            else:
                assert b"Proposed write text" in output
                assert b"Second native write text" in output
                assert b"New native write text" in output
                assert (cwd / "overwritten.txt").read_text() == "Second native write text\n"
                assert (cwd / "subdir/new.txt").read_text() == "New native write text\n"
            backend = "alternate" if alternate else "native"
            print(f"Pi TUI smoke passed ({backend} write, multi-edit, denial, final redaction).")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
            os.close(master)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pi", default=ROOT / "node_modules/.bin/pi", type=Path)
    parser.add_argument("--raw-output", type=Path)
    args = parser.parse_args()
    run(args.pi.resolve(), args.raw_output, False)
    run(args.pi.resolve(), None, True)
