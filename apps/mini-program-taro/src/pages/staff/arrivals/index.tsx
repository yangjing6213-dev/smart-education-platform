import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Checkbox, Input, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { parseAttendanceStaffList, type AttendanceStaffProjection } from "../../../../../../packages/contracts/src/attendance";
import { parseDirectoryPayload, type DirectoryPayload, type DirectoryStudent } from "../../../../../../packages/contracts/src/campus-directory";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { attendanceClock, canArrive, canWithdraw, canRequestCorrection, requestTimeCorrection, writeArrivals } from "../../../directory/arrivals";
import "./index.css";

interface Roster {
  day: string;
  directory: DirectoryPayload;
  rows: readonly AttendanceStaffProjection[];
}

export default function StaffArrivals() {
  const session = useOrganizationPageSession();
  const mounted = useRef(false);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("正在读取今日到校名单…");
  const [roster, setRoster] = useState<Roster>();
  const [className, setClassName] = useState("");
  const [draft, setDraft] = useState<{ id: string; arrival: string; departure: string | null }>();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const authorized = () => mounted.current && hasRoleAccess(session.snapshot, "STAFF");

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => { mounted.current = false; };
  }, []);
  useDidShow(() => { if (mounted.current && !locked.current) void refresh(); });

  async function reload() {
    const { day } = attendanceClock();
    const [data, list] = await Promise.all([
      session.getAuthenticated("/staff/directory"),
      session.getAuthenticated("/staff/attendance-records?service_date=" + day),
    ]);
    const directory = parseDirectoryPayload(data);
    const rows = parseAttendanceStaffList(list, day);
    if (!directory || !rows || day !== attendanceClock().day || !authorized()) throw new Error();
    setDraft(undefined);
    setRoster({ day, directory, rows });
    setSelected([]);
  }

  function lock(value: boolean) {
    locked.current = value;
    if (mounted.current) setBusy(value);
  }

  async function refresh() {
    if (locked.current) return;
    lock(true);
    setRoster(undefined);
    setSelected([]);
    setMessage("正在读取今日到校名单…");
    try {
      const account = await session.restore();
      if (!mounted.current) return;
      if (!hasRoleAccess(account, "STAFF")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const me = resolveWebsiteIdentity(await session.getAuthenticated("/me"));
      if (!mounted.current) return;
      if (me?.role !== "staff" || !me.services.some(item => item.href === "/web/staff/arrivals")) {
        setMessage("当前账号没有学生名单或到校登记权限。");
        return;
      }
      await reload();
      if (mounted.current) setMessage("");
    } catch {
      if (mounted.current) setMessage("今日名单暂时无法读取，请刷新重试。");
    } finally {
      lock(false);
    }
  }

  async function requestCorrection(student: DirectoryStudent, row: AttendanceStaffProjection) {
    if (locked.current || !authorized() || !draft || draft.id !== row.id) return;
    const before = session.snapshot;
    let submitted = false;
    lock(true);
    try {
      const modal = await Taro.showModal({
        title: "核对考勤更正",
        content: [student.name, row.service_date, "到校 " + draft.arrival, draft.departure && "离校 " + draft.departure,
          "提交后由其他审核人复核。"].filter(Boolean).join(" · "),
        confirmText: "提交申请",
      });
      if (!modal.confirm || !authorized() || before !== session.snapshot) return;
      submitted = true;
      await requestTimeCorrection((path, body) => session.postAuthenticated(path, body),
        student, row, draft.arrival, draft.departure);
      if (mounted.current) setMessage("更正申请已提交，等待审核。");
    } catch {
      if (mounted.current) setMessage("未确认更正结果，请先核对最新名单。");
    } finally {
      if (submitted && mounted.current) {
        setDraft(undefined);
        setRoster(undefined);
        try { await reload(); }
        catch { if (mounted.current) setMessage("最新名单暂时无法读取，请刷新核实。"); }
      }
      lock(false);
    }
  }

  async function save(students: DirectoryStudent[], action: "arrive" | "withdraw") {
    if (!authorized() || locked.current || !roster || !students.length) return;
    lock(true);
    const withdraw = action === "withdraw";
    try {
      const confirmation = await Taro.showModal({
        title: withdraw ? "撤回登记" : "确认登记到校",
        content: withdraw
          ? "撤回「" + students[0]!.name + "」今日的到校登记？撤回后可重新登记。"
          : "请核实以下 " + students.length + " 人均已到校：" + students.slice(0, 5).map(s => s.name).join("、") +
            (students.length > 5 ? "等。" : "。"),
        confirmText: withdraw ? "撤回" : "确认登记",
      });
      if (!confirmation.confirm || !authorized()) return;
      setMessage(withdraw ? "正在撤回…" : "正在登记，请停留在本页…");
      let outcome: string;
      try {
        const result = await writeArrivals({
          students, day: roster.day, rows: roster.rows, action, authorized, post: session.postAuthenticated,
        });
        outcome = (withdraw ? "已撤回 " : "已登记 ") + result.saved + " 人。" +
          (result.failed.length ? "未完成 " + result.failed.length + " 人，请核对最新状态：" + result.failed.join("、") : "");
      } catch {
        outcome = "日期、权限或登记状态已变化，请核对名单。";
      }
      if (!mounted.current) return;
      setRoster(undefined);
      setSelected([]);
      try {
        await reload();
      } catch {
        outcome += " 最新名单暂时无法读取，请刷新后再试。";
      }
      if (mounted.current) setMessage(outcome);
    } catch {
      if (mounted.current) setMessage("未能完成确认，请重新操作。");
    } finally {
      lock(false);
    }
  }

  const classes = roster?.directory.classes.filter(c => c.status === "ACTIVE") ?? [];
  const names = ["全部班级", ...classes.map(c => c.display_name ?? c.name)];
  const students = roster?.directory.students.filter(s =>
    s.record_status === "ACTIVE" && (!className || s.class_ref === className) && s.name.includes(query.trim())) ?? [];
  const records = new Map(roster?.rows.map(row => [row.student_id, row]));
  const eligible = students.filter(s => canArrive(s, records.get(s.id), roster!.day));
  const picked = eligible.filter(s => selected.includes(s.id));
  const all = picked.length === eligible.length && !!eligible.length;

  return (
    <View className="community-mini mini-workspace arrivals-page">
      <StaffJobs />
      <View className="arrivals-header">
        <Text className="mini-title">登记到校</Text>
        <Button className="mini-home-return" disabled={busy} onClick={() => void Taro.redirectTo({ url: session.publicHome })}>返回首页</Button>
      </View>
      <View className="arrivals-header">
        <Text className="mini-section-title">{roster?.day ?? attendanceClock().day} · 北京时间</Text>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void refresh()}>刷新</Button>
      </View>
      <Text className="mini-status">按系统当前时间登记，补录请申请考勤更正。</Text>
      {message ? <Text className="mini-status">{message}</Text> : null}
      {roster ? <>
        <View className="arrivals-count">
          <Text>{eligible.length} 人待登记</Text>
          <Text className="arrivals-selected">已选 {picked.length} 人</Text>
        </View>
        <Picker mode="selector" range={names} value={classes.findIndex(c => c.name === className) + 1} disabled={busy}
          onChange={event => { setClassName(classes[Number(event.detail.value) - 1]?.name ?? ""); setSelected([]); }}>
          <View className="mini-field">班级 · {names[classes.findIndex(c => c.name === className) + 1]} ▾</View>
        </Picker>
        <Input className="mini-field" placeholder="按学生姓名筛选" value={query} disabled={busy}
          onInput={event => { setQuery(event.detail.value); setSelected([]); }} />
        <View className="arrivals-header">
          <Text>筛选结果 {students.length} 人</Text>
          <Button size="mini" disabled={busy || !eligible.length} onClick={() => setSelected(all ? [] : eligible.map(s => s.id))}>
            {all ? "取消全选" : "全选可登记"}
          </Button>
        </View>
        {!students.length ? <Text className="mini-status">当前筛选范围暂无学生。</Text> :
          <View className="arrivals-list">
            {students.map(student => {
              const row = records.get(student.id);
              const allowed = canArrive(student, row, roster.day);
              const checked = selected.includes(student.id);
              const status = row?.correction_status === "PENDING" ? "更正待审核"
                : row?.status === "DEPARTED" ? "已离校 " + row.departure_time
                : row?.status === "ARRIVED" ? "已到校 " + row.arrival_time
                : student.attendance_status === "LEAVE" ? "已请假" : allowed ? "未登记" : "暂不可登记";
              const editing = row && draft?.id === row.id ? draft : undefined;
              const now = attendanceClock().time;
              const invalid = editing && (editing.arrival > now || !editing.arrival ||
                (editing.departure !== null && (editing.departure < editing.arrival || editing.departure > now)));
              return <View key={student.id} className="arrivals-item">
                <View className="arrivals-row">
                <View className="arrivals-pick" onClick={() => {
                  if (allowed && !locked.current)
                    setSelected(current => current.includes(student.id) ? current.filter(id => id !== student.id) : [...current, student.id]);
                }}>
                  {allowed ? <Checkbox value={student.id} checked={checked} disabled={busy} color="#477b21" /> : null}
                  <View>
                    <Text>{student.name}</Text>
                    <Text className="mini-status">{classes.find(c => c.name === student.class_ref)?.display_name ?? student.class_ref} · {status}</Text>
                    {row?.leave_overlap && <Text className="arrival-conflict">已离校，时间与请假重叠。请核实后申请考勤更正或联系负责人。</Text>}
                  </View>
                </View>
                {canWithdraw(student, row, roster.day)
                  ? <Button className="mini-danger" size="mini" disabled={busy} onClick={() => void save([student], "withdraw")}>撤回</Button> : null}
                {canRequestCorrection(student, row, roster.day) && !editing &&
                  <Button size="mini" disabled={busy} onClick={() => setDraft({ id: row.id, arrival: row.arrival_time ?? "", departure: row.departure_time })}>申请更正</Button>}
                </View>
                {row && editing && <View className="arrival-correction">
                  <Text>请核实北京时间。更正申请须由其他人独立审核，审核前保留原登记。</Text>
                  <Picker mode="time" value={editing.arrival} disabled={busy}
                    onChange={event => setDraft({ ...editing, arrival: event.detail.value })}>
                    <View className="mini-field">实际到校 {editing.arrival}</View>
                  </Picker>
                  {editing.departure !== null && <Picker mode="time" value={editing.departure} disabled={busy}
                    onChange={event => setDraft({ ...editing, departure: event.detail.value })}>
                    <View className="mini-field">实际离校 {editing.departure}</View>
                  </Picker>}
                  {invalid && <Text className="arrival-conflict">请核对到离校顺序，时间不能晚于现在。</Text>}
                  <Button disabled={busy || !!invalid || (editing.arrival === row.arrival_time && editing.departure === row.departure_time)}
                    onClick={() => void requestCorrection(student, row)}>提交更正申请</Button>
                  <Button disabled={busy} onClick={() => setDraft(undefined)}>取消更正</Button>
                </View>}
              </View>;
            })}
          </View>}
        <Button className="mini-primary arrivals-submit" disabled={busy || !picked.length} onClick={() => void save(picked, "arrive")}>
          一键登记到校（{picked.length} 人）
        </Button>
      </> : null}
      <Button disabled={busy} onClick={() => void Taro.redirectTo({ url: "/pages/staff/workbench/index" })}>返回工作台</Button>
    </View>
  );
}
