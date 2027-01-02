import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  trailVisibleText,
  type TrailBlock,
  type TrailMedia,
  type TrailNote,
  type TrailSummary,
  type TrailComment,
  type TrailCommand,
  type TrailInput,
  type TrailKind,
  type TrailFeed,
} from "@student-care/contracts";
import type { PrivateCampusMedia } from "../campus-content/private-media.js";
import { attachMedia, discardMedia, readMedia, startMedia, writePart } from "./media.js";

import {addSummaries,freezeCollection,reviewFilter,protectCollection} from "./homework-access.js";
import {reviewWork} from "./homework-review.js";
import { readOperationInbox } from "./operation-inbox.js";
import { readTrailInbox } from "./inbox.js";
import { fail, viewer, visible, type Viewer, type TrailContext } from "./access.js";
type Tx = Prisma.TransactionClient;
function feedback(v: Viewer, comment = false) {
  const condition = Prisma.sql`f.tenant_id=n.tenant_id AND f.campus_id=n.campus_id AND f.note_id=n.id
    AND ${comment ? Prisma.sql`f.comment_id=c.id` : Prisma.sql`f.comment_id IS NULL`}`;
  return Prisma.sql`
    (SELECT count(*)::int FROM growth_trail_feedback f WHERE ${condition} AND f.kind='LIKE') AS "likeCount",
    EXISTS(SELECT 1 FROM growth_trail_feedback f WHERE ${condition} AND f.kind='LIKE' AND f.actor_id=${v.member}::uuid) AS liked,
    EXISTS(SELECT 1 FROM growth_trail_feedback f WHERE ${condition} AND f.kind='REPORT'
      AND (n.author_id=${v.member}::uuid OR f.actor_id=${v.member}::uuid)) AS reported`;
}
function fields(v: Viewer) {
  return Prisma.sql`n.id,n.class_ref AS "classRef",COALESCE(cc.display_name,n.class_ref) AS "className",
    to_char(n.day,'YYYY-MM-DD') AS day,n.version,n.published_at AS "publishedAt",n.updated_at AS "updatedAt",
    n.excerpt,n.media_count AS "mediaCount",n.author_id=${v.member}::uuid AS mine,
    (SELECT count(*)::int FROM growth_trail_comments c WHERE c.tenant_id=n.tenant_id AND c.campus_id=n.campus_id AND c.note_id=n.id AND c.body IS NOT NULL) AS "commentCount",
    ${feedback(v)}`;
}
const fromNotes = Prisma.sql`FROM growth_trail_notes n LEFT JOIN campus_classes cc
  ON cc.tenant_id=n.tenant_id AND cc.campus_id=n.campus_id AND cc.class_ref=n.class_ref`;

