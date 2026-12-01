import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  learningReviewDate,
  parseLearningReviewInput,
  type LearningReview,
  type LearningReviewStudent,
} from "@student-care/contracts";
import type { ParentLearningContext } from "../../nest/api-tokens.js";

type DB = Prisma.TransactionClient;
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
  async list(context: ParentLearningContext, date: unknown): Promise<LearningReview> {
    if (!learningReviewDate(date)) fail(400);
    return this.db.$transaction((tx) => this.projection(tx, context, date), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  async publish(context: ParentLearningContext, body: unknown): Promise<LearningReview> {
    const input = parseLearningReviewInput(body);
    if (!input) fail(400);
    try {
      return await this.db.$transaction(
        async (tx) => {
          const view = await this.projection(tx, context, input.date);
          const student = view.students.find((s) => s.studentId === input.studentId);
          if (!student) fail(404);
          if (!student.canPublish || student.sourceFingerprint !== input.sourceFingerprint)
            fail(409);
          const membership = await this.membership(tx, context);
          await tx.parentLearningSummarySnapshot.create({
            data: {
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
            },
          });
          return this.projection(tx, context, input.date);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      )
        fail(409);
      throw error;
    }
  }
  private async membership(tx: DB, c: ParentLearningContext) {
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
    c: ParentLearningContext,
    date: string,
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
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const allSessions = await tx.parentLearningSession.findMany({
      where: {
        ...range,
        studentId: { in: [...new Set(allConsents.map((s) => s.studentId))] },
        startedAt: { gte: start, lt: end },
      },
      orderBy: { id: "asc" },
    });
    const snapshots = await tx.parentLearningSummarySnapshot.findMany({
      where: { ...range, summaryDate: new Date(date + "T00:00:00.000Z") },
    });
    const currentTime = this.now();
    const output: LearningReviewStudent[] = [];
    for (const student of students) {
      const scope = { tenantId: c.tenantId, campusId: c.campusId, studentId: student.id };
      const consents = allConsents.filter((s) => s.studentId === student.id),
        contact = contacts.find((s) => s.studentId === student.id),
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
      const sourceFingerprint = createHash("sha256")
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
            contact: contact?.id ?? null,
          }),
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
        publishedAt: published?.reviewedAt.toISOString() ?? null,
        canPublish: consents.length > 0 && sessionCount > 0 && activeSessions === 0 && !published,
        sourceFingerprint,
      });
    }
    return { date, assigned: true, students: output };
  }
}
