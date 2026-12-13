# pi-classic-diff — maintainer notes

User-facing usage lives in [README.md](README.md). This file holds what a maintainer needs: layout, limits, safety rules, tests, and the release path.

## Architecture

Two modules, no runtime dependencies:

- `src/index.ts` — the extension entry. Registers one renderer through `pi.registerToolRenderer` and returns `next()` for every tool except `edit`, so other renderer extensions keep their rows. A `tool_result` handler accepts only non-error, non-child results of the built-in `edit` tool (`sourceInfo.path === "builtin:edit"`) in TUI mode, then maps the result's `details` object to the raw path in a `WeakMap` (cleared on `session_shutdown`, so no contents or strong result references are kept). An unrecorded successful result renders as an empty container. `cwd` is used only to label paths: workspace-relative in the diff, `outside/<basename>` for lexically external paths, without following symlinks. Ambiguous spellings that Pi may translate differently from `node:path` are not previewed.
- `src/patch.ts` — `patchPreview()` validates the patch Pi produced (exact `--- <path>` / `+++ <path>` headers, a hunk header starting with `@@ -` if there is a body, no NUL), substitutes sanitized `a/` and `b/` labels for the file headers, and bounds the preview. `renderPatch()` draws the rounded frame, colors by line role, hard-wraps at grapheme boundaries, and caches rows per width.

Limits, all deliberate:

- The frame is a display preview, not a byte-exact patch: control characters are escaped or removed and tabs become four spaces, so it must never be described as `git apply`-able.
- Collapsed 200 lines, expanded 1,000 (`app.tools.expand`, default `ctrl+o`), 32 Ki characters per preview, 256 KiB patch ceiling, 10-column minimum width, 512-character path label, and a single-line truncated error message.
- `write` is intentionally not rendered: a native write result attests the path, not the bytes that ran, so no baseline cache is kept.
- Restored or replayed edits are not rechecked or redrawn.

## Safety

The extension does not access the filesystem, write to settings or the clipboard, run commands, or make network calls. Rendering the supplied patch may show context from outside the working directory, including via symlinks; this does not widen filesystem access or edit permissions. Do not add filesystem probes, content reads, permission changes, shell calls, or clipboard writes; do not override other tools; do not add an optional UI dependency. Both `@earendil-works/pi-coding-agent` and `@earendil-works/pi-tui` are imported, so both stay in `peerDependencies` with `"*"`, never in `dependencies`. The package has no runtime dependencies.

Renderer precedence: Pi calls resolvers in load order and each may call `next()`. A resolver that claims `edit` without calling `next()` hides this package's frame, which is that package's choice. Verified against `pi-open-tui` 0.4.10 (not a dependency, must not become one) in real 100x40 and 54x40 dark-theme PTY sessions: loaded before us it wraps our renderer and, in its compact tool view, draws its own collapsed row (`● Edit(notes.txt)` / `└  +1 −1`), then shows our frame on `ctrl+o`; loaded after us it never sees `edit`. Either way the frame bytes, borders, widths and colors are identical to running alone, in native and compact modes. No compatibility shim is needed, and load order is not ours to control.

## Development

```sh
npm ci --ignore-scripts
npm run lint                      # oxlint --deny-warnings src test && tsc --noEmit
npm test                          # node --test test/*.test.ts
npm run smoke                     # macOS/Linux, Python 3, pty, offline faux provider
npm pack --dry-run --ignore-scripts
```

## Testing

- `test/patch.test.ts` pins the golden frame, reflow at 0–127 columns with CJK, emoji and combining graphemes, `NO_COLOR`/non-TTY behavior, and every budget.
- `test/renderer.test.ts` pins result identity and provenance, session cleanup, path checks and display labels.
- `scripts/smoke.py` drives the real Pi CLI in a pty with a temporary `HOME`/`XDG_*`/`PI_CODING_AGENT_DIR`, an offline faux provider (`scripts/smoke-fixture.ts`), and 54/100-column terminals. It asserts the rendered frame's geometry and foreground-only colors, verifies previews for symlink and outside edits, checks that blocked edits, binary patches and redacted reads do not display hidden file bytes, and checks file contents on disk. `--raw-output` saves the terminal bytes.
- `scripts/verify-package.mjs` asserts the exact tarball allowlist, that `package.json` inside the tarball matches the repo, and the release invariants (MIT, semver, repository URL, `pi.extensions`, public access, not private). Keep the allowlist narrow: no `AGENTS.md`, no `.pi/`, no tests, no scripts in the tarball.
- A terminal run of Pi 1.10.0 with `--use-theme dark` at 100x40 and 54x40 is the manual check for color and alignment changes; the pty harness needs a real TTY, so it cannot run in a sandbox that refuses `openpty`.
- Renderer interop: 100x40 and 54x40, same fixture, with and without `pi-open-tui` (`--extra /path/to/pi-open-tui`), in both extension orders, collapsed (`SMOKE_START_COLLAPSED=1`) and expanded. Only the collapsed row may differ; frame bytes, alignment and colors must not.

## Git

Work on `main` in this checkout; do not push, tag, or publish without an explicit instruction from the owner. Stage everything (`git add -A`) unless told otherwise. Release tags are `vX.Y.Z`, match `package.json`, and point at a commit already on `origin/main`. Never move, delete, or re-create a tag that has been published.

## Release (owner only, OIDC)

- CI (`.github/workflows/ci.yml`) is read-only: lint, test, smoke, pack.
- `.github/workflows/publish.yml` runs on a `v*` tag push, or manually from `main`, and only for `roman-kozin`. The manual path reruns CI and verifies the tarball without publishing. A tag push packs one tarball, verifies its checksum, and publishes those exact bytes through npm trusted publishing (OIDC, `id-token: write`, `--provenance`), so no publish token is needed in the repository. The job pins the npm version and requires the tag to equal `v` + `package.json` version on a commit contained in `origin/main`.
- npm needs an existing package to configure a trusted publisher: bootstrap the first publish interactively with the owner's account and 2FA, add the trusted publisher for repository `pi-classic-diff`, workflow `publish.yml`, environment `npm`, then require 2FA and disallow tokens.
- Never publish a version that already exists, and never republish to "fix" an outdated pi.dev listing. The gallery reads `pi.image` (currently the raw GitHub URL of `docs/preview.png` on `main`) and indexes from npm with a delay.
- Do not change the workflows as part of a release.

## Skills

Project skills live in `.pi/skills/` and are tracked while the rest of `.pi/` stays ignored:

- `verify-extension` — the recurring pre-release check: lint, tests, smoke, tarball allowlist and size, preview image, links.
- `release-extension` — version prep, changelog, authorized commit and tag, then confirm npm and pi.dev report the release.
