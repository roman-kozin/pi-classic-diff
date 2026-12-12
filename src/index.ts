import { isEditToolResult, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { relative, resolve, sep } from "node:path";
import { clean, editColorEnabled, patchPreview, renderPatch } from "./patch.ts";
import { isLocalFile } from "./workspace.ts";

function label(value: unknown): string {
  if (typeof value !== "string") return "";
  return clean(value.slice(0, 512)) + (value.length > 512 ? "…" : "");
}

export default function (pi: ExtensionAPI) {
  if (typeof pi.registerToolRenderer !== "function") return;

  // Keep no file contents or strong references to tool results.
  let checked = new WeakMap<object, string>();
  pi.on("session_shutdown", () => { checked = new WeakMap(); });
  pi.on("tool_result", async (event, ctx) => {
    if (ctx.mode !== "tui" || event.isError || event.parentToolCallId || !isEditToolResult(event)) return;
    const path = event.input.path;
    if (typeof path !== "string" || typeof event.details?.patch !== "string") return;
    if (pi.getAllTools().find((tool) => tool.name === "edit")?.sourceInfo.path !== "builtin:edit") return;
    if (await isLocalFile(ctx.cwd, path)) checked.set(event.details, path);
  });

  pi.registerToolRenderer((name, next) => {
    // Native write success does not attest which content was written. Leave its row to Pi.
    if (name !== "edit") return next();
    return {
      renderShell: "self",
      renderCall(args, theme, context) {
        const path = label(args && typeof args === "object" && "path" in args ? args.path : undefined);
        const title = editColorEnabled() ? theme.fg("toolTitle", theme.bold(name)) : name;
        return new Text(path ? `${title} ${path}` : title, context.outputPad, 0);
      },
      renderResult(result, { expanded, isPartial }, theme, context) {
        if (isPartial) return new Container();
        if (context.isError) {
          const error = result.content.find((item) => item.type === "text");
          const message = label(error?.text.slice(0, 513).split("\n", 1)[0]) || "Tool failed.";
          return new Text(editColorEnabled() ? theme.fg("error", message) : message, context.outputPad, 0);
        }
        const details = result.details;
        const path = details && checked.get(details);
        if (typeof path !== "string" || typeof details.patch !== "string") return new Container();
        const displayPath = relative(context.cwd, resolve(context.cwd, path)).split(sep).join("/");
        return renderPatch(patchPreview(details.patch, path, expanded, displayPath), theme, context.outputPad,
          context.keyText("app.tools.expand"));
      },
    };
  });
}
