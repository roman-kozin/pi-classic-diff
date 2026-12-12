import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isLocalFile } from "../src/workspace.ts";

test("accepts regular workspace files, not aliases, symlinks, or outside targets", async (t) => {
  const temp = await realpath(await mkdtemp(join(tmpdir(), "classic-diff-")));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const cwd = join(temp, "workspace");
  await mkdir(cwd);
  const local = join(cwd, "local.txt");
  await writeFile(local, "local");
  await writeFile(join(temp, "outside.txt"), "outside");
  await symlink(local, join(cwd, "file-link"), "file");
  await symlink(temp, join(cwd, "directory-link"), "dir");
  assert.equal(await isLocalFile(cwd, local), true);
  assert.equal(await isLocalFile(cwd, "local.txt"), true);
  for (const path of ["file-link", "directory-link/outside.txt", "../outside.txt", "@local.txt", "missing", "."]) {
    assert.equal(await isLocalFile(cwd, path), false, path);
  }
});
