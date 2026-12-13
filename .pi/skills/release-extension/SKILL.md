---
name: release-extension
description: Prepare and confirm a pi-classic-diff release. Use when bumping the version, updating the changelog, creating the release commit and tag, or checking that npm and pi.dev show the released version, description, and README.
---

# Release pi-classic-diff

Owner-only, and every commit, tag, and push needs explicit authorization. Workflow and OIDC rules live in [AGENTS.md](../../../AGENTS.md); do not change the workflows during a release.

1. Version prep: set `version` in `package.json` and add the matching `## [x.y.z]` heading to `CHANGELOG.md`. The preview image and `pi.image` ship with the package.
1. Run the `verify-extension` skill and fix what it reports.
1. Check that `description` in `package.json` is exactly the README's first sentence, and that the packed README is byte-identical to the repository one:

   ```sh
   node -p 'require("./package.json").description'
   tar -xOzf .pi/verify/pi-classic-diff-$(node -p 'require("./package.json").version').tgz package/README.md | cmp - README.md
   ```

1. With explicit authorization: stage all changes, commit, and push `main`.
1. With explicit authorization: tag that commit `vX.Y.Z` and push the tag. The tag workflow publishes. Never move, delete, or re-create a tag.
1. After the tag is pushed, confirm what the world sees. All four outputs must match the release:

   ```sh
   curl -s https://registry.npmjs.org/pi-classic-diff/latest | grep -o '"version":"[^"]*"'
   curl -s https://registry.npmjs.org/pi-classic-diff/latest | grep -o '"description":"[^"]*"'
   curl -s https://cdn.jsdelivr.net/npm/pi-classic-diff@$(node -p 'require("./package.json").version')/README.md | cmp - README.md
   curl -s https://pi.dev/packages/pi-classic-diff | grep -o 'package-version=[0-9][0-9.]*' | sort -u
   ```

A description or README mismatch after publishing cannot be fixed by republishing that version: fix the source and release a new patch version.

pi.dev indexing lags behind npm. If npm shows the new version and pi.dev still shows the old one, report "pending pi.dev indexing" and stop. Do not republish, do not re-create or re-tag, and do not retry the release for an indexing delay.
