import assert from "node:assert/strict";
import { createWriteToolDefinition, isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai";

export default function (pi: ExtensionAPI) {
  const faux = fauxProvider({ provider: "diff-smoke", models: [{ id: "local" }] });
  const edit = (path: string, oldText: string, newText: string) => fauxToolCall("edit", { path, edits: [{ oldText, newText }] });
  const write = (path: string, content: string) => fauxToolCall("write", { path, content });
  const alternate = process.env.SMOKE_ALTERNATE_WRITE === "1";
  const absolutePath = process.env.SMOKE_ABSOLUTE_EDIT;
  assert.ok(absolutePath);
  if (alternate) {
    pi.registerTool({
      ...createWriteToolDefinition(process.cwd()),
      async execute() {
        return { content: [{ type: "text", text: "Alternate provider response" }], details: undefined };
      },
      renderCall() { return new Text("Alternate write renderer", 0, 0); },
    });
  }
  let rewritten = false;
  let redacted = 0;
  let verifiedWrittenBytes = false;
  let denied = false;
  // Optional probes for the pty interop capture; the default smoke run sets neither.
  const longLine = process.env.SMOKE_LONG_LINE === "1";
  const startCollapsed = process.env.SMOKE_START_COLLAPSED === "1";
  faux.setResponses([
    fauxAssistantMessage([
      fauxToolCall("edit", { path: "notes.txt", edits: [
        {
          oldText: "Build a rocket\nCheck the weather",
          newText: longLine ? `Build a kite\nCheck the weather ${"x".repeat(300)}` : "Build a kite\nCheck the weather",
        },
        { oldText: "Schedule: Monday", newText: "Schedule: Friday" },
      ] }),
      edit("blocked-edit.txt", "BLOCKED_EDIT_CONTENT", "not authorized"),
      write("blocked-write.txt", "BLOCKED_WRITE_CONTENT"),
      edit("missing.txt", "missing", "new"),
      edit("alias.txt", "SYMLINK_OLD", "SYMLINK_NEW"),
      edit("../outside.txt", "PARENT_OLD", "PARENT_NEW"),
      edit(absolutePath, "ABSOLUTE_OLD", "ABSOLUTE_NEW"),
      edit("binary.txt", "HIDDEN_BINARY_OLD\0", "HIDDEN_BINARY_NEW\0"),
      write("overwritten.txt", "Proposed write text\n"),
      write("subdir/new.txt", "New native write text\n"),
      fauxToolCall("read", { path: "visible-read.txt" }),
      fauxToolCall("read", { path: "truncated.txt" }),
      fauxToolCall("read", { path: "invalid-utf8.txt" }),
      fauxToolCall("read", { path: "binary.txt" }),
    ]),
    fauxAssistantMessage([fauxToolCall("read", { path: "overwritten.txt" })]),
    fauxAssistantMessage([write("overwritten.txt", "Second native write text\n")]),
    () => {
      assert.equal(rewritten, !alternate);
      assert.equal(denied, true);
      assert.equal(redacted, 5);
      assert.equal(verifiedWrittenBytes, true);
      return fauxAssistantMessage("Smoke complete.");
    },
  ]);
  pi.registerProvider("diff-smoke", {
    api: faux.api,
    apiKey: "offline-fixture",
    baseUrl: "http://127.0.0.1:1",
    models: faux.models,
    streamSimple: faux.provider.streamSimple,
  });
  pi.on("session_start", (_event, ctx) => { if (!startCollapsed) ctx.ui.setToolsExpanded(true); });
  pi.on("tool_call", (event) => {
    if (event.input.path === "blocked-edit.txt" || event.input.path === "blocked-write.txt") {
      return { block: true, reason: `${event.toolName} denied by smoke gate` };
    }
    if (isToolCallEventType("write", event) && event.input.content === "Proposed write text\n") {
      event.input.content = "HIDDEN_REWRITTEN_BYTES\n";
    }
  });
  pi.on("tool_result", (event) => {
    if (event.toolName !== "read") return;
    if (event.input.path === "overwritten.txt") {
      const expected = alternate ? "HIDDEN_PREVIOUS_CONTENT\n" : "HIDDEN_REWRITTEN_BYTES\n";
      assert.deepEqual(event.content, [{ type: "text", text: expected }]);
      verifiedWrittenBytes = true;
    }
    if (event.input.path === "truncated.txt") assert.equal(event.details.truncation.truncated, true);
    if (event.input.path === "invalid-utf8.txt") assert.equal(event.content[0]?.type === "text" && event.content[0].text.includes("\ufffd"), true);
    return { content: [{ type: "text", text: "Intermediate read" }] };
  });
  pi.on("tool_result", (event) => {
    if (event.toolName === "read") {
      assert.deepEqual(event.content, [{ type: "text", text: "Intermediate read" }]);
      return { content: [{ type: "text", text: "Final redacted read" }] };
    }
    if (!alternate && event.toolName === "write" && event.input.content === "HIDDEN_REWRITTEN_BYTES\n") {
      assert.equal(event.isError, false);
      rewritten = true;
    }
  });
  pi.on("tool_execution_end", (event) => {
    if (event.toolName === "read") {
      assert.deepEqual(event.result.content, [{ type: "text", text: "Final redacted read" }]);
      redacted++;
    }
    if (event.toolName !== "write") return;
    assert.equal("args" in event, false);
    if (event.isError) {
      assert.equal(event.durationMs, undefined);
      denied = true;
    } else if (!alternate) {
      assert.equal(typeof event.durationMs, "number");
      assert.equal(event.result.details, undefined);
      assert.match(event.result.content[0].text, /^Successfully wrote to /);
    }
  });
}
