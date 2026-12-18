import assert from "node:assert/strict";
import test from "node:test";

const pickup = await import("../src/pickup/parent-pickup.ts").catch((error) => {
  if (error?.code === "ERR_MODULE_NOT_FOUND") return null;
  throw error;
});

const id = "00000000-0000-4000-8000-000000000801";
const bindingId = "00000000-0000-4000-8000-000000000802";
const credential = "A".repeat(43);
const authorization = {
  id,
  version: 2,
  status: "ACTIVE",
  currentlyValid: true,
  bindingId,
  studentId: "00000000-0000-4000-8000-000000000803",
  studentLabel: "合成学生甲",
  classLabel: "合成班级甲",
  recipient: "pickup-alpha",
  recipientLabel: "示例接送人甲",
  type: "TEMPORARY",
  startDate: "2026-10-25",
  endDate: "2026-10-25",
  startTime: "15:00",
  endTime: "19:00",
};

test("凭证回执必须匹配所选授权和版本，拒绝旧版及额外私有字段", async () => {
  const response = { authorizationId: id, authorizationVersion: 2, credential, expiresAt: "2099-10-25T06:05:00.000Z" };
  assert.deepEqual(await pickup.issueParentPickupCredential(async () => response, id, 2), {
    credential, expiresAt: response.expiresAt,
  });
  for (const wrong of [
    { ...response, authorizationId: bindingId },
    { ...response, authorizationVersion: 3 },
    { ...response, authorizationVersion: "2" },
    { credential, expiresAt: response.expiresAt },
    { ...response, guardianPhone: "private" },
  ]) await assert.rejects(pickup.issueParentPickupCredential(async () => wrong, id, 2), /凭证/u);
});

test("本人直接出码仅提交所选绑定，仍校验签发的授权、版本和凭证格式", async () => {
  const response = { authorizationId: id, authorizationVersion: 1, credential, expiresAt: "2099-10-25T06:05:00.000Z" };
  const post = async (path, body) => {
    assert.equal(path, "/parent/pickup/self-credential");
    assert.deepEqual(body, { bindingId });
    return response;
  };
  assert.deepEqual(await pickup.issueSelfPickupCredential(post, bindingId), { credential, expiresAt: response.expiresAt });
  await assert.rejects(pickup.issueSelfPickupCredential(post, ""), /关联/u);
  for (const invalid of [
    { authorizationId: "wrong" }, { authorizationVersion: 0 }, { extra: true },
    { credential: [credential] }, { expiresAt: "wrong" },
  ]) await assert.rejects(pickup.issueSelfPickupCredential(async () => ({ ...response, ...invalid }), bindingId), /凭证/u);
});

test("临时代接只允许同日有效时段和姓名关系，不允许额外个人信息", async () => {
  const tomorrow = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10);
  const delegate = { ...authorization, recipient: "delegate", recipientLabel: "临时代接 · 合成代接人（亲属）" };
  const input = {
    bindingId, recipient: "delegate", type: "TEMPORARY",
    delegateName: " 合成代接人 ", delegateRelation: " 亲属 ",
    startDate: tomorrow, endDate: tomorrow, startTime: "14:20", endTime: "15:10",
  };
  let writes = 0;
  const post = async (path, body) => {
    writes++;
    assert.equal(path, "/parent/pickup/authorizations");
    assert.deepEqual(body, { ...input, delegateName: "合成代接人", delegateRelation: "亲属" });
    return delegate;
  };
  assert.deepEqual(await pickup.createParentPickupAuthorization(post, input), delegate);
  for (const bad of [
    { type: "REGULAR" }, { endDate: "2099-12-24" }, { startTime: "15:10" },
    { delegateName: " " }, { delegateName: "Ab123" }, { delegateRelation: "X" },
    { delegateRelation: "合成1" }, { phone: "extra" },
    { startDate: "2099-12-23", endDate: "2099-12-23" },
    { startDate: "2001-01-01", endDate: "2001-01-01" },
  ]) await assert.rejects(pickup.createParentPickupAuthorization(post, { ...input, ...bad }));
  assert.equal(writes, 1);
  await assert.rejects(pickup.previewStaffPickupCredential(async () => ({
    studentLabel: "模拟学生", classLabel: "模拟班级", recipientLabel: "临时代接（需重新核实）", expiresAt: "2099-01-01T00:00:00Z",
  }), credential), /核验/u);
  for (const invalid of [{type: "REGULAR"}, {delegateName: "extra"}, {recipientLabel: "合成监护人"}]) {
    await assert.rejects(pickup.loadParentPickup(async () => ({
      bindings: [], records: [], authorizations: [{ ...delegate, ...invalid }],
    })), /授权/u);
  }
});

test("parent pickup reader accepts only the scoped API projection", async () => {
  assert.ok(pickup?.loadParentPickup, "parent pickup reader must exist");
  const projection = {
    bindings: [
      {
        id: bindingId,
        version: 1,
        studentId: authorization.studentId,
        studentLabel: "合成学生甲",
        classLabel: "合成班级甲",
        status: "APPROVED",
      },
    ],
    authorizations: [authorization],
    records: [
      {
        id: "00000000-0000-4000-8000-000000000804",
        date: "2026-10-24",
        time: "18:20",
        studentId: authorization.studentId,
        studentLabel: "合成学生甲",
        recipient: "示例接送人甲",
        status: "COMPLETED",
      },
    ],
  };
  const paths = [];
  const result = await pickup.loadParentPickup(async (path) => {
    paths.push(path);
    return projection;
  });

  assert.deepEqual(paths, ["/parent/pickup"]);
  assert.deepEqual(result, projection);
});

