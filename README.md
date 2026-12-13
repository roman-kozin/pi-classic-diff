# pi-classic-diff

Replaces the default diff view for Pi's built-in edit tool with a single-column unified diff, like git diff or diff -u.

Only the display changes. Edits and permissions work as before.

![Pi terminal screenshot: two edits to test_iterations.py, each showing the edit header above a rounded diff frame with --- a/, +++ b/, hunk headers, green added lines and red removed lines](docs/preview.png)

## Install

```bash
pi install npm:pi-classic-diff
```

Or install from GitHub:

```bash
pi install git:github.com/roman-kozin/pi-classic-diff
```

## Usage

Pi shows the diff automatically after a successful built-in `edit` in the terminal, including edits outside the working directory and through symlinks. No extra flags or slash commands are needed.

Paths outside the working directory appear as `outside/<filename>` in the diff. An in-workspace symlink keeps its workspace-relative label even if its target is outside. Use ordinary absolute or relative paths; aliases such as `~/`, `@`, and `file:` are not previewed.

The extension displays only the patch Pi supplies and does not read the file. The patch can include unchanged context lines, even for external or symlinked files.

[MIT](LICENSE) © roman-kozin
