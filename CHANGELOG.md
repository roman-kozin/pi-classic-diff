# Changelog

## [0.1.3]

- Show unified diffs for successful edits outside the working directory and through symlinks, without filesystem probes or changes to edit permissions.

## [0.1.2]

- Shorten the README to the essential install and usage instructions; align the npm description with its introduction.

## [0.1.1]

- Document npm and Git installation, usage, theme colors, and release guidance.
- Replace the preview with a full-size, metadata-free screenshot and add a Pi package gallery image.
- Confirm compatibility with pi-open-tui 0.4.10 at narrow and wide terminal sizes.

## [0.1.0]

- Display Pi's successful `edit` results as classic unified patches, including multi-edits.
- Keep Pi's native `write` output, including errors and output from other extensions. Pi 1.10.0 cannot verify a last-seen write comparison, so the extension does not collect baselines.
