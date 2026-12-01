"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  parseAttendanceStaffList,
  type AttendanceStaffProjection,
  CARE_TYPES,
  GENDERS,
  WORK_STATUSES,
  parseDirectoryPayload,
  type DirectoryPayload,
  type DirectoryStudentInput,
  type DirectoryStudent,
  type DirectoryStaff,
} from "@student-care/contracts";
const blankContact = { name: "", phone: "" };
const fresh = (cls: string): DirectoryStudentInput => ({
  name: "",
  age: null,
  gender: "UNDISCLOSED",
  school: "",
  grade: "",
  class_ref: cls,
  care_type: "LUNCH",
  contacts: [],
  emergency_contact: { ...blankContact },
  record_status: "ACTIVE",
  version: 0,
});
async function call(base: string, path = "", body?: unknown) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    cache: "no-store",
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const v: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const message =
      typeof v === "object" &&
      v !== null &&
      "error" in v &&
      typeof v.error === "object" &&
      v.error !== null &&
      "message" in v.error &&
      typeof v.error.message === "string"
        ? v.error.message
        : "名单暂时无法读取，请重试。";
    throw Object.assign(new Error(message), { status: r.status });
  }
  return typeof v === "object" && v !== null && "data" in v ? v.data : undefined;
}
function attendanceClock() {
  const local = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}
