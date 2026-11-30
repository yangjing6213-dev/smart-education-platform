import assert from "node:assert/strict";
import test from "node:test";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

test("safe loopback allocation skips occupied and Windows-reserved ports", async () => {
  const attempts: number[] = [];
  const codes = process.platform === "win32" ? ["EADDRINUSE", "EACCES"] : ["EADDRINUSE"];
  const chosen = await listenOnFetchSafePort(async (port) => {
    attempts.push(port);
    const code = codes[attempts.length - 1];
    if (code) throw Object.assign(new Error("test-only port unavailable"), { code });
  });
  assert.equal(attempts.length, codes.length + 1);
  assert.equal(chosen, attempts.at(-1));
  assert.equal(new Set(attempts).size, attempts.length);
  assert.ok(attempts.every((port) => port >= 49152 && port <= 65535));
});
test("safe loopback allocation preserves unexpected errors", async () => {
  const failure = Object.assign(new Error("unexpected test failure"), { code: "EIO" });
  let attempts = 0;
  await assert.rejects(
    listenOnFetchSafePort(async () => {
      attempts++;
      throw failure;
    }),
    (error) => error === failure,
  );
  assert.equal(attempts, 1);
});
