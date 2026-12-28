import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { crc32 } from "node:zlib";
import type { AddressInfo } from "node:net";
import type { TrustedAuthResult } from "@student-care/auth";
import { PrismaPg } from "@prisma/adapter-pg";
import { CAMPUS_FILE_PART_BYTES, parseCampusPointCommand, pointBarPercentage, type StaffCredentialProjection } from "@student-care/contracts";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaCampusFilesService } from "../src/modules/campus-content/prisma-campus-files.service.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import { PrismaCampusDirectory } from "../src/modules/directory/prisma-campus-directory.js";
import { PrivateDirectory } from "../src/modules/directory/private-directory.js";
import { PrismaGuardianBindingService } from "../src/modules/guardian-bindings/prisma-guardian-binding.service.js";
import { PrismaHealthIncidentReviewService } from "../src/modules/health-incidents/prisma-health-incident-review.service.js";
import { PrismaStaffCredentialsService } from "../src/modules/staff-credentials/prisma-staff-credentials.service.js";
import { createApiApp } from "../src/nest/api-app.js";
import { PrismaInviteAccountStore } from "../src/nest/prisma-invite-account.store.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

const database = process.env.TEST_CAMPUS_FILES_DATABASE_URL;
const readJson = async <T>(response: Response) => await response.json() as T;
test("campus files over 5 MB support isolation, replacement, versioned metadata and deletion", {
  skip: !database, timeout: 60000,
}, async (t) => {
  const url = new URL(database!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "56598");
  assert.match(url.pathname, /^\/licensing_synthetic_campus_files_[a-z0-9]+$/u);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  try {
    const [status] = await db.$queryRaw<{ marker: string }[]>`SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()`;
    assert.equal(status?.marker, "SYNTHETIC_ONLY");

    const tenantId = randomUUID(), campusId = randomUUID(), otherCampus = randomUUID();
    const actorId = randomUUID(), staff = randomUUID();
    await db.tenant.create({ data: { id: tenantId, slug: "files-" + tenantId, name: "虚构文件机构", status: "ACTIVE" } });
    await db.campus.createMany({ data: [campusId, otherCampus].map(id => ({ id, tenantId, name: "虚构文件校区", status: "ACTIVE" })) });
    const staffMembershipId = randomUUID(), adminMembershipId = randomUUID();
    for (const [id, role] of [[actorId, "INSTITUTION_ADMIN"], [staff, "STAFF"]] as const) {
      const member = id === staff ? staffMembershipId : adminMembershipId;
      await db.user.create({ data: { id, status: "ACTIVE" } });
      await db.membership.create({ data: { id: member, tenantId, userId: id, role, status: "ACTIVE" } });
      await db.membershipCampus.createMany({ data: [campusId, otherCampus].map(campusId => ({
        tenantId, campusId, membershipId: member,
      })) });
    }
    const c = { tenantId, campusId, actorId, capabilities: ["memberships:manage", "content:write"] };
    const files = new PrismaCampusFilesService(db, new PrivateCampusMedia(randomBytes(32), "campus-file-v1"));
    const bytes = randomBytes(6 * 1024 * 1024 + 19);
    const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
    const started = await files.start(c, "guides", { name: "虚构规范.zip", sizeBytes: bytes.length });
    await assert.rejects(files.finish(c, "guides", started.id), { statusCode: 409 });
    assert.equal((await files.list(c, "guides")).length, 0);
    await assert.rejects(files.read(c, "guides", started.id), { statusCode: 404 });
    await assert.rejects(files.uploadPart(c, "guides", started.id, 1, bytes.subarray(0, CAMPUS_FILE_PART_BYTES)),
      { statusCode: 409 });
    for (let offset = 0, part = 0; offset < bytes.length; offset += CAMPUS_FILE_PART_BYTES, part++) {
      const end = Math.min(bytes.length, offset + CAMPUS_FILE_PART_BYTES);
      const chunk = bytes.subarray(offset, end);
      assert.deepEqual(await files.uploadPart(c, "guides", started.id, part, chunk), { receivedBytes: end });
      if (part === 0) {
        assert.deepEqual(await files.uploadPart(c, "guides", started.id, part, chunk), { receivedBytes: end });
        await assert.rejects(files.uploadPart(c, "guides", started.id, part, Buffer.alloc(end)), { statusCode: 409 });
      }
    }
    const saved = await files.finish(c, "guides", started.id);
    assert.equal(saved.sizeBytes, bytes.length);
    assert.equal(saved.mime, "application/octet-stream");
    assert.deepEqual(await files.finish(c, "guides", saved.id), saved);
    assert.equal((await files.list(c, "guides"))[0]?.id, saved.id);
    assert.deepEqual(await files.list(c, "resources"), []);
    assert.deepEqual(await files.list({ ...c, campusId: otherCampus }, "guides"), []);
    await assert.rejects(files.read({ ...c, campusId: otherCampus }, "guides", saved.id), { statusCode: 404 });
    await assert.rejects(files.read({ ...c, actorId: staff, capabilities: ["content:write"] }, "guides", saved.id), { statusCode: 403 });
    await assert.rejects(files.edit(c, "resources", saved.id, { version: 1, title: "虚构", description: "" }), { statusCode: 404 });

    const source = await files.read(c, "guides", saved.id);
    const fingerprint = createHash("sha256");
    for await (const chunk of source.stream) fingerprint.update(chunk);
    assert.equal(fingerprint.digest("hex"), digest(bytes));

    const updated = await files.edit(c, "guides", saved.id, { version: 1, title: "虚构文件的新名称", description: "合成测试" });
    assert.equal(updated.version, 2);
    await assert.rejects(files.remove(c, "guides", saved.id, 1), { statusCode: 409 });
    await assert.rejects(files.remove(c, "guides", saved.id, 2, true), { statusCode: 404 });

    const next = Buffer.from("模拟中文规范，UTF-8 文本。");
    const replacement = await files.start(c, "guides", { name: "虚构替换文件.txt", sizeBytes: next.length, replace: { id: saved.id, version: 2 } });
    assert.equal((await files.list(c, "guides"))[0]?.id, saved.id);
    await files.uploadPart(c, "guides", replacement.id, 0, next);
    const newFile = await files.finish(c, "guides", replacement.id);
    assert.equal(newFile.title, updated.title);
    assert.equal(newFile.description, updated.description);
    assert.equal(newFile.mime, "text/plain");
    await assert.rejects(files.read(c, "guides", saved.id), { statusCode: 404 });
    assert.deepEqual(await files.remove(c, "guides", newFile.id, newFile.version), { deleted: true });
    assert.equal((await files.list(c, "guides")).length, 0);
    await assert.rejects(files.read(c, "guides", newFile.id), { statusCode: 404 });
    const [remaining] = await db.$queryRaw<{ blocks: bigint }[]>`SELECT count(*) AS blocks FROM campus_file_parts WHERE tenant_id=${tenantId}::uuid`;
    assert.equal(remaining?.blocks, 0n);

    await t.test("authenticated HTTP scopes uploads and returns the original bytes", async () => {
      let selectedCampus = campusId;
      const authorized = (mode: "admin" | "staff"): TrustedAuthResult => {
        const user = mode === "admin" ? actorId : staff;
        return {
          trusted: true,
          session: { trusted: true, actor_id: user, status: "ACTIVE", expires_at: "2099-01-01T00:00:00Z" },
          identity: { actor_id: user, display_name: "虚构文件账号" },
          memberships: [{
            tenant_id: tenantId, campus_ids: [selectedCampus], status: "ACTIVE",
            capabilities: mode === "admin" ? ["memberships:manage", "content:write"] : ["library:read"],
          }],
        };
      };
      const unused = () => { throw new Error("Unexpected operation in file test"); };
      const credentialPhotos = new PrismaStaffCredentialsService(db, Date.now,
        new PrivateCampusMedia(randomBytes(32), "staff-credentials-v1"));
      const app = await createApiApp({
        getTrustedAuthResult: req => req.headers.authorization === "Bearer file-fixture" ? authorized("admin")
          : req.headers.authorization === "Bearer staff-fixture" ? authorized("staff") : undefined,
        staffCredentialsOperations: credentialPhotos,
        campusContentOperations: {
          files,
          media: { list: unused, upload: unused, metadata: unused, command: unused, read: unused, publicImage: unused },
          activities: { list: unused, save: unused, command: unused, publicList: unused },
        },
      });
      try {
        await listenOnFetchSafePort(port => app.listen(port, "127.0.0.1"));
        const origin = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
        const fileUrl = origin + "/admin/content/files/resources";
        const auth = { authorization: "Bearer file-fixture" };
        const writeHeaders = { ...auth, "x-file-campus": campusId };
        const start = () => fetch(fileUrl, {
          method: "POST", headers: { ...writeHeaders, "content-type": "application/json" },
          body: JSON.stringify({ name: "合成文件.txt", sizeBytes: next.length }),
        });
        const anonymous = await fetch(fileUrl);
        assert.equal(anonymous.status, 401);
        const teacher = await fetch(fileUrl, { headers: { authorization: "Bearer staff-fixture" } });
        assert.equal(teacher.status, 403);
        assert.deepEqual((await readJson<{ data: unknown }>(await fetch(fileUrl, { headers: auth }))).data, { campusId, files: [] });

        selectedCampus = otherCampus;
        const wrong = await start();
        assert.equal(wrong.status, 409);
        assert.equal((await readJson<{ error: { code: string } }>(wrong)).error.code, "CAMPUS_CHANGED");
        assert.deepEqual((await readJson<{ data: unknown }>(await fetch(fileUrl, { headers: auth }))).data, { campusId: otherCampus, files: [] });

        selectedCampus = campusId;
        const created = await start();
        assert.equal(created.status, 201);
        const { data: { id } } = await readJson<{ data: { id: string } }>(created);
        const uploaded = await fetch(fileUrl + "/" + id + "/parts/0", {
          method: "POST", headers: { ...writeHeaders, "content-type": "application/octet-stream" }, body: next,
        });
        assert.equal(uploaded.status, 201);
        assert.equal((await readJson<{ data: { receivedBytes: number } }>(uploaded)).data.receivedBytes, next.length);
        const finished = await fetch(fileUrl + "/" + id + "/finish", { method: "POST", headers: writeHeaders });
        assert.equal(finished.status, 201);
        const utf8Preview = await fetch(fileUrl + "/" + id + "/text", { headers: auth });
        assert.equal(utf8Preview.status, 200);
        assert.equal(utf8Preview.headers.get("content-type"), "text/plain; charset=utf-8");
        assert.equal(await utf8Preview.text(), next.toString("utf8"));
        const download = await fetch(fileUrl + "/" + id + "/file", { headers: auth });
        assert.equal(download.status, 200);
        assert.equal(download.headers.get("cache-control"), "private, no-store");
        assert.equal(download.headers.get("content-type"), "text/plain");
        assert.equal(digest(new Uint8Array(await download.arrayBuffer())), digest(next));
        for (const [name, body] of [
          ["合成国标文本.txt", Buffer.from("d6d0cec4", "hex")],
          ["合成带标记文本.txt", Buffer.concat([Buffer.from([255,254]), Buffer.from("中文", "utf16le")])],
        ] as const) {
          const init = await fetch(fileUrl, {
            method: "POST", headers: { ...writeHeaders, "content-type": "application/json" },
            body: JSON.stringify({ name, sizeBytes: body.length }),
          });
          assert.equal(init.status, 201);
          const key = (await readJson<{ data: { id: string } }>(init)).data.id;
          assert.equal((await fetch(fileUrl + "/" + key + "/parts/0", {
            method: "POST", headers: { ...writeHeaders, "content-type": "application/octet-stream" }, body,
          })).status, 201);
          assert.equal((await fetch(fileUrl + "/" + key + "/finish", { method: "POST", headers: writeHeaders })).status, 201);
          const preview = await fetch(fileUrl + "/" + key + "/text", { headers: auth });
          assert.equal(preview.status, 200);
          assert.equal(await preview.text(), "中文");
          const unchanged = await fetch(fileUrl + "/" + key + "/file", { headers: auth });
          assert.deepEqual(Buffer.from(await unchanged.arrayBuffer()), body);
        }
        selectedCampus = otherCampus;
        assert.equal((await fetch(fileUrl + "/" + id + "/text", { headers: auth })).status, 404);
        assert.equal((await fetch(fileUrl + "/" + id + "/file", { headers: auth })).status, 404);
        selectedCampus = campusId;
        const remove = await fetch(fileUrl + "/" + id + "/remove", {
          method: "POST", headers: { ...writeHeaders, "content-type": "application/json" },
          body: JSON.stringify({ version: 1 }),
        });
        assert.equal(remove.status, 201);
        assert.equal((await readJson<{ data: { deleted: boolean } }>(remove)).data.deleted, true);

        const png = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOwydP9DwADmAHXBAVIPgAAAABJRU5ErkJggg==",
          "base64",
        );
        const draft = {
          staffId: staffMembershipId, category: "TEACHING_QUALIFICATION", issueDate: "2026-01-01",
          expiryDate: "2030-12-31", responsibleRole: "CAMPUS_OWNER",
        };
        const credentialUrl = origin + "/admin/staff-credentials";
        const submitCredential = (body: Buffer) => fetch(credentialUrl, {
          method: "POST",
          headers: { ...auth, "content-type": "image/png", "x-credential-draft": JSON.stringify(draft) },
          body: new Uint8Array(body),
        });
        assert.equal((await submitCredential(Buffer.from("invalid PNG"))).status, 400);
        assert.equal((await credentialPhotos.list(c)).records.length, 0, "Failed photo cannot leave a partial certificate.");
        const ceiling = 10 * 1024 * 1024;
        const labelChunk = Buffer.alloc(ceiling - png.length, 0x61);
        labelChunk.writeUInt32BE(labelChunk.length - 12);
        labelChunk.write("tEXt", 4);
        labelChunk.write("Comment\0", 8);
        labelChunk.writeUInt32BE(crc32(labelChunk.subarray(4, -4)), labelChunk.length - 4);
        const fullPhoto = Buffer.concat([png.subarray(0, -12), labelChunk, png.subarray(-12)]);
        assert.equal(fullPhoto.byteLength, ceiling);
        assert.equal((await submitCredential(Buffer.concat([fullPhoto, Buffer.from([0])]))).status, 413);
        const newCredential = await submitCredential(fullPhoto);
        assert.equal(newCredential.status, 201, await newCredential.clone().text());
        const response = await readJson<{ data: StaffCredentialProjection }>(newCredential);
        const row = response.data.records[0];
        assert.ok(row);
        assert.equal(row.version, 2);
        assert.equal(row.history.length, 2);
        const photoUrl = credentialUrl + "/" + row.id + "/photo";
        const downloadedPhoto = await fetch(photoUrl, { headers: auth });
        assert.equal(downloadedPhoto.status, 200);
        assert.equal(digest(new Uint8Array(await downloadedPhoto.arrayBuffer())), digest(fullPhoto));
        selectedCampus = otherCampus;
        assert.equal((await fetch(photoUrl, { headers: auth })).status, 404);
        selectedCampus = campusId;
        const voidUrl = credentialUrl + "/" + row.id + "/void";
        const voidPhoto = (version: number) => fetch(voidUrl, {
          method: "POST", headers: { ...auth, "content-type": "application/json" },
          body: JSON.stringify({ discard: true, version }),
        });
        assert.equal((await voidPhoto(1)).status, 409);
        const voided = await voidPhoto(2);
        assert.equal(voided.status, 200);
        assert.deepEqual((await readJson<{ data: StaffCredentialProjection }>(voided)).data.records, []);
        assert.equal((await fetch(photoUrl, { headers: auth })).status, 404);
        assert.equal((await submitCredential(png)).status, 201, "A replacement qualification can be registered.");
        const [audit] = await db.$queryRaw<{ version: number; action: string }[]>`SELECT version,action
          FROM staff_credential_events WHERE tenant_id=${tenantId}::uuid AND credential_id=${row.id}::uuid
          ORDER BY version DESC LIMIT 1`;
        assert.deepEqual(audit, { version: 3, action: "VOIDED" });
      } finally {
        await app.close();
      }
    });
    await t.test("managed teacher start date is stored with the institution membership", async () => {
      const account = new PrismaInviteAccountStore(db);
      const newActor = randomUUID(), login = "teacher-" + newActor.slice(0, 9);
      const created = await account.createManagedAccount({
        actor_id: newActor, username: login, normalized_username: login, display_name: "合成上岗老师",
        password_hash: "synthetic-credential-for-database-only",
        role: "STAFF", scope: {
          actor_id: actorId, tenant_id: tenantId, campus_ids: [campusId, otherCampus], capabilities: ["memberships:manage"],
        },
        campus_id: campusId, staff_start_date: "2026-12-11", now: new Date(),
      });
      assert.ok(created.result.ok, JSON.stringify(created.result));
      assert.equal(await account.readStaffStartDate(newActor, tenantId), "2026-12-11");
      assert.equal(await account.readStaffStartDate(newActor, randomUUID()), undefined);
      assert.equal(await account.readStaffStartDate(actorId, tenantId), undefined);
      assert.equal(await account.readStaffStartDate(staff, tenantId), null);
    });
    await t.test("archiving preserves historical classes and ledger entries; owners can withdraw pending drafts", async () => {
      const directory = new PrismaCampusDirectory(db, new PrivateDirectory(randomBytes(32)));
      const admin = { tenantId, campusId, actorId, role: "admin" as const };
      const teacher = { ...admin, actorId: staff, role: "staff" as const };
      const emptyClass = "虚构空班", historyClass = "虚构历史班", activeClass = "虚构活跃班";
      await directory.createClass(admin, historyClass);
      await directory.createClass(admin, emptyClass);
      await directory.createClass(admin, activeClass);
      const activeStudent = randomUUID(), archivedStudent = randomUUID();
      await db.student.createMany({ data: [
        { tenantId, campusId, id: archivedStudent, displayRef: "虚构离园学生", classRef: historyClass, status: "ARCHIVED" },
        { tenantId, campusId, id: activeStudent, displayRef: "虚构活跃学生", classRef: activeClass, status: "ACTIVE" },
      ] });
      await assert.rejects(directory.archiveClass(admin, activeClass, 1), { status: 409 });
      await assert.rejects(directory.archiveClass(admin, emptyClass, 2), { status: 409 });
      await assert.rejects(directory.archiveClass(teacher, emptyClass, 1), { status: 403 });
      await assert.rejects(directory.archiveClass(admin, historyClass, 1), { status: 409 });
      await directory.archiveClass(admin, emptyClass, 1);
      const roster = await directory.classList(admin);
      assert.deepEqual(roster.classes.map(row => row.name).sort(), [activeClass, historyClass].sort());
      assert.equal((await db.student.findFirst({ where: { id: archivedStudent, campusId } }))?.classRef, historyClass);

      const option = randomUUID();
      await directory.points(admin, { action: "SAVE_OPTION", campus_id: campusId, id: option,
        label: "虚构奖分", kind: "AWARD", version: 0, points: 15, active: true });
      const award = parseCampusPointCommand({ action: "APPLY", campus_id: campusId, id: randomUUID(),
        option_id: option, option_version: 1, student_id: activeStudent, points: 22 });
      assert.ok(award);
      const ledger = await directory.points(admin, award);
      assert.equal(ledger.ranking[0]?.balance, 22);
      assert.equal(ledger.history[0]?.delta, 22);
      assert.ok(pointBarPercentage(5) < pointBarPercentage(10));
      assert.ok(pointBarPercentage(100) < pointBarPercentage(200));
      // A retired rule stays linked to the immutable ledger.
      const removal = { action: "DELETE_OPTION" as const, campus_id: campusId, id: randomUUID(), option_id: option, option_version: 1 };
      const archived = await directory.points(admin, removal);
      assert.deepEqual(archived.options, []);
      assert.deepEqual(archived.ranking, ledger.ranking);
      assert.deepEqual(archived.history, ledger.history);
      assert.deepEqual(await directory.points(admin, removal), archived);
      await assert.rejects(directory.points(admin, { action: "APPLY", campus_id: campusId, id: randomUUID(),
        option_id: option, option_version: 1, student_id: activeStudent }), { status: 409 });

      const prize = randomUUID();
      await directory.points(admin, { action: "SAVE_OPTION", campus_id: campusId, id: prize, kind: "REDEEM",
        label: "合成兑换", version: 0, points: 10, active: true });
      const redemption = randomUUID();
      await directory.points(admin, { action: "APPLY", campus_id: campusId, id: redemption, option_id: prize,
        option_version: 1, student_id: activeStudent });
      const revise = { action: "EDIT_RECORD" as const, campus_id: campusId, id: randomUUID(),
        record_id: award.id, revision: 0, points: 11 };
      await assert.rejects(directory.points(teacher, revise), { status: 403 });
      await assert.rejects(directory.points({ ...admin, campusId: otherCampus }, { ...revise, campus_id: otherCampus }), { status: 409 });
      const changed = await directory.points(admin, revise);
      assert.equal(changed.ranking[0]?.score, 11);
      assert.equal(changed.ranking[0]?.balance, 1);
      assert.equal(changed.history.find(entry => entry.id === award.id)?.revision, 1);
      assert.deepEqual(await directory.points(admin, revise), changed);
      await assert.rejects(directory.points(admin, { ...revise, id: randomUUID() }), { status: 409 });
      const deleteAward = { action: "DELETE_RECORD" as const, campus_id: campusId, id: randomUUID(),
        record_id: award.id, revision: 1 };
      await assert.rejects(directory.points(admin, deleteAward), { status: 409 });
      const removedRedemption = await directory.points(admin, { ...deleteAward, id: randomUUID(), record_id: redemption, revision: 0 });
      assert.equal(removedRedemption.ranking[0]?.balance, 11);
      const removed = await directory.points(admin, deleteAward);
      assert.deepEqual(removed.history, []);
      assert.equal(removed.ranking[0]?.balance, 0);
      assert.deepEqual(await directory.points(admin, deleteAward), removed);
      const originalPoints = await db.$queryRaw<{ delta: number }[]>`SELECT delta FROM campus_point_events
        WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid ORDER BY delta`;
      assert.deepEqual(originalPoints.map(entry => entry.delta), [-10, 22]);

      const parentId = randomUUID(), reviewedBindingId = randomUUID(), pendingId = randomUUID(), relationshipId = randomUUID();
      await db.user.create({ data: { id: parentId, status: "ACTIVE" } });
      await db.bindingApplication.createMany({ data: [
        { id: reviewedBindingId, tenantId, campusId, applicantUserId: parentId, onboardingScopeRef: randomUUID(), studentCandidateRef: activeStudent,
          status: "APPROVED", reviewedByMembershipId: adminMembershipId, reviewedAt: new Date() },
        { id: pendingId, tenantId, campusId, applicantUserId: parentId, onboardingScopeRef: randomUUID(), studentCandidateRef: activeStudent,
          status: "PENDING" },
      ] });
      const bindings = new PrismaGuardianBindingService(db);
      const parent = { scopes: [{ actorId: parentId, tenantId, campusId }] };
      assert.equal((await bindings.withdraw({ scopes: [{ actorId: staff, tenantId, campusId }] }, pendingId, 1)).ok, false);
      assert.equal((await bindings.withdraw({ scopes: [{ actorId: parentId, tenantId, campusId: otherCampus }] }, pendingId, 1)).ok, false);
      assert.equal((await bindings.withdraw(parent, pendingId, 2)).ok, false);
      assert.equal((await bindings.withdraw(parent, reviewedBindingId, 1)).ok, false);
      const withdrawal = await bindings.withdraw(parent, pendingId, 1);
      assert.ok(withdrawal.ok);
      assert.equal(withdrawal.data.status, "WITHDRAWN");
      assert.equal((await bindings.listApplications(parent)).find(row => row.id === pendingId)?.version, 2);

      await db.guardianRelationship.create({ data: {
        id: relationshipId, tenantId, campusId, bindingApplicationId: reviewedBindingId, guardianUserId: parentId,
        studentId: activeStudent, status: "ACTIVE", approvedByMembershipId: adminMembershipId, approvedAt: new Date(),
      } });
      await db.membershipClass.create({ data: { tenantId,campusId,membershipId:staffMembershipId,classRef:activeClass } });
      const draft = await db.healthIncident.create({ data: {
        tenantId, campusId, studentId: activeStudent, guardianUserId: parentId, guardianRelationshipId: relationshipId,
        guardianRelationshipVersion: 1, observationCode: "ROUTINE_OBSERVATION", dispositionCode: "OBSERVATION_RECHECKED",
        status: "DRAFT", createdByMembershipId: staffMembershipId, updatedByMembershipId: staffMembershipId,
      } });
      const health = new PrismaHealthIncidentReviewService(db);
      const healthScope = { actorId: staff, tenantId, campusId, capabilities: ["health:create"] };
      await assert.rejects(health.discard(healthScope, draft.id, { version: 2 }));
      assert.deepEqual(await health.discard(healthScope, draft.id, { version: 1 }), { discarded: true });
      assert.deepEqual(await health.listDrafts(healthScope), []);
      const stored = await db.healthIncident.findFirst({ where: { tenantId, campusId, id: draft.id } });
      assert.equal(stored?.status, "WITHDRAWN");
      assert.equal(stored?.version, 2);
    });
  } finally {
    await db.$disconnect();
  }
});
