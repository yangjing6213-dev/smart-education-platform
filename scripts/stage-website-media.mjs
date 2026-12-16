import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Licensed for the school website. Supply the approved media folder when preparing a release.
const welcomeMedia = [
  ["field.mp4", 13664854, "a40b4e5f5f7ecf3d5def1aa3dbeef561684931ff169a94d1ae9d563e4bb9845b"],
  ["field-poster.jpg", 127074, "7311f9780626aa6622baf94b5d40d124c4255cc76d66fdc01c9a1d8a2b9b6b00"],
];
const dayMedia = [
  ["day.mp4", 85200863, "d52ae4d38bc294e8d569a3232691e495407cb34ec4b32111a4c1d058b80bf0c2"],
  ["day-mobile.mp4", 85205155, "ce417527e61cae310e1518ea92d70931b3caf8598a3a97763c4f1266bbfb3fa1"],
];
export const websiteMedia = [...welcomeMedia, ...dayMedia];
const target = fileURLToPath(new URL("../apps/user-web/public/assets/", import.meta.url));

async function verify(path, bytes, hash) {
  const meta = await lstat(path);
  assert.ok(meta.isFile() && meta.size === bytes, "Expected a regular file with the approved size: " + path);
  assert.equal(createHash("sha256").update(await readFile(path)).digest("hex"), hash, path);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  const daySource = process.argv[3] ?? arg;
  if (!arg || process.argv.length > 4 || (arg === "--check" && process.argv.length !== 3))
    throw new Error("Use stage-website-media.mjs <welcome-directory> [day-directory] or --check");
  if (arg !== "--check") {
    const sources = websiteMedia.map(item => ({
      item, source: resolve(dayMedia.includes(item) ? daySource : arg, item[0]),
    }));
    for (const { item: [, bytes, hash], source } of sources) await verify(source, bytes, hash);
    for (const { item: [name, bytes, hash], source } of sources) {
      const output = join(target, name);
      try {
        await verify(output, bytes, hash);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
        await copyFile(source, output, constants.COPYFILE_EXCL);
      }
    }
  }
  for (const [name, bytes, hash] of websiteMedia) {
    await verify(join(target, name), bytes, hash);
    process.stdout.write(name + " " + bytes + " " + hash + "\n");
  }
}
