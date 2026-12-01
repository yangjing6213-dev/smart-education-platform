import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCampusMediaUpload,
  parseCampusMediaCommand,
  parseCampusMediaMetadata,
  parseCampusMediaReplacement,
  parseCampusActivityDraft,
  parseCampusActivityCommand,
  parsePublicCampusActivity,
} from "../src/campus-content.js";

test("public activity projection has only bounded public fields and confirmed image formats", () => {
  const value = {
    id: "a1652000-0000-4000-8000-000000000001",
    version: 2,
    title: "虚构活动",
    summary: "虚构简介",
    body: "虚构正文",
    startDate: "2026-12-01",
    endDate: "2026-12-02",
    location: "虚构教室",
    images: [
      {
        id: "a1652000-0000-4000-8000-000000000002",
        alt: "虚构图片",
        mime: "image/png",
      },
    ],
    publishedAt: "2026-12-01T00:00:00.000Z",
  };
  assert.deepEqual(parsePublicCampusActivity(value), value);
  for (const change of [
    { privateNotes: "私有备注" },
    { actorId: value.id },
    { version: 0 },
    { publishedAt: "not-a-date" },
    { images: [{ ...value.images[0], mime: "application/pdf" }] },
    { images: [{ ...value.images[0], encryptedPayload: "private" }] },
  ])
    assert.equal(parsePublicCampusActivity({ ...value, ...change }), null);
});
const id = "a1652000-0000-4000-8000-000000000001",
  other = "a1652000-0000-4000-8000-000000000002";

test("file metadata can update only its title and expiry after explicit versioned confirmation", () => {
  const input = {
    version: 2,
    title: "虚构活动图片",
    expiresOn: "2027-12-01",
    confirmed: true,
  };
  assert.deepEqual(parseCampusMediaMetadata(input), input);
  assert(parseCampusMediaMetadata({ ...input, expiresOn: null }));
  for (const value of [
    { ...input, version: 0 },
    { ...input, title: "" },
    { ...input, expiresOn: "2026-02-30" },
    { ...input, confirmed: false },
    { ...input, publicApproved: true },
    { ...input, checksum: "a".repeat(64) },
  ])
    assert.equal(parseCampusMediaMetadata(value), null);
});
test("media inputs require actual canonical bytes, fixed commands and explicit versioned confirmation", () => {
  const upload = {
    id,
    title: "虚构活动素材",
    mime: "image/png",
    base64: "YWJjZA==",
    expiresOn: null,
  };
  assert.deepEqual(parseCampusMediaUpload(upload), upload);
  for (const v of [
    { ...upload, tenantId: other },
    { ...upload, base64: "Y WJjZA==" },
    { ...upload, base64: "" },
    { ...upload, title: "<script>" },
    { ...upload, mime: "image/svg+xml" },
    { ...upload, expiresOn: "2026-02-30" },
  ])
    assert.equal(parseCampusMediaUpload(v), null);
  const action = { version: 1, action: "APPROVE", confirmed: true };
  assert.deepEqual(parseCampusMediaCommand(action), action);
  for (const v of [
    { ...action, version: 0 },
    { ...action, action: "PUBLISH_ANYTHING" },
    { ...action, confirmed: false },
    { ...action, actorId: id },
  ])
    assert.equal(parseCampusMediaCommand(v), null);
  const replace = {
    version: 1,
    targetId: other,
    targetVersion: 2,
    confirmed: true,
  };
  assert.deepEqual(parseCampusMediaReplacement(replace), replace);
  assert.equal(
    parseCampusMediaReplacement({ ...replace, targetVersion: 0 }),
    null,
  );
});
test("activity drafts accept bounded plain text and unique real image references, never supplied scope or publication flags", () => {
  const draft = {
    id,
    version: 0,
    title: "虚构阅读活动",
    summary: "虚构活动简介",
    body: "虚构活动正文",
    startDate: "2026-12-01",
    endDate: "2026-12-02",
    location: "虚构活动室",
    images: [{ id: other, alt: "虚构阅读活动图片" }],
    privateNotes: "虚构内部备注",
  };
  assert.deepEqual(parseCampusActivityDraft(draft), draft);
  assert(parseCampusActivityDraft({ ...draft, version: 1, images: [] }));
  for (const v of [
    { ...draft, campusId: id },
    { ...draft, published: true },
    { ...draft, images: [draft.images[0], draft.images[0]] },
    { ...draft, body: "<iframe>" },
    { ...draft, startDate: "2026-02-30" },
    { ...draft, endDate: "2026-11-30" },
    { ...draft, privateNotes: "a".repeat(501) },
  ])
    assert.equal(parseCampusActivityDraft(v), null);
  assert.deepEqual(
    parseCampusActivityCommand({
      version: 1,
      action: "PUBLISH",
      confirmed: true,
    }),
    { version: 1, action: "PUBLISH", confirmed: true },
  );
  assert.equal(
    parseCampusActivityCommand({
      version: 1,
      action: "PUBLISH",
      confirmed: false,
    }),
    null,
  );
});