test("parent pickup actions send selected version and return only credential data", async () => {
  assert.ok(pickup?.createParentPickupAuthorization, "authorization creation must exist");
  assert.ok(pickup?.activateParentPickupAuthorization, "authorization activation must exist");
  assert.ok(pickup?.revokeParentPickupAuthorization, "authorization revocation must exist");
  assert.ok(pickup?.issueParentPickupCredential, "credential issuance must exist");
  const calls = [];
  const post = async (path, body) => {
    calls.push({ path, body });
    if (path.endsWith("/credential")) return { authorizationId: id, authorizationVersion: 2, credential, expiresAt: "2026-10-25T06:05:00.000Z" };
    return authorization;
  };
  const input = {
    bindingId,
    recipient: "guardian-self",
    type: "TEMPORARY",
    startDate: "2026-10-25",
    endDate: "2026-10-25",
    startTime: "15:00",
    endTime: "19:00",
  };

  await pickup.createParentPickupAuthorization(post, input);
  await pickup.activateParentPickupAuthorization(post, id, 2);
  await pickup.revokeParentPickupAuthorization(post, id, 2);
  const issued = await pickup.issueParentPickupCredential(post, id, 2);

  assert.deepEqual(calls, [
    { path: "/parent/pickup/authorizations", body: input },
    { path: `/parent/pickup/authorizations/${id}/activate`, body: { version: 2 } },
    { path: `/parent/pickup/authorizations/${id}/revoke`, body: { version: 2 } },
    { path: `/parent/pickup/authorizations/${id}/credential`, body: { version: 2 } },
  ]);
  assert.deepEqual(issued, { credential, expiresAt: "2026-10-25T06:05:00.000Z" });
});

test("staff preview returns only labels and confirmation requires all three checks", async () => {
  assert.ok(pickup?.previewStaffPickupCredential, "staff credential preview must exist");
  assert.ok(pickup?.confirmStaffPickupCredential, "staff credential confirmation must exist");
  const calls = [];
  const post = async (path, body) => {
    calls.push({ path, body });
    return path.endsWith("/preview")
      ? { studentLabel: "合成学生甲", classLabel: "合成班级甲", recipientLabel: "合成监护人", expiresAt: "2099-01-01T00:00:00.000Z" }
      : { id, status: "COMPLETED" };
  };

  const preview = await pickup.previewStaffPickupCredential(post, credential);
  const completed = await pickup.confirmStaffPickupCredential(post, credential, {
    student: true,
    recipient: true,
    authorization: true,
  });

  assert.deepEqual(preview, {
    studentLabel: "合成学生甲",
    classLabel: "合成班级甲",
    recipientLabel: "合成监护人",
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  assert.deepEqual(completed, { id, status: "COMPLETED" });
  assert.deepEqual(calls, [
    { path: "/staff/pickup/credentials/preview", body: { credential } },
    {
      path: "/staff/pickup/credentials/confirm",
      body: { credential, checks: { student: true, recipient: true, authorization: true } },
    },
  ]);
});

test("pickup client rejects malformed or over-shared service responses and invalid credentials", async () => {
  assert.ok(pickup?.loadParentPickup, "parent pickup reader must exist");
  assert.ok(pickup?.previewStaffPickupCredential, "staff credential preview must exist");
  await assert.rejects(
    pickup.loadParentPickup(async () => ({
      bindings: [],
      authorizations: [],
      records: [],
      modelLog: "must not reach the page",
    })),
    /格式/u,
  );
  await assert.rejects(
    pickup.previewStaffPickupCredential(
      async () => ({
        studentLabel: "合成学生甲",
        classLabel: "合成班级甲",
        recipientLabel: "示例接送人甲",
        guardianPhone: "must not reach the page",
      }),
      credential,
    ),
    /格式/u,
  );
  await assert.rejects(
    pickup.previewStaffPickupCredential(async () => ({}), "short"),
    /凭证/u,
  );
});

test("legacy pickup recipients remain read only and a preview needs a valid expiry", async () => {
  let writes = 0;
  await assert.rejects(pickup.createParentPickupAuthorization(async () => { writes++; }, {
    bindingId, recipient: "pickup-alpha", type: "TEMPORARY", startDate: "2026-10-25",
    endDate: "2026-10-25", startTime: "15:00", endTime: "19:00",
  }));
  assert.equal(writes, 0);
  await assert.rejects(pickup.previewStaffPickupCredential(async () => ({
    studentLabel: "合成学生", classLabel: "合成班级", recipientLabel: "合成监护人",
  }), credential));
});

test("接送码按北京时间展示跨日到期时刻并保留秒", () => {
  assert.equal(pickup.pickupExpiryTime("2026-12-13T16:01:04.000Z"), "12月14日 00:01:04");
  assert.equal(pickup.pickupExpiryTime("2026-12-13T10:08:26.000Z"), "12月13日 18:08:26");
  assert.equal(pickup.pickupExpiryTime("invalid"), "");
});
