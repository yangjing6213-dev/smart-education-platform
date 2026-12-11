import Taro from "@tarojs/taro";
import {
  Button,
  Input,
  Picker,
  Switch,
  Text,
  View,
} from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { communityId } from "../community/client";
import {
  directoryObject, directoryUuid,
  parseDirectoryPayload,
  parseDirectoryStudentInput,
  parseDirectoryStaffInput,
  CARE_TYPES,
  GENDERS,
  WORK_STATUSES,
  type DirectoryPayload,
  type GuardianLink,
  type DirectoryStudentInput,
  type DirectoryStudent,
  type DirectoryStaff,
} from "../../../../packages/contracts/src/campus-directory";
import {
  parseAttendanceStaffList,
  type AttendanceStaffProjection,
} from "../../../../packages/contracts/src/attendance";
function attendanceClock() {
  const local = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}
const empty = { name: "", phone: "" };
const fresh = (class_ref: string): DirectoryStudentInput => ({
  name: "",
  age: null,
  gender: "UNDISCLOSED",
  school: "",
  grade: "",
  class_ref,
  care_type: "LUNCH",
  contacts: [],
  emergency_contact: { ...empty },
  record_status: "ACTIVE",
  version: 0,
});
function studentInput(s: DirectoryStudent): DirectoryStudentInput {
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
    record_status: s.record_status,
    version: s.version,
  };
}
export function DirectoryPanel({
  role,
  verified = false,
}: {
  role: "admin" | "staff" | "parent";
  verified?: boolean;
}) {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<DirectoryPayload>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取名单…"),
    [tab, setTab] = useState("students"),
    [showArchived, setShowArchived] = useState(false),
    [query, setQuery] = useState(""),
    [classFilter, setClassFilter] = useState(""),
    [editing, setEditing] = useState<DirectoryStudent>(),
    [phone, setPhone] = useState("");
  const [arrivals, setArrivals] = useState<readonly AttendanceStaffProjection[]>(),
    [arrivalDay, setArrivalDay] = useState(""),
    [arrivalMessage, setArrivalMessage] = useState(""),
    [confirmArrival, setConfirmArrival] = useState<string>();
  const mounted = useRef(false),
    base = "/" + role + "/directory";
  async function load() {
    const next = parseDirectoryPayload(await inviteSession.getAuthenticated(base));
    if (!next) throw new Error("名单返回内容不正确。");
    if (mounted.current) {
      setData(next);
      setPhone(next.guardian_contact?.phone ?? "");
    }
    if (mounted.current) {
      setConfirmArrival(undefined);
      setArrivals(undefined);
      setArrivalMessage("");
    }
    if (role === "staff") {
      try {
        const me: unknown = await inviteSession.getAuthenticated("/me");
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
            await inviteSession.getAuthenticated("/staff/attendance-records?service_date=" + day),
            day,
          );
          if (!rows) throw new Error("考勤返回内容不正确。");
          if (mounted.current) {
            setArrivals(rows);
            setArrivalDay(day);
          }
        }
      } catch {
        if (mounted.current) setArrivalMessage("今日到校状态暂时无法读取，请刷新名单后再试。");
      }
    }
    return next;
  }
  useEffect(() => {
    mounted.current = true;
    void (async () => {
      try {
        const session = verified ? inviteSession.snapshot : await inviteSession.restore();
        if (
          !hasRoleAccess(
            session,
            role === "admin" ? "ADMIN" : role === "staff" ? "STAFF" : "PARENT",
          )
        ) {
          void Taro.redirectTo({ url: "/pages/auth/login/index" });
          return;
        }
        await load();
        if (mounted.current) setMessage("");
      } catch {
        if (mounted.current) {
          setData(undefined);
          setMessage("名单暂时无法读取，请重试。");
        }
      }
    })();
    return () => {
      mounted.current = false;
    };
  }, [base]);
  async function save(path: string, value: unknown, successMessage = "已保存，相关名单已同步。") {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      await inviteSession.postAuthenticated(base + path, value);
      await load();
      if (mounted.current) setMessage(successMessage);
      return true;
    } catch (e) {
      if (
        mounted.current &&
        e &&
        typeof e === "object" &&
        "statusCode" in e &&
        [401, 403].includes(Number(e.statusCode))
      )
        setData(undefined);
      if (mounted.current)
        setMessage(
          typeof e === "object" && e !== null && "statusCode" in e && e.statusCode === 409
            ? "资料已经更新，请刷新后再试。"
            : "操作未完成，请核对权限和填写内容。",
        );
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function markArrival(student: DirectoryStudent) {
    if (busy || !arrivals || student.record_status !== "ACTIVE") return;
    setBusy(true);
    setConfirmArrival(undefined);
    try {
      const clock = attendanceClock();
      if (clock.day !== arrivalDay) throw new Error("日期已更新。");
      let row = arrivals.find((v) => v.student_id === student.id);
      if (!row) {
        const created = await inviteSession.postAuthenticated("/staff/attendance-records", {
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
        throw new Error("到校状态已变化。");
      }
      await inviteSession.postAuthenticated("/staff/attendance-records/" + row.id + "/arrive", {
        version: row.version,
        time: clock.time,
      });
      await load();
      if (mounted.current) setMessage(student.name + "已登记到校。");
    } catch {
      await load().catch(() => {
        if (mounted.current) setArrivals(undefined);
      });
      if (mounted.current) setMessage("登记未完成或状态已变化，请核对最新状态后重试。");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  useEffect(() => {
    setClassFilter(Taro.getCurrentInstance().router?.params.class ?? "");
  }, []);
  const labels = Object.fromEntries(
    (data?.classes ?? []).map((c) => [c.name, c.display_name ?? c.name]),
  );
  const q = query.trim(),
    students =
      data?.students.filter(
        (s) =>
          (showArchived || s.record_status === "ACTIVE") &&
          (!classFilter || s.class_ref === classFilter) &&
          (!q ||
            [s.name, labels[s.class_ref] ?? s.class_ref, s.school, s.grade].some((v) =>
              v.includes(q),
            )),
      ) ?? [];
  return (
    <View className="community-mini mini-directory mini-workspace">
      {role !== "parent" ? (
        <View className="mini-home-header">
          <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
            返回首页
          </Button>
        </View>
      ) : null}
      {role !== "parent" ? (
        <View className="mini-page-hero">
          <Text className="mini-title">{role === "admin" ? "校区名单" : "班级学生名单"}</Text>
          <Text>
            {role === "admin" ? "管理当前校区的学生、老师和班级。" : "仅显示你负责班级的学生。"}
          </Text>
        </View>
      ) : (
        <Text className="mini-section-title">孩子资料</Text>
      )}
      <Text className="mini-status">{message}</Text>
      {arrivalMessage ? <Text className="mini-status">{arrivalMessage}</Text> : null}
      {role !== "admin" ? (
        <>
          <Button className="mini-refresh-button"
            disabled={busy}
            onClick={() =>
              void load()
                .then(() => setMessage("名单已更新。"))
                .catch(() => {
                  setData(undefined);
                  setMessage("读取失败，请重试。");
                })
            }
          >
            刷新名单
          </Button>
        </>
      ) : null}
      {!data ? null : (
        <>
          {role === "admin" ? (
            <>
              <View className="mini-actions">
                <Button onClick={() => setTab("students")}>学生名单</Button>
                <Button onClick={() => setTab("staff")}>老师名单</Button>
                <Button className="mini-refresh-button"
                  disabled={busy}
                  onClick={() =>
                    void load()
                      .then(() => setMessage("名单已更新。"))
                      .catch(() => {
                        setData(undefined);
                        setMessage("读取失败，请重试。");
                      })
                  }
                >
                  刷新名单
                </Button>
              </View>
              <Button onClick={() => void Taro.navigateTo({ url: "/pages/admin/classes/index" })}>
                班级清单与创建
              </Button>
              <NewAccount data={data} busy={busy} save={(value) => save("/accounts", value)} />
              <ManagedLogins key={data.campus.id} tenantId={data.campus.tenant_id} />
            </>
          ) : null}
          {role !== "parent" ? (
            <Picker
              range={[
                "全部班级",
                ...data.classes.map((c) => c.display_name ?? c.name),
                ...(role === "admin" ? ["未分班老师"] : []),
              ]}
              value={
                classFilter
                  ? Math.max(0, data.classes.findIndex((c) => c.name === classFilter) + 1)
                  : 0
              }
              onChange={(e) => {
                const i = Number(e.detail.value);
                setClassFilter(i === 0 ? "" : (data.classes[i - 1]?.name ?? "__unassigned"));
              }}
            >
              <View className="mini-field">
                按班级筛选：
                {classFilter === "__unassigned"
                  ? "未分班老师"
                  : (labels[classFilter] ?? "全部班级")}{" "}
                ▼
              </View>
            </Picker>
          ) : null}
          {tab === "students" || role !== "admin" ? (
            <>
              {role !== "parent" ? (
                <>
                  <Input
                    className="mini-field"
                    ariaLabel="查找学生"
                    value={query}
                    onInput={(e) => setQuery(e.detail.value)}
                    placeholder="姓名、班级或学校"
                  />
                  <View className="mini-switch">
                    <Switch
                      checked={showArchived}
                      onChange={(e) => setShowArchived(e.detail.value)}
                      color="#1c7039"
                    />
                    <Text>显示退园学生</Text>
                  </View>
                </>
              ) : null}
              {[...new Set(students.map((s) => s.class_ref))].map((ref) => (
                <View className="mini-class-group" key={ref}>
                  <Text className="mini-section-title">{labels[ref] ?? ref}</Text>
                  {students
                    .filter((s) => s.class_ref === ref)
                    .map((s) => (
                      <View className="mini-community-row" key={s.id}>
                        <Text className="mini-section-title">
                          {s.name} ·{" "}
                          {s.record_status === "ARCHIVED"
                            ? "退园"
                            : s.attendance_status === "LEAVE"
                              ? "请假"
                              : "正常"}
                        </Text>
                        <Text>班级：{labels[s.class_ref] ?? s.class_ref}</Text>
                        <Text>
                          年龄：{s.age ?? "未填写"}　性别：{GENDERS[s.gender]}
                        </Text>
                        <Text>
                          学校：{s.school || "未填写"}　年级：{s.grade || "未填写"}
                        </Text>
                        <Text>类型：{CARE_TYPES[s.care_type]}</Text>
                        {s.contacts.map((c, i) => (
                          <Text key={i}>
                            {c.relation}：{c.name} · {c.phone}
                          </Text>
                        ))}
                        <Text>
                          绑定家长：
                          {s.bound_guardians
                            .map(
                              (g) =>
                                g.name +
                                (g.relation ? "（" + g.relation + "）" : "") +
                                (g.phone ? " · " + g.phone : ""),
                            )
                            .join("；") || "尚未绑定账号"}
                        </Text>
                        <Text>
                          紧急联系人：
                          {s.emergency_contact.name
                            ? s.emergency_contact.name + " · " + s.emergency_contact.phone
                            : "未填写"}
                        </Text>
                        {role === "staff" && arrivals && s.record_status === "ACTIVE"
                          ? (() => {
                              const row = arrivals.find((v) => v.student_id === s.id);
                              const eligible =
                                !row ||
                                (row.status === "NOT_ARRIVED" &&
                                  row.correction_status !== "PENDING" &&
                                  row.actions.includes("arrive"));
                              return (
                                <View>
                                  <Text>
                                    今日到校：
                                    {row?.status === "DEPARTED"
                                      ? "已离校 " + row.departure_time
                                      : row?.status === "ARRIVED"
                                        ? "已到校 " + row.arrival_time
                                        : "未登记"}
                                    {row?.correction_status === "PENDING" ? "（更正待审核）" : ""}
                                  </Text>
                                  {eligible ? (
                                    confirmArrival === s.id ? (
                                      <View>
                                        <Text>请确认学生已实际到校，再完成登记。</Text>
                                        <Button disabled={busy} onClick={() => void markArrival(s)}>
                                          确认到校
                                        </Button>
                                        <Button
                                          disabled={busy}
                                          onClick={() => setConfirmArrival(undefined)}
                                        >
                                          取消
                                        </Button>
                                      </View>
                                    ) : (
                                      <Button
                                        disabled={busy}
                                        onClick={() => setConfirmArrival(s.id)}
                                      >
                                        登记到校
                                      </Button>
                                    )
                                  ) : null}
                                </View>
                              );
                            })()
                          : null}
                        {role !== "parent" ? (
                          <>
                            <Button disabled={busy} onClick={() => setEditing(s)}>
                              编辑资料
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() =>
                                void (async () => {
                                  const result = await Taro.showModal({
                                    title: s.record_status === "ACTIVE" ? "办理退园" : "恢复学生",
                                    content: "已有业务记录和家长绑定将保留。",
                                    confirmText: "确认",
                                    cancelText: "取消",
                                  });
                                  if (result.confirm)
                                    await save("/students/" + s.id, {
                                      ...studentInput(s),
                                      record_status:
                                        s.record_status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                                    });
                                })()
                              }
                            >
                              {s.record_status === "ACTIVE" ? "办理退园" : "恢复学生"}
                            </Button>
                          </>
                        ) : null}
                      </View>
                    ))}
                </View>
              ))}
              {!students.length ? <Text>当前范围暂无符合条件的学生。</Text> : null}
              {role !== "parent" ? (
                <>
                  <Text className="mini-section-title">
                    {editing ? "编辑学生资料" : "增加学生"}
                  </Text>
                  {data.classes.length ? (
                    <StudentForm
                      key={
                        (editing?.id ?? "new") +
                        "-" +
                        (editing?.version ?? 0) +
                        "-" +
                        data.classes.length
                      }
                      initial={editing ? studentInput(editing) : fresh(data.classes[0]!.name)}
                      existing={!!editing}
                      classes={data.classes.map((c) => c.name)}
                      labels={labels}
                      busy={busy}
                      save={async (value) => {
                        const ok = await save(
                          "/students/" + (editing?.id ?? (await communityId())),
                          value,
                        );
                        if (ok) setEditing(undefined);
                        return ok;
                      }}
                    />
                  ) : (
                    <Text>
                      {role === "admin"
                        ? "请先在班级清单创建班级。"
                        : "请联系管理员为账号分配班级。"}
                    </Text>
                  )}
                  {editing && editing.record_status === "ACTIVE" ? (
                    <MiniTransfer
                      student={editing}
                      classes={data.transfer_classes ?? data.classes}
                      busy={busy}
                      save={(target) =>
                        save(
                          "/students/" + editing.id + "/transfer",
                          { destination_class_ref: target },
                          "转班申请已提交，另一位审核人批准后生效。",
                        )
                      }
                    />
                  ) : null}
                  {editing ? (
                    <Button disabled={busy} onClick={() => setEditing(undefined)}>
                      取消编辑
                    </Button>
                  ) : null}
                </>
              ) : null}
              {role === "parent" && data.guardian_contact ? (
                <View className="mini-community-row">
                  <Text className="mini-section-title">我的联系电话</Text>
                  <Text>保存后将同步到孩子的班级名单。</Text>
                  <Input
                    className="mini-field"
                    ariaLabel="我的联系电话"
                    value={phone}
                    maxlength={30}
                    onInput={(e) => setPhone(e.detail.value)}
                  />
                  <Button
                    disabled={busy || !phone.trim()}
                    onClick={() =>
                      void save("/contact", {
                        phone: phone.trim(),
                        version: data.guardian_contact!.version,
                      })
                    }
                  >
                    保存联系电话
                  </Button>
                </View>
              ) : null}
            </>
          ) : (
            <>
              {[...data.classes.map((c) => c.name), "__unassigned"]
                .filter((ref) => !classFilter || classFilter === ref)
                .map((ref) => (
                  <View className="mini-class-group" key={ref}>
                    <Text className="mini-section-title">
                      {ref === "__unassigned" ? "未分班老师" : (labels[ref] ?? ref)}
                    </Text>
                    {data.staff
                      .filter((s) =>
                        ref === "__unassigned" ? s.classes.length === 0 : s.classes.includes(ref),
                      )
                      .map((s) => (
                        <StaffForm
                          key={s.actor_id + "-" + s.version}
                          staff={s}
                          labels={labels}
                          busy={busy}
                          save={(v) => save("/staff/" + s.actor_id, v)}
                        />
                      ))}
                  </View>
                ))}
              {!data.staff.length ? <Text>当前校区尚未创建老师账号。</Text> : null}
            </>
          )}
        </>
      )}
      {role !== "parent" ? (
        <View className="mini-actions">
          <Button
            onClick={() =>
              void Taro.redirectTo({
                url:
                  role === "admin"
                    ? "/pages/admin/community/index"
                    : "/pages/staff/workbench/index",
              })
            }
          >
            {role === "admin" ? "机构管理工作台" : "老师工作台"}
          </Button>
          <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
            我的账号
          </Button>
        </View>
      ) : null}
    </View>
  );
}
function StudentForm({
  initial,
  existing,
  classes,
  labels,
  busy,
  save,
}: {
  initial: DirectoryStudentInput;
  existing: boolean;
  classes: string[];
  labels: Record<string, string>;
  busy: boolean;
  save: (v: DirectoryStudentInput) => Promise<boolean>;
}) {
  const [v, setV] = useState(initial),
    [message, setMessage] = useState("");
  const set = <K extends keyof DirectoryStudentInput>(key: K, value: DirectoryStudentInput[K]) =>
    setV((s) => ({ ...s, [key]: value }));
  async function submit() {
    const input = parseDirectoryStudentInput(v);
    if (!input) {
      setMessage("请核对姓名、年龄和完整的联系人资料。");
      return;
    }
    if (await save(input)) {
      setMessage("");
      if (!existing) setV(fresh(v.class_ref));
    }
  }
  return (
    <View className="mini-community-row">
      <Text>{message}</Text>
      <Text>姓名</Text>
      <Input
        className="mini-field"
        ariaLabel="学生姓名"
        value={v.name}
        maxlength={80}
        disabled={busy}
        onInput={(e) => set("name", e.detail.value)}
      />
      <Text>年龄</Text>
      <Input
        className="mini-field"
        ariaLabel="年龄"
        type="number"
        value={v.age === null ? "" : String(v.age)}
        disabled={busy}
        onInput={(e) => set("age", e.detail.value === "" ? null : Number(e.detail.value))}
      />
      <Picker
        range={Object.values(GENDERS)}
        value={Object.keys(GENDERS).indexOf(v.gender)}
        disabled={busy}
        onChange={(e) =>
          set(
            "gender",
            Object.keys(GENDERS)[Number(e.detail.value)] as DirectoryStudentInput["gender"],
          )
        }
      >
        <View className="mini-field">性别：{GENDERS[v.gender]} ▼</View>
      </Picker>
      <Text>学校</Text>
      <Input
        className="mini-field"
        value={v.school}
        ariaLabel="学校"
        maxlength={120}
        disabled={busy}
        onInput={(e) => set("school", e.detail.value)}
      />
      <Text>年级</Text>
      <Input
        className="mini-field"
        value={v.grade}
        ariaLabel="年级"
        maxlength={40}
        disabled={busy}
        onInput={(e) => set("grade", e.detail.value)}
      />
      {existing ? (
        <Text>当前班级：{labels[v.class_ref] ?? v.class_ref}。变更班级请在下方单独提交。</Text>
      ) : (
        <Picker
          range={classes.map((c) => labels[c] ?? c)}
          value={Math.max(0, classes.indexOf(v.class_ref))}
          disabled={busy || existing}
          onChange={(e) => set("class_ref", classes[Number(e.detail.value)]!)}
        >
          <View className="mini-field">班级：{labels[v.class_ref] ?? v.class_ref} ▼</View>
        </Picker>
      )}
      <Picker
        range={Object.values(CARE_TYPES)}
        value={Object.keys(CARE_TYPES).indexOf(v.care_type)}
        disabled={busy}
        onChange={(e) =>
          set(
            "care_type",
            Object.keys(CARE_TYPES)[Number(e.detail.value)] as DirectoryStudentInput["care_type"],
          )
        }
      >
        <View className="mini-field">类型：{CARE_TYPES[v.care_type]} ▼</View>
      </Picker>
      <Text className="mini-section-title">家长及联系人</Text>
      {v.contacts.map((c, i) => (
        <View key={i}>
          {(["relation", "name", "phone"] as const).map((key, n) => (
            <View key={key}>
              <Text>{["关系（可自定义）", "联系人姓名", "联系电话"][n]}</Text>
              <Input
                className="mini-field"
                ariaLabel={["关系", "联系人姓名", "联系人电话"][n]}
                value={c[key]}
                maxlength={key === "phone" ? 30 : 40}
                disabled={busy}
                onInput={(e) =>
                  set(
                    "contacts",
                    v.contacts.map((item, index) =>
                      index === i ? { ...item, [key]: e.detail.value } : item,
                    ),
                  )
                }
              />
            </View>
          ))}
          <Button
            disabled={busy}
            onClick={() =>
              set(
                "contacts",
                v.contacts.filter((_, n) => n !== i),
              )
            }
          >
            移除此联系人
          </Button>
        </View>
      ))}
      <Button
        disabled={busy || v.contacts.length >= 6}
        onClick={() => set("contacts", [...v.contacts, { relation: "", name: "", phone: "" }])}
      >
        增加联系人
      </Button>
      <Text>紧急联系人姓名</Text>
      <Input
        className="mini-field"
        ariaLabel="紧急联系人姓名"
        value={v.emergency_contact.name}
        maxlength={80}
        disabled={busy}
        onInput={(e) => set("emergency_contact", { ...v.emergency_contact, name: e.detail.value })}
      />
      <Text>紧急联系电话</Text>
      <Input
        className="mini-field"
        ariaLabel="紧急联系电话"
        value={v.emergency_contact.phone}
        maxlength={30}
        disabled={busy}
        onInput={(e) => set("emergency_contact", { ...v.emergency_contact, phone: e.detail.value })}
      />
      <Button className="mini-primary" disabled={busy} onClick={() => void submit()}>
        {existing ? "保存学生资料" : "增加学生"}
      </Button>
    </View>
  );
}
function StaffForm({
  staff: s,
  labels,
  busy,
  save,
}: {
  staff: DirectoryStaff;
  labels: Record<string, string>;
  busy: boolean;
  save: (v: unknown) => Promise<boolean>;
}) {
  const [education, setEducation] = useState(s.education),
    [phone, setPhone] = useState(s.phone),
    [emergency, setEmergency] = useState(s.emergency_contact),
    [status, setStatus] = useState(s.work_status),
    [message, setMessage] = useState("");
  async function submit() {
    const input = parseDirectoryStaffInput({
      education,
      phone,
      emergency_contact: emergency,
      work_status: status,
      classes: s.classes,
      version: s.version,
    });
    if (!input) {
      setMessage("请核对完整的联系人资料。");
      return;
    }
    await save(input);
  }
  return (
    <View className="mini-community-row">
      <Text className="mini-section-title">{s.name}</Text>
      <Text>负责班级：{s.classes.map((c) => labels[c] ?? c).join("、") || "尚未分配"}</Text>
      <Text>{message}</Text>
      <Text>请在班级清单调整负责老师。</Text>
      <Text>学历</Text>
      <Input
        className="mini-field"
        ariaLabel="老师学历"
        value={education}
        disabled={busy}
        maxlength={80}
        onInput={(e) => setEducation(e.detail.value)}
      />
      <Text>联系方式</Text>
      <Input
        className="mini-field"
        ariaLabel="老师联系电话"
        value={phone}
        disabled={busy}
        maxlength={30}
        onInput={(e) => setPhone(e.detail.value)}
      />
      <Text>紧急联系人</Text>
      <Input
        className="mini-field"
        ariaLabel="老师紧急联系人"
        value={emergency.name}
        disabled={busy}
        maxlength={80}
        onInput={(e) => setEmergency((v) => ({ ...v, name: e.detail.value }))}
      />
      <Text>紧急联系电话</Text>
      <Input
        className="mini-field"
        ariaLabel="老师紧急联系电话"
        value={emergency.phone}
        disabled={busy}
        maxlength={30}
        onInput={(e) => setEmergency((v) => ({ ...v, phone: e.detail.value }))}
      />
      <Picker
        range={Object.values(WORK_STATUSES)}
        value={Object.keys(WORK_STATUSES).indexOf(status)}
        disabled={busy}
        onChange={(e) =>
          setStatus(Object.keys(WORK_STATUSES)[Number(e.detail.value)] as typeof status)
        }
      >
        <View className="mini-field">状态：{WORK_STATUSES[status]} ▼</View>
      </Picker>
      <Button disabled={busy} onClick={() => void submit()}>
        保存老师资料
      </Button>
    </View>
  );
}

function ManagedLogins({ tenantId }: { tenantId: string }) {
  const session = useOrganizationPageSession();
  const [rows, setRows] = useState<{ id: string; name: string }[]>();
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const lock = useRef(false);
  const query = "?tenant_id=" + tenantId;

  async function load() {
    const [identity, list] = await Promise.all([
      session.getAuthenticated("/me"),
      session.getAuthenticated("/identity/managed-accounts" + query),
    ]);
    if (!directoryObject(identity) || !directoryUuid(identity.actor_id) || !Array.isArray(list))
      throw new Error("账号名单暂时无法读取。");
    const values = list.flatMap(row => directoryObject(row) && directoryUuid(row.actor_id) &&
      row.actor_id !== identity.actor_id && typeof row.display_name === "string" &&
      (row.account_status === "ACTIVE" || row.account_status === "SUSPENDED")
      ? [{ id: row.actor_id, name: row.display_name + " · " +
        (row.role === "STAFF" ? "老师" : row.role === "GUARDIAN" ? "家长" : "机构管理员") }] : []);
    setRows(values);
    setSelected(0);
    return values;
  }

  async function run(remove: boolean) {
    const row = rows?.[selected];
    if (lock.current || (remove && !row)) return;
    lock.current = true;
    setBusy(true);
    setStatus("");
    try {
      if (remove && row) {
        const choice = await Taro.showModal({
          title: "删除登录账号", content: "将撤销「" + row.name + "」的登录资格，历史业务记录保留。",
        });
        if (!choice.confirm) return;
        const receipt = await session.patchAuthenticated("/identity/managed-accounts/" + row.id + "/status" + query, { status: "REVOKED" });
        if (!directoryObject(receipt) || receipt.updated !== true || receipt.status !== "REVOKED")
          throw new Error("账号删除结果暂时无法核对。");
      }
      const current = await load();
      if (remove && !current.some(item => item.id === row?.id)) setStatus("登录资格已撤销。");
    } catch {
      setStatus("暂时无法读取或修改账号，请核对当前校区和账号权限。");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return <View className="mini-community-row">
    <Text className="mini-section-title">登录账号</Text>
    <Button className="mini-refresh-button" disabled={busy} onClick={() => void run(false)}>{rows ? "刷新账号" : "读取账号"}</Button>
    {rows && rows.length > 0 && <>
      <Picker range={rows.map(row => row.name)} value={selected} disabled={busy}
        onChange={event => setSelected(Number(event.detail.value))}>
        <View className="mini-field">{rows[selected]?.name}</View>
      </Picker>
      <Button disabled={busy || !rows[selected]} onClick={() => void run(true)}>删除账号</Button>
    </>}
    {rows?.length === 0 && <Text>当前校区没有可管理的其他账号。</Text>}
    {status && <Text>{status}</Text>}
  </View>;
}

function NewAccount({
  data,
  busy,
  save,
}: {
  data: DirectoryPayload;
  busy: boolean;
  save: (value: unknown) => Promise<boolean>;
}) {
  const [role, setRole] = useState<"GUARDIAN" | "STAFF" | "INSTITUTION_ADMIN">("GUARDIAN"),
    [username, setUsername] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [campusChosen, setCampusChosen] = useState(false),
    [staffStartDate, setStaffStartDate] = useState(""),
    [student, setStudent] = useState(""),
    [relation, setRelation] = useState(""),
    [phone, setPhone] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [message, setMessage] = useState(""),
    [createError, setCreateError] = useState("");
  const students = data.students.filter((s) => s.record_status === "ACTIVE"),
    roles = ["GUARDIAN", "STAFF", "INSTITUTION_ADMIN"] as const,
    labels = ["家长", "老师", "机构管理员"];
  async function submit() {
    if (
      username.trim().length < 6 ||
      !/[A-Za-z]/u.test(password) ||
      !/[0-9]/u.test(password) ||
      !name.trim() ||
      !campusChosen
    ) {
      setCreateError("请选择校区，填写姓名、至少六位的账号和包含英文与数字的密码。");
      return;
    }
    if (
      (role === "GUARDIAN" && (!student || !relation.trim() || !phone.trim() || !confirmed))
    ) {
      setCreateError("请补齐学生绑定资料。");
      return;
    }
    setCreateError("");
    const guardian: GuardianLink | undefined =
      role === "GUARDIAN"
        ? { student_id: student, relation: relation.trim(), phone: phone.trim(), confirmed: true }
        : undefined;
    if (
      await save({
        username: username.trim(),
        display_name: name.trim(),
        password,
        role,
        campus_id: data.campus.id,
        ...(role === "STAFF" && staffStartDate ? { staff_start_date: staffStartDate } : {}),
        ...(guardian ? { guardian } : {}),
      })
    ) {
      setUsername("");
      setName("");
      setPassword("");
      setStaffStartDate("");
      setRelation("");
      setPhone("");
      setConfirmed(false);
      setStudent("");
      setMessage("账号已创建。请通过可靠方式把初始密码交给本人。");
    } else {
      setCreateError("账号创建未完成，请核对账号和校区后重试。");
    }
  }
  return (
    <View className="mini-community-row">
      <Text className="mini-section-title">创建账号</Text>
      <Text>{message}</Text>
      <Picker
        range={["请选择所属校区", data.campus.name]}
        value={campusChosen ? 1 : 0}
        disabled={busy}
        onChange={(e) => setCampusChosen(Number(e.detail.value) === 1)}
      >
        <View className="mini-field">所属校区：{campusChosen ? data.campus.name : "请选择"} ▼</View>
      </Picker>
      <Text>登录用户名</Text>
      <Input
        className="mini-field"
        ariaLabel="新账号用户名"
        value={username}
        disabled={busy}
        maxlength={1000}
        onInput={(e) => setUsername(e.detail.value)}
      />
      <Text>姓名</Text>
      <Input
        className="mini-field"
        ariaLabel="新账号姓名"
        value={name}
        disabled={busy}
        maxlength={80}
        onInput={(e) => setName(e.detail.value)}
      />
      <Text>初始密码</Text>
      <Input
        className="mini-field"
        ariaLabel="新账号初始密码"
        value={password}
        password
        disabled={busy}
        maxlength={1000}
        onInput={(e) => setPassword(e.detail.value)}
      />
      <Picker
        range={labels}
        value={roles.indexOf(role)}
        disabled={busy}
        onChange={(e) => setRole(roles[Number(e.detail.value)]!)}
      >
        <View className="mini-field">角色：{labels[roles.indexOf(role)]} ▼</View>
      </Picker>
      {role === "STAFF" && <>
        <Picker mode="date" value={staffStartDate} start="1900-01-01" end="2099-12-31"
          disabled={busy} onChange={event => setStaffStartDate(String(event.detail.value))}>
          <View className="mini-field">上岗日期（选填）：{staffStartDate || "请选择"} ▼</View>
        </Picker>
        <Text>创建后到「班级清单」分配负责班级。</Text>
      </>}
      {role === "GUARDIAN" ? (
        <>
          <Picker
            range={students.map((s) => s.name + " · " + s.class_ref)}
            disabled={busy || !students.length}
            onChange={(e) => setStudent(students[Number(e.detail.value)]?.id ?? "")}
          >
            <View className="mini-field">
              绑定学生：{students.find((s) => s.id === student)?.name ?? "请选择"} ▼
            </View>
          </Picker>
          <Text>与学生的关系（可自定义）</Text>
          <Input
            className="mini-field"
            ariaLabel="家长与学生关系"
            value={relation}
            maxlength={40}
            disabled={busy}
            onInput={(e) => setRelation(e.detail.value)}
          />
          <Text>家长联系电话</Text>
          <Input
            className="mini-field"
            ariaLabel="新家长联系电话"
            value={phone}
            maxlength={30}
            disabled={busy}
            onInput={(e) => setPhone(e.detail.value)}
          />
          <View className="mini-switch">
            <Switch
              checked={confirmed}
              disabled={busy}
              color="#1c7039"
              onChange={(e) => setConfirmed(e.detail.value)}
            />
            <Text>我已核对学生与监护人关系，并已取得所需授权。</Text>
          </View>
        </>
      ) : null}
      <View style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16rpx" }}>
        <Button className="mini-primary" style={{ width: "auto", margin: 0 }} disabled={busy}
          onClick={() => void submit()}>创建账号</Button>
        {createError && <Text style={{ flex: "1 1 180rpx", color: "#9b3028" }}>{createError}</Text>}
      </View>
    </View>
  );
}

function MiniTransfer({
  student,
  classes,
  busy,
  save,
}: {
  student: DirectoryStudent;
  classes: { name: string; display_name?: string }[];
  busy: boolean;
  save: (target: string) => Promise<boolean>;
}) {
  const [target, setTarget] = useState("");
  const options = classes.filter((c) => c.name !== student.class_ref);
  return (
    <View className="mini-community-row">
      <Text className="mini-section-title">变更班级</Text>
      <Text>变更班级单独送审，其他资料请先保存。另一位审核人批准后生效。</Text>
      <Picker
        range={["请选择同校区班级", ...options.map((c) => c.display_name ?? c.name)]}
        value={Math.max(0, options.findIndex((c) => c.name === target) + 1)}
        disabled={busy}
        onChange={(e) => setTarget(options[Number(e.detail.value) - 1]?.name ?? "")}
      >
        <View className="mini-field">
          目标班级：{(options.find((c) => c.name === target)?.display_name ?? target) || "请选择"} ▼
        </View>
      </Picker>
      <Button
        disabled={busy || !target}
        onClick={() =>
          void (async () => {
            const result = await Taro.showModal({
              title: "提交转班申请",
              content: "确认目标班级后，将由另一位负责人审核。",
              confirmText: "提交",
              cancelText: "取消",
            });
            if (result.confirm && (await save(target))) setTarget("");
          })()
        }
      >
        提交转班申请
      </Button>
    </View>
  );
}
