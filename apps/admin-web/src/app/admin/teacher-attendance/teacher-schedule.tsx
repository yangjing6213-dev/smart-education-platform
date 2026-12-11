"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { readAdminAttendance } from "../../../../../../packages/contracts/src/teacher-attendance-view";
import { teacherScheduleLabel } from "../../../../../../packages/contracts/src/teacher-attendance-calendar";
import type {
  AdminAttendanceView, TeacherCalendarDayChange, TeacherCalendarMode,
} from "../../../../../../packages/contracts/src/teacher-attendance";
import { assertSaved, attendanceRequest, beijingMonth, weekNames } from "./attendance-client";
import styles from "./attendance.module.css";

function monthDates(month: string) {
  const [year, mm] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year!, mm!, 0)).getUTCDate();
  return Array.from({ length: days }, (_, day) => month + "-" + String(day + 1).padStart(2, "0"));
}
function dayOf(date: string) {
  return new Date(date + "T00:00:00Z").getUTCDay() || 7;
}

export function TeacherSchedule() {
  const [month, setMonth] = useState(beijingMonth);
  const [view, setView] = useState<AdminAttendanceView>();
  const [teacherId, setTeacherId] = useState("");
  const [changes, setChanges] = useState<Record<string, TeacherCalendarMode>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const saving = useRef(false);
  const [refresh, reload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setView(undefined);
    void attendanceRequest("?month=" + month, undefined, controller.signal)
      .then(raw => {
        if (controller.signal.aborted) return;
        const loaded = readAdminAttendance(raw);
        setView(loaded);
        setTeacherId(id => loaded.teachers.some(teacher => teacher.id === id) ? id : loaded.teachers[0]?.id ?? "");
        setChanges({});
      })
      .catch(error => {
        if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : "排班暂时无法读取。");
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [month, refresh]);

  const teacher = view?.teachers.find(person => person.id === teacherId);
  const dates = useMemo(() => monthDates(month), [month]);
  const items = dates.map(date => {
    const rule = view?.rules.find(record => record.effective_date <= date);
    const exception = view?.exceptions.find(row => row.teacher_id === teacherId && row.date === date);
    const campusException = view?.exceptions.find(row => row.teacher_id === null && row.date === date);
    const eligible = !!teacher?.start_date && teacher.start_date <= date &&
      !!rule && rule.enabled !== false && rule.slots.some(slot => slot.enabled);
    const usual = eligible && (campusException
      ? campusException.slots.length > 0 : !!rule?.weekdays.includes(dayOf(date)));
    const current = eligible && (exception?.schedule_override === "WORK" ? true
      : exception?.schedule_override === "REST" ? false
      : exception && exception.schedule_override !== "DEFAULT" ? exception.slots.length > 0 : usual);
    const isPast = !!view && date <= view.today;
    const attended = isPast && !!view?.days.find(row => row.teacher_id === teacherId && row.date === date)
      ?.slots.some(slot => slot.campus_id === view.campus_id && slot.status !== "EXEMPT");
    const mode = changes[date];
    const checked = isPast ? attended : mode === "WORK" ? true : mode === "REST" ? false : mode === "DEFAULT" ? usual : current;
    const label = teacherScheduleLabel(checked, isPast, eligible, rule?.weekdays.includes(dayOf(date)) ?? dayOf(date) <= 5);
    return { date, usual, current, checked, label, editable: eligible && !isPast, exception };
  });
  const pending = Object.keys(changes).length;
  const abandon = () => pending === 0 || window.confirm("放弃未保存的排班修改？");

  async function save() {
    if (!view || !teacher || saving.current || !pending ||
      !window.confirm("保存 " + teacher.name + "本月的 " + pending + " 天排班修改？")) return;
    const values: TeacherCalendarDayChange[] = items
      .filter(item => item.editable && changes[item.date])
      .map(item => ({ date: item.date, mode: changes[item.date]!, revision: item.exception?.revision ?? null }));
    if (values.length !== pending) {
      setNotice("有日期的状态已变化，请刷新后重试。");
      return;
    }
    saving.current = true;
    setBusy(true);
    setNotice("");
    try {
      assertSaved(await attendanceRequest("/exceptions", {
        action: "SAVE_SCHEDULE", campus_id: view.campus_id, teacher_id: teacher.id, month, changes: values,
      }));
      setNotice("老师排班已保存。");
      reload(n => n + 1);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "保存未完成，请刷新后重试。");
      setBusy(false);
    } finally {
      saving.current = false;
    }
  }

  return (
    <div className={styles.layout} data-teacher-schedule>
      <header data-page-hero>
        <h1>老师排班</h1>
        <p>选择老师和月份，勾选需要上班的日期。未单独调整的日期按校区工作日和节假日设置排班。</p>
        <Link className="workspace-button" href="/admin/teacher-attendance" prefetch={false}>返回考勤管理</Link>
      </header>
      <section className="workspace-card" aria-label="老师排班日历" aria-busy={busy}>
        <div className={styles.toolbar}>
          <label>老师<select value={teacherId} disabled={busy || !view?.teachers.length} onChange={event => {
            if (abandon()) { setTeacherId(event.target.value); setChanges({}); }
          }}>
            {!view?.teachers.length && <option value="">暂无可排班老师</option>}
            {view?.teachers.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
          <label>月份<input type="month" min="2000-01" max="2099-12" value={month} disabled={busy}
            onChange={event => { if (/^20\d\d-(?:0[1-9]|1[0-2])$/u.test(event.target.value) && abandon()) setMonth(event.target.value); }}
          /></label>
          <button type="button" disabled={busy} onClick={() => {
            if (abandon()) { setNotice(""); reload(n => n + 1); }
          }}>刷新</button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {view && teacher && <>
          <div className={styles.ruleCardHeader}>
            <h2>{teacher.name} · {month}</h2>
            <span>{view.campus_name} · {items.filter(item => item.checked).length} 个工作日</span>
          </div>
          <div className={styles.scheduleGrid}>
            {weekNames.slice(1).map(label => <span className={styles.weekLabel} key={label}>{label}</span>)}
            {Array.from({ length: dayOf(dates[0]!) - 1 }, (_, index) => <span key={"blank-" + index} aria-hidden="true" />)}
            {items.map(item => <label className={styles.scheduleDay} key={item.date} data-working={item.checked}>
              <span>{Number(item.date.slice(-2))}</span>
              <input type="checkbox" aria-label={item.date + "上班"} checked={item.checked} disabled={busy || !item.editable}
                onChange={event => {
                  const checked = event.target.checked;
                  setChanges(previous => {
                    const next = { ...previous };
                    if (checked === item.current) delete next[item.date];
                    else next[item.date] = checked ? "WORK" : "REST";
                    return next;
                  });
                }} />
              <small>{item.label}</small>
            </label>)}
          </div>
          <div className="workspace-actions">
            <button type="button" disabled={busy || !items.some(item => item.editable && (item.exception || changes[item.date]))}
              onClick={() => setChanges(Object.fromEntries(items.filter(item => item.editable && item.exception &&
                item.exception.schedule_override !== "DEFAULT").map(item => [item.date, "DEFAULT"])))}>
              恢复本月默认排班
            </button>
            <button className="workspace-primary" disabled={busy || pending === 0} type="button" onClick={() => void save()}>
              保存排班{pending ? "（" + pending + " 天）" : ""}
            </button>
          </div>
          <p>已过去的日期和当天只供查看。请先为校区设置有效考勤规则，才能调整未来排班。</p>
        </>}
      </section>
    </div>
  );
}
