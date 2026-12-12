# pi-classic-diff

Classic, single-column unified patches for Pi's built-in `edit` tool. Additions and removals use the active theme's green and red foreground colors on the terminal's normal background. `write` uses Pi's own renderer.

![Pi terminal capture showing a rounded diff frame below the edit path](docs/preview.png)

## Try it locally

Requires Pi **1.10.0** (tested) and Node.js **22.19+**. From the package directory:

```sh
pi -e .
```

This loads the package for one invocation without saving it to Pi settings. The extension adds no runtime dependencies. It replaces only the `edit` renderer: tool execution, permissions, model-facing results, and other tool rows are unchanged.

## What the preview shows

- Successful live edits use Pi's actual unified patch, including multi-edits. The path stays above a rounded `diff` frame with workspace-relative `--- a/` and `+++ b/` headers. The frame, file headers and hunk metadata are dim; unchanged lines use the normal text color. The edit preview adds no styling with `NO_COLOR` or when output isn't a TTY.
- The collapsed preview shows at most 200 patch lines. Use Pi's tool-expansion shortcut (default `Ctrl+O`) to see up to 1,000. Long lines wrap within the frame without splitting graphemes. Below 10 columns, widen the terminal to see the frame. Both views have a 32 Ki-character preview budget; patches over 256 KiB are omitted. This is a display preview, not a byte-for-byte patch for `git apply`: control characters are escaped or removed and tabs are displayed as spaces.
- There is no Copy button. Pi 1.10.0's Markdown component prints literal fences and has no code-block Copy action; the tool renderer can't reliably tell whether the current terminal mode routes mouse clicks. The extension never writes to the clipboard. Use terminal selection to copy visible text.
- The extension never reads file contents. Only after a successful `edit`, it checks path metadata for a regular file inside the workspace. Symlinked paths, paths outside the workspace, unrecognized path aliases, unavailable metadata, and patches containing NUL are not previewed. This does not classify bytes outside the patch or act as a filesystem sandbox. Restored edits are not rechecked or rendered as patches by this extension. Tool errors still show a message.

## Write comparison status

**Not supported.** A final native `write` result confirms a path, not the content that ran. A `tool_call` handler can change the validated content without changing the original args displayed by Pi. A final `read` result can also be rewritten by another extension; it does not attest the executed path or whether its visible text is the complete, unredacted file. This extension therefore leaves all write rows to Pi, including denied calls and custom providers, and keeps no baseline cache.

## Development

```sh
npm ci --ignore-scripts
npm run lint
npm test
npm run smoke       # macOS/Linux, Python 3; uses a temporary HOME/XDG and an offline model
npm pack --dry-run --ignore-scripts
```

## Releases (owner only)

CI is read-only. Run **Publish to npm** manually from `main` to rerun CI and check the tarball without publishing or granting OIDC access. A real release requires a stable `vX.Y.Z` tag pushed by `roman-kozin`, matching `package.json` and pointing to a commit on `origin/main`. The workflow runs fresh CI on that commit, verifies the tarball, and publishes those exact bytes with npm provenance. Pull requests cannot trigger publishing.

If the npm name has not been registered, the owner must bootstrap it with a separately approved, interactive first publish using their npm account and 2FA; npm requires an existing package to configure a trusted publisher. Do not tag an npm version that has already been published. In npm package settings, add the [GitHub Actions trusted publisher](https://docs.npmjs.com/trusted-publishers/) for user `roman-kozin`, repository `pi-classic-diff`, workflow `publish.yml`, and environment `npm`. Allow `npm publish`. Once trusted publishing works, require 2FA and disallow tokens in npm package settings. Do not add a publish token to GitHub.

[MIT](LICENSE) © roman-kozin
