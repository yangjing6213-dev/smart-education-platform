import { createHash } from "node:crypto";
import {
  marksMatch,
  type HomeworkInput,
  type HomeworkBoard,
  type Feedback,
  type WorkTurn,
  type RosterItem,
} from "@student-care/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import type { PrivateCampusMedia } from "../campus-content/private-media.js";
import { fail, visible, type Viewer } from "./access.js";
import {
  collectionJoin,
  slotJoin,
  allowedSlot,
  activeReviewer,
  currentStudent,
  releaseLoginId,
  type Tx,
} from "./homework-access.js";
import { uploads, discardWorkMedia, startWorkMedia, submissionFiles, commitFiles } from "./homework-media.js";

const sql = Prisma.sql;
type Header = {
  id: string;
  ref: string;
  assigned: boolean;
  paused: boolean;
  deadline: Date | null;
  closed: boolean;
  version: number;
};
type Selected = {
  slot: string;
  turn: number;
  version: number;
  correctionDue: string | null;
  state: RosterItem["state"];
  draft: Feedback | null;
};
const changed = (): never => fail(409, "WORK_CHANGED");
const locked = (): never => fail(409, "WORK_LOCKED");
const key = (v: Viewer, id: string) =>
  sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND note_id=${id}::uuid`;
const slotKey = (v: Viewer, id: string) =>
  sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND slot_id=${id}::uuid`;
