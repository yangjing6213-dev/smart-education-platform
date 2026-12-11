"use client";

import { useEffect, useState } from "react";
import { staffAttendanceSummary } from "../../../../../../../packages/contracts/src/teacher-attendance-calendar";
import { readStaffAttendance } from "../../../../../../../packages/contracts/src/teacher-attendance-view";
import styles from "./staff-workbench.module.css";

type Summary = ReturnType<typeof staffAttendanceSummary>;

export function StaffAttendanceSummary() {
  const [summary, setSummary] = useState<Summary>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let pending: AbortController | undefined;
    async function load() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch("/api-local/staff/teacher-attendance", {
          signal: controller.signal, cache: "no-store", credentials: "same-origin",
        });
        if (!response.ok) throw new Error();
        const view = readStaffAttendance((await response.json()).data);
        if (!view) throw new Error();
        if (!controller.signal.aborted) {
          setSummary(staffAttendanceSummary(view));
          setUnavailable(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSummary(undefined);
          setUnavailable(true);
        }
      }
    }
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    return () => {
      pending?.abort();
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
    };
  }, []);

  return (
    <section className={styles.attendanceSummary} aria-labelledby="staff-attendance-summary">
      <h3 id="staff-attendance-summary">我的排班与打卡</h3>
      {!summary ? <p role="status">{unavailable ? "考勤暂时无法读取，可进入「考勤打卡」重试。" : "正在读取考勤…"}</p> : <>
        <p>{summary.campus} · 本月排班 {summary.scheduledDays} 天 · 已打卡 {summary.punchedDays} 天</p>
        {summary.rows.length ? <ul>{summary.rows.map(slot => (
          <li key={slot.id}><span>{slot.name} · {slot.target}</span><strong>{slot.result}</strong></li>
        ))}</ul> : <p>今日未排班{summary.nextDate && " · 下次排班 " + summary.nextDate}</p>}
      </>}
    </section>
  );
}
