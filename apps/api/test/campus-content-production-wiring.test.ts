import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { createProductionApiOptions } from "../src/nest/production-api-options.js";

test("production content is disabled without a separately configured private key and rejects invalid config", () => {
  const previous = process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE,
    oldDirectory = process.env.DIRECTORY_PRIVATE_KEY_FILE;
  const directory = resolve(
      "artifacts/rc-a1652/run/content-private/wiring-" + randomUUID(),
    ),
    file = resolve(directory, "synthetic-key");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const prisma = {} as PrismaClient;
  try {
    delete process.env.DIRECTORY_PRIVATE_KEY_FILE;
    delete process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
    assert.equal(
      createProductionApiOptions(prisma, []).campusContentOperations,
      undefined,
    );
    writeFileSync(file, randomBytes(32).toString("base64") + "\n", {
      mode: 0o600,
      flag: "wx",
    });
    process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = file;
    const configured = createProductionApiOptions(
      prisma,
      [],
    ).campusContentOperations;
    assert.ok(configured);
    assert.equal(typeof configured.media.upload, "function");
    assert.equal(typeof configured.activities.command, "function");
    for (const invalid of ["relative-key", file + "-missing"]) {
      process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = invalid;
      assert.throws(
        () => createProductionApiOptions(prisma, []),
        /^Error: Campus content encryption configuration is unavailable\.$/u,
      );
    }
    writeFileSync(file, "NOT_A_KEY");
    process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = file;
    assert.throws(
      () => createProductionApiOptions(prisma, []),
      /^Error: Campus content encryption configuration is unavailable\.$/u,
    );
  } finally {
    writeFileSync(file, "");
    if (previous === undefined)
      delete process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
    else process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = previous;
    if (oldDirectory === undefined)
      delete process.env.DIRECTORY_PRIVATE_KEY_FILE;
    else process.env.DIRECTORY_PRIVATE_KEY_FILE = oldDirectory;
  }
});
