import {
  homeworkStates,
  type WorkState,
  type HomeworkInput,
  type HomeworkBoard,
  type RosterItem,
  type HomeworkSummary,
} from "./growth-trail.ts";
export const beijingDue = (day: string, time: string) => day + "T" + time + ":00+08:00";
export const homeworkClock = (at: string) =>
  new Date(Date.parse(at) + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");
export const videoClock = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");
export type HomeworkCall = (input: HomeworkInput) => Promise<HomeworkBoard>;
export function workLabel(state: WorkState, turn: number) {
  if (state === "pending" && turn > 1) return "再次提交 · 待批阅";
  return homeworkStates[state];
}
export const waitingForTeacher = (row: RosterItem) => row.state === "pending" || row.state === "grading";
export const maySubmit = (row: RosterItem, closed: boolean) =>
  !closed && ["missing", "pending", "revise"].includes(row.state);
export function collectionLabel(c: HomeworkSummary, staff: boolean) {
  if (staff && !c.assigned) return "由其他老师批阅";
  if (staff)
    return (c.closed ? "已停止收取 · " : "") + "已交 " + c.submitted + "/" + c.total + " · 待批 " + c.waiting;
  if (c.total === 1)
    return c.corrections
      ? "待订正"
      : c.waiting
        ? "待批阅"
        : c.submitted
          ? "已完成"
          : c.closed
            ? "已停止收取"
            : "待提交";
  return (
    (c.closed ? "已停止收取 · " : "") +
    "已交 " +
    c.submitted +
    "/" +
    c.total +
    (c.corrections ? " · 待订正 " + c.corrections : "")
  );
}

import { blankFeedback, validFeedback, trailRecord, type Feedback, type WorkMark } from "./growth-trail.ts";
import { trailError } from "./growth-trail-client.ts";
type Context = { id: string; scope: string; role: "staff" | "parent" };
type Target = { slot: string; version: number };
type Send = { confirmed: true; request: string };
export type DeskAction =
  | { op: "begin" | "unlock" | "seen" }
  | ({ op: "withdraw"; reason: string } & Send)
  | ({ op: "grade"; review: Feedback } & Send)
  | ({ op: "submit"; files: string[]; message: string; authorized: true } & Send)
  | ({ op: "handoff"; reviewer: string } & Send)
  | ({ op: "close" } & Send)
  | ({ op: "supplement"; text: string } & Send);
export const rosterFilters = ["全部", "待批阅", "待订正", "未提交", "已完成", "未关联", "已免交"] as const;
export type RosterFilter = (typeof rosterFilters)[number];
export function rosterList(rows: RosterItem[], filter: RosterFilter) {
  return rows.filter(
    (r) =>
      filter === "全部" ||
      (filter === "待批阅"
        ? waitingForTeacher(r)
        : filter === "未提交"
          ? r.state === "missing"
          : homeworkStates[r.state] === filter),
  );
}
export const boardCounts = (rows: RosterItem[]) => {
  const active = rows.filter((r) => !["exempt", "unbound"].includes(r.state));
  return (
    "应交 " +
    active.length +
    " 人 · 已交 " +
    active.filter((r) => r.turn > 0).length +
    " 人 · 待批 " +
    active.filter(waitingForTeacher).length +
    " 人"
  );
};
// One session per visible assignment. All writes, including automatic saves, use
// the exact revision the teacher saw. Never retry a conflict against a newer turn.
export class ReviewDesk {
  data: HomeworkBoard | undefined;
  feedback: Feedback = blankFeedback();
  busy = false;
  dirty = false;
  saving = false;
  error = "";
  notice = "";
  stale = false;
  preview = false;
  private alive = true;
  private sequence = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private savingTask: Promise<boolean> | undefined;
  private undoStack: WorkMark[][] = [];
  private redoStack: WorkMark[][] = [];
  readonly base: { scope: string; id: string };
  readonly role: Context["role"];
  private readonly request: HomeworkCall;
  private readonly render: () => void;

  constructor({ id, scope, role }: Context, request: HomeworkCall, render: () => void) {
    this.base = { id, scope };
    this.role = role;
    this.request = request;
    this.render = render;
  }
  private refresh() {
    if (this.alive) this.render();
  }
  get row() {
    return this.data?.rows.find((r) => r.slot === this.data?.work?.slot);
  }
  get latest() {
    return this.data?.work?.history[0];
  }
  get editing() {
    return this.role === "staff" && this.row?.state === "grading" && !this.stale;
  }
  get next() {
    return this.data?.rows.find((r) => r.slot !== this.row?.slot && waitingForTeacher(r));
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  get target(): Target {
    const r = this.row;
    if (!r) throw new Error("未选中学生");
    return { slot: r.slot, version: r.version };
  }
  private failed(e: unknown) {
    if (!this.alive) return;
    this.notice = "";
    this.error = trailError(e);
    if (trailRecord(e)) {
      if ([401, 403, 404].includes(Number(e.statusCode)) || e.code === "SCOPE_CHANGED") {
        this.data = undefined;
        this.reset();
      } else if (e.statusCode === 409 || e.code === "WORK_CHANGED") {
        this.stale = true;
        this.preview = false;
      }
    }
  }
  private reset() {
    clearTimeout(this.timer);
    this.feedback = this.data?.work?.draft ?? blankFeedback();
    this.dirty = false;
    this.stale = false;
    this.preview = false;
    this.undoStack = [];
    this.redoStack = [];
  }
  private async call(q: HomeworkInput) {
    const result = await this.request(q);
    if (result.id !== this.base.id || result.scope !== this.base.scope || result.role !== this.role)
      throw { code: "SCOPE_CHANGED" };
    if ("slot" in q && q.slot && result.work?.slot !== q.slot) throw { code: "WORK_CHANGED" };
    return result;
  }
  async open(slot?: string, event?: string, force = false) {
    if (!this.alive || this.busy) return false;
    if (!force && this.stale && this.dirty) return false;
    if (!force && this.dirty && !(await this.flush())) return false;
    if (!this.alive || this.busy || this.saving) return false;
    const seq = ++this.sequence;
    this.busy = true;
    this.error = "";
    this.notice = "";
    this.refresh();
    try {
      let data = await this.call({ ...this.base, op: "board", ...(slot ? { slot } : {}) });
      if (!this.alive || seq !== this.sequence) return false;
      if (this.role === "parent" && !slot) {
        const single = event
          ? data.rows.find((r) => r.event === event)
          : data.rows.length === 1
            ? data.rows[0]
            : undefined;
        if (single) data = await this.call({ ...this.base, op: "board", slot: single.slot });
      }
      if (!this.alive || seq !== this.sequence) return false;
      if (
        this.role === "parent" &&
        event &&
        !slot &&
        !data.rows.some((r) => r.slot === data.work?.slot && r.event === event)
      ) {
        delete data.work;
        this.error = "这条批阅已撤回或有更新，请选择孩子查看当前作业。";
      }
      this.data = data;
      this.reset();
      return true;
    } catch (e) {
      if (this.alive && seq === this.sequence) this.failed(e);
      return false;
    } finally {
      if (this.alive && seq === this.sequence) {
        this.busy = false;
        this.refresh();
      }
    }
  }
  async recheck() {
    if (!this.data || !this.alive || this.busy || this.saving) return;
    const previous = this.data,
      seq = this.sequence,
      slot = this.row?.slot;
    try {
      const result = await this.call({ ...this.base, op: "board", ...(slot ? { slot } : {}) });
      if (!this.alive || this.busy || this.saving || this.data !== previous || seq !== this.sequence) return;
      if (this.stale) return;
      if (slot && result.rows.find((r) => r.slot === slot)?.version !== this.row?.version) {
        clearTimeout(this.timer);
        if (!this.dirty) {
          delete result.work;
          this.data = result;
          this.reset();
        }
        this.stale = true;
        this.preview = false;
        this.error = this.dirty
          ? "另一台设备已修改这份作业，本页批注尚未保存。请先核对，再重新读取。"
          : "这份作业有更新，请重新选择学生。";
      } else {
        this.data = {
          ...result,
          ...(previous.work && result.work
            ? { work: { ...result.work, history: previous.work.history, more: previous.work.more } }
            : {}),
        };
      }
      this.refresh();
    } catch (e) {
      if (this.alive && this.data === previous && seq === this.sequence) {
        this.failed(e);
        this.refresh();
      }
    }
  }
  async history() {
    const w = this.data?.work;
    if (!w?.more || this.busy || !this.alive || !(await this.flush())) return;
    const { slot, version } = this.target;
    this.busy = true;
    this.refresh();
    try {
      const data = await this.call({
        ...this.base,
        op: "board",
        slot,
        before: w.history[w.history.length - 1]!.turn,
      });
      if (!this.alive) return;
      if (!data.work || data.rows.find((r) => r.slot === slot)?.version !== version)
        throw { code: "WORK_CHANGED" };
      this.data = {
        ...data,
        work: { ...w, history: [...w.history, ...data.work.history], more: data.work.more },
      };
    } catch (e) {
      this.failed(e);
    } finally {
      this.busy = false;
      this.refresh();
    }
  }
  edit(feedback: Feedback, track = true) {
    if (!this.alive || this.busy || !this.editing || this.preview) return;
    if (!validFeedback(feedback, false)) {
      this.error = "批注太多或格式不正确，请精简后再保存。";
      this.refresh();
      return;
    }
    if (track && feedback.marks !== this.feedback.marks) {
      this.undoStack = [...this.undoStack.slice(-29), this.feedback.marks];
      this.redoStack = [];
    }
    this.feedback = feedback;
    this.dirty = true;
    this.error = "";
    this.notice = "";
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 750);
    this.refresh();
  }
  marks(marks: WorkMark[]) {
    if (marks !== this.feedback.marks) this.edit({ ...this.feedback, marks });
  }
  undo(redo = false) {
    const marks = (redo ? this.redoStack : this.undoStack).pop();
    if (!marks) return;
    (redo ? this.undoStack : this.redoStack).push(this.feedback.marks);
    this.edit({ ...this.feedback, marks }, false);
  }
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.savingTask) return this.savingTask;
    if (!this.alive || this.stale) return Promise.resolve(false);
    if (!this.dirty) return Promise.resolve(true);
    this.savingTask = this.saveChanges().finally(() => {
      this.savingTask = undefined;
      this.saving = false;
      this.refresh();
    });
    return this.savingTask;
  }
  private async saveChanges() {
    this.saving = true;
    this.refresh();
    try {
      while (this.alive && this.dirty && this.editing) {
        const review = this.feedback;
        const result = await this.call({ ...this.base, op: "save", ...this.target, review });
        if (!this.alive) return false;
        this.data = result;
        if (this.feedback === review) {
          this.dirty = false;
          this.notice = "草稿已保存";
          this.error = "";
        }
      }
      return this.alive && !this.dirty;
    } catch (e) {
      this.failed(e);
      return false;
    }
  }
  async showPreview() {
    const revise = this.feedback.outcome === "revise";
    if (revise && this.data?.closed) {
      this.error = "已停止收取，不能要求订正。请改为已完成后发布。";
      this.refresh();
      return false;
    }
    if (!validFeedback(this.feedback)) {
      this.error = revise ? "请写明需要订正的内容。" : "请添加图片批注、视频评语或总评。";
      this.refresh();
      return false;
    }
    if (!(await this.flush()) || !this.alive) return false;
    this.preview = true;
    this.refresh();
    return true;
  }
  backToEdit() {
    this.preview = false;
    this.refresh();
  }
  async publish(request: string) {
    if (!this.preview || !this.editing || !validFeedback(this.feedback)) return false;
    return this.act({ op: "grade", review: this.feedback, confirmed: true, request });
  }
  async act(action: DeskAction) {
    const reading = action.op === "seen" ? this.row : undefined;
    if (this.busy || !this.alive || !(await this.flush()) || !this.data || this.busy || !this.alive)
      return false;
    if (
      action.op === "seen" &&
      (!reading?.event ||
        reading.event !== this.row?.event ||
        reading.read ||
        reading.slot !== this.row?.slot)
    )
      return false;
    this.busy = true;
    this.notice = "";
    this.error = "";
    this.refresh();
    try {
      const management = action.op === "close" || action.op === "handoff" || action.op === "supplement";
      const q = management
        ? { ...this.base, version: this.data.version, ...action }
        : { ...this.base, ...this.target, ...action };
      const data = await this.call(q as HomeworkInput);
      if (!this.alive) return false;
      this.data = data;
      this.reset();
      if (action.op === "grade") this.notice = "批阅已发布，家长可从学园消息查看。";
      if (action.op === "submit") this.notice = "作业已提交，等待老师批阅。";
      if (action.op === "withdraw") this.notice = "已撤回，请修改并重新发布。";
      if (action.op === "handoff") this.notice = "已交接给所选老师。";
      if (action.op === "close") this.notice = "已停止收取，仍可批阅已交作业。";
      if (action.op === "supplement") this.notice = "已添加补充说明。";
      return true;
    } catch (e) {
      this.failed(e);
      return false;
    } finally {
      this.busy = false;
      this.refresh();
    }
  }
  close() {
    this.alive = false;
    this.sequence++;
    this.data = undefined;
    this.reset();
  }
}
