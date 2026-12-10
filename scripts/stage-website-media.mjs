import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Licensed for the school website. Supply the approved media folder when preparing a release.
export const welcomeMedia = [
  ["field.mp4", 13664854, "a40b4e5f5f7ecf3d5def1aa3dbeef561684931ff169a94d1ae9d563e4bb9845b"],
  ["field-poster.jpg", 127074, "7311f9780626aa6622baf94b5d40d124c4255cc76d66fdc01c9a1d8a2b9b6b00"],
];
const target = fileURLToPath(new URL("../apps/user-web/public/assets/", import.meta.url));

async function verify(path, bytes, hash) {
  const meta = await lstat(path);
  assert.ok(meta.isFile() && meta.size === bytes, "Expected a regular file with the approved size: " + path);
  assert.equal(createHash("sha256").update(await readFile(path)).digest("hex"), hash, path);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (process.argv.length !== 3 || !arg)
    throw new Error("Use stage-website-media.mjs <approved-media-directory> or --check");
  if (arg !== "--check") {
    const source = resolve(arg);
    for (const [name, bytes, hash] of welcomeMedia) await verify(join(source, name), bytes, hash);
    for (const [name, bytes, hash] of welcomeMedia) {
      const output = join(target, name);
      try {
        await verify(output, bytes, hash);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
        await copyFile(join(source, name), output, constants.COPYFILE_EXCL);
      }
    }
  }
  for (const [name, bytes, hash] of welcomeMedia) {
    await verify(join(target, name), bytes, hash);
    process.stdout.write(name + " " + bytes + " " + hash + "\n");
  }
}
