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
  ["campus-class.mp4", 5795849, "76965cb37d7bb69d158cc5919c7d92eafb142cbe0c8fad080b33a22d7cee7416"],
  ["campus-escort.mp4", 6286386, "6b0d8e6264d5efbdb5d67e4091ca38461f2186881f159b02f4611f9a4d153faa"],
  ["campus-meal.mp4", 8684229, "bf58eda47da9eabb9dd161e1fd416f7db788b81134bb53a69fd3cf7e2f230ebf"],
  ["campus-enrich.mp4", 4861633, "dc3815ce48e36b02bd119bcff614892c00d12ea5ab75c57ec67ad05569b21c93"],
  ["campus-fun.mp4", 9685834, "20af6b06752a6a311f04822b7e3691dd3808b43c5b59064396b013252c9316c3"],
  ["campus-writing.mp4", 4638487, "63af576428a664aff69fb6f5ed0b22c85b18819f3615055cdd93e1ac5b14f8ba"],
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