function recipients(v: Viewer, classRef: string) {
  return Prisma.sql`SELECT g.id, g.guardian_user_id FROM guardian_relationships g
    JOIN students s ON s.tenant_id=g.tenant_id AND s.campus_id=g.campus_id AND s.id=g.student_id
    JOIN binding_applications b ON b.tenant_id=g.tenant_id AND b.campus_id=g.campus_id AND b.id=g.binding_application_id AND b.applicant_user_id=g.guardian_user_id
    WHERE g.tenant_id=${v.tenantId}::uuid AND g.campus_id=${v.campusId}::uuid AND g.status='ACTIVE'
    AND g.released_at IS NULL AND b.status='APPROVED' AND s.class_ref=${classRef} AND s.status='ACTIVE'
    AND EXISTS (
      SELECT 1 FROM memberships m
      JOIN membership_campuses mc ON mc.tenant_id=m.tenant_id AND mc.membership_id=m.id
      JOIN users u ON u.id=m.user_id AND u.status='ACTIVE'
      WHERE m.tenant_id=g.tenant_id AND mc.campus_id=g.campus_id
        AND m.user_id=g.guardian_user_id AND m.status='ACTIVE'
      HAVING COUNT(*)=1 AND COUNT(*) FILTER (WHERE m.role='GUARDIAN')=1
    )`;
}
async function feed(tx: Tx, v: Viewer, input: TrailInput["feed"]): Promise<TrailFeed> {
  if (input.inbox === "operations") return readOperationInbox(tx, v, input.offset ?? 0, input.includeCampus === true);
  if (input.inbox) return readTrailInbox(tx, v, input.offset ?? 0);
  if (input.classRef && !v.classes.some((c) => c.ref === input.classRef)) fail(403);
  if (input.checkRecipients) {
    if (v.role !== "staff" || !input.classRef) fail(403);
    const [row] = await tx.$queryRaw<{ total: number }[]>`
      SELECT COUNT(DISTINCT guardian_user_id)::int AS total FROM (${recipients(v, input.classRef)}) eligible`;
    return { role: v.role, scope: v.scope, classes: [], records: [], more: false, recipientCount: row!.total };
  }
  const rows = await tx.$queryRaw<TrailSummary[]>`SELECT ${fields(v)} ${fromNotes}
    WHERE ${visible(v, input.kind)} ${reviewFilter(v,input.reviewList)} ${input.classRef ? Prisma.sql`AND n.class_ref=${input.classRef}` : Prisma.empty}
    ORDER BY n.day DESC,n.published_at DESC,n.id LIMIT 21 OFFSET ${input.offset ?? 0}`;
  if(input.kind==="homework")await addSummaries(tx,v,rows);
  return {
    role: v.role,
    scope: v.scope,
    classes: v.classes,
    records: rows.slice(0, 20),
    more: rows.length > 20,
  };
}
async function detail(tx: Tx, v: Viewer, input: TrailInput["detail"]): Promise<TrailNote> {
  const [note] = await tx.$queryRaw<
    (TrailSummary & { content: TrailBlock[] })[]
  >`SELECT ${fields(v)},n.content ${fromNotes}
    WHERE ${visible(v, input.kind)} AND n.id=${input.id}::uuid`;
  if (!note) fail(404);
  if (input.kind === "homework") {
    await addSummaries(tx,v,[note]);
    return { ...note, comments: [], moreComments: false };
  }
  // Numeric labels are local to one discussion. Do not project family names, profiles or user IDs.
  const comments = await tx.$queryRaw<TrailComment[]>`
    WITH thread AS (
      SELECT entries.*,dense_rank() OVER (PARTITION BY is_staff ORDER BY first_entry, author_id) AS label
        FROM (
          SELECT c.*,min(c.created_at) OVER (PARTITION BY c.author_id) AS first_entry
            FROM growth_trail_comments c WHERE c.tenant_id=${v.tenantId}::uuid AND c.campus_id=${v.campusId}::uuid AND c.note_id=${input.id}::uuid
        ) entries
    )
    SELECT c.id, c.version, c.created_at AS "createdAt", c.reply_to AS "replyTo",
      CASE WHEN c.author_id=n.author_id THEN '发布老师' WHEN c.is_staff THEN '老师 '||c.label ELSE '家长 '||c.label END AS author,
      CASE WHEN r.id IS NULL THEN NULL WHEN r.author_id=n.author_id THEN '发布老师' WHEN r.is_staff THEN '老师 '||r.label ELSE '家长 '||r.label END AS "replyLabel",
      c.author_id=${v.member}::uuid AS mine,COALESCE(c.body,'') AS text,c.body IS NULL AS deleted,${feedback(v, true)}
    FROM thread c JOIN growth_trail_notes n ON c.tenant_id=n.tenant_id AND c.campus_id=n.campus_id AND c.note_id=n.id
      LEFT JOIN thread r ON r.id=c.reply_to
    WHERE c.body IS NOT NULL OR EXISTS (SELECT 1 FROM thread child WHERE child.reply_to=c.id)
    ORDER BY c.created_at,c.id LIMIT 51 OFFSET ${input.offset ?? 0}`;
  return { ...note, comments: comments.slice(0, 50), moreComments: comments.length > 50 };
}
async function log(tx: Tx, v: Viewer, id: string, action: string, commentId?: string) {
  await tx.$executeRaw`INSERT INTO growth_trail_events (tenant_id,campus_id,id,note_id,actor_id,action,comment_id)
    VALUES (${v.tenantId}::uuid,${v.campusId}::uuid,${randomUUID()}::uuid,${id}::uuid,${v.member}::uuid,${action},${commentId ?? null}::uuid)`;
}
async function currentNote(tx: Tx, v: Viewer, id: string, kind?: TrailKind) {
  const [note] = await tx.$queryRaw<{ mine: boolean; version: number; ref: string }[]>`
    SELECT n.author_id=${v.member}::uuid AS mine,n.version,n.class_ref AS ref
    FROM growth_trail_notes n WHERE ${visible(v, kind)} AND n.id=${id}::uuid FOR UPDATE`;
  if (!note) fail(404);
  return note;
}
async function publish(tx: Tx, v: Viewer, p: TrailInput["publish"]) {
  if (v.role !== "staff" || !v.classes.some((c) => c.ref === p.classRef)) fail(403);
  const excerpt = Array.from(trailVisibleText(p.content)).slice(0, 110).join("");
  const media = p.content.filter((b): b is TrailMedia => b.type === "video" || b.type === "image");
  if (p.version === 0) {
    // A previously issued share link must stay retired, even if a stale client retries its original publication.
    const count =
      await tx.$executeRaw`INSERT INTO growth_trail_notes (tenant_id,campus_id,id,author_id,class_ref,day,content,excerpt,media_count,kind)
      SELECT ${v.tenantId}::uuid,${v.campusId}::uuid,${p.id}::uuid,${v.member}::uuid,${p.classRef},${p.day}::date,
        ${JSON.stringify(p.content)}::jsonb,${excerpt},${media.length},${p.kind ?? "trail"}
      WHERE NOT EXISTS (
        SELECT 1 FROM growth_trail_events
        WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND note_id=${p.id}::uuid AND action='publish'
      ) ON CONFLICT DO NOTHING`;
    if (!count) fail(409);
    // Count the exact relationships frozen by this statement, even when bindings change after preview.
    const [audience] = await tx.$queryRaw<{ total: number }[]>`WITH eligible AS (${recipients(v, p.classRef)}),
      added AS (
        INSERT INTO growth_trail_audience (tenant_id,campus_id,note_id,relationship_id)
        SELECT ${v.tenantId}::uuid,${v.campusId}::uuid,${p.id}::uuid,id FROM eligible
        RETURNING relationship_id
      )
      SELECT COUNT(DISTINCT eligible.guardian_user_id)::int AS total
      FROM added JOIN eligible ON eligible.id=added.relationship_id`;
    if (!audience || (p.expectedRecipients === undefined ? audience.total === 0 : p.expectedRecipients !== audience.total))
      fail(409, "AUDIENCE_CHANGED");
    await freezeCollection(tx,v,p);
  } else {
    const n = await currentNote(tx, v, p.id, p.kind);
    if (!n.mine) fail(403);
    if(p.kind==="homework")await protectCollection(tx,v,p.id);
    if (n.version !== p.version || n.ref !== p.classRef) fail(409);
    await tx.$executeRaw`UPDATE growth_trail_notes SET content=${JSON.stringify(p.content)}::jsonb,day=${p.day}::date,
      excerpt=${excerpt},media_count=${media.length},updated_at=clock_timestamp(),version=version+1
      WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND id=${p.id}::uuid`;
  }
  await attachMedia(tx, v, p.id, p.classRef, media);
  await log(tx, v, p.id, p.version === 0 ? "publish" : "edit");
  return { id: p.id };
}

