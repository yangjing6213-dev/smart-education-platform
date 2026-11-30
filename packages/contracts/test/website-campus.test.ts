import assert from "node:assert/strict";
import test from "node:test";
import {
  readWebsiteCampus,
  websiteCampusHeaders,
  websiteCampusCookie,
} from "../src/website-campus.js";
const id = "00000000-0000-4000-8000-000000000001";
test("campus cookie is bounded, rejects duplicates, and does not contain credentials", () => {
  assert.equal(readWebsiteCampus("other=x; student_care_campus=" + id), id);
  assert.equal(
    readWebsiteCampus("student_care_campus=" + id + "; student_care_campus=" + id),
    undefined,
  );
  assert.equal(readWebsiteCampus("student_care_campus=forged"), undefined);
  assert.deepEqual(websiteCampusHeaders("student_care_campus=" + id), { "x-campus-selection": id });
  const c = websiteCampusCookie(id, "https://site.example.invalid");
  assert.ok(c.includes("HttpOnly"));
  assert.ok(c.includes("Secure"));
  assert.throws(() => websiteCampusCookie("forged", "https://site.example.invalid"));
});
