import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  learningReviewDate,
  parseLearningReviewInput,
  type LearningReview,
  type LearningReviewStudent,
} from "@student-care/contracts";
import type { ParentLearningContext } from "../../nest/api-tokens.js";

import { knownDbConflict } from "../transaction-conflict.js";
type DB = Prisma.TransactionClient;
type ReviewContext = ParentLearningContext & { readonly showContactQueue?: boolean };
function fail(statusCode: 400 | 403 | 404 | 409): never {
  throw Object.assign(new Error("LEARNING_REVIEW_FAILED"), {
    statusCode,
    code:
      statusCode === 400
        ? "VALIDATION_FAILED"
        : statusCode === 403
          ? "FORBIDDEN_SCOPE"
          : statusCode === 404
            ? "NOT_FOUND_SCOPED"
            : "CONFLICT_STATE",
  });
}
export class PrismaStaffLearningReviewService {
  constructor(
    private readonly db: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}
  async list(context: ReviewContext, date: unknown): Promise<LearningReview> {
    if (!learningReviewDate(date)) fail(400);
    return this.db.$transaction((tx) => this.projection(tx, context, date), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  async publish(context: ReviewContext, body: unknown): Promise<LearningReview> {
    const input = parseLearningReviewInput(body);
    if (!input) fail(400);
    try {
      return await this.db.$transaction(
        async (tx) => {
          const sources = new Map<string, { hash: string; contactId?: string }>();
          const view = await this.projection(tx, context, input.date, sources);
          const student = view.students.find((s) => s.studentId === input.studentId);
          if (!student) fail(404);
          const source = sources.get(student.studentId);
          if (!source || student.sourceFingerprint !== input.sourceFingerprint) fail(409);
          const membership = await this.membership(tx, context);
          const { tenantId, campusId } = context,
            { studentId } = student;
          if (input.action === "resolve-contact") {
            if (!source.contactId) fail(409);
            // Move precisely the intent the teacher saw, without closing any other guardian's request.
            const moved = await tx.$executeRaw`
              WITH done AS (
                DELETE FROM parent_learning_contact_intents
                WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid
                  AND student_id=${studentId}::uuid AND id=${source.contactId}::uuid
                RETURNING tenant_id,campus_id,student_id,id,guardian_relationship_id,created_at
              )
              INSERT INTO learning_contact_completions
                (tenant_id,campus_id,student_id,intent_id,relationship_id,requested_at,handled_by)
              SELECT done.*, ${membership.membershipId}::uuid FROM done`;
            if (moved !== 1) fail(409);
            return this.projection(tx, context, input.date);
          }
          if (!student.canPublish) fail(409);
          const data = {
            tenantId: context.tenantId,
            campusId: context.campusId,
            studentId: student.studentId,
            classRef: student.classRef,
            summaryDate: new Date(input.date + "T00:00:00.000Z"),
            usedMinutes: student.usedMinutes,
            sessionCount: student.sessionCount,
            completedSessions: student.completedSessions,
            attentionCount: student.attentionCount,
            knowledgePoints: student.knowledgePoints as Prisma.InputJsonValue,
            reviewedByMembershipId: membership.membershipId,
            reviewedAt: this.now(),
          };
          // Preserve a legacy snapshot before its first replacement.
          await tx.$executeRaw`
            INSERT INTO learning_review_history (tenant_id,campus_id,student_id,summary_date,snapshot)
            SELECT tenant_id,campus_id,student_id,summary_date,to_jsonb(s) FROM parent_learning_summary_snapshots s
            WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid AND student_id=${studentId}::uuid
              AND summary_date=${input.date}::date AND NOT EXISTS (
                SELECT 1 FROM learning_review_history h WHERE h.tenant_id=s.tenant_id AND h.campus_id=s.campus_id
                AND h.student_id=s.student_id AND h.summary_date=s.summary_date)`;
          await tx.parentLearningSummarySnapshot.upsert({
            where: {
              tenantId_campusId_studentId_summaryDate: {
                tenantId,
                campusId,
                studentId,
                summaryDate: data.summaryDate,
              },
            },
            create: data,
            update: data,
          });
          await tx.$executeRaw`
            INSERT INTO learning_review_history (tenant_id,campus_id,student_id,summary_date,source_hash,snapshot)
            SELECT tenant_id,campus_id,student_id,summary_date,${source.hash},to_jsonb(s)
            FROM parent_learning_summary_snapshots s
            WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid
              AND student_id=${studentId}::uuid AND summary_date=${input.date}::date`;
          return this.projection(tx, context, input.date);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (knownDbConflict(error)) fail(409);
      throw error;
    }
  }
  private async membership(tx: DB, c: ReviewContext) {
    if (!c.capabilities.includes("care:write")) fail(403);
    const ms = await tx.membershipCampus.findMany({
      where: {
        tenantId: c.tenantId,
        campusId: c.campusId,
        membership: {
          userId: c.actorId,
          status: "ACTIVE",
          role: "STAFF",
          user: { status: "ACTIVE" },
        },
      },
      include: { classAssignments: true },
    });
    if (ms.length !== 1) fail(403);
    return ms[0]!;
  }
  private async projection(
    tx: DB,
    c: ReviewContext,
    date: string,
    sources?: Map<string, { hash: string; contactId?: string }>,
  ): Promise<LearningReview> {
    const membership = await this.membership(tx, c),
      classRefs = membership.classAssignments.map((a) => a.classRef).filter(Boolean);
    if (!classRefs.length) return { date, assigned: false, students: [] };
    const start = new Date(date + "T00:00:00+08:00"),
      end = new Date(start.getTime() + 86400000);
    const students = await tx.student.findMany({
      where: {
        tenantId: c.tenantId,
        campusId: c.campusId,
        status: "ACTIVE",
        classRef: { in: classRefs },
      },
      orderBy: { id: "asc" },
    });
    const range = {
      tenantId: c.tenantId,
      campusId: c.campusId,
      studentId: { in: students.map((s) => s.id) },
    };
    const allConsents = await tx.guardianConsent.findMany({
      where: {
        ...range,
        scope: "LEARNING_SUPPORT",
        status: "ACTIVE",
        guardianRelationship: { status: "ACTIVE" },
      },
      orderBy: { id: "asc" },
    });
    const contacts = await tx.parentLearningContactIntent.findMany({
      where: { ...range, guardianRelationship: { status: "ACTIVE" } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    // Only the binding order is needed to distinguish guardians. Keep account details private.
    const relationships =
      c.showContactQueue && contacts.length
        ? await tx.guardianRelationship.findMany({
            where: { ...range, status: "ACTIVE" },
            select: { id: true, studentId: true },
            orderBy: [{ approvedAt: "asc" }, { id: "asc" }],
          })
        : [];
    const allSessions = await tx.parentLearningSession.findMany({
      where: {
        ...range,
        consentId: { in: allConsents.map((s) => s.id) },
        startedAt: { gte: start, lt: end },
      },
      orderBy: { id: "asc" },
    });
    const snapshots = await tx.parentLearningSummarySnapshot.findMany({
      where: { ...range, summaryDate: new Date(date + "T00:00:00.000Z") },
    });
    const versions = snapshots.length
      ? await tx.$queryRaw<{ student_id: string; source_hash: string | null }[]>`
      SELECT DISTINCT ON (student_id) student_id,source_hash FROM learning_review_history
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND summary_date=${date}::date
        AND student_id IN (${Prisma.join(snapshots.map((s) => Prisma.sql`${s.studentId}::uuid`))})
      ORDER BY student_id, revision DESC`
      : [];
    const currentTime = this.now();
    const output: LearningReviewStudent[] = [];
    for (const student of students) {
      const scope = { tenantId: c.tenantId, campusId: c.campusId, studentId: student.id };
      const consents = allConsents.filter((s) => s.studentId === student.id),
        waiting = contacts.filter((s) => s.studentId === student.id),
        contact = waiting[0],
        sessions = allSessions.filter((s) => s.studentId === student.id);
      const ended = sessions.filter((s) => s.status !== "ACTIVE" || s.endsAt <= currentTime);
      const activeSessions = sessions.length - ended.length;
      const sessionCount = ended.length,
        completedSessions = ended.filter((s) => s.status === "COMPLETED").length;
      const attentionCount = ended.filter((s) => s.needsTeacherFollowUp).length;
      const usedMinutes = Math.ceil(
        ended.reduce(
          (sum, s) =>
            sum +
            Math.max(
              0,
              Math.min((s.endedAt ?? s.endsAt).getTime(), s.endsAt.getTime(), end.getTime()) -
                Math.max(s.startedAt.getTime(), start.getTime()),
            ),
          0,
        ) / 60000,
      );
      const published = snapshots.find((s) => s.studentId === student.id);
      const hash = createHash("sha256")
        .update(
          JSON.stringify({
            scope,
            date,
            classRef: student.classRef,
            consents: consents.map((s) => [s.id, s.version]),
            sessions: sessions.map((s) => [
              s.id,
              s.version,
              s.status === "ACTIVE" && s.endsAt <= currentTime ? "EXPIRED" : s.status,
              s.updatedAt.toISOString(),
            ]),
          }),
        )
        .digest("hex");
      sources?.set(student.id, { hash, ...(contact ? { contactId: contact.id } : {}) });
      const reviewed = versions.find((v) => v.student_id === student.id)?.source_hash;
      const current =
        published &&
        (reviewed
          ? reviewed === hash
          : published.sessionCount === sessionCount &&
            published.completedSessions === completedSessions &&
            published.usedMinutes === usedMinutes &&
            published.attentionCount === attentionCount &&
            published.classRef === student.classRef &&
            Array.isArray(published.knowledgePoints) &&
            published.knowledgePoints.length === 1 &&
            (published.knowledgePoints[0] as { label?: string } | null)?.label ===
              "两位数加法与进位");
      const guardianOrder =
        contact && c.showContactQueue
          ? relationships
              .filter((r) => r.studentId === student.id)
              .findIndex((r) => r.id === contact.guardianRelationshipId) + 1
          : 0;
      if (contact && c.showContactQueue && !guardianOrder) fail(409);
      const sourceFingerprint = createHash("sha256")
        .update(
          JSON.stringify([
            hash,
            contact?.id,
            reviewed,
            published?.reviewedAt,
            ...(guardianOrder ? [guardianOrder] : []),
          ]),
        )
        .digest("hex");
      output.push({
        studentId: student.id,
        studentLabel: student.displayRef,
        classRef: student.classRef,
        usedMinutes,
        sessionCount,
        completedSessions,
        attentionCount,
        activeSessions,
        knowledgePoints: sessionCount
          ? [{ label: "两位数加法与进位", sessionCount, completedSessions }]
          : [],
        contactRequestedAt: contact?.createdAt.toISOString() ?? null,
        ...(guardianOrder ? { contactQueue: { pending: waiting.length, guardianOrder } } : {}),
        publishedAt: current && published ? published.reviewedAt.toISOString() : null,
        canPublish: consents.length > 0 && sessionCount > 0 && activeSessions === 0 && !current,
        sourceFingerprint,
      });
    }
    return { date, assigned: true, students: output };
  }
}
