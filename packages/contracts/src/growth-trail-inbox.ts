import { trailDayLabel, trailId, trailRecord, type TrailNotification } from "./growth-trail.ts";

export type { TrailNotification } from "./growth-trail.ts";

export type TrailInbox = {
  role: "staff" | "parent";
  scope: string;
  classes: [];
  records: [];
  more: boolean;
  notifications: TrailNotification[];
};

// The inbox never contains authors, comment bodies, excerpts or media.
export function isTrailInbox(v: unknown): v is TrailInbox {
  if (
    !trailRecord(v) ||
    Object.keys(v).length !== 6 ||
    (v.role !== "parent" && v.role !== "staff") ||
    typeof v.scope !== "string" ||
    !/^[a-f0-9]{32}$/u.test(v.scope) ||
    !Array.isArray(v.classes) ||
    v.classes.length ||
    !Array.isArray(v.records) ||
    v.records.length ||
    typeof v.more !== "boolean" ||
    !Array.isArray(v.notifications) ||
    v.notifications.length > 10
  )
    return false;
  return v.notifications.every(
    (m) =>
      trailRecord(m) &&
      Object.keys(m).length === 7 &&
      trailId(m.id) &&
      typeof m.className === "string" &&
      !!m.className.trim() &&
      typeof m.day === "string" &&
      !!trailDayLabel(m.day) &&
      typeof m.at === "string" &&
      Number.isFinite(Date.parse(m.at)) &&
      typeof m.mine === "boolean" &&
      Number.isSafeInteger(m.count) &&
      Number(m.count) > 0 &&
      (m.kind === "publish"
        ? m.count === 1 && (v.role === "staff" || !m.mine)
        : v.role === "staff" &&
          (m.kind === "comment-like" ||
            m.kind === "reply" ||
            (m.mine && (m.kind === "like" || m.kind === "comment")))),
  );
}

export function trailNotificationLabel(item: TrailNotification, role: TrailInbox["role"]): string {
  switch (item.kind) {
    case "publish":
      return role === "staff" && item.mine ? "你的班级笔记已发布" : "老师发布了新笔记";
    case "like":
      return "你的笔记收到 " + item.count + " 个赞";
    case "comment-like":
      return "你的评论收到 " + item.count + " 个赞";
    case "comment":
      return "你的笔记收到 " + item.count + " 条评论";
    case "reply":
      return (item.mine ? "你的笔记下有 " : "你的评论收到 ") + item.count + " 条回复";
  }
}
