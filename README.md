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

Pi shows the diff automatically after a successful `edit`. No extra flags or slash commands are needed.

[MIT](LICENSE) © roman-kozin
