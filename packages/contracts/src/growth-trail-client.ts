import { isTrailInbox } from "./growth-trail-inbox.ts";
import { CAMPUS_FILE_PART_BYTES } from "./campus-files.ts";
import {
  parseTrailCommand,
  validHomeworkBoard,validHomeworkSummary,
  operationMessageKinds,
  trailDayLabel,
  trailId,
  trailRecord,
  validTrailContent,
  type TrailRole,
  type TrailAction,
  type TrailInput,
  type TrailKind,
  type TrailResult,
  type TrailSummary,
  type TrailComment,
} from "./growth-trail.ts";

const count = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;
const date = (s: unknown) => typeof s === "string" && Number.isFinite(Date.parse(s));
const ref = (s: unknown) => typeof s === "string" && s.length > 0 && s.length <= 80;
function summary(v: unknown): v is TrailSummary & Record<string, unknown> {
  return (
    trailRecord(v) &&
    trailId(v.id) &&
    ref(v.className) &&
    (v.collection===undefined||validHomeworkSummary(v.collection)) &&
    ref(v.classRef) &&
    typeof v.day === "string" &&
    !!trailDayLabel(v.day) &&
    typeof v.excerpt === "string" &&
    count(v.version) &&
    Number(v.version) > 0 &&
    date(v.publishedAt) &&
    date(v.updatedAt) &&
    count(v.likeCount) &&
    count(v.commentCount) &&
    count(v.mediaCount) &&
    typeof v.mine === "boolean" &&
    typeof v.liked === "boolean" &&
    typeof v.reported === "boolean"
  );
}
function reply(v: unknown): v is TrailComment {
  return (
    trailRecord(v) &&
    trailId(v.id) &&
    ref(v.author) &&
    typeof v.text === "string" &&
    count(v.version) &&
    Number(v.version) > 0 &&
    date(v.createdAt) &&
    count(v.likeCount) &&
    (v.replyTo === null || trailId(v.replyTo)) &&
    (v.replyLabel === null || ref(v.replyLabel)) &&
    typeof v.mine === "boolean" &&
    typeof v.deleted === "boolean" &&
    typeof v.liked === "boolean" &&
    typeof v.reported === "boolean"
  );
}
export function validTrailResult<K extends TrailAction>(
  action: K,
  v: unknown,
): v is TrailResult<K> {
  if (!trailRecord(v)) return false;
  if(action==="review")return validHomeworkBoard(v);
  if (action === "feed" && "messages" in v) {
    const keys = ["role", "scope", "classes", "records", "more", "messages"];
    if ("campusId" in v) {
      if (typeof v.campusId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(v.campusId)) return false;
      keys.push("campusId");
    }
    return Object.keys(v).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(v, key)) &&
      ["parent","staff","admin"].includes(String(v.role)) && typeof v.scope === "string" && /^[a-f0-9]{32}$/u.test(v.scope) &&
      Array.isArray(v.classes) && !v.classes.length && Array.isArray(v.records) && !v.records.length &&
      typeof v.more === "boolean" && Array.isArray(v.messages) && v.messages.length <= 50 &&
      v.messages.every(m => trailRecord(m) &&
        (Object.keys(m).sort().join(",") === "at,id,kind,title" ||
          (m.kind === "homework" && trailId(m.target) && Object.keys(m).sort().join(",") === "at,id,kind,target,title")) &&
        typeof m.id === "string" && /^[a-f0-9]{32}$/u.test(m.id) && operationMessageKinds.some(kind => kind === m.kind) &&
        typeof m.title === "string" && m.title.length > 0 && m.title.length <= 100 && date(m.at));
  }
  if (action === "feed" && "notifications" in v) return isTrailInbox(v);
  if (action === "feed")
    return (
      (v.role === "parent" || v.role === "staff" || v.role === "admin") &&
      typeof v.scope === "string" &&
      /^[a-f0-9]{32}$/u.test(v.scope) &&
      Array.isArray(v.classes) &&
      (v.recipientCount === undefined || (v.role === "staff" && count(v.recipientCount))) &&
      v.classes.every((c) => trailRecord(c) && ref(c.ref) && ref(c.name)) &&
      typeof v.more === "boolean" &&
      Array.isArray(v.records) &&
      v.records.every(summary)
    );
  if (action === "detail")
    return (
      summary(v) &&
      validTrailContent(v.content) &&
      typeof v.moreComments === "boolean" &&
      Array.isArray(v.comments) &&
      v.comments.every(reply)
    );
  return trailId(v.id);
}
export function trailClient(
  post: (path: string, data: object) => Promise<unknown>,
  kind: TrailKind = "trail",
) {
  return async <K extends TrailAction>(action: K, body: TrailInput[K]): Promise<TrailResult<K>> => {
    const payload = kind === "homework" && action !== "upload" && action !== "discard" && action !== "review"
      ? { ...body, kind }
      : body;
    if (!parseTrailCommand(action, payload))
      throw Object.assign(new Error("请核对填写内容。"), { statusCode: 400 });
    const data = await post("/growth-trail/" + action, payload);
    if (
      !validTrailResult(action, data) ||
      (action==="review"&&"id" in body&&"id" in data&&(data.id!==body.id||!("scope" in data)||data.scope!==body.scope)) ||
      (action === "detail" && "id" in body && "id" in data && data.id !== body.id)
    )
      throw new Error("笔记暂时无法读取。");
    if (action === "feed") {
      const expected = "inbox" in body ? body.inbox : undefined;
      const actual = "messages" in data ? "operations" : "notifications" in data ? true : undefined;
      if (expected !== actual || ("includeCampus" in body && !("campusId" in data)))
        throw new Error("笔记暂时无法读取。");
    }
    return data;
  };
}
const offlineMessage = "暂时无法连接，请稍后重试。";
export function trailError(e: unknown) {
  if (trailRecord(e)) {
    switch (e.code) {
      case "COMMENT_REMOVED":
        return "这条评论已删除，已更新当前笔记。";
      case "WORK_CHANGED":return "作业已更新，请重新打开核对最新版本，原记录没有被覆盖。";
      case "WORK_PAUSED":return "批阅老师的任课安排有变，现已暂停收取，请联系机构。";
      case "WORK_REVISIONS":return "有待订正的作业时不能停止收取，停止收取后也无法要求订正。";
      case "WORK_LOCKED":return "老师已开始批阅或停止收取，暂时不能替换。";
      case "WORK_COLLECTED":return "已设置交回作业，请改用补充说明或停止收取。";
      case "WORK_LIMIT":return "最多 9 张照片和 1 段 60 秒以内的视频，合计不超过 50 MB。";
      case "WORK_VIDEO":return "请选用 60 秒以内可播放的 MP4 或 MOV 视频。";
      case "INVALID_MEDIA":
        return "文件内容与格式不符，请重新选择照片或视频。";
      case "MEDIA_UNAVAILABLE":
        return "附件未上传完成或已失效，请重新添加。";
      case "MEDIA_NOT_CONFIGURED":
        return "当前校区的附件服务尚未配置，可以先发布文字。";
      case "AUDIENCE_CHANGED":
        return "接收家庭有变化，请重新预览并确认接收范围。";
      case "SCOPE_CHANGED":
        return "登录账号或校区已变化，请重新进入今日成长轨迹。";
    }
    switch (e.statusCode) {
      case 400:
        return "请检查班级、日期和填写的内容。";
      case 401:
        return "登录已过期，请重新登录。";
      case 403:
        return "当前账号没有这项权限，请核对班级。";
      case 404:
        return "内容已删除或不在当前班级的可见范围内。";
      case 409:
        return "记录已变化，请重新打开后核对最新内容。";
      case 413:
        return "本次请求超过服务可接收的大小，请精简文字格式后重试。";
      case 429:
        return "操作较频繁，请稍后重试。";
    }
  }
  return offlineMessage;
}

