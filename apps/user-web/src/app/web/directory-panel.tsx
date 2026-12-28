"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { fresh, saveDirectory, StudentCreation, validateStudent } from "./directory-save";
import {
  CARE_TYPES,
  GENDERS,
  WORK_STATUSES,
  parseDirectoryPayload,
  type DirectoryPayload,
  type DirectoryStudentInput,
  type DirectoryStudent,
  type DirectoryStaff,
} from "@student-care/contracts";
export async function callDirectory(base: string, path = "", body?: unknown, draft?: {
  expected?: string;
  received?: (scope: string) => void;
}) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json", ...(draft?.expected ? {"x-directory-draft":draft.expected} : {}) } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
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
  draft?.received?.(r.headers.get("x-directory-draft") ?? "");
  return typeof v === "object" && v !== null && "data" in v ? v.data : undefined;
}
export function ParentContactSettings() {
  const base = "/api-local/parent/directory";
  const [contact, setContact] = useState<DirectoryPayload["guardian_contact"]>();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void callDirectory(base).then(value => {
      const result = parseDirectoryPayload(value);
      if (!result?.guardian_contact) throw new Error("暂无可编辑的联系方式。");
      if (active) setContact(result.guardian_contact);
    }).catch(error => {
      if (active) {
        setContact(undefined);
        setMessage(error instanceof Error ? error.message : "联系方式读取失败，请重试。");
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contact || loading || saving.current) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const emergency_contact = { name: field("emergency_name"), phone: field("emergency_phone") };
    if (Boolean(emergency_contact.name) !== Boolean(emergency_contact.phone)) {
      setMessage("请同时填写紧急联系人和电话，或同时留空。");
      return;
    }
    saving.current = true;
    setLoading(true);
    try {
      await callDirectory(base, "/contact", { phone: field("phone"), emergency_contact, version: contact.version });
      setMessage("联系方式已保存。");
      setRetry(n => n + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败，请重试。");
      setLoading(false);
    } finally { saving.current = false; }
  }
  return <div className="directory-panel">
    {message && <p role="status">{message}</p>}
    {contact ? <form className="directory-form" key={contact.version} onSubmit={submit}>
      <fieldset disabled={loading} className="directory-form">
        <label>联系电话<input type="tel" name="phone" required maxLength={30} defaultValue={contact.phone} /></label>
        <label>紧急联系人<input name="emergency_name" maxLength={80} defaultValue={contact.emergency_contact?.name ?? ""} /></label>
        <label>紧急联系电话<input type="tel" name="emergency_phone" maxLength={30} defaultValue={contact.emergency_contact?.phone ?? ""} /></label>
        <button type="submit">保存联系方式</button>
      </fieldset>
    </form> : loading && <p role="status">正在读取联系方式…</p>}
    {message && !loading && <button type="button" onClick={() => { setMessage(""); setRetry(n => n + 1); }}>重新读取联系方式</button>}
  </div>;
}

export function DirectoryPanel({ role }: { role: "admin" | "staff" | "parent" }) {
  const [editor, setEditor] = useState("");
  const returnPosition = useRef(0);
  const editorDirty = useRef(false);
  function confirmLeave() {
    return !editorDirty.current || window.confirm("放弃这名学生尚未保存的资料修改？");
  }
  function leaveEditor() {
    if (!confirmLeave()) return false;
    setEditor("");
    return true;
  }
  function closeEditor() {
    if (!leaveEditor()) return;
    window.requestAnimationFrame(() => window.scrollTo({ top: returnPosition.current, behavior: "instant" }));
  }
  const saving = useRef(false);
  const version = useRef(0);
  const creation = useRef<StudentCreation | null>(null);
  const [data, setData] = useState<DirectoryPayload>(),
    [draftKey, setDraftKey] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取名单…"),
    [search, setSearch] = useState(""),
    [classFilter, setClassFilter] = useState(""),
    [archived, setArchived] = useState(false),
    [tab, setTab] = useState<"students" | "staff">("students");
  const base = role === "admin" ? "/api/admin/directory" : "/api-local/" + role + "/directory";
  async function reload(active = () => true, background = false) {
    let account = "";
    const next = parseDirectoryPayload(await callDirectory(base, "", undefined, {received: (value) => { account = value; }}));
    if (!next) throw new Error("名单返回内容不正确，请重新读取。");
    if (!active()) return;
    let reconciled = false;
    if (role !== "parent") {
      if (!/^[a-f0-9]{64}$/u.test(account)) throw new Error("账号范围未确认，请重新读取名单。");
      const scope = [account, role, next.campus.tenant_id, next.campus.id].join("/");
      if (creation.current?.scope !== scope) { creation.current = new StudentCreation(scope); setEditor(""); setSearch(""); }
      reconciled = creation.current.reconcile(next.students);
      setDraftKey(creation.current.id);
    }
    setData(current => background && JSON.stringify(current) === JSON.stringify(next) ? current : next);
    return reconciled
      ? "已在名单中找到上次新增的学生，请核对资料，无需重复新增。"
      : role === "staff" ? "" : next.students.length ? "名单已更新。" : "当前范围暂无学生。";
  }
  useEffect(() => {
    let alive = true;
    let reading = false;
    let failed = false;
    async function refresh(background: boolean) {
      if (reading || saving.current || (background && document.hidden)) return;
      reading = true;
      if (!background) setBusy(true);
      // Ignore any older response that crossed a save, including the subsequent reload.
      const expected = version.current;
      const active = () => alive && version.current === expected;
      try {
        const notice = await reload(active, background);
        if (active() && notice !== undefined && (!background || failed || notice)) setMessage(notice);
        failed = false;
      } catch (error) {
        if (!active()) return;
        failed = true;
        const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
        if (!background || status === 401 || status === 403) setData(undefined);
        setMessage(role === "staff"
          ? "名单暂时无法更新，将自动重试。"
          : error instanceof Error ? error.message : "名单读取失败。");
      } finally {
        reading = false;
        if (!background && alive) setBusy(false);
      }
    }
    void refresh(false);
    const update = () => void refresh(true);
    if (role === "staff") {
      const timer = window.setInterval(update, 10_000);
      document.addEventListener("visibilitychange", update);
      return () => {
        alive = false;
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", update);
      };
    }
    return () => { alive = false; };
  }, [base, role]);
  async function save(path: string | StudentCreation, input: unknown, successMessage = "已保存，相关名单已同步。") {
    if (saving.current || busy) return false;
    saving.current = true;
    version.current++;
    setBusy(true);
    setMessage("");
    try {
      const target = typeof path === "string" ? path : "/students/" + path.begin();
      const result = await saveDirectory(() => callDirectory(base, target, input,
        typeof path === "string" ? undefined : { expected: path.scope.slice(0,64) }), async () => {
        if (typeof path !== "string") path.complete();
        await reload();
      });
      if (result === "STALE") {
        setData(undefined);
        setMessage(role === "staff" ? "已保存，名单将自动更新，无需重复提交。" : "已保存，名单未刷新。请刷新名单核对，无需重复提交。");
      } else setMessage(successMessage);
      return true;
    } catch (e) {
      const status = e && typeof e === "object" && "status" in e ? Number(e.status) : 0;
      if (status === 401 || status === 403) setData(undefined);
      setMessage(!status || status >= 500
        ? role === "staff" ? "暂时无法确认保存结果，请等名单自动更新后核对。" : "暂时无法确认保存结果，请先刷新名单核对，再重试原操作。"
        : e instanceof Error ? e.message : "保存失败，请重试。");
      return false;
    } finally {
      saving.current = false;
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
          .then(notice => { if (notice) setMessage(notice); })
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
      {role === "parent" || (role === "admin" && !data) ? <div className="directory-toolbar">{refreshButton}</div> : null}
      {message && <p role="status" aria-live="polite">{message}</p>}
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
              <button type="button" aria-pressed={tab === "staff"} onClick={() => { if (tab !== "staff" && leaveEditor()) setTab("staff"); }}>
                老师名单
              </button>
              {refreshButton}
            </div>
          ) : null}
          {role !== "parent" ? (
            <label className="directory-class-filter">
              按班级筛选
              <select value={classFilter} onChange={(e) => { if (leaveEditor()) setClassFilter(e.target.value); }}>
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
                  <label className="directory-student-search">
                    查找学生{" "}
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => { if (leaveEditor()) setSearch(e.currentTarget.value); }}
                      placeholder="姓名、班级、学校或绑定家长"
                    />
                  </label>
                  <label className="directory-check">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => { if (leaveEditor()) setArchived(e.currentTarget.checked); }}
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
                        {group.students.map((s) => {
                          const movedClass = role === "admin" && s.record_status === "ARCHIVED" && !data.classes.some(c => c.name === s.class_ref);
                          const studentLabel = (labels[s.class_ref] ?? s.class_ref) + " · " + s.name + " · " + s.id.slice(-6);
                          return (
                        <article className="directory-person" data-editing={editor === s.id || undefined} key={s.id} data-student-id={s.id}>
                          <header>
                            <h3>{s.name}{role !== "parent" && <small> · {s.id.slice(-6)}</small>}</h3>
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
                                      {g.contact_order && `监护人 ${g.contact_order} · `}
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
                          {role !== "parent" ? (
                            <>
                            {movedClass
                          ? <RestoreArchived key={JSON.stringify([data.campus.id, s.id, s.version, data.classes])}
                              student={s} classes={data.classes} busy={busy}
                              save={class_ref => save("/students/" + s.id, { ...studentInput(s, "ACTIVE"), class_ref }, "学生已在所选班级恢复，保留原有档案。")} />
                          : <details open={editor === s.id}>
                                <summary onClick={event => {
                              event.preventDefault();
                              if (editor === s.id) { closeEditor(); return; }
                              if (!leaveEditor()) return;
                              const summary = event.currentTarget;
                              returnPosition.current = window.scrollY;
                              setEditor(s.id);
                              window.requestAnimationFrame(() => summary.scrollIntoView({ block: "start" }));
                            }}>{editor === s.id ? "收起资料" : "编辑资料"}</summary>
                            {editor === s.id && <>
                            <div className="directory-edit-context">
                              <strong>{labels[s.class_ref] ?? s.class_ref} · {s.name} · {s.id.slice(-6)}</strong>
                              <button type="button" className="directory-secondary" onClick={closeEditor}>返回名单</button>
                            </div>
                                <StudentForm
                              key={s.id}
                              dirty={editorDirty}
                                  initial={s}
                                  classes={data.classes.map((c) => c.name)}
                                  labels={labels}
                                  busy={busy}
                                  onSave={(v) => save("/students/" + s.id, v)}
                                />
                                {s.record_status === "ACTIVE" ? (
                                  <TransferForm
                                  key={JSON.stringify([s.id, s.version, data.transfer_classes ?? data.classes])}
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
                            </>}
                            </details>}
                            <div className="directory-person-actions">
                              {!movedClass && <button data-action-kind={s.record_status === "ACTIVE" ? "danger" : "secondary"}
                                  type="button"
                                  className="directory-secondary"
                                  disabled={busy}
                                  onClick={() => {
                                    if (editor === s.id && !confirmLeave()) return;
                                    if (
                                      window.confirm(
                                        s.record_status === "ACTIVE"
                                          ? "将“" + studentLabel + "”标为退园？已有记录和家长绑定会保留，当前班级在园人数将减少，可以恢复。"
                                          : "恢复" + s.name + "（" + s.id.slice(-6) + "）到" + (labels[s.class_ref] ?? s.class_ref) + "？",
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
                              </button>}
                                <button data-action-kind="danger"
                                  type="button"
                                  className="directory-secondary"
                                  disabled={busy}
                                  onClick={() => {
                                    if (editor === s.id && !confirmLeave()) return;
                                    if (window.confirm(
                                      "确认从名单中删除“" + studentLabel + "”的资料？历史记录会保留，删除后无法从退园名单恢复。如仍有有效绑定或待处理业务，请先核对并处理。",
                                    )) void save(
                                      "/students/" + s.id + "/remove",
                                      { version: s.version },
                                      "学生资料已从名单删除，历史记录已保留。",
                                    );
                                  }}
                                >
                                  删除资料
                                </button>
                              </div>
                            </>
                          ) : null}
                        </article>
                          );
                        })}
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
                      key={role === "staff" ? draftKey : draftKey + data.classes.map((c) => c.name).join("|")}
                      initial={fresh(data.classes[0]!.name)}
                      classes={data.classes.map((c) => c.name)}
                      labels={labels}
                      busy={busy}
                      onSave={(v) => creation.current ? save(creation.current, v) : Promise.resolve(false)}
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
  dirty,
  onSave,
}: {
  initial: DirectoryStudentInput;
  classes: string[];
  labels: Record<string, string>;
  busy: boolean;
  dirty?: { current: boolean };
  onSave: (v: DirectoryStudentInput) => Promise<boolean>;
}) {
  const [changes, setChanges] = useState<DirectoryStudentInput>();
  useEffect(() => {
    if (!dirty) return;
    dirty.current = !!changes;
    return () => { dirty.current = false; };
  }, [dirty, changes]);
  const draft = changes ?? ("id" in initial ? studentInput(initial as DirectoryStudent) : initial);
  const outdated = draft.version !== initial.version || !classes.includes(draft.class_ref);
  const [validation, setValidation] = useState("");
  const set = <K extends keyof DirectoryStudentInput>(key: K, value: DirectoryStudentInput[K]) =>
    setChanges((current) => ({ ...(current ?? draft), [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (outdated) return;
    const error = validateStudent(draft);
    setValidation(error);
    if (error) return;
    if (await onSave(draft)) {
      setChanges("id" in initial ? undefined : fresh(draft.class_ref));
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
              <button data-action-kind="danger"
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
        {validation && <p role="alert">{validation}</p>}
        {outdated && (
          <p role="alert">
            学生资料或可选班级已变更，请核对后再填写。
            <button type="button" onClick={() => { setChanges(undefined); setValidation(""); }}>载入最新资料</button>
          </p>
        )}
        <button type="submit" disabled={outdated}>{"id" in initial ? "保存学生资料" : "新增学生"}</button>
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
          <button data-action-kind="confirm" type="submit">保存老师资料</button>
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
        <input type="checkbox" key={destination} required disabled={busy || !destination} />
        已核对目标班级
      </label>
      <button type="submit" disabled={busy || !destination}>
        提交转班申请
      </button>
    </form>
  );
}

function RestoreArchived({student, classes, busy, save}: {
  student: DirectoryStudent;
  classes: DirectoryPayload["classes"];
  busy: boolean;
  save: (ref: string) => Promise<boolean>;
}) {
  const [target, setTarget] = useState("");
  const to = classes.find(c => c.name === target && c.status === "ACTIVE");
  return <form className="directory-form" onSubmit={e => {
    e.preventDefault();
    if (!busy && to && window.confirm("将" + student.name + "（" + student.id.slice(-6) + "）从已归档的" +
      student.class_ref + "恢复到" + (to.display_name ?? to.name) + "？保留原档案和已绑定关系。")) void save(to.name);
  }}>
    <p>原班已归档。{!classes.length && "请先创建在用班级。"}</p>
    <label>恢复到班级
      <select required disabled={busy || !classes.length} value={target} onChange={e => setTarget(e.currentTarget.value)}>
        <option value="">请选择在用班级</option>
        {classes.filter(c => c.status === "ACTIVE").map(c => <option key={c.name} value={c.name}>{c.display_name ?? c.name}</option>)}
      </select>
    </label>
    <button type="submit" disabled={busy || !to}>恢复学生</button>
  </form>;
}
