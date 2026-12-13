"""Exercise the installed Pi CLI in a temporary workspace with a scripted provider."""

import argparse
import errno
import fcntl
import os
import pty
import re
import select
import struct
import subprocess
import tempfile
import termios
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def assert_frame(output, width, colored):
    # The fixture patch is ASCII; the only non-ASCII cells are the box glyphs.
    raw_rows = re.split(rb"\r?\r\n", output)
    sgr = rb"\x1b\[([0-9;]*)m"
    lines = []
    for row in raw_rows:
        text = re.sub(rb"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\]8;;\x07", b"", row)
        text = text.decode("utf8", errors="replace").strip()
        lines.append((row, text))
    start = next(i for i, (_, text) in enumerate(lines) if text.startswith("╭─ diff "))
    end = next(i for i, (_, text) in enumerate(lines[start:], start) if text.startswith("╰─"))
    frame = lines[start : end + 1]
    size = len(frame[0][1])
    assert size <= width and all(len(text) == size for _, text in frame)
    assert frame[0][1].endswith("╮") and frame[-1][1].endswith("╯")
    assert all(text.startswith("│ ") and text.endswith(" │") for _, text in frame[1:-1])
    assert all("```" not in text and "[Copy]" not in text for _, text in frame)
    assert any("edit" in text and "notes.txt" in text for _, text in lines[:start])

    def foreground(label):
        row = next(row for row, text in frame if label in text)
        styles = re.findall(sgr, row.split(label.encode(), 1)[0])
        return [s for s in styles if s not in (b"", b"0", b"39", b"22;39")]

    add = foreground("+Build a kite")
    remove = foreground("-Build a rocket")
    metadata = foreground("--- a/notes.txt")
    context = foreground("Check the weather")
    if colored:
        assert len({tuple(add), tuple(remove), tuple(metadata), tuple(context)}) == 4
        assert add[-1] in (b"32", b"92", b"38;5;2", b"38;5;10")
        assert remove[-1] in (b"31", b"91", b"38;5;1", b"38;5;9")
    else:
        assert not any((add, remove, metadata, context))
    for row, _ in frame:
        assert not any(re.search(rb"(^|;)48;", style) for style in re.findall(sgr, row))


def run(pi, raw_output, alternate, width=100, no_color=False, rows=45, extra=(), theme=None):
    with tempfile.TemporaryDirectory(prefix="pi-classic-diff-", dir="/tmp") as temp:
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
        (base / "alias-target.txt").write_text("SYMLINK_OLD\nSYMLINK_CONTEXT\n")
        (cwd / "alias.txt").symlink_to("../alias-target.txt")
        (base / "outside.txt").write_text("PARENT_OLD\nPARENT_CONTEXT\n")
        absolute = Path(temp) / "private-smoke-parent" / "absolute.txt"
        absolute.parent.mkdir()
        absolute.write_text("ABSOLUTE_OLD\nABSOLUTE_CONTEXT\n")
        env = {"PATH": os.environ["PATH"], "TERM": "xterm-256color", "PI_OFFLINE": "1", "PI_TRUE_COLOR": "0",
               "SMOKE_ABSOLUTE_EDIT": str(absolute)}
        for name in ("HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "PI_CODING_AGENT_DIR", "TMPDIR"):
            folder = base / name.lower()
            folder.mkdir()
            env[name] = str(folder)
        if alternate:
            env["SMOKE_ALTERNATE_WRITE"] = "1"
        if no_color:
            env["NO_COLOR"] = "1"
        if theme:
            (base / "pi_coding_agent_dir" / "settings.json").write_text(f'{{"theme": "{theme}"}}')
        master, slave = pty.openpty()
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", rows, width, 0, 0))
        command = [pi, "--offline", "--no-session", "--no-approve", "--tui-mode", "regular",
                   "--provider", "diff-smoke", "--model", "local", "--tools", "edit,write,read",
                   "-e", str(ROOT), "-e", str(ROOT / "scripts/smoke-fixture.ts"), *extra, "Update the sample files."]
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
            for text in (b"--- a/notes.txt", b"+++ b/notes.txt", b"@@ -1,4 +1,4 @@", b"-Build a rocket", b"+Build a kite",
                         b"-Schedule: Monday", b"+Schedule: Friday", b"Final redacted read",
                         b"--- a/alias.txt", b"+++ b/alias.txt", b"-SYMLINK_OLD", b"+SYMLINK_NEW", b" SYMLINK_CONTEXT",
                         b"--- a/outside/outside.txt", b"+++ b/outside/outside.txt", b"-PARENT_OLD", b"+PARENT_NEW", b" PARENT_CONTEXT",
                         b"--- a/outside/absolute.txt", b"+++ b/outside/absolute.txt", b"-ABSOLUTE_OLD", b"+ABSOLUTE_NEW", b" ABSOLUTE_CONTEXT",
                         b"edit denied by smoke gate", b"write denied by smoke gate", b"Could not edit file", b"Smoke complete."):
                assert text in output, f"TUI did not show {text!r}:\n{output[-10000:].decode(errors='replace')}"
            assert_frame(output, width, colored=not no_color)
            for text in (b"HIDDEN_", b"BLOCKED_EDIT_CONTENT", b"Intermediate read", b"last seen", b"Extension load error",
                         b"--- a/binary.txt", b"--- a/blocked-edit.txt", b"--- a/missing.txt", b"alias-target.txt",
                         b"private-smoke-parent", str(absolute.parent).encode()):
                assert text not in output, f"TUI should not show {text!r}"
            assert (cwd / "notes.txt").read_text() == notes.replace("rocket", "kite").replace("Monday", "Friday")
            assert (cwd / "blocked-edit.txt").read_text() == "BLOCKED_EDIT_CONTENT\n"
            assert (cwd / "blocked-write.txt").read_text() == "unchanged\n"
            assert (cwd / "alias.txt").is_symlink()
            assert (base / "alias-target.txt").read_text() == "SYMLINK_NEW\nSYMLINK_CONTEXT\n"
            assert (cwd / "binary.txt").read_text() == "HIDDEN_BINARY_NEW\0\n"
            assert (base / "outside.txt").read_text() == "PARENT_NEW\nPARENT_CONTEXT\n"
            assert absolute.read_text() == "ABSOLUTE_NEW\nABSOLUTE_CONTEXT\n"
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
            print(f"Pi TUI smoke passed ({width} columns, NO_COLOR={no_color}, {backend} write, multi-edit, outside and symlink edits, denial, final redaction).")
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
    parser.add_argument("--rows", type=int, default=45)
    parser.add_argument("--theme", help="write this theme into the isolated profile's settings.json")
    parser.add_argument("--extra", action="append", default=[], metavar="PATH",
                        help="load another extension/package with -e (repeatable)")
    args = parser.parse_args()
    extra = tuple(part for item in args.extra for part in ("-e", item))
    run(args.pi.resolve(), args.raw_output, False, rows=args.rows, extra=extra, theme=args.theme)
    run(args.pi.resolve(), None, True, width=54, no_color=True, rows=args.rows, extra=extra, theme=args.theme)
