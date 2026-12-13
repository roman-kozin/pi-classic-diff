import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { type Component, stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const MAX_PATCH_BYTES = 256 * 1024;
const MAX_PREVIEW_CHARS = 32 * 1024;
const MIN_FRAME_WIDTH = 10;
const graphemes = new Intl.Segmenter();

export function clean(text: string): string {
  return stripTerminalSequences(text).replace(/\p{Cc}|\p{Cf}|\p{Zl}|\p{Zp}/gu, (char) =>
    char === "\t" ? "    " : `\\u{${char.codePointAt(0)?.toString(16)}}`);
}

export function editColorEnabled(isTTY = process.stdout.isTTY, noColor = process.env.NO_COLOR): boolean {
  return isTTY === true && !noColor;
}

export function patchPreview(patch: string, path: string, expanded: boolean, displayPath = path) {
  if (patch.length > MAX_PATCH_BYTES || Buffer.byteLength(patch) > MAX_PATCH_BYTES) {
    return { notice: "Diff preview omitted: patch exceeds 256 KiB." };
  }
  if (patch.includes("\0")) return {};
  const header = `--- ${path}\n+++ ${path}\n`;
  if (!patch.startsWith(header)) return {};
  const body = patch.slice(header.length);
  if (!body) return { notice: "No changes." };
  if (!body.startsWith("@@ -")) return {};

  const file = clean(displayPath);
  const lines = [`--- a/${file}`, `+++ b/${file}`];
  const source = body.split("\n");
  if (source.at(-1) === "") source.pop();
  const limit = expanded ? 1000 : 200;
  let length = lines[0].length + lines[1].length + 2;
  for (const raw of source) {
    if (lines.length === limit) break;
    const line = clean(raw);
    length += line.length + 1;
    if (length > MAX_PREVIEW_CHARS) break;
    lines.push(line);
  }
  const shown = lines.length > 2 ? lines.length : 0;
  const truncated = shown < source.length + 2;
  return {
    lines: shown ? lines : undefined,
    notice: truncated ? `Diff truncated: showing ${shown} of ${source.length + 2} patch lines.` : undefined,
    expandable: !expanded && truncated && shown === limit,
  };
}

function role(line: string, index: number): ThemeColor {
  if (index < 2) return "muted";
  if (line.startsWith("+")) return "toolDiffAdded";
  if (line.startsWith("-")) return "toolDiffRemoved";
  return line.startsWith(" ") ? "text" : "muted";
}

// Hard-wrap the literal patch, including spaces, at grapheme boundaries.
function* wrap(line: string, width: number): Generator<{ text: string; cells: number }> {
  const total = visibleWidth(line);
  if (total <= width) {
    yield { text: line, cells: total };
    return;
  }
  let text = "";
  let cells = 0;
  for (const { segment } of graphemes.segment(line)) {
    const part = truncateToWidth(segment, width, "…");
    const size = visibleWidth(part);
    if (cells + size > width) {
      yield { text, cells };
      text = "";
      cells = 0;
    }
    text += part;
    cells += size;
  }
  yield { text, cells };
}

export function renderPatch(
  preview: ReturnType<typeof patchPreview>, theme: Theme, pad: number, expandHint: string,
  color = editColorEnabled(),
): Component {
  const fg = (token: ThemeColor, text: string) => color ? theme.fg(token, text) : text;
  let cache: { width: number; rows: string[] } | undefined;
  return {
    render(width) {
      if (cache?.width === width) return cache.rows;
      const margin = Math.min(pad, Math.max(0, Math.floor((width - MIN_FRAME_WIDTH) / 2)));
      const indent = " ".repeat(margin);
      const outer = width - 2 * margin;
      const rows: string[] = [];
      if (width > 0) {
        if (preview.lines && width < MIN_FRAME_WIDTH) {
          rows.push(fg("muted", truncateToWidth("Diff: widen terminal", width, "…")));
        } else if (preview.lines) {
          const border = fg("muted", "│");
          const columns = outer - 4;
          rows.push(indent + fg("muted", `╭─ diff ${"─".repeat(outer - 9)}╮`));
          for (const [index, line] of preview.lines.entries()) {
            for (const { text, cells } of wrap(line, columns)) {
              rows.push(`${indent}${border} ${fg(role(line, index), text)}${" ".repeat(columns - cells)} ${border}`);
            }
          }
          rows.push(indent + fg("muted", `╰${"─".repeat(outer - 2)}╯`));
        }
        if (preview.notice) {
          const hint = preview.expandable && expandHint ? ` (${clean(expandHint)} to expand)` : "";
          for (const { text } of wrap(preview.notice + hint, outer)) rows.push(indent + fg("muted", text));
        }
      }
      cache = { width, rows };
      return rows;
    },
    invalidate() { cache = undefined; },
  };
}
