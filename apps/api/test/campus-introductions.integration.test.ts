import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import test from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import { createInvitePasswordHash, type InviteAccountConfiguration } from "../src/nest/invite-auth.service.js";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";
import { createProductionApiOptions } from "../src/nest/production-api-options.js";

function syntheticPng() {
  function chunk(name: string, body: Buffer) {
    const type = Buffer.from(name), size = Buffer.alloc(4), checksum = Buffer.alloc(4);
    size.writeUInt32BE(body.length);
    checksum.writeUInt32BE(crc32(Buffer.concat([type, body])));
    return Buffer.concat([size, type, body, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1); header.writeUInt32BE(1, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.from([0, 60, 110, 45, 255]))), chunk("IEND", Buffer.alloc(0))]);
}

test("public campus introductions, menus and private credential photos enforce their own publication and campus scopes", { skip: !process.env.ACCOUNT_EDIT_DATABASE_URL }, async () => {
  const database = new URL(process.env.ACCOUNT_EDIT_DATABASE_URL!);
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.port, "56543");
  const privateRoot = resolve(process.env.ACCOUNT_EDIT_PRIVATE!);
  assert(privateRoot.includes("account-edit-private"));
  const keyFile = resolve(privateRoot, "introductions-media.key");
  const directoryKeyFile = resolve(privateRoot, "introductions-directory.key");
  const originalKeyFile = process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
  const originalDirectoryKeyFile = process.env.DIRECTORY_PRIVATE_KEY_FILE;
  await writeFile(keyFile, randomBytes(32).toString("base64"));
  await writeFile(directoryKeyFile, randomBytes(32).toString("base64"));
  process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = keyFile;
  process.env.DIRECTORY_PRIVATE_KEY_FILE = directoryKeyFile;

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.href }) });
  let app: Awaited<ReturnType<typeof createApiApp>> | undefined;
  try {
    const tenantId = randomUUID(), otherTenantId = randomUUID(), east = randomUUID(), west = randomUUID(), foreign = randomUUID();
    const admin = randomUUID(), staff = randomUUID();
    await db.tenant.createMany({ data: [tenantId, otherTenantId].map((id) => ({ id, name: "虚构校区介绍验收机构", slug: "intro-" + id, status: "ACTIVE" })) });
    await db.organizationLicense.createMany({ data: [tenantId, otherTenantId].map(id => ({
      tenantId:id, startsAt:new Date(Date.now()-3600000), endsAt:new Date(Date.now()+86400000),
      features:["core","fees","attendance"],
    })) });
    await db.campus.createMany({ data: [
      { tenantId, id: east, name: "虚构东校区", publicProfileRef: "intro-" + east, status: "ACTIVE" },
      { tenantId, id: west, name: "虚构西校区", status: "ACTIVE" },
      { tenantId: otherTenantId, id: foreign, name: "虚构隔离校区", publicProfileRef: "intro-" + foreign, status: "ACTIVE" },
    ] });
    const password = randomBytes(24).toString("base64url") + "A1", password_hash = await createInvitePasswordHash(password);
    const configs: InviteAccountConfiguration[] = [];
    for (const [actor, role] of [[admin, "INSTITUTION_ADMIN"], [staff, "STAFF"]] as const) {
      const membershipId = randomUUID(), campusIds = role === "STAFF" ? [west] : [east, west];
      await db.user.create({ data: { id: actor, status: "ACTIVE" } });
      await db.membership.create({ data: { tenantId, id: membershipId, userId: actor, role, status: "ACTIVE" } });
      await db.membershipCampus.createMany({ data: campusIds.map((campusId) => ({ tenantId, campusId, membershipId })) });
      configs.push({ username: "synthetic.intro." + actor, password_hash, identity: { actor_id: actor, display_name: "虚构人员" }, memberships: [{ tenant_id: tenantId, campus_ids: campusIds, status: "ACTIVE", capabilities: managedAccountCapabilities(role) }] });
    }
    const options = createProductionApiOptions(db, configs);
    app = await createApiApp(options);
    await app.listen(0, "127.0.0.1");
    const origin = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    async function login(actor: string) {
      const result = await fetch(origin + "/identity/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "synthetic.intro." + actor, password }) });
      assert.equal(result.status, 200);
      return (await result.json() as { data: { access_token: string } }).data.access_token;
    }
    const token = await login(admin), staffToken = await login(staff);
    const publicRead = (tail = "", campus = east) => fetch(origin + "/public/content/introductions" + tail + "?public_ref=intro-" + campus);
    const manage = (body?: unknown, campus = west, auth = token) => fetch(origin + "/admin/content/introductions", {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: "Bearer " + auth, "x-campus-selection": campus, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const empty = await publicRead();
    assert.equal(empty.status, 200);
    assert.deepEqual((await empty.json() as { data: unknown }).data, []);
    assert.equal((await manage(undefined, west, staffToken)).status, 403);

    const photo = syntheticPng(), photoId = randomUUID();
    const media = options.campusContentOperations!.media;
    const photoScope = { tenantId, campusId: west, actorId: admin, capabilities: ["memberships:manage", "content:write", "content:publish"] };
    await media.upload(photoScope, { id: photoId, mime: "image/png", title: "虚构校区照片", expiresOn: null, base64: photo.toString("base64") });
    const serviceFacts = {"grades":"模拟年级","schoolDays":"模拟上课日","holidays":"模拟假日","fees":"模拟费用","pickup":"模拟接送","validThrough":"2099-12-31"};
    const draft = { service: serviceFacts, campusId: west, version: 0, action: "SAVE", description: "虚构西校区的自习区与活动室。", photoId };
    assert.equal((await manage(draft, east)).status, 409);
    assert.equal((await manage({ ...draft, campusId: east }, east)).status, 409);
    assert.equal((await manage(draft)).status, 201);
    assert.equal((await publicRead("/" + west + "/photo")).status, 404);
    const publish = { campusId: west, action: "PUBLISH", confirmed: true, version: 1 };
    assert.equal((await manage(publish)).status, 409);
    await media.command(photoScope, photoId, { version: 1, action: "APPROVE", confirmed: true });
    assert.equal((await manage(publish)).status, 201);
    assert.equal((await manage(publish)).status, 409);
    const readback = (await (await publicRead()).json() as { data: unknown }).data;
    assert.deepEqual(readback, [{ id: west, name: "虚构西校区", description: draft.description, hasPhoto: true }]);
    const enriched = async () => (await (await fetch(origin + "/public/content/introductions?public_ref=intro-" + east, { headers: { "x-campus-service": "1" } })).json() as {data: {service?: unknown}[]}).data;
    assert.deepEqual((await enriched())[0]?.service, serviceFacts);
    assert.deepEqual((await (await publicRead("", foreign)).json() as { data: unknown }).data, []);
    assert.equal((await publicRead("/" + west + "/photo", foreign)).status, 404);
    const image = await publicRead("/" + west + "/photo");
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("cache-control"), "no-store");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), photo);
    assert.equal((await manage({ ...draft, service: {...serviceFacts, validThrough:"2001-03-01"}, version: 2, description: "虚构西校区新草稿。" })).status, 201);
    assert.deepEqual((await (await publicRead()).json() as { data: unknown }).data, readback);
    assert.deepEqual((await enriched())[0]?.service, serviceFacts);
    assert.equal((await manage({ ...publish, version: 3 })).status, 409);
    assert.equal((await manage({ ...publish, version: 3, action: "UNPUBLISH" })).status, 201);
    assert.deepEqual((await (await publicRead()).json() as { data: unknown }).data, []);
    assert.equal((await publicRead("/" + west + "/photo")).status, 404);

    await media.command(photoScope, photoId, {version:2,action:"REVOKE",confirmed:true});
    assert.equal((await publicRead("/" + west + "/photo")).status, 404);
    assert.equal((await manage({ ...draft, version: 4 })).status, 409);
    const credentialsPath = "/admin/staff-credentials";
    const credentialHeaders = { authorization: "Bearer " + token, "x-campus-selection": west };
    const people = await (await fetch(origin + credentialsPath, { headers: credentialHeaders })).json() as { data: { staff: { id: string }[] } };
    const created = await fetch(origin + credentialsPath, {
      method: "POST", headers: { ...credentialHeaders, "content-type": "application/json" },
      body: JSON.stringify({ staffId: people.data.staff[0]!.id, category: "TEACHING_QUALIFICATION", issueDate: "2026-01-01", expiryDate: "2030-12-31", responsibleRole: "CAMPUS_OWNER" }),
    });
    assert.equal(created.status, 201);
    const credential = (await created.json() as { data: { records: { id: string; version: number }[] } }).data.records[0]!;
    const credentialPhotoPath = credentialsPath + "/" + credential.id + "/photo";
    const getCredentialPhoto = (headers: Record<string, string>) => fetch(origin + credentialPhotoPath, { headers });
    const uploadCredentialPhoto = (bytes: Buffer, version = credential.version) => fetch(origin + credentialPhotoPath, {
      method: "POST", headers: { ...credentialHeaders, "content-type": "image/png", "x-photo-version": String(version) }, body: new Uint8Array(bytes),
    });
    assert.equal((await getCredentialPhoto(credentialHeaders)).status, 404);
    assert.equal((await uploadCredentialPhoto(Buffer.from("wrong bytes"))).status, 400);
    const uploaded = await uploadCredentialPhoto(photo);
    assert.equal(uploaded.status, 200);
    assert.equal((await uploaded.json() as { data: { records: { version: number }[] } }).data.records[0]?.version, 2);
    assert.equal((await uploadCredentialPhoto(photo)).status, 409);
    assert.equal((await getCredentialPhoto({ ...credentialHeaders, "x-campus-selection": east })).status, 404);
    assert.equal((await getCredentialPhoto({ ...credentialHeaders, authorization: "Bearer " + staffToken })).status, 403);
    const privatePhoto = await getCredentialPhoto(credentialHeaders);
    assert.equal(privatePhoto.status, 200);
    assert.equal(privatePhoto.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(Buffer.from(await privatePhoto.arrayBuffer()), photo);
    assert.equal((await fetch(origin + "/public/content/media/" + credential.id + "?public_ref=intro-" + east)).status, 404);

    const menuImageId = randomUUID(), menuId = randomUUID();
    const eastMedia = { ...photoScope, campusId: east };
    await media.upload(eastMedia, { id: menuImageId, mime: "image/png", title: "虚构餐单照片", expiresOn: null, base64: photo.toString("base64") });
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const menuMutation = (action: string, body: unknown) => fetch(origin + "/admin/meals/" + menuId + "/" + action, {
      method: "POST", headers: { ...credentialHeaders, "x-campus-selection": east, "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const menuRef = "file-ref:/campus-media/" + menuImageId;
    const menu = { meal_date: day, meal_type: "LUNCH", items: ["虚构午餐"], notes: "虚构餐单验收", media_ref: menuRef };
    const menuPhoto = origin + "/public/content/media/" + menuImageId + "?public_ref=intro-" + east;
    assert.equal((await menuMutation("draft", { payload: { ...menu, media_ref: "file-ref:/campus-media/" + photoId }, expected_version: null })).status, 404);
    const savedMenu = await menuMutation("draft", { payload: menu, expected_version: null });
    assert.equal(savedMenu.status, 201);
    assert.equal((await savedMenu.json() as { data: { media_ref: string } }).data.media_ref, menuRef);
    assert.equal((await fetch(menuPhoto)).status, 404);
    assert.equal((await menuMutation("publish", { expected_version: 1 })).status, 409);
    await media.command(eastMedia, menuImageId, { version: 1, action: "APPROVE", confirmed: true });
    assert.equal((await menuMutation("publish", { expected_version: 1 })).status, 200);
    const publicMenu = await (await fetch(origin + "/public/meals?public_ref=intro-" + east + "&date=" + day)).json() as { data: { media_ref: string }[] };
    assert.equal(publicMenu.data[0]?.media_ref, menuRef);
    assert.deepEqual(Buffer.from(await (await fetch(menuPhoto)).arrayBuffer()), photo);
    assert.equal((await menuMutation("unpublish", { expected_version: 2 })).status, 200);
    assert.equal((await fetch(menuPhoto)).status, 404);

    if (process.env.NOTION_SYNTHETIC_MP4) {
      const bytes = await readFile(process.env.NOTION_SYNTHETIC_MP4);
      const fileId = randomUUID(), activityId = randomUUID();
      const publicQuery = "?public_ref=intro-" + east;
      const uploadVideo = (body: Buffer) => fetch(origin + "/admin/content/media", {
        method: "POST",
        headers: { ...credentialHeaders, "x-campus-selection": east, "content-type": "video/mp4",
          "x-content-metadata": encodeURIComponent(JSON.stringify({ id: fileId, title: "合成测试片段", expiresOn: null })) },
        body: new Uint8Array(body),
      });
      assert.equal((await uploadVideo(photo)).status, 400);
      assert.equal((await uploadVideo(bytes)).status, 201);
      const service = options.campusContentOperations!.activities;
      await service.save(eastMedia, { id: activityId, version: 0, title: "虚构视频动态", summary: "虚构简介", body: "虚构正文",
        startDate: day, endDate: day, location: "虚构场地", privateNotes: "", images: [{ id: fileId, alt: "测试视频" }] });
      await assert.rejects(service.command(eastMedia, activityId, { version: 1, action: "PUBLISH", confirmed: true }));
      const url = origin + "/public/content/media/" + fileId + publicQuery;
      assert.equal((await fetch(url)).status, 404);
      await media.command(eastMedia, fileId, { version: 1, action: "APPROVE", confirmed: true });
      await service.command(eastMedia, activityId, { version: 1, action: "PUBLISH", confirmed: true });
      const readActivity = async (route: string) => (await (await fetch(origin + "/public/content/" + route + publicQuery)).json() as
        { data: { activities: { id: string; images: { id: string; mime: string }[] }[] } }).data.activities.find(row => row.id === activityId)!;
      assert.equal((await readActivity("activities")).images.length, 0);
      assert.equal((await readActivity("activities-with-media")).images[0]?.mime, "video/mp4");
      const ranged = await fetch(url, { headers: { range: "bytes=5-24" } });
      assert.equal(ranged.status, 206);
      assert.equal(ranged.headers.get("content-range"), "bytes 5-24/" + bytes.length);
      assert.deepEqual(Buffer.from(await ranged.arrayBuffer()), bytes.subarray(5, 25));
      assert.equal((await fetch(url, { headers: { range: "bytes=99999999-" } })).status, 416);
      assert.equal((await fetch(origin + "/public/content/media/" + fileId + "?public_ref=intro-" + foreign)).status, 404);
      await service.command(eastMedia, activityId, { version: 2, action: "UNPUBLISH", confirmed: true });
      assert.equal((await fetch(url)).status, 404);
    }
  } finally {
    await app?.close(); await db.$disconnect(); await writeFile(keyFile, ""); await writeFile(directoryKeyFile, "");
    if (originalDirectoryKeyFile === undefined) delete process.env.DIRECTORY_PRIVATE_KEY_FILE;
    else process.env.DIRECTORY_PRIVATE_KEY_FILE = originalDirectoryKeyFile;
    if (originalKeyFile === undefined) delete process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
    else process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = originalKeyFile;
  }
});
