import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export async function isLocalFile(cwd: string, path: string): Promise<boolean> {
  // Skip aliases that Pi may translate differently from node:path.
  if (!path || path.length > 4096 || path.includes("\0") || /^[@~]|^file:|[\u00a0\u2000-\u200a\u202f\u205f\u3000]/iu.test(path)) return false;
  if (process.platform === "win32" && path.startsWith("/")) return false;
  const child = relative(cwd, resolve(cwd, path));
  if (!child || child === ".." || child.startsWith(`..${sep}`) || isAbsolute(child)) return false;

  try {
    const parts = child.split(sep);
    if (parts.length > 64 || await realpath(cwd) !== cwd) return false;
    let target = cwd;
    for (const [index, part] of parts.entries()) {
      target = join(target, part);
      const stat = await lstat(target);
      if (index === parts.length - 1) return stat.isFile();
      if (!stat.isDirectory()) return false;
    }
  } catch {
    // Unknown, removed, or inaccessible: do not show the patch.
  }
  return false;
}
