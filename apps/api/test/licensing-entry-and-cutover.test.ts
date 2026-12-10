import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { wechatCodeProvider, codeImageType } from "../src/nest/wechat-organization-code.js";
import { verifyLegacyLicensingBinding } from "../src/nest/licensing-cutover.js";
import {
  createSyntheticLicensingFixture,
  syntheticDatabase,
} from "./organization-licensing-fixture.js";

test("official WeChat adapter sends only the public scene and accepts PNG/JPEG, not a JSON error", async () => {
  const dir = await mkdtemp(join(tmpdir(), "licensing-entry-")),
    file = join(dir, "synthetic-token");
  await writeFile(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  const sample = Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 255, 217]);
  assert.equal(wechatCodeProvider(undefined), undefined);
  const get = wechatCodeProvider(file, async (url, init) => {
    assert.equal(new URL(String(url)).origin, "https://api.weixin.qq.com");
    assert.equal(new URL(String(url)).pathname, "/wxa/getwxacodeunlimit");
    assert.ok(new URL(String(url)).searchParams.get("access_token"));
    assert.equal(init?.redirect, "error");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      page: "pages/visitor/home/index",
      scene: "synthetic-org",
      check_path: true,
      env_version: "release",
    });
    return new Response(sample);
  })!;
  const entry = { page: "pages/visitor/home/index", scene: "synthetic-org" };
  assert.equal(codeImageType(await get(entry)), "image/jpeg");
  assert.equal(codeImageType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.equal(codeImageType(Buffer.from("<html>")), null);
  const failed = wechatCodeProvider(file, async () => new Response('{"errcode":40001}'))!;
  await assert.rejects(() => failed(entry), { code: "WECHAT_CODE_UNAVAILABLE" });
});
const databaseUrl = process.env.LICENSING_TEST_DATABASE_URL;
test(
  "cutover requires the approved primary and distinct explicit owner; later suspension does not break other organizations",
  { skip: !databaseUrl },
  async (t) => {
    const db = syntheticDatabase(databaseUrl!);
    t.after(() => db.$disconnect());
    const f = await createSyntheticLicensingFixture(db);
    await assert.rejects(() => verifyLegacyLicensingBinding(db, f.a.id, f.a.publicRef));
    await db.organizationAuthorizationEvent.create({
      data: {
        id: randomUUID(),
        tenantId: f.a.id,
        actorId: f.owner.id,
        action: "INITIAL_GRANT",
        result: "SUCCESS",
        requestId: randomUUID(),
      },
    });
    await verifyLegacyLicensingBinding(db, f.a.id, f.a.publicRef);
    await assert.rejects(() => verifyLegacyLicensingBinding(db, f.a.id, f.b.publicRef));
    await assert.rejects(() => verifyLegacyLicensingBinding(db, f.a.id, undefined));
    await db.organizationLicense.update({
      where: { tenantId: f.a.id },
      data: { controlState: "SUSPENDED" },
    });
    await verifyLegacyLicensingBinding(db, f.a.id, f.a.publicRef);
  },
);
