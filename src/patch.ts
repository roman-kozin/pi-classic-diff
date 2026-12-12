import { getMarkdownTheme, type Theme } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, stripTerminalSequences, Text } from "@earendil-works/pi-tui";

const MAX_PATCH_BYTES = 256 * 1024;
const MAX_PREVIEW_CHARS = 32 * 1024;

export function clean(text: string): string {
  return stripTerminalSequences(text).replace(/\p{Cc}|\p{Cf}|\p{Zl}|\p{Zp}/gu, (char) =>
    char === "\t" ? "    " : `\\u{${char.codePointAt(0)?.toString(16)}}`);
}

export function patchPreview(patch: string, path: string, expanded: boolean) {
  if (patch.length > MAX_PATCH_BYTES || Buffer.byteLength(patch) > MAX_PATCH_BYTES) {
    return { notice: "Diff preview omitted: patch exceeds 256 KiB." };
  }
  if (patch.includes("\0")) return {};
  const header = `--- ${path}\n+++ ${path}\n`;
  if (!patch.startsWith(header)) return {};
  const body = patch.slice(header.length);
  if (!body) return { notice: "No changes." };
  if (!body.startsWith("@@ ")) return {};

  const lines = [`--- ${clean(path)}`, `+++ ${clean(path)}`];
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
  let fenceLength = 3;
  for (const line of lines) {
    const closing = /^ {0,3}(`{3,}) *$/.exec(line);
    if (closing) fenceLength = Math.max(fenceLength, closing[1].length + 1);
  }
  const fence = "`".repeat(fenceLength);
  return {
    markdown: shown ? `${fence}diff\n${lines.join("\n")}\n${fence}` : undefined,
    notice: truncated ? `Diff truncated: showing ${shown} of ${source.length + 2} patch lines.` : undefined,
    expandable: !expanded && truncated && shown === limit,
  };
}

export function renderPatch(preview: ReturnType<typeof patchPreview>, theme: Theme, pad: number, expandHint: string) {
  const component = new Container();
  if (preview.markdown) {
    component.addChild(new Markdown(preview.markdown, pad, 0, {
      ...getMarkdownTheme(),
      highlightCode: (code) => code.split("\n").map((line, index) => {
        if (index >= 2 && line.startsWith("+")) return theme.fg("toolDiffAdded", line);
        if (index >= 2 && line.startsWith("-")) return theme.fg("toolDiffRemoved", line);
        return theme.fg(index < 2 || line.startsWith("@@") ? "muted" : "toolOutput", line);
      }),
    }));
  }
  if (preview.notice) {
    component.addChild(new Text(theme.fg("muted", preview.notice) + (preview.expandable && expandHint ? ` ${expandHint}` : ""), pad, 0));
  }
  return component;
}
