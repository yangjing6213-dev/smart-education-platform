import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaFeesService } from "../src/modules/fees/prisma-fees.service.js";

const databaseUrl = process.env.FEES_TEST_DATABASE_URL;

test(
  "fee storage stays campus-scoped, parent reads require active links, and history is append-only",
  { skip: databaseUrl === undefined },
  async () => {
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl! }) });
    const tenantId = randomUUID();
    const campusId = randomUUID();
    const otherCampusId = randomUUID();
    const managerId = randomUUID();
    const managerMembershipId = randomUUID();
    const parentId = randomUUID();
    const studentId = randomUUID();
    const unrelatedStudentId = randomUUID();
    const otherCampusStudentId = randomUUID();
    const applicationId = randomUUID();
    const relationshipId = randomUUID();
    const now = new Date("2026-10-24T08:00:00.000Z");
    const service = new PrismaFeesService(prisma, () => now);
    const manager = {
      actorId: managerId,
      tenantId,
      campusId,
      capabilities: ["fees:manage"],
    } as const;
    const parent = {
      actorId: parentId,
      tenantId,
      campusId,
      capabilities: ["binding:read"],
    } as const;

    try {
      await prisma.$executeRaw`INSERT INTO tenants (id, name, slug, status)
        VALUES (${tenantId}::uuid, '合成费用测试机构', ${`fees-${tenantId}`}, 'ACTIVE')`;
      await prisma.$executeRaw`INSERT INTO campuses (tenant_id, id, name, status)
        VALUES (${tenantId}::uuid, ${campusId}::uuid, '合成东校区', 'ACTIVE'),
               (${tenantId}::uuid, ${otherCampusId}::uuid, '合成西校区', 'ACTIVE')`;
      await prisma.$executeRaw`INSERT INTO users (id, status)
        VALUES (${managerId}::uuid, 'ACTIVE'), (${parentId}::uuid, 'ACTIVE')`;
      await prisma.$executeRaw`INSERT INTO memberships (tenant_id, id, user_id, status, updated_at)
        VALUES (${tenantId}::uuid, ${managerMembershipId}::uuid, ${managerId}::uuid,
                'ACTIVE'::membership_status, ${now})`;
      await prisma.$executeRaw`INSERT INTO membership_campuses (tenant_id, membership_id, campus_id)
        VALUES (${tenantId}::uuid, ${managerMembershipId}::uuid, ${campusId}::uuid)`;
      await prisma.$executeRaw`INSERT INTO students (tenant_id, campus_id, id, class_ref, status, display_ref)
        VALUES (${tenantId}::uuid, ${campusId}::uuid, ${studentId}::uuid, '合成班级甲', 'ACTIVE', '示例学生甲'),
               (${tenantId}::uuid, ${campusId}::uuid, ${unrelatedStudentId}::uuid, '合成班级乙', 'ACTIVE', '示例学生乙'),
               (${tenantId}::uuid, ${otherCampusId}::uuid, ${otherCampusStudentId}::uuid, '合成班级丙', 'ACTIVE', '示例学生丙')`;
      await prisma.$executeRaw`INSERT INTO binding_applications (
          tenant_id, campus_id, id, applicant_user_id, onboarding_scope_ref, student_candidate_ref,
          status, version, reviewed_by_membership_id, reviewed_at, updated_at
        ) VALUES (
          ${tenantId}::uuid, ${campusId}::uuid, ${applicationId}::uuid, ${parentId}::uuid,
          ${randomUUID()}::uuid, ${studentId}::uuid, 'APPROVED'::binding_application_status,
          2, ${managerMembershipId}::uuid, ${now}, ${now}
        )`;
      await prisma.$executeRaw`INSERT INTO guardian_relationships (
          tenant_id, campus_id, id, binding_application_id, guardian_user_id, student_id,
          status, version, approved_by_membership_id, approved_at, updated_at
        ) VALUES (
          ${tenantId}::uuid, ${campusId}::uuid, ${relationshipId}::uuid, ${applicationId}::uuid,
          ${parentId}::uuid, ${studentId}::uuid, 'ACTIVE'::guardian_relationship_status,
          1, ${managerMembershipId}::uuid, ${now}, ${now}
        )`;

      const created = await service.createFee(manager, {
        student_id: studentId,
        document_type: "BILL",
        title: "十月托管费",
        period: "2026-10",
        amount_minor: 68000,
        valid_from: "2026-10-01",
        valid_to: "2026-10-31",
        summary: "仅用于本机数据库验证的合成账单。",
      });
      assert.equal(created.version, 1);
      assert.equal(created.status, "AVAILABLE");

      await service.createFee(manager, {
        student_id: unrelatedStudentId,
        document_type: "FEE_ITEM",
        title: "未绑定学生的合成费用",
        period: "2026-10",
        amount_minor: 1000,
        valid_from: "2026-10-01",
        valid_to: "2026-10-31",
        summary: "家长没有该学生的已审核关系。",
      });
      await service.createFee(manager, {
        student_id: studentId,
        document_type: "AGREEMENT",
        title: "托管服务协议",
        period: "2026-10",
        amount_minor: null,
        valid_from: "2026-10-01",
        valid_to: "2026-10-31",
        summary: "协议资料不单列金额。",
      });
      await assert.rejects(
        service.createFee(manager, {
          student_id: otherCampusStudentId,
          document_type: "BILL",
          title: "跨校区合成费用",
          period: "2026-10",
          amount_minor: 1000,
          valid_from: "2026-10-01",
          valid_to: "2026-10-31",
          summary: "不能跨校区录入。",
        }),
        (error: unknown) =>
          error instanceof Error &&
          error.message === "NOT_FOUND_SCOPED" &&
          "statusCode" in error &&
          error.statusCode === 404,
      );

      const adminSnapshot = await service.adminFees(manager);
      assert.equal(adminSnapshot.students.length, 2);
      assert.equal(adminSnapshot.documents.length, 3);
      const parentSnapshot = await service.parentFees(parent);
      assert.equal(parentSnapshot.bindingApplications[0]?.status, "APPROVED");
      assert.equal(parentSnapshot.bindingApplications[0]?.studentLabel, "示例学生甲");
      assert.equal(parentSnapshot.documents.length, 2);
      assert.equal(parentSnapshot.documents.find((document) => document.title === "十月托管费")?.amount, 680);
      assert.equal(parentSnapshot.documents.find((document) => document.title === "托管服务协议")?.amount, null);
      assert.equal(parentSnapshot.ledger.entries.length, 1);
      assert.equal(parentSnapshot.ledger.reconciliation.balanceDueMinor, 68000);

      const revoked = await service.revokeFee(manager, created.id, { expected_version: 1 });
      assert.deepEqual(
        { version: revoked.version, status: revoked.status },
        { version: 2, status: "REVOKED" },
      );
      await assert.rejects(
        service.revokeFee(manager, created.id, { expected_version: 1 }),
        (error: unknown) =>
          error instanceof Error &&
          error.message === "CONFLICT_STATE" &&
          "statusCode" in error &&
          error.statusCode === 409,
      );
      const hiddenParentSnapshot = await service.parentFees(parent);
      const hiddenBill = hiddenParentSnapshot.documents.find((document) => document.title === "十月托管费");
      assert.equal(hiddenBill?.amount, null);
      assert.equal(hiddenBill?.available, false);
      assert.equal(hiddenParentSnapshot.documents.length, 2);
      assert.equal(hiddenParentSnapshot.ledger.entries.length, 0);

      const audit = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) AS "count" FROM fee_document_audit_events
        WHERE tenant_id = ${tenantId}::uuid AND campus_id = ${campusId}::uuid
      `;
      assert.equal(Number(audit[0]?.count), 4);
      await assert.rejects(
        prisma.$executeRaw`TRUNCATE fee_ledger_entries, fee_settlement_events`,
        /fee history is append-only/u,
      );
      await assert.rejects(
        prisma.$executeRaw`TRUNCATE fee_document_audit_events`,
        /fee history is append-only/u,
      );

      const first = { documents: 1, rows: 1, name: "", classroom: "" };
      const issue = {
        request_id: randomUUID(), campus_id: campusId, student_ids: [studentId], class_refs: [],
        document_type: "BILL", title: "模拟待核对", period: "2026-10", amount_minor: 500,
        valid_from: "2026-10-24", valid_to: "2026-10-25", summary: "模拟数据", qr_image: null,
      };
      await service.issueFees(manager, issue);
      const bill = (await service.adminFees(manager, first)).documents.find(item => item.title === issue.title)!;
      const parentView = (day: number) => new PrismaFeesService(prisma, () => new Date(`2026-10-${day}T08:00:00Z`));
      const totals = async (day: number) => (await parentView(day).parentFees(parent, first)).paging!;
      assert.equal((await totals(23)).future, 500);
      assert.equal((await totals(24)).payable, 500);
      assert.equal((await totals(25)).payable, 500);
      assert.equal((await totals(26)).overdue, 500);
    const atTime = async (stamp: string) => (await new PrismaFeesService(prisma, () => new Date(stamp))
      .parentFees(parent, first)).paging!;
    const beforeMidnight = await atTime("2026-10-25T15:59:59.999Z");
    assert.equal(beforeMidnight.refreshAfterMs, 1);
    assert.equal(beforeMidnight.payable, 500);
    const afterMidnight = await atTime("2026-10-25T16:00:00Z");
    assert.equal(afterMidnight.refreshAfterMs, 86_400_000);
    assert.equal(afterMidnight.overdue, 500);
    assert.equal(afterMidnight.collections.length, 0);
      for (const day of [23, 26]) await assert.rejects(parentView(day).confirmPayment(parent, bill.id, { expected_version: 1 }), /NOT_FOUND_SCOPED/u);
      const settlement = { expected_version: 1, action: "SETTLE" };
      await assert.rejects(service.registerPayment(manager, bill.id, settlement), /CONFLICT_STATE/u);
      await Promise.all([1, 2].map(() => service.confirmPayment(parent, bill.id, { expected_version: 1 })));
      assert.equal((await totals(24)).payable, 0);
      assert.equal((await totals(24)).pending, 500);
      await assert.rejects(service.registerPayment(parent, bill.id, settlement), /FORBIDDEN_SCOPE/u);
      await assert.rejects(service.registerPayment({ ...manager, campusId: otherCampusId }, bill.id, settlement), /FORBIDDEN_SCOPE/u);
      const receipts = await Promise.all([1, 2].map(() => service.registerPayment(manager, bill.id, settlement)));
      assert.deepEqual(receipts[0], receipts[1]);
      const paid = await service.parentFees(parent, first);
      assert.equal(paid.ledger.reconciliation.balanceDueMinor, 0);
      assert.equal(paid.ledger.entries.filter(e => e.type === "PAYMENT").length, 1);
      assert.equal(paid.documents.find(d => d.id === bill.id)?.status, "PAID");
      await assert.rejects(service.registerPayment(manager, bill.id, { expected_version: 2, action: "CORRECT", reason: " " }), /VALIDATION_FAILED/u);
      const correction = { expected_version: 2, action: "CORRECT", reason: "模拟重复核对" };
      await service.registerPayment(manager, bill.id, correction);
      await service.registerPayment(manager, bill.id, correction);
      await assert.rejects(service.registerPayment(manager, bill.id, settlement), /CONFLICT_STATE/u);
      assert.equal((await service.parentFees(parent)).ledger.reconciliation.balanceDueMinor, 500);
      await service.confirmPayment(parent, bill.id, { expected_version: 3 });
      await parentView(26).registerPayment(manager, bill.id, { ...settlement, expected_version: 3 });
      const history = (await service.adminFees(manager, first)).paging!.reports.find(item => item.id === bill.id)!.history;
      assert.deepEqual(history.map(row => row.action), ["SETTLED", "CORRECTED", "SETTLED"]);
      assert.equal(history[1]!.reason, correction.reason);
      assert.ok(history[2]!.actor.includes(managerMembershipId.slice(0, 8)));
      const reinstate = { action: "RECHECK", expected_version: 5, reason: "模拟线下凭证复核已收齐" };
      await service.registerPayment(manager, bill.id, { ...correction, expected_version: 4 });
      const lastReport = async (day: number) => (await parentView(day).adminFees(manager, first))
        .paging!.reports.find(item => item.id === bill.id)!;
      const inTime = await lastReport(25);
      assert.equal(inTime.confirmedAt, null);
      assert.ok(!("priorConfirmedAt" in inTime && inTime.priorConfirmedAt));
      await assert.rejects(parentView(25).registerPayment(manager, bill.id, reinstate), /CONFLICT_STATE/u);
      const expired = await lastReport(26);
      assert.equal(expired.confirmedAt, null);
      assert.ok("priorConfirmedAt" in expired && expired.priorConfirmedAt);
      assert.equal((await totals(26)).overdue, 500);
      assert.equal((await totals(26)).collections.length, 0);
      await assert.rejects(parentView(26).collectionCode(parent, bill.id), /NOT_FOUND_SCOPED/u);
      await assert.rejects(parentView(26).confirmPayment(parent, bill.id, { expected_version: 5 }), /NOT_FOUND_SCOPED/u);
      const expiredView = parentView(26);
      await assert.rejects(expiredView.registerPayment(manager, bill.id, { ...settlement, expected_version: 5 }), /CONFLICT_STATE/u);
      await assert.rejects(expiredView.registerPayment(manager, bill.id, { ...reinstate, reason: " " }), /VALIDATION_FAILED/u);
      await assert.rejects(expiredView.registerPayment(parent, bill.id, reinstate), /FORBIDDEN_SCOPE/u);
      await assert.rejects(expiredView.registerPayment({ ...manager, campusId: otherCampusId }, bill.id, reinstate), /FORBIDDEN_SCOPE/u);
      const duplicate = await Promise.all([1, 2].map(() => expiredView.registerPayment(manager, bill.id, reinstate)));
      assert.deepEqual(duplicate[0], { id: bill.id, status: "PAID", version: 6 });
      assert.deepEqual(duplicate[0], duplicate[1]);
      await assert.rejects(expiredView.registerPayment(manager, bill.id, { ...reinstate, reason: "不同复核" }), /CONFLICT_STATE/u);
      const final = await lastReport(26);
      assert.deepEqual(final.history.map(item => item.action), [...history.map(item => item.action), "CORRECTED", "SETTLED"]);
      assert.equal(final.history.at(-1)?.reason, reinstate.reason);
      assert.ok(!("priorConfirmedAt" in final && final.priorConfirmedAt));
      const reviewed = await expiredView.parentFees(parent, first);
      assert.equal(reviewed.ledger.reconciliation.balanceDueMinor, 0);
      assert.equal(reviewed.ledger.entries.filter(e => e.type === "PAYMENT").length, 1);
      assert.equal(reviewed.paging!.collections.length, 0);
      assert.doesNotMatch(JSON.stringify(reviewed), /模拟线下凭证复核|模拟重复核对/u);
      await assert.rejects(prisma.$executeRaw`DELETE FROM fee_settlement_events WHERE document_id=${bill.id}::uuid`, /append-only/u);
      assert.equal((await service.parentFees(parent, first)).ledger.reconciliation.balanceDueMinor, 0);

      await prisma.$executeRaw`INSERT INTO students (tenant_id,campus_id,id,class_ref,status,display_ref)
        SELECT ${tenantId}::uuid,${campusId}::uuid,('aa110000-a001-4000-8000-' || lpad(n::text,12,'0'))::uuid,CASE WHEN n=198 THEN '模拟二班' ELSE '模拟一班' END,
          'ACTIVE',CASE WHEN n>=197 THEN '模拟同名' ELSE '模拟学生' || n::text END FROM generate_series(1,199) n`;
      const second = await service.adminFees(manager, { ...first, rows: 2 });
      assert.equal(second.paging!.studentsTotal, 201);
      assert.equal(second.students.length, 1);
      const last = second.students[0]!;
      assert.equal((await service.adminFees(manager, { ...first, classroom: second.paging!.classes[0]!.ref,
        name: last.label.split(" · ")[0]! })).students.some(s => s.id === last.id), true);
      const same = await service.adminFees(manager, { ...first, name: "模拟同名" });
      assert.equal(new Set(same.students.map(s => s.label)).size, 3);
      assert.equal((await service.adminFees(manager, { ...first, name: "模拟同名", classroom: "模拟一班" })).students.length, 2);
      const lastBill = { ...issue, request_id: randomUUID(), student_ids: [last.id], title: "模拟末位" };
      await assert.rejects(service.issueFees(manager, { ...lastBill, expected_count: 2 }), /CONFLICT_STATE/u);
      assert.equal((await service.issueFees(manager, { ...lastBill, expected_count: 1 })).count, 1);
      assert.equal((await service.adminFees(manager, first)).documents.find(s => s.title === lastBill.title)?.studentId, last.id);
      if (last.id === studentId) {
        const lastRow = (await service.adminFees(manager, first)).documents.find(s => s.title === lastBill.title)!;
        await service.revokeFee(manager, lastRow.id, { expected_version: lastRow.version });
      }
      // Two effective rows after correction, the original revoked bill and the reversed payment stay out.
      let written = 2, amount = 0;
      for (const target of [199, 200, 201, 401]) {
        await prisma.$executeRaw`INSERT INTO fee_ledger_entries
          (tenant_id, campus_id, document_id, student_id, entry_type, amount_minor, currency, period, occurred_on, created_by_membership_id)
          SELECT ${tenantId}::uuid,${campusId}::uuid,${bill.id}::uuid,${studentId}::uuid,
          (CASE n%3 WHEN 0 THEN 'CHARGE' WHEN 1 THEN 'PAYMENT' ELSE 'REFUND' END)::fee_ledger_entry_type,
          CASE n%3 WHEN 0 THEN 3 ELSE 1 END,'CNY','2026-10','2026-10-24',${managerMembershipId}::uuid
          FROM generate_series(${written + 1}::int,${target}::int) n`;
        for (let i = written + 1; i <= target; i++) amount += [3, -1, 1][i % 3]!;
        written = target;
        const collected = new Set<string>();
        for (let rows = 1; rows <= Math.ceil(target / 200); rows++) {
          const result = await service.parentFees(parent, { ...first, rows });
          assert.equal(result.paging!.ledgerTotal, target);
          assert.equal(result.ledger.reconciliation.balanceDueMinor, amount);
          result.ledger.entries.forEach(entry => collected.add(entry.id));
        }
        assert.equal(collected.size, target);
        assert.equal((await service.parentFees(parent)).ledger.reconciliation.balanceDueMinor, amount);
        assert.equal((await service.parentFees({ ...parent, actorId: randomUUID() }, first)).paging!.ledgerTotal, 0);
      }
      // The documents and ledger may be for a student outside the first 50 relationships.
      // Use equal UUID prefixes to make a truncated alias deterministically ambiguous.
      await prisma.$executeRaw`WITH linked AS (
        INSERT INTO binding_applications
          (tenant_id,campus_id,id,applicant_user_id,onboarding_scope_ref,student_candidate_ref,status,version,reviewed_by_membership_id,reviewed_at,updated_at)
        SELECT tenant_id,campus_id,gen_random_uuid(),${parentId}::uuid,gen_random_uuid(),id,'APPROVED',2,
               ${managerMembershipId}::uuid,now(),now()
        FROM students WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid AND id::text LIKE 'aa110000-%'
        RETURNING *
      )
      INSERT INTO guardian_relationships
        (tenant_id,campus_id,id,binding_application_id,guardian_user_id,student_id,status,version,approved_by_membership_id,approved_at,updated_at)
      SELECT tenant_id,campus_id,gen_random_uuid(),id,applicant_user_id,student_candidate_ref,'ACTIVE',1,
             reviewed_by_membership_id,now(),now() FROM linked`;
      await service.issueFees(manager, {
        ...issue, request_id: randomUUID(), title: "模拟同名学生收费",
        student_ids: same.students.map(student => student.id),
      });
      const many = await service.parentFees(parent, first);
      const labels = new Map(many.bindingApplications.filter(row => row.status === "APPROVED")
        .map(row => [row.studentAlias, row.studentLabel]));
      for (const row of [...many.documents, ...many.ledger.entries]) assert.equal(labels.get(row.studentAlias), row.studentLabel);
      const namesakes = many.documents.filter(row => row.title === "模拟同名学生收费");
      assert.equal(namesakes.length, 3);
      assert.equal(new Set(namesakes.map(row => row.studentAlias)).size, 3);
    } finally {
      await prisma.$disconnect();
    }
  },
);
