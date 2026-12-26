"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type {
  AttendanceSlot,
  AttendanceSlotRecord,
  StaffAttendanceView,
} from "../../../../../../../packages/contracts/src/teacher-attendance";
import {
  attendanceCalendar,
  attendanceDayLabels,
  attendanceWeekdays,
  selectedAttendanceDay,
} from "../../../../../../../packages/contracts/src/teacher-attendance-calendar";
import * as React from "react";
import { teacherLeaveComponents } from "../../../../../../../packages/brand-assets/teacher-leaves";
import styles from "./attendance.module.css";

const { TeacherLeaves } = teacherLeaveComponents(React);

const names = {
  AM_IN: "上午上班",
  AM_OUT: "上午下班",
  PM_IN: "下午上班",
  PM_OUT: "下午下班",
} as const;
const states = {
  PENDING: "待打",
  NORMAL: "正常",
  LATE: "迟到",
  EARLY: "早退",
  MISSING: "缺卡",
  REVIEW: "归属待核对",
  EXEMPT: "免打",
} as const;
const decisions = { PENDING: "待审核", APPROVED: "已通过", RETURNED: "已退回" } as const;
const abnormal = (s: AttendanceSlotRecord) => ["LATE", "EARLY", "MISSING"].includes(s.status);
type Selection = { date: string; slot: AttendanceSlot; campus: string };

class LocationFailure extends Error {}

function getPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation || !window.isSecureContext) {
      reject(
        new LocationFailure("当前浏览器无法定位。请使用 HTTPS 打开网站，或改用手机浏览器、小程序打卡。"),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        reject(
          new LocationFailure(
            error.code === 1
              ? "尚未获得位置权限，请在浏览器设置中允许定位后重试。"
              : error.code === 3
                ? "定位超时，请到开阔处重试。"
                : "设备暂时无法定位，请重试或使用手机打卡。",
          ),
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  });
}

const base = "/api-local/staff/teacher-attendance";
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(base + path, {
    cache: "no-store",
    credentials: "same-origin",
    ...options,
  });
  const value = await response.json();
  if (!response.ok) {
    const message = value?.error?.message;
    const distance = value?.error?.distance_m;
    const Failure = ["OUTSIDE_RADIUS", "LOCATION_ACCURACY", "LOCATION_STALE"].includes(value?.error?.code)
      ? LocationFailure : Error;
    throw new Failure(
      (typeof message === "string" ? message : "考勤服务暂时不可用。") +
        (Number.isFinite(distance) ? " 距校区约 " + distance + " 米。" : ""),
    );
  }
  return value.data;
}

