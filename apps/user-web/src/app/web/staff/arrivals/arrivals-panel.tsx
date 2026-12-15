"use client";
import { useEffect, useRef, useState } from "react";
import {
  parseAttendanceStaffList,
  parseDirectoryPayload,
  type AttendanceStaffProjection,
  type DirectoryStudent,
} from "@student-care/contracts";
import { useOrganizationBrand } from "../../../organization/context-panel";
import { DirectionIcon } from "../../direction-icon";
import { beijingDate, schoolDayLabel } from "../business-date";
import { useWebsiteIdentity } from "../../website-session-context";
import { callDirectory } from "../../directory-panel";
import styles from "./arrivals.module.css";

const records = "/api-local/staff/attendance-records";
function attendanceClock() {
  const now = Date.now();
  return { day: beijingDate(now), time: new Date(now + 8 * 3600_000).toISOString().slice(11, 16) };
}

async function loadRoster() {
  const { day } = attendanceClock();
  const [directoryData, recordsData] = await Promise.all([
    callDirectory("/api-local/staff/directory"),
    callDirectory(records + "?service_date=" + day),
  ]);
  const directory = parseDirectoryPayload(directoryData);
  const today = parseAttendanceStaffList(recordsData, day);
  if (!directory || !today || attendanceClock().day !== day)
    throw new Error("名单或日期已变化，请刷新。");
  const byStudent = new Map(today.map((row) => [row.student_id, row]));
  const classes = directory.classes.filter((c) => c.status === "ACTIVE");
  const items = directory.students
    .filter((s) => s.record_status === "ACTIVE")
    .map((student) => {
      const row = byStudent.get(student.id);
      const available =
        !row || (row.class_ref === student.class_ref && row.correction_status !== "PENDING");
      return {
        student,
        row,
        canMark:
          available &&
          student.attendance_status !== "LEAVE" &&
          (!row || (row.status === "NOT_ARRIVED" && row.actions.includes("arrive"))),
        canWithdraw:
          available &&
          row?.status === "ARRIVED" &&
          row.actions.includes("depart") &&
          row.correction_status === null,
      };
    });
  return { day, classes, items, campus: directory.campus.name };
}

type Roster = Awaited<ReturnType<typeof loadRoster>>;
type Item = Roster["items"][number];
type Action = "arrive" | "withdraw";

function statusLabel({ student, row }: Item) {
  if (row?.status === "DEPARTED") return "已离校 " + row.departure_time;
  if (row?.correction_status === "PENDING") return "待复核";
  if (row?.status === "ARRIVED") return "已到校 " + row.arrival_time;
  if (student.attendance_status === "LEAVE") return "已请假";
  return "未到校";
}

function readRecord(
  data: unknown,
  student: DirectoryStudent,
  day: string,
): AttendanceStaffProjection {
  const row = parseAttendanceStaffList([data], day)?.[0];
  if (!row || row.student_id !== student.id || row.class_ref !== student.class_ref)
    throw new Error("学生或班级已变化");
  return row;
}

async function recordAttendance(item: Item, day: string, action: Action) {
  const { student } = item;
  const clock = attendanceClock();
  if (clock.day !== day) throw new Error("日期已更新");
  let row = item.row;
  if (!row && action === "arrive") {
    const created = await callDirectory(records, "", { student_id: student.id, service_date: day });
    row = readRecord(created, student, day);
  }
  if (
    !row ||
    (action === "arrive" && (row.status !== "NOT_ARRIVED" || !row.actions.includes("arrive"))) ||
    (action === "withdraw" && !item.canWithdraw) ||
    row.correction_status === "PENDING"
  )
    throw new Error("到校状态已更新");
  const response = await callDirectory(records, "/" + row.id + "/" + action, {
    version: row.version,
    ...(action === "arrive" ? { time: clock.time } : {}),
  });
  const updated = readRecord(response, student, day);
  if (
    updated.id !== row.id ||
    updated.version <= row.version ||
    updated.status !== (action === "arrive" ? "ARRIVED" : "NOT_ARRIVED")
  )
    throw new Error("请核对登记结果");
}

export function ArrivalsPanel() {
  const identity = useWebsiteIdentity();
  if (!identity?.services.some(service => service.href === "/web/staff/arrivals")) {
    return <p role="status">当前账号未开通登记到校，请联系校区负责人。</p>;
  }
  return <ArrivalRoster key={identity.menuKey} />;
}

