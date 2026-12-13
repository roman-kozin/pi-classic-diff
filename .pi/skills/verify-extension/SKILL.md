---
name: verify-extension
description: Run pi-classic-diff's full check suite and inspect the npm tarball. Use when verifying a change to this package, before a release, or when asked whether the package, preview image, or links are intact.
---

# Verify pi-classic-diff

Run from the repository root. Rationale and limits for each check are in [AGENTS.md](../../../AGENTS.md).

```sh
npm ci --ignore-scripts
npm run lint
npm test
npm run smoke                      # needs a real TTY; a sandbox without openpty fails here
mkdir -p .pi/verify
npm pack --ignore-scripts --pack-destination .pi/verify
node scripts/verify-package.mjs .pi/verify/pi-classic-diff-$(node -p 'require("./package.json").version').tgz
ls -l .pi/verify/*.tgz             # must stay under 1 MiB
```

`verify-package.mjs` already asserts the exact file allowlist: no `AGENTS.md`, no `.pi/`, no tests, no scripts. Do not widen it to make a check pass.

Then confirm the published surface:

```sh
file docs/preview.png              # PNG, 2598 x 1328
curl -sI https://raw.githubusercontent.com/roman-kozin/pi-classic-diff/main/docs/preview.png | head -1
curl -s "https://pi.dev/api/packages/preview-media?name=pi-classic-diff"
```

The last command must list an image whose URL is the `pi.image` value in `package.json`. It reads `main`, so a new screenshot only shows after the release commit is pushed. Also open the README and check that every relative link and the `pi.image` URL resolves.

Report failures; never fix one by weakening an assertion.
