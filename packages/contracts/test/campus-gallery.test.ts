import assert from "node:assert/strict";
import test from "node:test";
import { parseCampusGalleryDraft, parsePublicCampusGallery } from "../src/campus-gallery.js";

test("gallery accepts only approved preset identifiers or scoped media references and distinct captions", () => {
  const valid = { version: 0, photos: [{ source: "preset", id: "encouragement", alt: "给予孩子最真诚的鼓励" }] };
  assert.deepEqual(parseCampusGalleryDraft(valid), valid);
  assert.equal(parseCampusGalleryDraft({ ...valid, campusId: "forged" }), undefined);
  assert.equal(parseCampusGalleryDraft({ ...valid, photos: [{ source: "preset", id: "https://outside.test/p.jpg", alt: "照片" }] }), undefined);
  assert.equal(parseCampusGalleryDraft({ ...valid, photos: [valid.photos[0], valid.photos[0]] }), undefined);
  assert.equal(parseCampusGalleryDraft({ ...valid, photos: [{ ...valid.photos[0], alt: "" }] }), undefined);
  assert.equal(parseCampusGalleryDraft({ ...valid, photos: Array(21).fill(valid.photos[0]) }), undefined);
});

test("public gallery distinguishes never configured from explicitly withdrawn and rejects private fields", () => {
  assert.deepEqual(parsePublicCampusGallery({ configured: false, version: 0, status: null, photos: [] }), { configured: false, version: 0, status: null, photos: [] });
  const hidden = { configured: true, version: 3, status: "UNPUBLISHED", photos: [] };
  assert.deepEqual(parsePublicCampusGallery(hidden), hidden);
  assert.equal(parsePublicCampusGallery({ ...hidden, privateNotes: "not public" }), undefined);
  assert.equal(parsePublicCampusGallery({ ...hidden, photos: [{ source: "preset", id: "encouragement", alt: "照片" }] }), undefined);
});