// The server acknowledges the cumulative offset. A retry of identical bytes is idempotent.
export async function uploadTrailFile(
  size: number,
  read: (offset: number, length: number) => Promise<ArrayBuffer>,
  send: (index: number, bytes: ArrayBuffer) => Promise<unknown>,
  progress: (percent: number) => void,
  active: () => boolean = () => true,
  start = 0,
) {
  if (
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start > size ||
    start % CAMPUS_FILE_PART_BYTES !== 0
  )
    throw new Error("附件大小无效");
  for (let offset = start; offset < size; offset += CAMPUS_FILE_PART_BYTES) {
    if (!active()) throw new Error("已取消");
    const length = Math.min(CAMPUS_FILE_PART_BYTES, size - offset);
    const bytes = await read(offset, length);
    if (bytes.byteLength !== length) throw new Error("附件未读取完整");
    for (let attempt = 0; ; attempt++) {
      if (!active()) throw new Error("已取消");
      try {
        const result = await send(offset / CAMPUS_FILE_PART_BYTES, bytes);
        if (!trailRecord(result) || result.received !== offset + length)
          throw Object.assign(new Error("分片未确认"), { statusCode: 409 });
        break;
      } catch (e) {
        if (
          !active() ||
          attempt >= 2 ||
          (trailRecord(e) && Number(e.statusCode) >= 400 && Number(e.statusCode) < 500)
        )
          throw e;
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    progress(Math.floor(((offset + length) / size) * 100));
  }
}

export type TrailCall = ReturnType<typeof trailClient>;
export type BoardState = {
  feed?: import("./growth-trail.ts").TrailFeed;
  note?: import("./growth-trail.ts").TrailNote;
  mode: "new" | "edit" | "read";
  filter: string;
  busy: boolean;
  error: string;
};
const savedBeforeRefresh = "操作已保存，暂时无法刷新，请稍后重新读取。";
export const emptyBoard: BoardState = { mode: "read", filter: "", busy: false, error: "" };

function merge<T extends { id: string }>(current: T[], more: T[]) {
  return [...new Map(current.concat(more).map((item) => [item.id, item])).values()];
}

// Each visible session owns one board. A delayed response from an old account cannot repopulate it.
export class TrailBoard {
  state: BoardState = emptyBoard;
  private alive = true;
  private refreshId = 0;
  reviewList: "assigned" | "pending" | undefined;
  readonly call: TrailCall;
  readonly role: TrailRole;
  private readonly changed: (s: BoardState) => void;
  constructor(call: TrailCall, role: TrailRole, changed: (s: BoardState) => void) {
    this.call = call;
    this.role = role;
    this.changed = changed;
  }
  get scope() {
    return this.state.feed?.scope ?? "";
  }
  close() {
    this.alive = false;
    this.refreshId++;
  }
  private set(state: BoardState) {
    if (!this.alive) return;
    this.state = state;
    this.changed(state);
  }
  private patch(change: Partial<BoardState>) {
    this.set({ ...this.state, ...change });
  }
  private failure(e: unknown, committed = false) {
    const error = trailError(e);
    if (
      trailRecord(e) &&
      (e.statusCode === 401 || e.statusCode === 403 || e.code === "SCOPE_CHANGED")
    ) {
      this.set({ ...emptyBoard, error });
    } else if (trailRecord(e) && e.statusCode === 404) {
      const s = { ...this.state };
      delete s.note;
      const missing = e.missingNoteId ?? this.state.note?.id;
      if (s.feed && missing)
        s.feed = { ...s.feed, records: s.feed.records.filter((r) => r.id !== missing) };
      this.set({ ...s, mode: "read", error });
    } else this.patch({ error: committed ? savedBeforeRefresh : error });
  }
  private async run(task: (committed: () => void) => Promise<void>) {
    if (!this.alive || this.state.busy) return false;
    this.refreshId++;
    this.patch({ busy: true, error: "" });
    // A confirmed write and its follow-up read are separate operations.
    let saved = false;
    try {
      await task(() => { saved = true; });
      return this.alive;
    } catch (e) {
      this.failure(e, saved);
      return saved && this.alive;
    } finally {
      this.patch({ busy: false });
    }
  }
  private async list(filter: string, offset = 0) {
    const feed = await this.call("feed", {
      ...(this.scope ? { scope: this.scope } : {}),
      ...(filter ? { classRef: filter } : {}),
      ...(this.reviewList ? { reviewList: this.reviewList } : {}),
      offset,
    });
    if (feed.role !== this.role || (this.scope && feed.scope !== this.scope))
      throw { code: "SCOPE_CHANGED" };
    return feed;
  }
  private async read(id: string, offset = 0) {
    try {
      return await this.call("detail", { scope: this.scope, id, offset });
    } catch (e) {
      if (trailRecord(e) && e.statusCode === 404) throw { ...e, missingNoteId: id };
      throw e;
    }
  }
  private present(note: NonNullable<BoardState["note"]>) {
    const feed = this.state.feed!;
    const summary: TrailSummary = {
      id: note.id,
      classRef: note.classRef,
      className: note.className,
      day: note.day,
      version: note.version,
      publishedAt: note.publishedAt,
      updatedAt: note.updatedAt,
      excerpt: note.excerpt,
      mediaCount: note.mediaCount,
      mine: note.mine,
      liked: note.liked,
      likeCount: note.likeCount,
      commentCount: note.commentCount,
      reported: note.reported,
      ...(note.collection ? { collection: note.collection } : {}),
    };
    this.patch({
      mode: "read",
      note,
      feed: {
        ...feed,
        records: feed.records.map((item) => (item.id === note.id ? summary : item)),
      },
    });
  }
  async countRecipients(classRef: string) {
    const scope = this.scope;
    const result = await this.call("feed", { classRef, scope, checkRecipients: true });
    if (!this.alive || result.scope !== scope || scope !== this.scope || result.role !== "staff" ||
      result.recipientCount === undefined || !count(result.recipientCount)) throw new Error("接收家庭暂时无法核对");
    return result.recipientCount;
  }
  start(id = "", filter = "", reviewList?: "assigned" | "pending") {
    return this.run(async () => {
      this.reviewList = reviewList;
      const feed = await this.list(filter);
      if (!this.alive) return;
      const compose = this.role === "staff" && !!feed.classes.length && !id && !reviewList;
      this.set({ ...emptyBoard, filter, feed, busy: true, mode: compose ? "new" : "read" });
      const ref = id || (!compose && feed.records[0]?.id);
      if (ref) this.present(await this.read(ref));
    });
  }
  private async visibleFeed(filter: string, through: number, at: number) {
    // Offsets move when another device adds or removes a note. Rebuild the visible
    // prefix from current data, rather than appending to a stale first page.
    const feed = await this.list(filter);
    while (this.alive && this.refreshId === at && feed.more && feed.records.length < through) {
      const count = feed.records.length;
      const next = await this.list(filter, count);
      feed.records = merge(feed.records, next.records);
      feed.more = next.more;
      if (feed.records.length === count) break;
    }
    return feed;
  }
  more() {
    return this.run(async () => {
      const { filter, feed } = this.state;
      this.patch({ feed: await this.visibleFeed(filter, feed!.records.length + 1, this.refreshId) });
    });
  }
  open(id: string) {
    return this.run(async () => {
      this.present(await this.read(id));
    });
  }
  refreshNote() {
    return this.run(async () => {
      const note = this.state.note!;
      this.present(await this.visibleThread(note.id, note.comments.length, this.refreshId));
    });
  }
  moreComments() {
    return this.run(async () => {
      const old = this.state.note!;
      this.present(await this.visibleThread(old.id, old.comments.length + 1, this.refreshId));
    });
  }
  compose(edit = false) {
    if (
      this.role !== "staff" ||
      this.state.busy ||
      !this.state.feed?.classes.length ||
      (edit && !this.state.note?.mine)
    )
      return;
    this.refreshId++;
    const { note, ...state } = this.state;
    this.set({
      ...state,
      mode: edit ? "edit" : "new",
      error: "",
      ...(edit && note ? { note } : {}),
    });
  }
  publish(input: Omit<TrailInput["publish"], "scope">) {
    return this.run(async (committed) => {
      const { id } = await this.call("publish", { scope: this.scope, ...input });
      committed();
      if (!this.alive) return;
      this.set({ ...emptyBoard, feed: this.state.feed!, busy: true });
      const feed = await this.list("");
      this.patch({ feed });
      this.present(await this.read(id));
    });
  }
  remove() {
    return this.run(async (committed) => {
      const { id, version } = this.state.note!;
      await this.call("remove", { scope: this.scope, id, version });
      committed();
      if (!this.alive) return;
      const s = { ...this.state };
      delete s.note;
      this.set({
        ...s,
        mode: "new",
        feed: { ...s.feed!, records: s.feed!.records.filter((r) => r.id !== id) },
      });
      this.patch({ feed: await this.list(s.filter) });
    });
  }
  interact(
    action: "like" | "comment" | "edit-comment" | "remove-comment" | "report",
    data: {
      commentId?: string;
      liked?: boolean;
      text?: string;
      version?: number;
      replyTo?: string;
    },
  ) {
    return this.run(async (committed) => {
      const old = this.state.note!;
      const id = old.id;
      const body = { scope: this.scope, id, ...data };
      try {
        await this.call(action, body);
      } catch (e) {
        const target = action === "comment" ? data.replyTo : data.commentId;
        if (!target || !trailRecord(e) || e.statusCode !== 404 || !this.alive) throw e;
        // The target may have been removed by another reader. Recheck the note
        // before deciding whether the entire discussion is no longer available.
        this.present(await this.visibleThread(id, old.comments.length, this.refreshId));
        throw { code: "COMMENT_REMOVED" };
      }
      committed();
      if (!this.alive) return;
      if (action === "like" && data.liked !== undefined) {
        const liked = data.liked;
        const react = <T extends { liked: boolean; likeCount: number }>(row: T) => ({
          ...row,
          liked,
          likeCount: Math.max(0, row.likeCount + Number(liked) - Number(row.liked)),
        });
        this.present(data.commentId
          ? { ...old, comments: old.comments.map((c) => c.id === data.commentId ? react(c) : c) }
          : react(old));
      }
      const note = await this.visibleThread(
        id,
        old.comments.length + (action === "comment" ? 1 : 0),
        this.refreshId,
      );
      this.present(note);
    });
  }
  private async visibleThread(id: string, through: number, at: number) {
    const note = await this.read(id);
    // Retain pages the reader opened. A new comment must not trigger a download of the entire conversation.
    while (
      this.alive &&
      this.refreshId === at &&
      note.moreComments &&
      note.comments.length < through
    ) {
      const count = note.comments.length;
      const next = await this.read(id, count);
      note.comments = merge(note.comments, next.comments);
      note.moreComments = next.moreComments;
      if (note.comments.length === count) break;
    }
    return note;
  }
  async sync() {
    const s = this.state;
    if (!this.alive || s.busy || !s.feed) return;
    const at = ++this.refreshId;
    try {
      const feed = await this.visibleFeed(s.filter, s.feed.records.length, at);
      if (!this.alive || this.refreshId !== at) return;
      const recovered = s.error === savedBeforeRefresh || s.error === offlineMessage;
      if (s.mode !== "read") {
        if (s.feed.classes.some((old) => !feed.classes.some((c) => c.ref === old.ref)))
          throw { code: "SCOPE_CHANGED" };
        this.patch({ feed, ...(recovered ? { error: "" } : {}) });
        return;
      }
      const id = s.note?.id ?? (!s.error && this.role !== "staff" ? feed.records[0]?.id : "");
      this.patch({ feed });
      const note = id ? await this.visibleThread(id, s.note?.comments.length ?? 0, at) : null;
      if (!this.alive || this.refreshId !== at) return;
      if (note) this.present(note);
      if (recovered) this.patch({ error: "" });
    } catch (e) {
      if (this.refreshId === at) this.failure(e);
    }
  }
}
