import { Prisma } from "../../generated/prisma/client.js";
import type { TrailFeed } from "@student-care/contracts";
import { fail, visible, type Viewer } from "./access.js";

// Read the live state, so removing a like, deleting a note or losing access also
// removes its notification. Edits never move the original publication time.
export async function readTrailInbox(
  tx: Prisma.TransactionClient,
  v: Viewer,
  offset: number,
): Promise<TrailFeed> {
  if (v.role === "admin") fail(403);
  const interactions =
    v.role === "staff"
      ? Prisma.sql`
    UNION ALL
    SELECT a.id, CASE WHEN f.comment_id IS NULL THEN 'like' ELSE 'comment-like' END, f.created_at
    FROM accessible a JOIN growth_trail_feedback f
      ON f.tenant_id=a.tenant_id AND f.campus_id=a.campus_id AND f.note_id=a.id
    LEFT JOIN growth_trail_comments target
      ON target.tenant_id=a.tenant_id AND target.campus_id=a.campus_id AND target.note_id=a.id AND target.id=f.comment_id
    WHERE f.kind='LIKE' AND f.actor_id<>${v.member}::uuid
      AND ((f.comment_id IS NULL AND a.mine) OR (target.author_id=${v.member}::uuid AND target.body IS NOT NULL))
    UNION ALL
    SELECT a.id, CASE WHEN c.reply_to IS NULL THEN 'comment' ELSE 'reply' END, c.created_at
    FROM accessible a JOIN growth_trail_comments c
      ON c.tenant_id=a.tenant_id AND c.campus_id=a.campus_id AND c.note_id=a.id
    LEFT JOIN growth_trail_comments target
      ON target.tenant_id=a.tenant_id AND target.campus_id=a.campus_id AND target.note_id=a.id AND target.id=c.reply_to
    WHERE c.author_id<>${v.member}::uuid AND c.body IS NOT NULL
      AND (a.mine OR (target.author_id=${v.member}::uuid AND target.body IS NOT NULL))
  `
      : Prisma.empty;
  const rows = await tx.$queryRaw<NonNullable<TrailFeed["notifications"]>>`
    WITH accessible AS (
      SELECT n.tenant_id,n.campus_id,n.id,n.class_ref,n.day,n.published_at,n.author_id=${v.member}::uuid AS mine
      FROM growth_trail_notes n WHERE ${visible(v)}
    ), activity AS (
      SELECT id,'publish' AS kind,published_at AS happened FROM accessible
      ${interactions}
    ), recent AS (
      SELECT id,kind,count(*)::int AS count,max(happened) AS at
      FROM activity GROUP BY id,kind ORDER BY at DESC,id,kind LIMIT 11 OFFSET ${offset}
    )
    SELECT r.id,r.kind,r.count,r.at,a.mine,to_char(a.day,'YYYY-MM-DD') AS day,
      COALESCE(cc.display_name,a.class_ref) AS "className"
    FROM recent r JOIN accessible a ON a.id=r.id
    LEFT JOIN campus_classes cc ON cc.tenant_id=a.tenant_id AND cc.campus_id=a.campus_id AND cc.class_ref=a.class_ref
    ORDER BY r.at DESC,r.id,r.kind`;
  return {
    role: v.role,
    scope: v.scope,
    classes: [],
    records: [],
    more: rows.length > 10,
    notifications: rows.slice(0, 10),
  };
}