export function AttendancePanel() {
  const [month, setMonth] = useState(""),
    [tab, setTab] = useState<"today" | "records" | "leave">("today");
  const [leaveReload, setLeaveReload] = useState(0);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "leave") setTab("leave");
  }, []);
  const [view, setView] = useState<StaffAttendanceView | null>(null),
    [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(""),
    [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false),
    [onlyExceptions, setOnlyExceptions] = useState(false);
  const [locationFailed, setLocationFailed] = useState(false);
  const [recordDate, setRecordDate] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null),
    [actualTime, setActualTime] = useState(""),
    [reason, setReason] = useState("");
  const sequence = useRef(0),
    lock = useRef(false),
    mounted = useRef(false);
  const requestedMonth = tab === "records" ? month : "";
  const load = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    setLocationFailed(false);
    try {
      const data: StaffAttendanceView = await request(
        requestedMonth ? "?month=" + requestedMonth : "",
      );
      if (mounted.current && id === sequence.current) {
        setView(data);
        setFailure("");
      }
    } catch (err) {
      if (mounted.current && id === sequence.current) {
        setView(null);
        setFailure(err instanceof Error ? err.message : "无法读取考勤。");
      }
    } finally {
      if (mounted.current && id === sequence.current) setLoading(false);
    }
  }, [requestedMonth]);
  useEffect(() => {
    mounted.current = true;
    if (tab !== "leave") void load();
    function resume() {
      if (tab !== "leave" && !document.hidden && !lock.current) void load();
    }
    document.addEventListener("visibilitychange", resume);
    return () => {
      mounted.current = false;
      sequence.current++;
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load, tab]);

  async function submit(
    action: "punch" | "corrections",
    makeBody: () => Promise<unknown>,
    success: string,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setLocationFailed(false);
    setFailure("");
    setNotice(action === "punch" ? "正在获取本次打卡位置…" : "正在提交申请…");
    try {
      const body = await makeBody();
      if (!mounted.current) return;
      await request("/" + action, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (mounted.current) {
        setNotice(success);
        setSelection(null);
        setReason("");
        await load();
      }
    } catch (err) {
      if (mounted.current) {
        setLocationFailed(action === "punch" && err instanceof LocationFailure);
        setFailure(err instanceof Error ? err.message : "提交未确认，请刷新查看记录。");
        setNotice("");
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function punch() {
    if (!view?.current_slot || !view.today) return;
    const date = view.today,
      slot = view.current_slot;
    void submit(
      "punch",
      async () => {
        const location = await getPosition();
        if (
          !Number.isFinite(location.coords.accuracy) ||
          location.coords.accuracy <= 0 ||
          location.coords.accuracy > 50
        ) {
          const measured =
            Number.isFinite(location.coords.accuracy) && location.coords.accuracy > 0
              ? `设备报告精度约 ${Math.ceil(location.coords.accuracy)} 米。`
              : "";
          throw new LocationFailure(`${measured}打卡需要 50 米以内的有效定位精度，请到开阔处重试。`);
        }
        return {
          date,
          slot,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy,
          located_at: new Date(location.timestamp).toISOString(),
          source: "WEB",
        };
      },
      "本时段已打卡。",
    );
  }
  function apply(event: FormEvent) {
    event.preventDefault();
    if (!selection || !actualTime || !reason.trim()) return;
    void submit(
      "corrections",
      async () => ({
        date: selection.date,
        slot: selection.slot,
        actual_time: actualTime,
        reason: reason.trim(),
      }),
      "补卡申请已提交。",
    );
  }
  function switchTo(next: "today" | "records" | "leave") {
    setLocationFailed(false);
    setTab(next);
    setSelection(null);
    setFailure("");
    setNotice("");
    if (next === "records" && !month && view) setMonth(view.month);
  }
  function beginCorrection(date: string, s: AttendanceSlotRecord) {
    setSelection({ date, slot: s.slot, campus: s.campus_name });
    setActualTime(s.actual_time ?? "");
    setReason("");
    setNotice("");
    setFailure("");
    setLocationFailed(false);
  }
  function rows(date: string, items: readonly AttendanceSlotRecord[]) {
    return (
      <ul className={styles.rows}>
        {items.map((s) => (
          <li key={s.slot + "-" + s.campus_id}>
            <div>
              <strong>{names[s.slot]}</strong>
              <small>
                {s.campus_name} · 应打 {s.target} · 窗口 {s.open}–{s.close}
              </small>
            </div>
            <span className={abnormal(s) ? styles.warning : styles.state}>
              {states[s.status]}
              {s.actual_time ? " " + s.actual_time : ""}
              {s.source === "MANUAL" ? " · 人工补卡" : ""}
              {s.source === "MANUAL" && s.onsite_time && <small>原现场记录 {s.onsite_time}</small>}
            </span>
            {s.can_correct && s.status !== "PENDING" && (
              <button
                type="button"
                disabled={busy || loading}
                onClick={() => beginCorrection(date, s)}
              >
                {s.actual_time ? "申请纠错" : "申请补卡"}
              </button>
            )}
          </li>
        ))}
      </ul>
    );
  }

  const today = view?.days.find((d) => d.date === view.today);
  const failedSlot = locationFailed && today?.slots.find(s =>
    s.status === "PENDING" && s.can_correct && s.campus_id === view?.campus_id && s.slot === view?.current_slot);
  const upcoming = today?.slots.find(
    (s) => s.status === "PENDING" && s.campus_id === view?.campus_id,
  );
  const calendar = view && tab === "records" ? attendanceCalendar(view) : null;
  const day = calendar && view
    ? selectedAttendanceDay(calendar.days, view.today, recordDate, onlyExceptions)
    : undefined;
  return (
    <section className={styles.shell} aria-label="我的考勤">
      <div className={styles.bar}>
        <div className={styles.actions}>
          {(["today", "records", "leave"] as const).map((id) => (
            <button key={id} disabled={busy} aria-pressed={tab === id} onClick={() => switchTo(id)}>
              {id === "today" ? "今日打卡" : id === "records" ? "我的记录" : "我的请假"}
            </button>
          ))}
        </div>
        <button
          disabled={(loading && tab !== "leave") || busy}
          onClick={() => {
            if (tab === "leave") setLeaveReload(n => n + 1);
            else void load();
          }}
        >
          刷新
        </button>
      </div>
      {failure && (
        <p role="alert" className={styles.problem}>
          {failure}
        </p>
      )}
      <div role="status" aria-live="polite">
        {notice || (loading && tab !== "leave" ? "正在读取考勤…" : "")}
      </div>
      {tab === "records" && (
        <label className={styles.filter}>
          月份
          <input
            aria-label="月份"
            type="month"
            value={month || view?.month || ""}
            min="2000-01"
            max={view?.today.slice(0, 7)}
            disabled={busy}
            onChange={(e) => {
              setMonth(e.target.value);
              setRecordDate("");
              setSelection(null);
              setNotice("");
            }}
          />
        </label>
      )}
      {tab === "leave" && <TeacherLeaves reload={leaveReload} />}
      {tab !== "leave" && view && !loading && (
        <>
          {tab === "today" ? ( <>
            <section className={styles.card}>
              <h2>{view.campus_name || "当前校区"} · 今日打卡</h2>
              <p>{view.today} · 北京时间</p>
              {today?.slots.length ? (
                rows(view.today, today.slots)
              ) : (
                <p>
                  {view.enrolled_from
                    ? "今天暂无应打时段。"
                    : "尚未确认考勤排班，请联系校区管理员。"}
                </p>
              )}
            </section>
            <section className={styles.card} aria-label="现场打卡">
              {view.current_slot ? (
                <>
                  <p>
                    点击后仅获取本次位置，核对是否在校区 {view.radius_m} 米内。
                  </p>
                  <div className={styles.actions}>
                    <button className={styles.primary} disabled={busy} onClick={punch}>
                      {busy ? "正在处理…" : names[view.current_slot] + "打卡"}
                    </button>
                    {failedSlot && (
                      <button type="button" disabled={busy} onClick={() => beginCorrection(view.today, failedSlot)}>
                        申请补卡
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p>
                  {upcoming
                    ? `下一次为${names[upcoming.slot]}，${upcoming.open} 起可打。届时请刷新。`
                    : "当前没有可现场打卡的时段。"}
                </p>
              )}
            </section>
            </>
          ) : (
            <>
              <section className={styles.card}>
                <h2>{view.month} 个人考勤</h2>
                <dl className={styles.metrics}>
                  {(
                    [
                      ["应勤天数", view.summary.scheduled_days],
                      ["已打卡天数", view.summary.punched_days],
                      ["完整天数", view.summary.complete_days],
                      ["异常天数", view.summary.abnormal_days],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  截至今日应勤 {view.summary.due_days} 天，现场打卡 {view.summary.onsite_days}{" "}
                  天，人工补卡 {view.summary.manual_count} 次。迟到 {view.summary.late_count}{" "}
                  次，早退 {view.summary.early_count} 次，缺卡 {view.summary.missing_count} 次。
                </p>
              </section>
              {calendar && (
                <div className={styles.calendarLayout}>
                  <section className={styles.card} aria-label="考勤日历">
                    <div className={styles.calendarHeader}>
                      <h2>考勤日历</h2>
                      <label className={styles.calendarFilter}>
                        <input
                          type="checkbox"
                          checked={onlyExceptions}
                          disabled={busy}
                          onChange={(e) => {
                            setOnlyExceptions(e.target.checked);
                            setRecordDate("");
                            setSelection(null);
                          }}
                        />
                        仅看异常
                      </label>
                    </div>
                    <div className={styles.calendarGrid}>
                      {attendanceWeekdays.map((name) => (
                        <span key={name} className={styles.weekday}>周{name}</span>
                      ))}
                      {Array.from({ length: calendar.firstWeekday }, (_, index) => (
                        <span key={index} aria-hidden="true" />
                      ))}
                      {calendar.days.map((cell) => (
                        <button
                          type="button"
                          data-status={cell.status}
                          aria-label={cell.date + " " + attendanceDayLabels[cell.status]}
                          aria-pressed={cell.date === day?.date}
                          aria-current={cell.date === view.today ? "date" : undefined}
                          disabled={busy || (onlyExceptions && cell.status !== "abnormal")}
                          key={cell.date}
                          onClick={() => {
                            setRecordDate(cell.date);
                            setSelection(null);
                          }}
                        >
                          <span>{Number(cell.date.slice(8))}</span>
                          <small>{attendanceDayLabels[cell.status]}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className={styles.card} aria-label="班次明细">
                    <h2>班次明细</h2>
                    {day && (
                      <p role="status">{day.date} · {attendanceDayLabels[day.status]}</p>
                    )}
                    {day?.slots.length ? rows(day.date, day.slots) : (
                      <p>{onlyExceptions ? "本月暂无异常。" : "该日期暂无排班。"}</p>
                    )}
                    {day && view.corrections.filter((item) => item.date === day.date).map((item) => (
                      <small key={item.id}>{names[item.slot]} · 补卡申请{decisions[item.status]}</small>
                    ))}
                  </section>
                </div>
              )}
              <section className={styles.card}>
                <h2>补卡与纠错申请</h2>
                {view.corrections.length ? (
                  view.corrections.map((c) => (
                    <div key={c.id} className={styles.item}>
                      <strong>
                        {c.date} · {names[c.slot]} · {decisions[c.status]}
                      </strong>
                      <p>
                        申报时间 {c.actual_time} · {c.reason}
                      </p>
                      {c.review_reason && <p>处理意见：{c.review_reason}</p>}
                    </div>
                  ))
                ) : (
                  <p>本月暂无申请。</p>
                )}
              </section>
            </>
          )}
        </>
      )}
      {selection && (
        <form className={styles.card} onSubmit={apply}>
          <h2>提交补卡或纠错申请</h2>
          <p>
            {selection.campus} · {selection.date} · {names[selection.slot]}
          </p>
          <label>
            实际打卡时间
            <input
              required
              type="time"
              autoFocus
              value={actualTime}
              onChange={(e) => setActualTime(e.target.value)}
            />
          </label>
          <label>
            申请原因
            <textarea
              required
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className={styles.actions}>
            <button className={styles.primary} disabled={busy || !reason.trim() || !actualTime}>
              提交申请
            </button>
            <button type="button" disabled={busy} onClick={() => setSelection(null)}>
              取消
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