function ArrivalRoster() {
  const [roster, setRoster] = useState<Roster>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("正在读取今日名单…");
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<{ action: Action; items: Item[] }>();
  const [failed, setFailed] = useState<{ id: string; name: string; day: string }[]>([]);
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    void loadRoster()
      .then((value) => {
        if (!alive) return;
        setRoster(value);
        setNotice("");
      })
      .catch(() => {
        if (alive) setNotice("无法读取今日名单，请确认校区与登记权限后刷新。");
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const labels = new Map(roster?.classes.map((c) => [c.name, c.display_name ?? c.name]));
  const visible = (roster?.items ?? []).filter(
    ({ student }) =>
      (!filter || student.class_ref === filter) && student.name.includes(name.trim()),
  );
  const eligible = visible.filter((item) => item.canMark);
  const targets = eligible.filter((item) => selected.includes(item.student.id));
  const allSelected = eligible.length > 0 && targets.length === eligible.length;
  const allCheckbox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (allCheckbox.current) allCheckbox.current.indeterminate = targets.length > 0 && !allSelected;
  }, [allSelected, targets.length]);
  const display = ({ student }: Item) =>
    student.name + "（" + (labels.get(student.class_ref) ?? student.class_ref) + "）";

  async function refresh() {
    setBusy(true);
    setSelected([]);
    setPending(undefined);
    try {
      const next = await loadRoster();
      setRoster(next);
      setFailed((items) => items.filter((item) => item.day === next.day && next.items.some(({ student }) => student.id === item.id)));
      return true;
    } catch {
      setRoster(undefined);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!pending || !roster || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFailed([]);
    const failures: typeof failed = [];
    const { action, items } = pending;
    const verb = action === "arrive" ? "登记" : "撤回";
    setPending(undefined);
    try {
      for (const [index, item] of items.entries()) {
        setNotice("正在" + verb + " " + (index + 1) + " / " + items.length);
        try {
          await recordAttendance(item, roster.day, action);
        } catch {
          failures.push({ id: item.student.id, name: display(item), day: roster.day });
        }
      }
      setFailed(failures);
      const fresh = await refresh();
      setNotice(
        verb +
          "成功 " +
          (items.length - failures.length) +
          " 人" +
          (failures.length ? "，另有 " + failures.length + " 人需核对。" : "。") +
          (fresh ? "" : "最新状态读取失败，请刷新核对。"),
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="今日到校名单" aria-busy={busy}>
      <div className={styles.heading}>
        <h2>{roster ? roster.campus + " · " + roster.day : "今日到校名单"}</h2>
        <button
          type="button"
          className={styles.secondary}
          disabled={busy || !!pending}
          onClick={async () => {
            setNotice((await refresh()) ? "名单已更新。" : "暂时无法读取名单，请稍后重试。");
          }}
        >
          刷新
        </button>
      </div>
      <p className={styles.count}>按系统当前时间登记，补录请申请考勤更正。</p>
      <p role="status" aria-live="polite">
        {notice}
      </p>
      {failed.length > 0 && (
        <div role="alert" className={styles.recheck}>
          <strong>结果待核实 · {failed.length} 人</strong>
          <p>{failed.map(item => item.name).join("、")}</p>
          {roster ? (
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => setFailed([])}>
              已核对最新状态
            </button>
          ) : <p>请先刷新名单核对状态，勿重复登记。</p>}
        </div>
      )}
      {roster && (
        <>
          <fieldset className={styles.filters} disabled={busy || !!pending}>
            <label>
              班级
              <select
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                  setSelected([]);
                }}
              >
                <option value="">全部负责班级</option>
                {roster.classes.map((c) => (
                  <option key={c.name} value={c.name}>
                    {labels.get(c.name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              学生姓名
              <input
                type="search"
                value={name}
                placeholder="搜索学生"
                onChange={(event) => {
                  setName(event.target.value);
                  setSelected([]);
                }}
              />
            </label>
          </fieldset>
          {pending ? (
            <div className={styles.confirm}>
              <strong>
                {pending.action === "arrive"
                  ? "确认以下学生已到校？"
                  : "撤回后将同步为未到校，确认撤回？"}
              </strong>
              <p>{pending.items.map(display).join("、")}</p>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setPending(undefined)}
                >
                  取消
                </button>
                <button data-action-kind={pending.action === "arrive" ? "primary" : "destructive"} type="button" disabled={busy} onClick={() => void submit()}>
                  {pending.action === "arrive" ? "确认到校" : "确认撤回"}
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.heading}>
              <label className={styles.choice}>
                <input
                  ref={allCheckbox}
                  type="checkbox"
                  checked={allSelected}
                  disabled={busy || !eligible.length}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked ? eligible.map(({ student }) => student.id) : [],
                    )
                  }
                />
                全选可登记学生（{eligible.length}）
              </label>
              <button data-action-kind="primary"
                type="button"
                disabled={busy || !!failed.length || !targets.length}
                onClick={() => setPending({ action: "arrive", items: targets })}
              >
                一键登记到校（{targets.length}）
              </button>
            </div>
          )}
          <p className={styles.count} role="status">当前筛选 {visible.length} 人 · 已选 {targets.length} 人</p>
          {!visible.length && (
            <p>{roster.items.length ? "没有符合条件的学生。" : "当前没有可显示的学生。"}</p>
          )}
          <ul className={styles.list}>
            {visible.map((item) => {
              const { student, row, canMark, canWithdraw } = item;
              return (
                <li
                  key={student.id}
                  data-student-id={student.id}
                  data-arrival-state={row?.status ?? "NOT_ARRIVED"}
                >
                  <label className={styles.choice}>
                    <input
                      type="checkbox"
                      disabled={busy || !!pending || !canMark}
                      checked={selected.includes(student.id)}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...selected, student.id]
                            : selected.filter((id) => id !== student.id),
                        )
                      }
                    />
                    <span>
                      {student.name}
                      <small>{labels.get(student.class_ref) ?? student.class_ref}</small>
                      {row?.status === "DEPARTED" && row.leave_overlap && (
                        <small role="note">已离校，时间与请假重叠，请核实后申请考勤更正或联系负责人。</small>
                      )}
                    </span>
                  </label>
                  <span className={styles.status}>{statusLabel(item)}</span>
                  {canWithdraw && (
                    <button data-action-kind="danger"
                      type="button"
                      className={styles.secondary}
                      disabled={busy || !!pending || !!failed.length}
                      onClick={() => setPending({ action: "withdraw", items: [item] })}
                    >
                      撤回到校
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className={styles.count}>当天误登可撤回，已离校或进入复核的记录请联系负责人。</p>
        </>
      )}
    </section>
  );
}

/** Keep only aggregate counts on the workbench. The named roster belongs on the registration page. */
export function StaffDayOverview() {
  const identity = useWebsiteIdentity();
  const brand = useOrganizationBrand();
  const canMark = identity?.services.some(service => service.href === "/web/staff/arrivals");
  const canVerify = identity?.services.some(service => service.href === "/web/staff/pickup");
  const [overview, setOverview] = useState<{ campus: string; day: string; count: number }>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!canMark || !identity?.campusDirectory) return;
    let active = true;
    let pending = false;
    let midnight: number;
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const { campus, day, items } = await loadRoster();
        if (active) {
          setOverview({ campus, day, count: items.filter(item => item.canMark).length });
          setFailed(false);
        }
      } catch {
        if (active) {
          setOverview(undefined);
          setFailed(true);
        }
      } finally {
        pending = false;
        if (active) {
          const tomorrow = Date.parse(beijingDate() + "T00:00:00+08:00") + 86_400_000;
          window.clearTimeout(midnight);
          midnight = window.setTimeout(load, Math.max(1, tomorrow - Date.now()));
        }
      }
    }
    setOverview(undefined);
    setFailed(false);
    void load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.clearTimeout(midnight);
      window.removeEventListener("focus", load);
    };
  }, [canMark, revision, identity?.menuKey, identity?.campusDirectory]);

  const progress = canMark && identity?.campusDirectory && overview;
  return (
    <header className="role-day" data-tongxin={brand?.homeHref === "/home" || undefined}>
      <div className="school-day-summary">
        {progress && <div className="school-day-meta"><span>{progress.campus}</span>
          <time dateTime={progress.day}>{schoolDayLabel(progress.day)}</time></div>}
        <h1>{progress ? <><span>{progress.count}</span> 人待登记</> : "老师工作台"}</h1>
        {canMark && identity?.campusDirectory && failed && <p role="alert">暂未读取到校进度 <button type="button"
          onClick={() => setRevision(previous => previous + 1)}>重试</button></p>}
      </div>
      {(canMark || canVerify) && (
        <div className="school-day-actions">
          {canMark && <a href="/web/staff/arrivals" className="school-day-primary">登记到校<DirectionIcon /></a>}
          {canVerify && <a href="/web/staff/pickup" className="school-day-secondary">接送核验<DirectionIcon /></a>}
        </div>
      )}
    </header>
  );
}
