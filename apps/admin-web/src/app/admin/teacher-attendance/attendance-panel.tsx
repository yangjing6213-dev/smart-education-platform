"use client";

import Link from "next/link";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  summarizeAttendanceDays,
  type AdminAttendanceView,
} from "../../../../../../packages/contracts/src/teacher-attendance";
import { AttendanceRules } from "./attendance-rules";
import {
  assertSaved,
  attendanceRequest,
  beijingMonth,
  loadAttendance,
  slotNames,
  sourceNames,
  stateNames,
  type AttendanceDay,
  type AttendanceSlotRow,
} from "./attendance-client";
import * as React from "react";
import { teacherLeaveComponents } from "../../../../../../packages/brand-assets/teacher-leaves";
import styles from "./attendance.module.css";

const { TeacherLeaves } = teacherLeaveComponents(React);

type Summary = AdminAttendanceView["summary"];
const tabs = ["今日概况", "校区月报", "异常审核", "请假审批", "考勤规则"] as const;
const numbers: [keyof Summary, string][] = [
  ["scheduled_days", "全月应勤人日"],
  ["due_days", "截至今日应勤人日"],
  ["punched_days", "已打卡人日"],
  ["onsite_days", "现场打卡人日"],
  ["complete_days", "完整打卡人日"],
  ["abnormal_days", "异常人日"],
  ["late_count", "迟到次数"],
  ["early_count", "早退次数"],
  ["missing_count", "缺卡次数"],
  ["manual_count", "人工补卡次数"],
];

