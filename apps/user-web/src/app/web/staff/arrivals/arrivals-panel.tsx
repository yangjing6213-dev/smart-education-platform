"use client";
import { useEffect, useRef, useState } from "react";
import {
  parseAttendanceStaffList,
  parseDirectoryPayload,
  type AttendanceStaffProjection,
  type DirectoryStudent,
} from "@student-care/contracts";
import { useWebsiteIdentity } from "../../website-session-context";
import { callDirectory } from "../../directory-panel";
import styles from "./arrivals.module.css";

const records = "/api-local/staff/attendance-records";
function attendanceClock() {
  const local = new Date(Date.now() + 8 * 3600_000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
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
  return <ArrivalRoster />;
}

function ArrivalRoster() {
  const [roster, setRoster] = useState<Roster>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("正在读取今日名单…");
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<{ action: Action; items: Item[] }>();
  const [failed, setFailed] = useState<string[]>([]);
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
      setRoster(await loadRoster());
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
    const failures: string[] = [];
    const { action, items } = pending;
    const verb = action === "arrive" ? "登记" : "撤回";
    setPending(undefined);
    try {
      for (const [index, item] of items.entries()) {
        setNotice("正在" + verb + " " + (index + 1) + " / " + items.length);
        try {
          await recordAttendance(item, roster.day, action);
        } catch {
          failures.push(display(item));
        }
      }
      const fresh = await refresh();
      setFailed(failures);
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
            setFailed([]);
            setNotice((await refresh()) ? "名单已更新。" : "暂时无法读取名单，请稍后重试。");
          }}
        >
          刷新
        </button>
      </div>
      <p role="status" aria-live="polite">
        {notice}
      </p>
      {failed.length > 0 && <p role="alert">请核对最新状态再重试：{failed.join("、")}</p>}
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
                <button type="button" disabled={busy} onClick={() => void submit()}>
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
              <button
                type="button"
                disabled={busy || !targets.length}
                onClick={() => setPending({ action: "arrive", items: targets })}
              >
                一键登记到校（{targets.length}）
              </button>
            </div>
          )}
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
                    </span>
                  </label>
                  <span className={styles.status}>{statusLabel(item)}</span>
                  {canWithdraw && (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy || !!pending}
                      onClick={() => setPending({ action: "withdraw", items: [item] })}
                    >
                      撤回到校
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
