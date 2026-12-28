import { Button, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { selectedCampus } from "../campus/current-campus";
import { fetchLeaves, leaveRequest, leaveDecision } from "../attendance/teacher-leaves";
import type { TeacherLeave } from "../../../../packages/contracts/src/teacher-attendance";

const statuses = { PENDING:"待审批", APPROVED:"已通过", RETURNED:"已退回" };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
function TimeField({ name, value, change, disabled }: { name:string; value:string; change:(s:string)=>void; disabled:boolean }) {
  const date = value.slice(0,10), time = value.slice(11);
  return <View>
    <Text>{name}</Text>
    <View className="mini-leave-pair">
      <Picker mode="date" value={date} disabled={disabled} onChange={e => change(e.detail.value + "T" + time)}>
        <View className="mini-field">{date} ▼</View>
      </Picker>
      <Picker mode="time" value={time} disabled={disabled} onChange={e => change(date + "T" + e.detail.value)}>
        <View className="mini-field">{time} ▼</View>
      </Picker>
    </View>
  </View>;
}
export function TeacherLeaves({ mode, reload = 0 }: { mode:"admin"|"teacher"|"messages"; reload?: number }) {
  const session = useOrganizationPageSession();
  const manager = mode === "admin";
  const summary = mode === "messages";
  const [from, setFrom] = useState(() => today() + "T08:30");
  const [to, setTo] = useState(() => today() + "T12:00");
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<TeacherLeave[]>();
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0), locked = useRef(false), shown = useRef(false);
  const account = useRef(session.snapshot);
  const campus = useRef(selectedCampus());
  async function load(action?: "REQUEST" | "APPROVED" | "RETURNED", row?: TeacherLeave) {
    if (locked.current) return;
    const id = ++generation.current;
    locked.current = true;
    setBusy(true);
    const current = () => generation.current === id && session.snapshot === account.current && selectedCampus() === campus.current;
    const post = (path: string, body: unknown) => session.postAuthenticated(path,body);
    let committed = false;
    try {
      if (!current()) throw Error();
      setMessage("");
      if (action) {
        const answer = await Taro.showModal({
          title: action === "REQUEST" ? "提交请假" : action === "APPROVED" ? "批准请假" : "退回请假",
          content: ((row?.start_at ?? from) + " 至 " + (row?.end_at ?? to)).replace(/T/g," ") + "（北京时间），请确认。",
        });
        if (!answer.confirm) return;
        if (!current()) throw Error();
        if (action === "REQUEST") await leaveRequest(post, {start_at:from, end_at:to, reason});
        else if (row) await leaveDecision(post,row,action,reason);
        else throw Error();
        committed = true;
        if (!current()) return;
        setSelected("");
        setReason("");
        setMessage(action === "REQUEST" ? "已提交机构管理员审批。" : "已完成审批，结果已发送给老师。");
      }
      const next = await fetchLeaves(p => session.getAuthenticated(p), manager);
      if (!current()) throw Error();
      setRows(next);
      if (selected && !next.some(item => item.id === selected && item.can_review)) {
        setSelected(""); setReason("");
      }
    } catch (error) {
      if (generation.current !== id) return;
      setRows(undefined);
      const conflict = Number((error as {statusCode?:number})?.statusCode) === 409;
      setMessage(!current() ? "当前校区或账号已变化，请重新进入。" :
        committed ? "已提交，请刷新核对结果。" : conflict ? "申请时间冲突或已处理，请刷新核对。" :
        "请假信息暂时无法确认，请刷新核对后再操作。");
    } finally {
      if (generation.current === id) { locked.current = false; setBusy(false); }
    }
  }
  useEffect(() => {
    void load();
  }, [reload]);
  useEffect(() => () => { generation.current++; locked.current = false; }, []);
  useDidHide(() => {
    generation.current++;
    locked.current = false;
    shown.current = true;
    setBusy(false);
    setRows(undefined);
    setSelected("");
    setReason("");
    setMessage("");
  });
  useDidShow(() => {
    if (!shown.current) return;
    shown.current = false;
    // 子页可能刷新了同一登录的快照。仅为只读消息重新绑定，保留校区与未完成请求的校验。
    const currentSession = session.snapshot;
    if (summary && currentSession.status === "READY" && currentSession.roles.includes("STAFF") && selectedCampus() === campus.current) {
      account.current = currentSession;
    }
    void load();
  });
  const display = summary ? rows?.filter(row => row.status !== "PENDING").slice(0,3) : rows;
  if (summary && !message && !display?.length) return null;
  return <View className="mini-leave">
    <Text className="mini-section-title">{manager ? "老师请假审批" : summary ? "站内消息 · 请假审批" : "我的请假"}</Text>
    {mode === "teacher" && rows && <>
      <Text>请填写实际起止时间（北京时间）</Text>
      <TimeField name="开始" value={from} change={setFrom} disabled={busy} />
      <TimeField name="结束" value={to} change={setTo} disabled={busy} />
      {from >= to && <Text>结束时间应晚于开始时间。</Text>}
      <Textarea className="mini-field" maxlength={300} disabled={busy} value={reason} placeholder="请输入请假事由"
        onInput={e => setReason(e.detail.value)} />
      <Button disabled={busy || !reason.trim() || from >= to} onClick={() => void load("REQUEST")}>提交请假申请</Button>
      <Text className="mini-section-title">申请记录</Text>
    </>}
    {message && <Text>{message}</Text>}
    {!summary && <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>刷新请假记录</Button>}
    {!summary && display?.length === 0 && <Text>暂无请假申请。</Text>}
    {display?.map(row => <View key={row.id} className="mini-leave-card">
      <Text>{manager ? row.teacher_name + " · " : ""}{statuses[row.status]}</Text>
      <Text>{row.start_at.replace("T"," ")} 至 {row.end_at.replace("T"," ")}</Text>
      {!summary && <Text>事由　{row.reason}</Text>}
      {!summary && row.review_reason && <Text>审批意见　{row.review_reason}</Text>}
      {manager && row.can_review && (selected !== row.id ?
        <Button disabled={busy} onClick={() => { setReason(""); setSelected(row.id); }}>审批</Button> :
        <>
          <Textarea className="mini-field" maxlength={300} disabled={busy} value={reason} placeholder="填写审批意见"
            onInput={e => setReason(e.detail.value)} />
          <View className="mini-leave-pair">
            <Button disabled={busy || !reason.trim()} onClick={() => void load("APPROVED",row)}>通过</Button>
            <Button disabled={busy || !reason.trim()} onClick={() => void load("RETURNED",row)}>退回</Button>
          </View>
        </>)}
    </View>)}
    {summary && <Button onClick={() => void Taro.navigateTo({url:"/pages/staff/attendance/index?leave=1"})}>查看请假记录</Button>}
  </View>;
}
