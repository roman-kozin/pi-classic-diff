import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const archive = process.argv[2];
assert.ok(archive, "Usage: node scripts/verify-package.mjs path/to/package.tgz");
const tar = (...args) => execFileSync("tar", [...args, archive], { encoding: "utf8" });
const files = tar("-tzf").trimEnd().split("\n").sort();
assert.deepEqual(files, [
  "package/CHANGELOG.md",
  "package/LICENSE",
  "package/README.md",
  "package/docs/preview.png",
  "package/package.json",
  "package/src/index.ts",
  "package/src/patch.ts",
  "package/src/workspace.ts",
]);
const manifest = JSON.parse(execFileSync("tar", ["-xOzf", archive, "package/package.json"], { encoding: "utf8" }));
assert.deepEqual(manifest, JSON.parse(readFileSync("package.json", "utf8")));
assert.equal(manifest.name, "pi-classic-diff");
assert.equal(manifest.license, "MIT");
assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
assert.equal(manifest.repository.url, "git+https://github.com/roman-kozin/pi-classic-diff.git");
assert.deepEqual(manifest.pi.extensions, ["./src/index.ts"]);
assert.equal(manifest.publishConfig.access, "public");
assert.equal(manifest.private, undefined);
console.log(`Verified ${manifest.name}@${manifest.version}: ${files.length} package files.`);