function SummaryGrid({ summary, personal = false }: { summary: Summary; personal?: boolean }) {
  return (
    <dl className={styles.metrics} aria-label={personal ? "所选老师月度统计" : "校区月度统计"}>
      {numbers.map(([key, label]) => (
        <div key={key}>
          <dt>{personal ? label.replace("人日", "天数") : label}</dt>
          <dd>{summary[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

function SlotList({ slots }: { slots: AttendanceSlotRow[] }) {
  return (
    <ul className={styles.slotList}>
      {slots.map((record) => (
        <li key={record.slot + record.campus_id}>
          <strong>{slotNames[record.slot]}</strong>
          <span>
            {record.target} · {record.campus_name}
          </span>
          <span className={styles.badge} data-state={record.status}>
            {stateNames[record.status]}
          </span>
          {record.actual_time && (
            <span>
              实打 {record.actual_time} · {record.source && sourceNames[record.source]}
            </span>
          )}
          {record.source === "MANUAL" && record.onsite_time && (
            <span>
              原现场打卡 {record.onsite_time}
              {record.onsite_source && " · " + sourceNames[record.onsite_source]}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function DayList({ days }: { days: AttendanceDay[] }) {
  return (
    <div>
      {days.length ? (
        days.map((day) => (
          <details className={styles.detail} key={day.teacher_id + day.date}>
            <summary>
              {day.teacher_name} · {day.date}{" "}
              <span>
                {day.slots.filter((s) => s.actual_time).length}/
                {day.slots.filter((s) => s.status !== "EXEMPT").length} 次已打卡
              </span>
            </summary>
            <SlotList slots={day.slots} />
          </details>
        ))
      ) : (
        <p>当前条件下没有排班记录。</p>
      )}
    </div>
  );
}

function Today({ view }: { view: AdminAttendanceView }) {
  const campusDays = view.days.map((day) => ({
    ...day, slots: day.slots.filter((slot) => slot.campus_id === view.campus_id),
  })).filter((day) => day.slots.length > 0);
  const days = campusDays.filter((day) => day.date === view.today);
  const people = (matches: (slots: AttendanceSlotRow[]) => boolean) =>
    new Set(days.filter((d) => matches(d.slots)).map((d) => d.teacher_id)).size;
  return (
    <>
      <section className="workspace-card">
        <h2>{view.campus_name}今日考勤</h2>
        <p>{view.today} · 北京时间</p>
        <dl className={styles.metrics}>
          {[
            ["应打老师", people((slots) => slots.some((s) => s.status !== "EXEMPT"))],
            ["已打老师", people((slots) => slots.some((s) => s.actual_time !== null))],
            ["有到期缺卡的老师", people((slots) => slots.some((s) => s.status === "MISSING"))],
          ].map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value} 人</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="workspace-card">
        <h2>在岗老师考勤</h2>
        {view.teachers.length ? (
          <div className="workspace-table-scroll">
            <table className="workspace-table">
              <thead><tr><th scope="col">老师</th><th scope="col">今日班次</th><th scope="col">本月打卡</th><th scope="col">本月异常</th></tr></thead>
              <tbody>{view.teachers.map((teacher) => {
                const teacherDays = campusDays.filter((day) => day.teacher_id === teacher.id);
                const today = teacherDays.find((day) => day.date === view.today);
                const month = summarizeAttendanceDays(teacherDays, view.today);
                return (
                  <tr key={teacher.id}>
                    <th scope="row">{teacher.name}</th>
                    <td data-label="今日班次">{today ? <SlotList slots={today.slots} /> : teacher.start_date ? "今日无班次" : "尚未启用考勤"}</td>
                    <td data-label="本月打卡">{month.punched_days} 天</td>
                    <td data-label="本月异常">{month.abnormal_days} 天</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <p>当前校区暂无在岗老师。</p>}
      </section>
    </>
  );
}

function Monthly({ view }: { view: AdminAttendanceView }) {
  const [campus, setCampus] = useState("");
  const [teacher, setTeacher] = useState("");
  const [status, setStatus] = useState("");
  const summary = campus
    ? view.campus_reports.find((item) => item.campus_id === campus)?.summary
    : view.summary;
  const days = view.days
    .map((d) => ({
      ...d,
      slots: campus ? d.slots.filter((s) => s.campus_id === campus) : d.slots,
    }))
    .filter((d) => d.slots.length > 0);
  const teachers = [...new Map(days.map((d) => [d.teacher_id, d.teacher_name])).entries()];
  const teacherDays = teacher ? days.filter((day) => day.teacher_id === teacher) : days;
  const filtered = teacherDays
    .filter((d) => !status || d.slots.some((s) => s.status === status))
    .sort(
      (a, b) => b.date.localeCompare(a.date) || a.teacher_name.localeCompare(b.teacher_name, "zh"),
    );
  return (
    <>
      <section className="workspace-card">
        <div className="workspace-card-heading">
          <h2>校区月报</h2>
          <label>
            统计校区
            <select
              aria-label="统计校区"
              value={campus}
              onChange={(e) => {
                setCampus(e.target.value);
                setTeacher("");
              }}
            >
              <option value="">全部授权校区</option>
              {view.campus_reports.map((item) => (
                <option key={item.campus_id} value={item.campus_id}>
                  {item.campus_name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {summary && <SummaryGrid summary={summary} />}
        <p>同一老师同一天计一个人日。完整打卡仍可能含迟到或早退。</p>
      </section>
      <section className="workspace-card">
        <h2>按校区查看</h2>
        {!view.campus_reports.length ? (
          <p>当前没有可统计的校区。</p>
        ) : (
          <div className="workspace-table-scroll">
            <table className="workspace-table">
              <thead>
                <tr>
                  {["校区", "应勤人日", "已打卡人日", "完整人日", "异常人日"].map((v) => (
                    <th scope="col" key={v}>
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.campus_reports.map((item) => (
                  <tr key={item.campus_id}>
                    <th scope="row" data-label="校区">
                      <button
                        type="button"
                        onClick={() => {
                          setCampus(item.campus_id);
                          setTeacher("");
                        }}
                      >
                        {item.campus_name}
                      </button>
                    </th>
                    <td data-label="应勤人日">{item.summary.scheduled_days}</td>
                    <td data-label="已打卡人日">{item.summary.punched_days}</td>
                    <td data-label="完整人日">{item.summary.complete_days}</td>
                    <td data-label="异常人日">{item.summary.abnormal_days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="workspace-card">
        <h2>老师每日明细</h2>
        <div className={styles.inline}>
          <label>
            老师
            <select aria-label="老师" value={teacher} onChange={(e) => setTeacher(e.target.value)}>
              <option value="">全部老师</option>
              {teachers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            时段状态
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">所有状态</option>
              {Object.entries(stateNames).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {teacher && (
          <>
            <h3>{teachers.find(([id]) => id === teacher)?.[1]}月度统计</h3>
            <SummaryGrid summary={summarizeAttendanceDays(teacherDays, view.today)} personal />
          </>
        )}
        <DayList days={filtered} />
      </section>
    </>
  );
}

export type SaveAction = (
  path: string,
  body: object,
  message: string,
  calendarMonth?: string,
) => Promise<void>;

function Reviews({
  view,
  save,
  busy,
}: {
  view: AdminAttendanceView;
  save: SaveAction;
  busy: boolean;
}) {
  const [filter, setFilter] = useState("PENDING");
  const requests = view.corrections.filter((item) => !filter || item.status === filter);
  const labels = { PENDING: "待审核", APPROVED: "已通过", RETURNED: "已退回" };
  async function review(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const form = e.currentTarget,
      values = new FormData(form);
    const reason = String(values.get("reason") || "").trim();
    if (!reason) {
      const input = form.elements.namedItem("reason") as HTMLInputElement;
      input.setCustomValidity("请填写处理原因。");
      input.reportValidity();
      return;
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (!submitter || !["APPROVED", "RETURNED"].includes(submitter.value)) return;
    await save(
      "/corrections/" + encodeURIComponent(id) + "/review",
      { decision: submitter.value, reason },
      "复核结果已保存，月报已更新。",
    );
  }
  return (
    <section className="workspace-card">
      <div className="workspace-card-heading">
        <h2>{view.campus_name}补卡与纠错</h2>
        <label>
          处理状态
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">全部</option>
            {Object.entries(labels).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!requests.length && <p>所选月份和状态下没有申请。</p>}
      {requests.map((item) => {
        const day = view.days.find((d) => d.date === item.date && d.teacher_id === item.teacher_id);
        const slot = day?.slots.find((s) => s.slot === item.slot && s.campus_id === item.campus_id);
        return (
          <article className={styles.request} key={item.id}>
            <h3>
              {item.teacher_name} · {item.date} · {slotNames[item.slot]}
            </h3>
            <p>
              <strong>{labels[item.status]}</strong> 申报实打时间 {item.actual_time}
            </p>
            {slot && (
              <p>
                应打 {slot.target} · 可打 {slot.open}–{slot.close} · 当前记录{" "}
                {stateNames[slot.status]}
                {slot.actual_time ? " " + slot.actual_time : ""}
              </p>
            )}
            <p>申请原因 {item.reason}</p>
            {slot?.source === "MANUAL" && slot.onsite_time && (
              <p>
                原现场打卡 {slot.onsite_time}
                {slot.onsite_source && " · " + sourceNames[slot.onsite_source]}
              </p>
            )}
            {item.review_reason && <p>处理意见 {item.review_reason}</p>}
            {item.can_review && item.status === "PENDING" && (
              <form onSubmit={(e) => void review(e, item.id)}>
                <label>
                  处理原因
                  <input
                    name="reason"
                    maxLength={240}
                    required
                    onInput={(e) => e.currentTarget.setCustomValidity("")}
                  />
                </label>
                <div className="workspace-actions">
                  <button
                    className="workspace-primary"
                    type="submit"
                    value="APPROVED"
                    disabled={busy}
                  >
                    通过申请
                  </button>
                  <button data-action-kind="secondary" type="submit" value="RETURNED" disabled={busy}>
                    退回申请
                  </button>
                </div>
              </form>
            )}
          </article>
        );
      })}
    </section>
  );
}

export function AttendancePanel() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("今日概况");
  const [month, setMonth] = useState(() => beijingMonth());
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");
  const [response, setResponse] = useState<{
    key: string;
    view?: AdminAttendanceView;
    error?: string;
  }>();
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "leave") setTab("请假审批");
  }, []);
  const leaveTab = tab === "请假审批";
  const withMonth = tab !== "今日概况" && !leaveTab;
  const selectedMonth = withMonth ? month : beijingMonth();
  const all = tab === "校区月报";
  const key = selectedMonth + ":" + all + ":" + reload;
  useEffect(() => {
    if (leaveTab) return;
    const controller = new AbortController();
    void loadAttendance(selectedMonth, all, controller.signal)
      .then((view) => {
        if (!controller.signal.aborted) setResponse({ key, view });
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setResponse({ key, error: e instanceof Error ? e.message : "读取失败，请重试。" });
      });
    return () => controller.abort();
  }, [selectedMonth, all, key, leaveTab]);

  const save: SaveAction = async (path, body, message, calendarMonth) => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setNotice("");
    try {
      assertSaved(await attendanceRequest(path, body));
      if (calendarMonth) setMonth(calendarMonth);
      setNotice(message);
      setReload((n) => n + 1);
    } catch (e) {
      if (path === "/rules" && (e as { status?: number })?.status === 409) {
        setNotice("考勤规则已变化。当前草稿仍保留，请核对最新规则。");
        try {
          const view = await loadAttendance(selectedMonth, all, AbortSignal.timeout(8000));
          setResponse(previous => previous?.key === key ? { key, view } : previous);
        } catch {
          setNotice("保存冲突，草稿仍保留。暂时无法读取最新规则，请稍后重试。");
        }
      } else setNotice(e instanceof Error ? e.message : "操作未完成，请刷新后重试。");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };
  const loaded = response?.key === key ? response : undefined;
  return (
    <div
      className={styles.layout}
      data-teacher-attendance-state={loaded?.view ? "READY" : loaded?.error ? "ERROR" : "LOADING"}
    >
      <section className="workspace-card">
        <div className={styles.toolbar}>
          <nav aria-label="考勤管理页面" className={styles.tabs}>
            {tabs.map((name) => (
              <button
                type="button"
                aria-pressed={name === tab}
                key={name}
                disabled={saving}
                onClick={() => {
                  if (leaveTab && name !== tab) setReload(n => n + 1);
                  setTab(name);
                  setNotice("");
                }}
              >
                {name}
              </button>
            ))}
            <Link className="workspace-button" href="/admin/teacher-attendance/schedule" prefetch={false}>老师排班</Link>
          </nav>
          {withMonth && (
            <label>
              {tab === "考勤规则" ? "日历例外月份" : "月份"}
              <input
                type="month"
                value={month}
                min="2000-01"
                max="2099-12"
                disabled={saving}
                onChange={(e) => {
                  if (/^20\d{2}-(?:0[1-9]|1[0-2])$/u.test(e.target.value)) setMonth(e.target.value);
                }}
              />
            </label>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setNotice("");
              setReload((n) => n + 1);
            }}
          >
            刷新
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
      </section>
      {leaveTab ? <TeacherLeaves manager reload={reload} /> : !loaded?.view ? (
        <section className="workspace-card" role={loaded?.error ? "alert" : "status"}>
          {loaded?.error || "正在读取考勤…"}
        </section>
      ) : tab === "今日概况" ? (
        <Today view={loaded.view} />
      ) : tab === "校区月报" ? (
        <Monthly key={key} view={loaded.view} />
      ) : tab === "异常审核" ? (
        <Reviews view={loaded.view} save={save} busy={saving} />
      ) : (
        <AttendanceRules view={loaded.view} save={save} busy={saving} />
      )}
    </div>
  );
}
