import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import type {
  ExtensionAPI, ExtensionContext, ExtensionHandler, Theme, ToolRendererResolver,
  ToolRenderers, ToolResultEvent, ToolResultEventResult,
} from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences } from "@earendil-works/pi-tui";
import extension from "../src/index.ts";

function fixture() {
  const handlers: {
    tool_result?: ExtensionHandler<ToolResultEvent, ToolResultEventResult>;
    session_shutdown?: () => void;
  } = {};
  let resolver!: ToolRendererResolver;
  let source = "builtin:edit";
  extension({
    on<K extends keyof typeof handlers>(name: K, handler: (typeof handlers)[K]) { handlers[name] = handler; },
    registerToolRenderer(value: ToolRendererResolver) { resolver = value; },
    getAllTools() { return [{ name: "edit", sourceInfo: { path: source } }]; },
  } as unknown as ExtensionAPI);
  const nativeWrite = {};
  assert.equal(resolver("write", () => nativeWrite), nativeWrite);
  const renderer = resolver("edit", () => undefined);
  assert.ok(renderer?.renderResult && renderer.renderCall && handlers.tool_result && handlers.session_shutdown);
  const { renderResult, renderCall } = renderer;
  const resultHook = handlers.tool_result;
  const cwd = resolve("test-workspace-does-not-exist");
  const ctx = { cwd, mode: "tui" } as ExtensionContext;
  const context = { cwd, outputPad: 0, isError: false, keyText: () => "ctrl+o" } as unknown as Parameters<NonNullable<ToolRenderers["renderResult"]>>[3];
  const theme = { fg: (_token, text) => text, bold: (text) => text } as Theme;
  return {
    cwd,
    useOverride() { source = "extension:edit"; },
    record(event: ToolResultEvent, eventContext = ctx) { return resultHook(event, eventContext); },
    shutdown: handlers.session_shutdown,
    render(event: ToolResultEvent, isPartial = false) {
      return renderResult(event, { expanded: false, isPartial }, theme, { ...context, isError: event.isError })
        .render(80).map(stripTerminalSequences).join("\n");
    },
    title(path: string) { return renderCall({ path }, theme, context).render(80).join("\n"); },
  };
}

function edit(path: string): ToolResultEvent {
  return {
    type: "tool_result", toolName: "edit", toolCallId: "edit", input: { path }, isError: false, content: [],
    details: { diff: "must not show", patch: `--- ${path}\n+++ ${path}\n@@ -1 +1 @@\n-old\n+new\n` },
  };
}

test("renders only live builtin TUI edits, with no lookup of the target", async () => {
  const f = fixture();
  const e = edit("./notes.txt");
  assert.equal(f.render(e), "");
  await f.record(e);
  const output = f.render(e);
  assert.match(output, /--- a\/notes\.txt/);
  assert.match(f.title("./notes.txt"), /edit \.\/notes\.txt/);
  assert.match(output, /\+new/);
  assert.doesNotMatch(output, /must not show/);
  assert.equal(f.render(e, true), "");
  assert.equal(f.render(structuredClone(e)), "");
  f.shutdown();
  assert.equal(f.render(e), "");

  const child = { ...edit("notes.txt"), parentToolCallId: "parent" };
  await f.record(child);
  assert.equal(f.render(child), "");
  const error = { ...edit("notes.txt"), isError: true };
  await f.record(error);
  assert.match(f.render(error), /Tool failed\./);
  assert.equal(f.render({ ...error, isError: false }), "");
  await f.record(e, { cwd: f.cwd, mode: "json" } as ExtensionContext);
  assert.equal(f.render(e), "");
  f.useOverride();
  await f.record(e);
  assert.equal(f.render(e), "");
});

test("validates raw paths and uses a sanitized basename for outside labels", async () => {
  const f = fixture();
  const path = "../private-parent/file\u202e.txt";
  const external = edit(path);
  await f.record(external);
  const output = f.render(external);
  const title = f.title(path);
  assert.ok(output.includes("--- a/outside/file\\u{202e}.txt"));
  assert.ok(output.includes("+++ b/outside/file\\u{202e}.txt"));
  assert.ok(title.includes("outside/file\\u{202e}.txt"));
  assert.doesNotMatch(output + title, /private-parent|\u202e/u);

  const mismatch = { ...edit("../private-parent/note.txt"), input: { path: "../note.txt" } };
  await f.record(mismatch);
  assert.equal(f.render(mismatch), "");
  for (const path of ["", ".", "bad\0path", "x".repeat(4097), "@note.txt", "~/note.txt", "file:///note.txt", "nbsp\u00a0.txt"]) {
    const e = edit(path);
    await f.record(e);
    assert.equal(f.render(e), "", path);
  }
  const invalid = { ...edit("note.txt"), input: { path: 42 } };
  await f.record(invalid);
  assert.equal(f.render(invalid), "");
  const withoutPatch = { ...edit("note.txt"), details: { diff: "must not show" } };
  await f.record(withoutPatch);
  assert.equal(f.render(withoutPatch), "");
});
