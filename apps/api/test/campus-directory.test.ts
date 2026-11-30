import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { PrivateDirectory } from "../src/modules/directory/private-directory.js";
test("private contacts use authenticated encryption bound to tenant, campus, kind and record", () => {
  const codec = new PrivateDirectory(randomBytes(32)),
    scope = "tenant/campus/student/record";
  const value = {
    phone: "00000000000",
    emergency_contact: { name: "虚构联系人", phone: "00000000000" },
  };
  const first = codec.seal(value, scope),
    second = codec.seal(value, scope);
  assert.notEqual(first, second);
  assert.equal(first.includes(value.phone), false);
  assert.deepEqual(codec.open(first, scope), value);
  for (const wrong of [
    "tenant/other/student/record",
    "other/campus/student/record",
    "tenant/campus/staff/record",
  ]) {
    assert.throws(() => codec.open(first, wrong));
  }
  const parts = first.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => codec.open(parts.join("."), scope));
  assert.throws(() => new PrivateDirectory(Buffer.alloc(31)));
});
