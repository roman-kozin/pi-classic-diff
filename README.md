# pi-classic-diff

Single-column unified diffs for Pi's built-in edit tool in the terminal. Each successful edit shows a dim `diff` frame with green additions and red removals on the terminal's normal background.

![Pi terminal screenshot: two edits to test_iterations.py, each showing the edit header above a rounded diff frame with --- a/, +++ b/, hunk headers, green added lines and red removed lines](docs/preview.png)

## Install

Requires Pi **1.10.0** (tested) and Node.js **22.19+**. The extension has no runtime dependencies.

From npm:

```sh
pi install npm:pi-classic-diff
```

Or straight from Git, without waiting for an npm release:

```sh
pi install git:github.com/roman-kozin/pi-classic-diff
```

Update installed packages with `pi update --extensions`, or only this one with `pi update npm:pi-classic-diff`. Remove it with `pi remove npm:pi-classic-diff`. To try it for one run without saving anything:

```sh
pi -e npm:pi-classic-diff
```

Installs write the package declaration to Pi's settings; see [Pi packages](https://docs.pi.dev/latest/packages) for scopes and source formats.

## What it does

- Draws each successful `edit` as the unified patch Pi itself produced, including multi-edits, with workspace-relative `--- a/` and `+++ b/` headers. The path stays above the frame: `edit src/patch.ts`.
- Leaves every other row to Pi. `write`, other tools, errors, and output from other extensions are drawn exactly as Pi draws them.
- Replaces the renderer only. Tool execution, permissions, the model-facing result, and Pi's own settings are untouched.
- Only a successful edit of a regular file inside the workspace is drawn. Errors, symlinked paths, and paths outside the workspace keep Pi's own row.
- Shows a display preview, not a byte-exact patch for `git apply`: tabs become spaces and control characters are escaped or removed.

## Usage

After an edit succeeds, its row expands into a diff frame. Only the changed lines are colored: additions green, removals red. The frame, file headers and hunk metadata are dim, and unchanged lines use the normal text color.

- `Ctrl+O` expands the row from at most 200 patch lines to 1,000 (Pi's `app.tools.expand` keybinding, remappable in `keybindings.json`).
- Long lines hard-wrap inside the frame without splitting graphemes. Below 10 columns the frame is replaced by a reminder to widen the terminal.
- Patches over 256 KiB are omitted, and the preview stops at 32 Ki characters.
- There is no Copy button and the extension never touches the clipboard. Select the text in the terminal to copy it.

## Configuration

Nothing to configure, and the extension writes no settings.

- Colors come from Pi's active theme: additions use its `toolDiffAdded` green, removals its `toolDiffRemoved` red, frame and file/hunk headers its `muted` color, context lines its `text` color. Change the theme with `/settings` → **Theme**, `--use-theme dark`, or the `theme` setting in Pi's user settings file, `<agent-dir>/settings.json` (default `~/.pi/agent/settings.json`). See [themes](https://docs.pi.dev/latest/themes).
- With `NO_COLOR` set, or when output is not a TTY, this extension adds no styling at all; the frame is printed in plain text.

[MIT](LICENSE) © roman-kozin