const itemKey = (v: Viewer, slot: string) =>
  sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND id=${slot}::uuid`;
async function header(tx: Tx, v: Viewer, id: string, lock: boolean) {
  const [h] = await tx.$queryRaw<
    Header[]
  >`SELECT n.id,n.class_ref AS ref,h.deadline,h.version,h.closed,NOT ${activeReviewer} AS paused,h.reviewer_id=${v.member}::uuid AS assigned
    FROM growth_trail_notes n ${collectionJoin} WHERE n.id=${id}::uuid AND ${visible(v, "homework")}
    ${lock ? sql`FOR UPDATE OF h` : Prisma.empty}`;
  if (!h) fail(404);
  if (v.role === "admin" || (v.role === "staff" && !h.assigned)) fail(403);
  return h;
}
async function selectSlot(tx: Tx, v: Viewer, id: string, slot: string, lock: boolean) {
  const [r] = await tx.$queryRaw<Selected[]>`SELECT r.id AS slot,r.turn,r.version,r.state,
    CASE WHEN ${v.role === "staff"} THEN r.draft END AS draft,
    (SELECT l.feedback->>'deadline' FROM homework_releases l
      WHERE (l.tenant_id,l.campus_id,l.slot_id)=(r.tenant_id,r.campus_id,r.id)
        AND l.withdrawn_at IS NULL AND l.feedback->>'outcome'='revise'
      ORDER BY l.turn DESC LIMIT 1) AS "correctionDue"
    FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
    WHERE n.id=${id}::uuid AND r.id=${slot}::uuid AND ${visible(v, "homework")} AND ${allowedSlot(v)}
    ${lock ? sql`FOR UPDATE OF r` : Prisma.empty}`;
  if (!r) fail(404);
  return r;
}
async function reviewers(tx: Tx, v: Viewer, h: Header) {
  if (v.role !== "staff") return [];
  return tx.$queryRaw<
    { key: string; member: string; name: string }[]
  >`SELECT md5(m.id::text||'/'||${h.id}::text) AS key,m.id AS member,
      COALESCE(NULLIF(trim(a.display_name),''),'任课老师')||' · '||right(m.id::text,4) AS name
    FROM membership_classes c JOIN memberships m ON (m.tenant_id,m.id)=(c.tenant_id,c.membership_id)
    JOIN membership_campuses mc ON (mc.tenant_id,mc.campus_id,mc.membership_id)=(c.tenant_id,c.campus_id,c.membership_id)
    JOIN users u ON u.id=m.user_id AND u.status='ACTIVE'
    LEFT JOIN invite_auth_accounts a ON a.user_id=u.id
    WHERE c.tenant_id=${v.tenantId}::uuid AND c.campus_id=${v.campusId}::uuid AND c.class_ref=${h.ref}
      AND m.role='STAFF' AND m.status='ACTIVE' AND m.id<>${v.member}::uuid
    ORDER BY name,m.id`;
}
async function turns(tx: Tx, v: Viewer, slot: string, before?: number) {
  return tx.$queryRaw<WorkTurn[]>`SELECT d.turn,d.message,d.files,d.submitted_at AS at,d.late,
    l.feedback AS review,l.published_at AS "gradedAt",coalesce(l.corrected,false) AS corrected
    FROM homework_submissions d LEFT JOIN homework_releases l ON (l.tenant_id,l.campus_id,l.slot_id,l.turn)=(d.tenant_id,d.campus_id,d.slot_id,d.turn) AND l.withdrawn_at IS NULL
    WHERE d.tenant_id=${v.tenantId}::uuid AND d.campus_id=${v.campusId}::uuid AND d.slot_id=${slot}::uuid
    AND d.turn<${before ?? 2147483647} ORDER BY d.turn DESC LIMIT 6`;
}
function due(h: Header, r: Selected) {
  return r.correctionDue ?? h.deadline?.toISOString() ?? null;
}
async function board(tx: Tx, v: Viewer, h: Header, slot?: string, before?: number): Promise<HomeworkBoard> {
  if (v.role === "admin") fail(403);
  const staff = v.role === "staff";
  const rows = await tx.$queryRaw<RosterItem[]>`SELECT r.id AS slot,
    CASE WHEN NOT (${currentStudent}) OR (r.linked AND NOT (${allowedSlot(v)})) THEN '已免交'
      ELSE left(s.display_ref,120) END AS name,
    CASE WHEN NOT (${currentStudent}) THEN 'exempt' WHEN NOT r.linked THEN 'unbound'
      WHEN NOT (${allowedSlot(v)}) THEN 'exempt' ELSE r.state END AS state,
    CASE WHEN ${allowedSlot(v)} THEN r.version ELSE 0 END AS version,
    CASE WHEN ${allowedSlot(v)} THEN r.turn ELSE 0 END AS turn,
    (coalesce(d.late,false) AND ${allowedSlot(v)}) AS late,
    EXISTS(SELECT 1 FROM homework_reads a WHERE (a.tenant_id,a.campus_id,a.release_id)=(l.tenant_id,l.campus_id,l.id)
      AND (${staff} OR a.member_id=${v.member}::uuid)) AS read,
    CASE WHEN NOT ${staff} AND l.id IS NOT NULL THEN ${releaseLoginId(v)} END AS event
    FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
    LEFT JOIN homework_submissions d ON (d.tenant_id,d.campus_id,d.slot_id,d.turn)=(r.tenant_id,r.campus_id,r.id,r.turn)
    LEFT JOIN homework_releases l ON (l.tenant_id,l.campus_id,l.slot_id,l.turn)=(r.tenant_id,r.campus_id,r.id,r.turn) AND l.withdrawn_at IS NULL
    WHERE n.id=${h.id}::uuid AND ${visible(v, "homework")} AND ${staff ? sql`h.reviewer_id=${v.member}::uuid` : allowedSlot(v)}
    ORDER BY name,r.id`;
  if (!staff && !rows.length) fail(404);
  const duplicated = new Set(
    rows.filter((r, i) => rows.findIndex((s) => s.name === r.name) !== i).map((r) => r.name),
  );
  for (const r of rows) {
    if (r.state === "exempt") r.read = false;
    else if (duplicated.has(r.name)) r.name += " · " + r.slot.slice(-4);
  }
  const notes = await tx.$queryRaw<
    { detail: string }[]
  >`SELECT detail FROM homework_activity WHERE ${key(v, h.id)}
    AND action='supplement' ORDER BY created_at,id`;
  const result: HomeworkBoard = {
    id: h.id,
    role: v.role,
    scope: v.scope,
    closed: h.closed,
    ...(h.paused ? { paused: true } : {}),
    deadline: h.deadline?.toISOString() ?? null,
    version: h.version,
    rows,
    reviewers: (await reviewers(tx, v, h)).map(({ name, key }) => ({ name, key })),
    notices: notes.map((n) => n.detail),
  };
  if (slot) {
    const r = await selectSlot(tx, v, h.id, slot, false),
      history = await turns(tx, v, slot, before);
    result.work = {
      slot,
      history: history.slice(0, 5),
      more: history.length > 5,
      draft: before ? null : r.draft,
      uploads: !staff && !before ? await uploads(tx, v, slot) : [],
      due: due(h, r),
    };
  }
  return result;
}
type Mutation = Exclude<HomeworkInput, { op: "board" }>;
const fingerprint = (q: Mutation) => createHash("sha256").update(JSON.stringify(q)).digest("hex");
async function replayed(tx: Tx, v: Viewer, q: Mutation) {
  if (!("request" in q)) return false;
  const [old] = await tx.$queryRaw<{ fingerprint: string }[]>`SELECT fingerprint FROM homework_activity WHERE
    tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND member_id=${v.member}::uuid AND request_id=${q.request}::uuid`;
  if (old && old.fingerprint !== fingerprint(q)) changed();
  return !!old;
}
async function record(tx: Tx, v: Viewer, q: Mutation, detail: string | null = null) {
  const request = "request" in q ? q.request : null;
  const n =
    await tx.$executeRaw`INSERT INTO homework_activity(tenant_id,campus_id,note_id,slot_id,member_id,action,request_id,fingerprint,detail)
    VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${q.id}::uuid,${"slot" in q ? q.slot : null}::uuid,${v.member}::uuid,${q.op},${request}::uuid,
      ${request ? fingerprint(q) : null},${detail}) ON CONFLICT DO NOTHING`;
  if (!n) changed();
}
async function manage(
  tx: Tx,
  v: Viewer,
  q: Extract<Mutation, { op: "handoff" | "close" | "supplement" }>,
  h: Header,
) {
  if (v.role !== "staff") fail(403);
  if (h.version !== q.version) changed();
  let member: string | null = null;
  if (q.op === "handoff") {
    const target = (await reviewers(tx, v, h)).find((t) => t.key === q.reviewer);
    if (!target) fail(403);
    member = target.member;
  }
  if (q.op === "close") {
    if (h.closed) changed();
    const outstanding = await tx.$queryRaw<
      { id: string }[]
    >`SELECT r.id FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
      WHERE n.id=${h.id}::uuid AND ${visible(v, "homework")} AND ${allowedSlot(v)} AND r.state='revise' LIMIT 1`;
    if (outstanding.length) fail(409, "WORK_REVISIONS");
  }
  if (q.op === "supplement") {
    const [n] = await tx.$queryRaw<
      { total: number }[]
    >`SELECT count(*)::int AS total FROM homework_activity WHERE ${key(v, h.id)} AND action='supplement'`;
    if (n && n.total >= 30) fail(429);
  }
  await tx.$executeRaw`UPDATE homework_collections SET version=version+1,closed=closed OR ${q.op === "close"},
    reviewer_id=COALESCE(${member}::uuid,reviewer_id) WHERE ${key(v, h.id)}`;
  await record(tx, v, q, q.op === "supplement" ? q.text.trim() : member);
  if (member) {
    // Invalidate editors left open on either device at handoff, even after a transfer back.
    await tx.$executeRaw`UPDATE homework_slots SET version=version+1 WHERE ${key(v, h.id)} AND state='grading'`;
    return {
      id: h.id,
      scope: v.scope,
      role: v.role,
      closed: h.closed,
      version: h.version + 1,
      deadline: null,
      reviewers: [],
      rows: [],
      notices: [],
    } satisfies HomeworkBoard;
  }
  return board(tx, v, await header(tx, v, q.id, false));
}

export async function reviewWork(
  tx: Tx,
  v: Viewer,
  q: HomeworkInput,
  crypto?: PrivateCampusMedia,
): Promise<HomeworkBoard> {
  const h = await header(tx, v, q.id, q.op !== "board");
  if (q.op === "board") return board(tx, v, h, q.slot, q.before);
  const parent = v.role === "parent";
  if (parent !== ["file", "discard", "submit", "seen"].includes(q.op)) fail(403);
  if (await replayed(tx, v, q)) return board(tx, v, h, "slot" in q ? q.slot : undefined);
  if (!("slot" in q)) return manage(tx, v, q, h);
  const { slot } = q,
    r = await selectSlot(tx, v, q.id, slot, true);
  if (r.version !== q.version) changed();
  const item = itemKey(v, slot),
    work = slotKey(v, slot);
  if (q.op === "seen") {
    const read = await tx.$executeRaw`INSERT INTO homework_reads (tenant_id,campus_id,release_id,member_id)
      SELECT tenant_id,campus_id,id,${v.member}::uuid FROM homework_releases WHERE ${work} AND turn=${r.turn} AND withdrawn_at IS NULL
      ON CONFLICT DO NOTHING`;
    if (!read && r.state !== "done" && r.state !== "revise") changed();
  } else if (q.op === "discard") {
    await discardWorkMedia(tx, v, slot, q.file);
  } else if (q.op === "file" || q.op === "submit") {
    if (h.paused) fail(409, "WORK_PAUSED");
    if (h.closed || !["missing", "pending", "revise"].includes(r.state)) locked();
    if (q.op === "file") {
      const fileId = await startWorkMedia(tx, v, q, crypto);
      return { ...(await board(tx, v, h, slot)), fileId };
    }
    const [latest] = await turns(tx, v, slot),
      deadline = due(h, r),
      turn = r.turn + 1;
    const files = await submissionFiles(tx, v, slot, q.files, latest?.files ?? []);
    await tx.$executeRaw`INSERT INTO homework_submissions(tenant_id,campus_id,slot_id,turn,author_id,message,files,late)
      VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${slot}::uuid,${turn},${v.member}::uuid,${q.message.trim()},
        ${JSON.stringify(files)}::jsonb,COALESCE(statement_timestamp()>${deadline}::timestamptz,false))`;
    await commitFiles(tx, v, slot, turn, files);
    await tx.$executeRaw`UPDATE homework_slots SET state='pending',draft=NULL,turn=${turn},version=version+1 WHERE ${item}`;
    await record(tx, v, q);
  } else if (q.op === "begin" || q.op === "unlock") {
    if (r.state !== (q.op === "begin" ? "pending" : "grading")) changed();
    await tx.$executeRaw`UPDATE homework_slots SET state=${q.op === "begin" ? "grading" : "pending"},draft=NULL,version=version+1 WHERE ${item}`;
    await record(tx, v, q);
  } else if (q.op === "withdraw") {
    if (r.state !== "done" && r.state !== "revise") changed();
    const [old] = await tx.$queryRaw<
      { feedback: Feedback }[]
    >`UPDATE homework_releases SET withdrawn_at=clock_timestamp(),reason=${q.reason.trim()}
      WHERE ${work} AND turn=${r.turn} AND withdrawn_at IS NULL RETURNING feedback`;
    if (!old) return changed();
    await tx.$executeRaw`UPDATE homework_slots SET state='grading',draft=${JSON.stringify(old.feedback)}::jsonb,version=version+1 WHERE ${item}`;
    await record(tx, v, q, q.reason.trim());
  } else if (q.op === "save" || q.op === "grade") {
    if (r.state !== "grading") changed();
    if (q.op === "grade" && h.closed && q.review.outcome === "revise") fail(409, "WORK_REVISIONS");
    const [latest] = await turns(tx, v, slot);
    if (!latest || !marksMatch(q.review, latest.files)) fail(400, "INVALID_TRAIL_INPUT");
    const review = JSON.stringify(q.review);
    if (q.op === "save") {
      await tx.$executeRaw`UPDATE homework_slots SET draft=${review}::jsonb,version=version+1 WHERE ${item}`;
    } else {
      await tx.$executeRaw`INSERT INTO homework_releases(tenant_id,campus_id,slot_id,turn,reviewer_id,feedback,corrected)
        VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${slot}::uuid,${r.turn},${v.member}::uuid,${review}::jsonb,
          EXISTS(SELECT 1 FROM homework_releases WHERE ${work} AND turn=${r.turn} AND withdrawn_at IS NOT NULL))`;
      await tx.$executeRaw`UPDATE homework_slots SET state=${q.review.outcome},draft=NULL,version=version+1 WHERE ${item}`;
      await record(tx, v, q);
    }
  }
  return board(tx, v, h, slot);
}
