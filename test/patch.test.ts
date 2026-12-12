import assert from "node:assert/strict";
import { test } from "node:test";
import { initTheme, type Theme } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { patchPreview, renderPatch } from "../src/patch.ts";

const path = "notes.md";
const headers = `--- ${path}\n+++ ${path}\n`;

test("renders one literal, colored Markdown patch with no background", () => {
  initTheme("dark", false);
  const theme = {
    fg: (token: string, text: string) => {
      const color = { toolDiffAdded: 32, toolDiffRemoved: 31 }[token];
      return color ? `\x1b[${color}m${text}\x1b[39m` : text;
    },
  } as Theme;
  const patch = headers + "@@ -1,3 +1,3 @@\n-<old>\n++++new\n ```\n [text](https://example.test) \\*\n";
  const component = renderPatch(patchPreview(patch, path, false), theme, 1, "");
  const wide = component.render(90);
  const plain = wide.map(stripTerminalSequences).join("\n");
  assert.match(plain, /--- notes\.md[ \n]+\+\+\+ notes\.md[ \n]+@@ -1,3 \+1,3 @@/);
  assert.ok(plain.includes("[text](https://example.test) \\*"));
  assert.ok(plain.includes(" ```"));
  assert.ok(wide.some((line) => line.includes(theme.fg("toolDiffAdded", "++++new"))));
  assert.ok(wide.some((line) => line.includes(theme.fg("toolDiffRemoved", "-<old>"))));
  assert.ok(wide.every((line) => !line.includes("\x1b[48;")));
  assert.ok(component.render(16).every((line) => visibleWidth(line) <= 16));
});

test("bounds patch bytes, visible source lines, and preview size", () => {
  const patch = headers + "@@ -0,0 +1,1100 @@\n" + "+added\n".repeat(1100);
  const collapsed = patchPreview(patch, path, false);
  const expanded = patchPreview(patch, path, true);
  assert.equal(collapsed.notice, "Diff truncated: showing 200 of 1103 patch lines.");
  assert.equal(collapsed.expandable, true);
  assert.equal(expanded.notice, "Diff truncated: showing 1000 of 1103 patch lines.");
  assert.equal(expanded.expandable, false);
  assert.match(patchPreview(headers + "語".repeat(90000), path, true).notice ?? "", /256 KiB/);
  const long = patchPreview(headers + "@@ -1 +1 @@\n-" + "x".repeat(40000) + "\n+x\n", path, true);
  assert.match(long.notice ?? "", /truncated/);
  assert.ok((long.markdown?.length ?? 0) < 32768);
});

test("rejects NUL and mismatched paths, neutralizes controls and escape sequences", () => {
  assert.deepEqual(patchPreview(headers + "@@ -1 +1 @@\n-foo\0\n+bar\n", path, true), {});
  assert.deepEqual(patchPreview(headers + "@@ -1 +1 @@\n-foo\n+bar\n", "other", false), {});
  const oddPath = "some\nfile\r.md";
  const patch = `--- ${oddPath}\n+++ ${oddPath}\n@@ -1 +1 @@\n-\x1b[31mred\x1b[0m\n+foo\x07\u202e\u2028\n`;
  const { markdown } = patchPreview(patch, oddPath, false);
  assert.match(markdown ?? "", /--- some\\u\{a\}file\\u\{d\}\.md/);
  assert.match(markdown ?? "", /-red\n\+foo\\u\{7\}\\u\{202e\}\\u\{2028\}/);
});