type Social = Extract<
  TrailCommand,
  { action: "comment" | "edit-comment" | "remove-comment" | "like" | "report" | "remove" }
>;
async function interact(tx: Tx, v: Viewer, command: Social) {
  const { id } = command.body,
    note = await currentNote(tx, v, id, "kind" in command.body ? command.body.kind : undefined);
  if (command.action === "remove") {
    if (v.role !== "staff" || !note.mine) fail(403);
    if (note.version !== command.body.version) fail(409);
    if(command.body.kind==="homework")await protectCollection(tx,v,id);
    await log(tx, v, id, "remove");
    await tx.$executeRaw`DELETE FROM growth_trail_notes WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND id=${id}::uuid`;
    return { id };
  }
  const target = command.action === "comment" ? command.body.replyTo : command.body.commentId;
  const key = Prisma.sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND note_id=${id}::uuid`;
  const [comment] = target
    ? await tx.$queryRaw<{ mine: boolean; version: number }[]>`
    SELECT author_id=${v.member}::uuid AS mine,version FROM growth_trail_comments WHERE ${key} AND id=${target}::uuid AND body IS NOT NULL`
    : [];
  if (target && !comment) fail(404);
  if (command.action === "like" || command.action === "report") {
    if (command.action === "report" && (comment?.mine ?? note.mine)) fail(403);
    if (command.action === "like" && !command.body.liked) {
      await tx.$executeRaw`DELETE FROM growth_trail_feedback WHERE ${key} AND comment_id IS NOT DISTINCT FROM ${target ?? null}::uuid
        AND actor_id=${v.member}::uuid AND kind='LIKE'`;
    } else {
      const changed =
        await tx.$executeRaw`INSERT INTO growth_trail_feedback (tenant_id,campus_id,note_id,comment_id,actor_id,kind)
        VALUES (${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${target ?? null}::uuid,${v.member}::uuid,
          ${command.action === "like" ? "LIKE" : "REPORT"}) ON CONFLICT DO NOTHING`;
      if (changed && command.action === "report") await log(tx, v, id, "report", target);
    }
    return { id };
  }
  const { commentId } = command.body;
  if (command.action === "comment") {
    if (commentId === id || target === commentId) fail(400);
    const [recent] = await tx.$queryRaw<
      { total: number }[]
    >`SELECT count(*)::int AS total FROM growth_trail_events
      WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND actor_id=${v.member}::uuid
        AND action='comment' AND created_at>now()-interval '1 minute'`;
    if (recent && recent.total >= 20) fail(429);
    const added =
      await tx.$executeRaw`INSERT INTO growth_trail_comments (tenant_id,campus_id,note_id,id,reply_to,author_id,is_staff,body)
      VALUES (${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${commentId}::uuid,${target ?? null}::uuid,
        ${v.member}::uuid,${v.role === "staff"},${command.body.text.trim()}) ON CONFLICT DO NOTHING`;
    if (!added) fail(409);
  } else {
    if (!comment) fail(404);
    if (!comment.mine) {
      // Only the publishing teacher can moderate a reported comment. Never edit another person's text.
      if (command.action !== "remove-comment" || !note.mine || v.role !== "staff") fail(403);
      const flagged =
        await tx.$queryRaw`SELECT 1 FROM growth_trail_feedback WHERE ${key} AND comment_id=${commentId}::uuid AND kind='REPORT' LIMIT 1`;
      if (!Array.isArray(flagged) || !flagged.length) fail(403);
    }
    if (comment.version !== command.body.version) fail(409);
    const next = command.action === "edit-comment" ? command.body.text.trim() : null;
    await tx.$executeRaw`UPDATE growth_trail_comments SET version=version+1,body=${next} WHERE ${key} AND id=${commentId}::uuid`;
    if (next === null)
      await tx.$executeRaw`DELETE FROM growth_trail_feedback WHERE ${key} AND comment_id=${commentId}::uuid`;
  }
  await log(tx, v, id, command.action, commentId);
  return { id };
}

export class PrismaGrowthTrail {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly crypto?: PrivateCampusMedia,
  ) {}
  async execute(c: TrailContext, command: TrailCommand) {
    if (c.role === "member" && !(command.action === "feed" && command.body.inbox === "operations")) fail(403);
    return this.prisma.$transaction(
      async (tx) => {
        const v = await viewer(tx, c);
        if (v.role === "admin" && command.action !== "feed" && command.action !== "detail")
          fail(403);
        if (command.body.scope !== undefined && v.scope !== command.body.scope)
          fail(409, "SCOPE_CHANGED");
        switch (command.action) {
          case "review":
            return reviewWork(tx,v,command.body,this.crypto);
          case "feed":
            return feed(tx, v, command.body);
          case "detail":
            return detail(tx, v, command.body);
          case "publish":
            return publish(tx, v, command.body);
          case "upload":
            return startMedia(tx, v, command.body, this.crypto);
          case "discard":
            return discardMedia(tx, v, command.body.id);
          default:
            return interact(tx, v, command);
        }
      },
      {
        isolationLevel:
          command.action === "feed" || command.action === "detail" || (command.action==="review" && command.body.op==="board") || (command.action==="publish" && !!command.body.collect)
            ? "RepeatableRead"
            : "ReadCommitted",
      },
    );
  }
  async part(c: TrailContext, id: string, index: number, bytes: Buffer) {
    return this.prisma.$transaction(async (tx) =>
      writePart(tx, await viewer(tx, c), id, index, bytes, this.crypto),
      {timeout:30000},
    );
  }
  async read(c: TrailContext, id: string, range?: string) {
    return readMedia(this.prisma, c, id, range, this.crypto);
  }
}