export function DirectoryPanel({ role }: { role: "admin" | "staff" | "parent" }) {
  const [data, setData] = useState<DirectoryPayload>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取名单…"),
    [search, setSearch] = useState(""),
    [classFilter, setClassFilter] = useState(""),
    [archived, setArchived] = useState(false),
    [tab, setTab] = useState<"students" | "staff">("students");
  const [arrivals, setArrivals] = useState<readonly AttendanceStaffProjection[]>(),
    [arrivalDay, setArrivalDay] = useState(""),
    [arrivalMessage, setArrivalMessage] = useState(""),
    [confirmArrival, setConfirmArrival] = useState<string>();
  const base = role === "admin" ? "/api/admin/directory" : "/api-local/" + role + "/directory";
  async function reload() {
    const next = parseDirectoryPayload(await call(base));
    if (!next) throw new Error("名单返回内容不正确，请重新读取。");
    setData(next);
    setConfirmArrival(undefined);
    setArrivals(undefined);
    setArrivalMessage("");
    if (role === "staff") {
      try {
        const me = await call("/api-local/me");
        const canWrite =
          typeof me === "object" &&
          me !== null &&
          "memberships" in me &&
          Array.isArray(me.memberships) &&
          me.memberships.some(
            (m: unknown) =>
              typeof m === "object" &&
              m !== null &&
              "status" in m &&
              m.status === "ACTIVE" &&
              "capabilities" in m &&
              Array.isArray(m.capabilities) &&
              m.capabilities.includes("attendance:write"),
          );
        if (canWrite) {
          const { day } = attendanceClock();
          const rows = parseAttendanceStaffList(
            await call("/api-local/staff/attendance-records?service_date=" + day),
            day,
          );
          if (!rows) throw new Error("考勤返回内容不正确。");
          setArrivals(rows);
          setArrivalDay(day);
        }
      } catch {
        setArrivalMessage("今日到校状态暂时无法读取，请刷新名单后再试。");
      }
    }
    return next;
  }
  useEffect(() => {
    let alive = true;
    setBusy(true);
    void reload()
      .then((next) => {
        if (alive) setMessage(next.students.length ? "名单已更新。" : "当前范围暂无学生。");
      })
      .catch((e) => {
        if (alive) {
          setData(undefined);
          setMessage(e instanceof Error ? e.message : "名单读取失败。");
        }
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [base]);
  async function save(path: string, input: unknown, successMessage = "已保存，相关名单已同步。") {
    setBusy(true);
    setMessage("");
    try {
      await call(base, path, input);
      await reload();
      setMessage(successMessage);
      return true;
    } catch (e) {
      if (e && typeof e === "object" && "status" in e && [401, 403].includes(Number(e.status)))
        setData(undefined);
      setMessage(e instanceof Error ? e.message : "保存失败，请重试。");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function markArrival(student: DirectoryStudent) {
    if (busy || !arrivals || student.record_status !== "ACTIVE") return;
    setBusy(true);
    setConfirmArrival(undefined);
    try {
      const clock = attendanceClock();
      if (clock.day !== arrivalDay) throw new Error("日期已更新，请刷新名单。");
      let row = arrivals.find((v) => v.student_id === student.id);
      if (!row) {
        const created = await call("/api-local/staff/attendance-records", "", {
          student_id: student.id,
          service_date: clock.day,
        });
        row = parseAttendanceStaffList([created], clock.day)?.[0];
      }
      if (
        !row ||
        row.status !== "NOT_ARRIVED" ||
        row.correction_status === "PENDING" ||
        !row.actions.includes("arrive")
      ) {
        throw new Error("到校状态已变化，请刷新名单核对。");
      }
      await call("/api-local/staff/attendance-records/" + row.id + "/arrive", "", {
        version: row.version,
        time: clock.time,
      });
      await reload();
      setMessage(student.name + "已登记到校。");
    } catch {
      await reload().catch(() => {
        setArrivals(undefined);
      });
      setMessage("登记未完成或状态已变化，请核对最新状态后重试。");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setClassFilter(new URLSearchParams(window.location.search).get("class") ?? "");
  }, []);
  const labels = Object.fromEntries(
    (data?.classes ?? []).map((c) => [c.name, c.display_name ?? c.name]),
  );
  const q = search.trim().toLowerCase(),
    students = (data?.students ?? []).filter(
      (s) =>
        (archived || s.record_status === "ACTIVE") &&
        (!classFilter || s.class_ref === classFilter) &&
        (!q ||
          [
            s.name,
            labels[s.class_ref] ?? s.class_ref,
            s.school,
            s.grade,
            ...s.bound_guardians.map((g) => g.name),
          ].some((v) => v.toLowerCase().includes(q))),
    );
  const studentGroups = [...new Set(students.map((s) => s.class_ref))].map((ref) => ({
    ref,
    students: students.filter((s) => s.class_ref === ref),
  }));
  const staffGroups = [
    ...(data?.classes ?? []).map((c) => c.name),
    ...(data?.staff.some((s) => s.classes.length === 0) ? ["__unassigned"] : []),
  ]
    .filter((ref) => !classFilter || classFilter === ref)
    .map((ref) => ({
      ref,
      staff: (data?.staff ?? []).filter((s) =>
        ref === "__unassigned" ? s.classes.length === 0 : s.classes.includes(ref),
      ),
    }));
  const refreshButton = (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void reload()
          .then(() => setMessage("名单已更新。"))
          .catch((e) => {
            setData(undefined);
            setMessage(e instanceof Error ? e.message : "名单暂时无法读取，请重试。");
          })
          .finally(() => setBusy(false));
      }}
    >
      刷新名单
    </button>
  );
  return (
    <section
      className="directory-panel"
      data-directory-state={data ? "READY" : busy ? "LOADING" : "ERROR"}
      aria-busy={busy}
    >
      {role !== "admin" ? <div className="directory-toolbar">{refreshButton}</div> : null}
      <p role="status" aria-live="polite">
        {message}
      </p>
      {arrivalMessage ? <p role="status">{arrivalMessage}</p> : null}
      {!data ? null : (
        <>
          {role === "admin" ? (
            <div className="directory-tabs" aria-label="名单类型">
              <button
                type="button"
                aria-pressed={tab === "students"}
                onClick={() => setTab("students")}
              >
                学生名单
              </button>
              <button type="button" aria-pressed={tab === "staff"} onClick={() => setTab("staff")}>
                老师名单
              </button>
              {refreshButton}
            </div>
          ) : null}
          {role !== "parent" ? (
            <label className="directory-class-filter">
              按班级筛选
              <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                <option value="">全部班级</option>
                {data.classes.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.display_name ?? c.name}
                  </option>
                ))}
                {role === "admin" && <option value="__unassigned">未分班老师</option>}
              </select>
            </label>
          ) : null}
          {tab === "students" || role !== "admin" ? (
            <>
              {role !== "parent" ? (
                <div className="directory-toolbar">
                  <label>
                    查找学生{" "}
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.currentTarget.value)}
                      placeholder="姓名、班级、学校或绑定家长"
                    />
                  </label>
                  <label className="directory-check">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => setArchived(e.currentTarget.checked)}
                    />
                    显示退园学生
                  </label>
                </div>
              ) : null}
              <div className="directory-groups">
                {studentGroups.map((group) => (
                  <section className="directory-group" key={group.ref} data-class-group={group.ref}>
                    <header>
                      <h2>{labels[group.ref] ?? group.ref}</h2>
                      <p>
                        {group.students.filter((s) => s.record_status === "ACTIVE").length} 人在园
                      </p>
                    </header>
                    <div className="directory-grid">
                      {group.students.map((s) => (
                        <article className="directory-person" key={s.id} data-student-id={s.id}>
                          <header>
                            <h3>{s.name}</h3>
                            <span>
                              {s.record_status === "ARCHIVED"
                                ? "退园"
                                : s.attendance_status === "LEAVE"
                                  ? "请假"
                                  : "正常"}
                            </span>
                          </header>
                          <dl>
                            <dt>班级</dt>
                            <dd>{labels[s.class_ref] ?? s.class_ref}</dd>
                            <dt>年龄 / 性别</dt>
                            <dd>
                              {s.age === null ? "未填写" : s.age + " 岁"} / {GENDERS[s.gender]}
                            </dd>
                            <dt>学校 / 年级</dt>
                            <dd>
                              {s.school || "未填写"} / {s.grade || "未填写"}
                            </dd>
                            <dt>托管类型</dt>
                            <dd>{CARE_TYPES[s.care_type]}</dd>
                            {role !== "parent" ? (
                              <>
                                <dt>家长及联系人</dt>
                                <dd>
                                  {s.contacts.length
                                    ? s.contacts.map((c, i) => (
                                        <p key={i}>
                                          {c.relation} · {c.name} ·{" "}
                                          <a href={"tel:" + c.phone}>{c.phone}</a>
                                        </p>
                                      ))
                                    : "未填写"}
                                </dd>
                              </>
                            ) : null}
                            <dt>已绑定家长</dt>
                            <dd>
                              {s.bound_guardians.length
                                ? s.bound_guardians.map((g) => (
                                    <p key={g.actor_id}>
                                      {g.relation ? g.relation + " · " : ""}
                                      {g.name}
                                      {g.phone ? " · " + g.phone : " · 尚未填写电话"}
                                      {g.account_status !== "ACTIVE" ? "（账号已停用）" : ""}
                                    </p>
                                  ))
                                : "尚未绑定账号"}
                            </dd>
                            <dt>紧急联系人</dt>
                            <dd>
                              {s.emergency_contact.name
                                ? s.emergency_contact.name + " · " + s.emergency_contact.phone
                                : "未填写"}
                            </dd>
                          </dl>
                          {role === "staff" && arrivals && s.record_status === "ACTIVE"
                            ? (() => {
                                const row = arrivals.find((v) => v.student_id === s.id);
                                const eligible =
                                  !row ||
                                  (row.status === "NOT_ARRIVED" &&
                                    row.correction_status !== "PENDING" &&
                                    row.actions.includes("arrive"));
                                return (
                                  <div
                                    className="directory-arrival"
                                    data-arrival-state={row?.status ?? "NOT_ARRIVED"}
                                  >
                                    <p>
                                      今日到校：
                                      {row?.status === "DEPARTED"
                                        ? "已离校 " + row.departure_time
                                        : row?.status === "ARRIVED"
                                          ? "已到校 " + row.arrival_time
                                          : "未登记"}
                                      {row?.correction_status === "PENDING" ? "（更正待审核）" : ""}
                                    </p>
                                    {eligible ? (
                                      confirmArrival === s.id ? (
                                        <div className="directory-toolbar">
                                          <p>请确认学生已实际到校，再完成登记。</p>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void markArrival(s)}
                                          >
                                            确认到校
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => setConfirmArrival(undefined)}
                                          >
                                            取消
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmArrival(s.id)}
                                        >
                                          登记到校
                                        </button>
                                      )
                                    ) : null}
                                  </div>
                                );
                              })()
                            : null}
                          {role !== "parent" ? (
                            <>
                              <details>
                                <summary>编辑资料</summary>
                                <StudentForm
                                  key={s.version}
                                  initial={s}
                                  classes={data.classes.map((c) => c.name)}
                                  labels={labels}
                                  busy={busy}
                                  onSave={(v) => save("/students/" + s.id, v)}
                                />
                                {s.record_status === "ACTIVE" ? (
                                  <TransferForm
                                    student={s}
                                    classes={data.transfer_classes ?? data.classes}
                                    busy={busy}
                                    onSave={(destination) =>
                                      save(
                                        "/students/" + s.id + "/transfer",
                                        { destination_class_ref: destination },
                                        "转班申请已提交，另一位审核人批准后名单和人数会同步更新。",
                                      )
                                    }
                                  />
                                ) : null}
                              </details>
                              <button
                                type="button"
                                className="directory-secondary"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      s.record_status === "ACTIVE"
                                        ? "将这名学生标为退园？已有记录和家长绑定会保留，当前班级在园人数将减少，可以恢复。"
                                        : "恢复这名学生到当前班级？",
                                    )
                                  )
                                    void save(
                                      "/students/" + s.id,
                                      studentInput(
                                        s,
                                        s.record_status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                                      ),
                                    );
                                }}
                              >
                                {s.record_status === "ACTIVE" ? "办理退园" : "恢复学生"}
                              </button>
                            </>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
              {!students.length ? (
                <p className="directory-empty">
                  {q
                    ? "没有找到符合条件的学生。"
                    : role === "parent"
                      ? "当前账号尚未绑定学生，请联系校区管理员核对。"
                      : "当前范围暂无学生。"}
                </p>
              ) : null}
              {role !== "parent" ? (
                <section className="directory-person" data-student-create>
                  <h2>增加学生</h2>
                  {data.classes.length ? (
                    <StudentForm
                      key={data.classes.map((c) => c.name).join("|")}
                      initial={fresh(data.classes[0]!.name)}
                      classes={data.classes.map((c) => c.name)}
                      labels={labels}
                      busy={busy}
                      onSave={(v) => save("/students/" + crypto.randomUUID(), v)}
                    />
                  ) : (
                    <p>
                      {role === "admin"
                        ? "请先在班级清单创建班级，再增加学生。"
                        : "当前账号尚未分配班级，请联系校区管理员。"}
                    </p>
                  )}
                </section>
              ) : null}
              {role === "parent" && data.guardian_contact ? (
                <form
                  className="directory-person directory-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save("/contact", {
                      phone: String(new FormData(e.currentTarget).get("phone") ?? "").trim(),
                      version: data.guardian_contact!.version,
                    });
                  }}
                >
                  <h2>我的联系电话</h2>
                  <p>修改后将同步到已绑定孩子的班级名单。</p>
                  <label>
                    联系电话
                    <input
                      name="phone"
                      type="tel"
                      defaultValue={data.guardian_contact.phone}
                      required
                      maxLength={30}
                      disabled={busy}
                    />
                  </label>
                  <button type="submit" disabled={busy}>
                    保存联系电话
                  </button>
                </form>
              ) : null}
            </>
          ) : (
            <div className="directory-groups">
              {staffGroups
                .filter((g) => g.staff.length > 0)
                .map((group) => (
                  <section className="directory-group" key={group.ref} data-class-group={group.ref}>
                    <header>
                      <h2>
                        {group.ref === "__unassigned"
                          ? "未分班老师"
                          : (labels[group.ref] ?? group.ref)}
                      </h2>
                      <p>{group.staff.length} 位老师</p>
                    </header>
                    <div className="directory-grid">
                      {group.staff.map((s) => (
                        <StaffCard
                          key={s.actor_id + "-" + s.version}
                          staff={s}
                          classes={data.classes.map((c) => c.name)}
                          labels={labels}
                          busy={busy}
                          save={(v) => save("/staff/" + s.actor_id, v)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              {!staffGroups.some((g) => g.staff.length > 0) && (
                <p className="workspace-empty">当前班级暂无老师，可在账号管理中分配。</p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
function studentInput(s: DirectoryStudent, record_status = s.record_status): DirectoryStudentInput {
  return {
    name: s.name,
    age: s.age,
    gender: s.gender,
    school: s.school,
    grade: s.grade,
    class_ref: s.class_ref,
    care_type: s.care_type,
    contacts: s.contacts,
    emergency_contact: s.emergency_contact,
    record_status,
    version: s.version,
  };
}
function StudentForm({
  initial,
  classes,
  labels,
  busy,
  onSave,
}: {
  initial: DirectoryStudentInput;
  classes: string[];
  labels: Record<string, string>;
  busy: boolean;
  onSave: (v: DirectoryStudentInput) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<DirectoryStudentInput>(
    "id" in initial ? studentInput(initial as DirectoryStudent) : initial,
  );
  const set = <K extends keyof DirectoryStudentInput>(key: K, value: DirectoryStudentInput[K]) =>
    setDraft((v) => ({ ...v, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await onSave(draft)) {
      if (!("id" in initial)) setDraft(fresh(draft.class_ref));
    }
  }
  return (
    <form className="directory-form" onSubmit={(e) => void submit(e)}>
      <fieldset disabled={busy}>
        <label>
          姓名
          <input
            value={draft.name}
            onChange={(e) => set("name", e.currentTarget.value)}
            required
            maxLength={80}
          />
        </label>
        <label>
          年龄
          <input
            type="number"
            min={0}
            max={120}
            value={draft.age ?? ""}
            onChange={(e) =>
              set("age", e.currentTarget.value === "" ? null : Number(e.currentTarget.value))
            }
          />
        </label>
        <label>
          性别
          <select
            value={draft.gender}
            onChange={(e) =>
              set("gender", e.currentTarget.value as DirectoryStudentInput["gender"])
            }
          >
            {Object.entries(GENDERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          学校
          <input
            value={draft.school}
            onChange={(e) => set("school", e.currentTarget.value)}
            maxLength={120}
          />
        </label>
        <label>
          年级
          <input
            value={draft.grade}
            onChange={(e) => set("grade", e.currentTarget.value)}
            maxLength={40}
          />
        </label>
        {!("id" in initial) ? (
          <label>
            班级
            <select
              value={draft.class_ref}
              onChange={(e) => set("class_ref", e.currentTarget.value)}
            >
              {classes.map((c) => (
                <option key={c} value={c}>
                  {labels[c] ?? c}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            当前班级：{labels[draft.class_ref] ?? draft.class_ref}（变更班级请在下方单独提交申请）
          </p>
        )}
        <label>
          托管类型
          <select
            value={draft.care_type}
            onChange={(e) =>
              set("care_type", e.currentTarget.value as DirectoryStudentInput["care_type"])
            }
          >
            {Object.entries(CARE_TYPES).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="directory-contact-fields">
          <h3>家长及联系人</h3>
          {draft.contacts.map((c, i) => (
            <div className="directory-contact-row" key={i}>
              {(["relation", "name", "phone"] as const).map((key, j) => (
                <label key={key}>
                  {["关系（可自定义）", "联系人姓名", "联系人电话"][j]}
                  <input
                    type={key === "phone" ? "tel" : "text"}
                    required
                    maxLength={key === "phone" ? 30 : 40}
                    value={c[key]}
                    onChange={(e) =>
                      set(
                        "contacts",
                        draft.contacts.map((v, n) =>
                          n === i ? { ...v, [key]: e.currentTarget.value } : v,
                        ),
                      )
                    }
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() =>
                  set(
                    "contacts",
                    draft.contacts.filter((_, n) => n !== i),
                  )
                }
              >
                移除此联系人
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={draft.contacts.length >= 6}
            onClick={() =>
              set("contacts", [...draft.contacts, { relation: "", name: "", phone: "" }])
            }
          >
            增加联系人
          </button>
        </div>
        <label>
          紧急联系人姓名
          <input
            value={draft.emergency_contact.name}
            onChange={(e) =>
              set("emergency_contact", { ...draft.emergency_contact, name: e.currentTarget.value })
            }
            maxLength={80}
          />
        </label>
        <label>
          紧急联系电话
          <input
            type="tel"
            value={draft.emergency_contact.phone}
            onChange={(e) =>
              set("emergency_contact", { ...draft.emergency_contact, phone: e.currentTarget.value })
            }
            maxLength={30}
          />
        </label>
        <button type="submit">{"id" in initial ? "保存学生资料" : "增加学生"}</button>
      </fieldset>
    </form>
  );
}
function StaffCard({
  staff: s,
  classes,
  labels,
  busy,
  save,
}: {
  staff: DirectoryStaff;
  classes: string[];
  labels: Record<string, string>;
  busy: boolean;
  save: (v: unknown) => Promise<boolean>;
}) {
  return (
    <article className="directory-person" data-directory-staff={s.actor_id}>
      <h3>{s.name}</h3>
      <p>
        负责班级：{s.classes.map((c) => labels[c] ?? c).join("、") || "尚未分配"} ·{" "}
        {WORK_STATUSES[s.work_status]}
      </p>
      <form
        className="directory-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save({
            education: String(f.get("education") ?? "").trim(),
            phone: String(f.get("phone") ?? "").trim(),
            emergency_contact: {
              name: String(f.get("emergency_name") ?? "").trim(),
              phone: String(f.get("emergency_phone") ?? "").trim(),
            },
            work_status: f.get("work_status"),
            classes: f.getAll("classes").map(String),
            version: s.version,
          });
        }}
      >
        <fieldset disabled={busy}>
          <div className="directory-contact-fields">
            <h4>负责班级</h4>
            {classes.map((cls) => (
              <label className="directory-check" key={cls}>
                <input
                  type="checkbox"
                  name="classes"
                  value={cls}
                  defaultChecked={s.classes.includes(cls)}
                />
                {labels[cls] ?? cls}
              </label>
            ))}
          </div>
          <label>
            学历
            <input name="education" defaultValue={s.education} maxLength={80} />
          </label>
          <label>
            联系方式
            <input name="phone" type="tel" defaultValue={s.phone} maxLength={30} />
          </label>
          <label>
            紧急联系人姓名
            <input name="emergency_name" defaultValue={s.emergency_contact.name} maxLength={80} />
          </label>
          <label>
            紧急联系电话
            <input
              name="emergency_phone"
              type="tel"
              defaultValue={s.emergency_contact.phone}
              maxLength={30}
            />
          </label>
          <label>
            状态
            <select name="work_status" defaultValue={s.work_status}>
              {Object.entries(WORK_STATUSES).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">保存老师资料</button>
        </fieldset>
      </form>
    </article>
  );
}

function TransferForm({
  student,
  classes,
  busy,
  onSave,
}: {
  student: DirectoryStudent;
  classes: { name: string; display_name?: string }[];
  busy: boolean;
  onSave: (destination: string) => Promise<boolean>;
}) {
  const [destination, setDestination] = useState("");
  return (
    <form
      className="workspace-edit-form"
      aria-label={student.name + "变更班级"}
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(destination).then((ok) => {
          if (ok) setDestination("");
        });
      }}
    >
      <h3>变更班级</h3>
      <p>班级变更单独送审；其他资料请使用上方保存按钮。另一位审核人批准后生效。</p>
      <label>
        目标班级
        <select
          required
          value={destination}
          disabled={busy}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">请选择同校区班级</option>
          {classes
            .filter((c) => c.name !== student.class_ref)
            .map((c) => (
              <option key={c.name} value={c.name}>
                {c.display_name ?? c.name}
              </option>
            ))}
        </select>
      </label>
      <label className="directory-check">
        <input type="checkbox" required disabled={busy} />
        已核对目标班级
      </label>
      <button type="submit" disabled={busy || !destination}>
        提交转班申请
      </button>
    </form>
  );
}
