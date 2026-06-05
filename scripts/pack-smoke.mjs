import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const cwd = new URL("..", import.meta.url).pathname;
const dir = await mkdtemp(join(tmpdir(), "pi-troupe-pack-"));
try {
  const output = execFileSync("npm", ["pack", "--pack-destination", dir], { cwd, encoding: "utf8" });
  const tarball = output.trim().split("\n").at(-1);
  if (!tarball?.endsWith(".tgz")) throw new Error(`npm pack did not produce tarball: ${output}`);
  console.log(`Pack smoke OK: ${tarball}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
