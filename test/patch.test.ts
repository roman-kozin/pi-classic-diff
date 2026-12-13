import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { editColorEnabled, patchPreview, renderPatch } from "../src/patch.ts";

const path = "notes.md";
const headers = `--- ${path}\n+++ ${path}\n`;
const hunk = "@@ -1,2 +1,2 @@\n";
const theme = {
  fg: (token: string, text: string) => {
    const color = { muted: 90, text: 97, toolDiffAdded: 32, toolDiffRemoved: 31 }[token];
    assert.ok(color, token);
    return `\x1b[${color}m${text}\x1b[39m`;
  },
} as Theme;

const frame = (body: string, color = false, pad = 0) =>
  renderPatch(patchPreview(headers + hunk + body, path, false), theme, pad, "ctrl+o", color);

test("golden rounded frame, with bright context, dim metadata and foreground-only changes", () => {
  const rows = frame("-old\n+new\n context\n", true).render(24);
  assert.deepEqual(rows.map(stripTerminalSequences), [
    "╭─ diff ───────────────╮",
    "│ --- a/notes.md       │",
    "│ +++ b/notes.md       │",
    "│ @@ -1,2 +1,2 @@      │",
    "│ -old                 │",
    "│ +new                 │",
    "│  context             │",
    "╰──────────────────────╯",
  ]);
  assert.ok(rows[1].includes(theme.fg("muted", "--- a/notes.md")));
  assert.ok(rows[2].includes(theme.fg("muted", "+++ b/notes.md")));
  assert.ok(rows[3].includes(theme.fg("muted", hunk.trimEnd())));
  assert.ok(rows[4].includes(theme.fg("toolDiffRemoved", "-old")));
  assert.ok(rows[5].includes(theme.fg("toolDiffAdded", "+new")));
  assert.ok(rows[6].includes(theme.fg("text", " context")));
  assert.ok(rows.every((line) => !line.includes("\x1b[48;") && visibleWidth(line) === 24));
});

test("the frame reflows without overflow, keeping whole CJK, emoji and combining graphemes", () => {
  const component = frame("-     漢👍🏽e\u0301\tline\n+" + "x".repeat(800) + "\n", false, 1);
  const wide = component.render(90);
  assert.equal(wide, component.render(90));
  component.invalidate();
  assert.notEqual(wide, component.render(90));
  assert.deepEqual(wide, component.render(90));
  for (const width of [0, 1, 2, 8, 9, 10, 11, 12, 16, 25, 60, 127]) {
    const rows = component.render(width);
    assert.ok(rows.every((row) => visibleWidth(row) <= width), `overflow at ${width}`);
    if (width < 10) continue;
    assert.ok(rows[0].includes("╭─ diff ─"));
    assert.ok(rows.at(-1)?.includes("╰"));
    assert.ok(rows.every((row) => visibleWidth(row.trimEnd()) <= width));
    assert.ok(rows.some((row) => row.includes("漢")));
    assert.ok(rows.some((row) => row.includes("👍🏽")));
    assert.ok(rows.some((row) => row.includes("e\u0301")));
    assert.equal(rows.join("").match(/x/g)?.length, 800);
  }
  assert.ok(wide.some((line) => line.includes("e\u0301    line")));
  assert.ok(wide.every((line) => !line.includes("\t")));
});

test("NO_COLOR and non-TTY do not add styling", () => {
  assert.equal(editColorEnabled(true, "1"), false);
  assert.equal(editColorEnabled(false, ""), false);
  assert.equal(editColorEnabled(true, ""), true);
  assert.ok(frame("-old\n+new\n").render(24).every((line) => line === stripTerminalSequences(line)));
});

test("bounds patch bytes, source lines, and preview size", () => {
  const patch = headers + "@@ -0,0 +1,1100 @@\n" + "+added\n".repeat(1100);
  const collapsed = patchPreview(patch, path, false);
  const expanded = patchPreview(patch, path, true);
  assert.equal(collapsed.notice, "Diff truncated: showing 200 of 1103 patch lines.");
  assert.equal(collapsed.expandable, true);
  assert.equal(expanded.notice, "Diff truncated: showing 1000 of 1103 patch lines.");
  assert.equal(expanded.expandable, false);
  const rows = renderPatch(collapsed, theme, 1, "ctrl+o", false).render(80);
  assert.ok(rows.at(-2)?.includes("╰"));
  assert.match(rows.at(-1) ?? "", /Diff truncated.*ctrl\+o to expand/);
  assert.match(patchPreview(headers + "語".repeat(90000), path, true).notice ?? "", /256 KiB/);
  const long = patchPreview(headers + hunk + "-" + "x".repeat(40000) + "\n+x\n", path, true);
  assert.match(long.notice ?? "", /truncated/);
  assert.ok((long.lines?.join("\n").length ?? 0) < 32768);
});

test("renders literal adversarial data, rejects NUL and validates source path", () => {
  assert.deepEqual(patchPreview(headers + hunk + "-foo\0\n+bar\n", path, true), {});
  assert.deepEqual(patchPreview(headers + hunk + "-foo\n+bar\n", "other", false), {});
  for (const patch of [
    `--- ${path}\n+++ other.md\n${hunk}+x\n`,
    headers + "Binary files differ\n",
    headers + "@@ invalid hunk\n",
  ]) assert.deepEqual(patchPreview(patch, path, false), {});
  const oddPath = "some\nfile\r.md";
  const patch = `--- ${oddPath}\n+++ ${oddPath}\n${hunk}-\x1b[31mred\x1b[0m\n+foo\x07\u202e\u2028\n`;
  const { lines } = patchPreview(patch, oddPath, false);
  assert.deepEqual(lines?.slice(0, 2), [
    "--- a/some\\u{a}file\\u{d}.md", "+++ b/some\\u{a}file\\u{d}.md",
  ]);
  assert.deepEqual(lines?.slice(-2), ["-red", "+foo\\u{7}\\u{202e}\\u{2028}"]);
  const body = "+```diff\n \x1b]8;;https://example.test\x07[markup]\\*\x1b]8;;\x07\n+[Copy] \x9b31m\n";
  const rendered = frame(body).render(80).join("\n");
  assert.ok(rendered.includes("│ +```diff"));
  assert.ok(rendered.includes("│  [markup]\\*"));
  assert.ok(rendered.includes("│ +[Copy] \\u{9b}31m"));
  for (const row of rendered.split("\n")) assert.doesNotMatch(row, /[\p{Cc}\p{Cf}]/u);
  assert.equal(patchPreview(`--- ./notes.md\n+++ ./notes.md\n${hunk}+x\n`, "./notes.md", false, "notes.md").lines?.[0], "--- a/notes.md");
});
