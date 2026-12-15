import { menuKey, moveMenu, orderMenu, type StaffEntry } from "../../../components/staff-menu";
import { loadStaffProgress, type StaffProgress } from "../../../components/staff-progress";
import welcome from "../../../assets/tongxin-welcome.png";
import { attendanceClock, canArrive } from "../../../directory/arrivals";
import { parseAttendanceStaffList } from "../../../../../../packages/contracts/src/attendance";
import { directoryObject, parseDirectoryPayload } from "../../../../../../packages/contracts/src/campus-directory";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { Button, Image, Text, View } from "@tarojs/components";
import { staffAttendanceSummary } from "../../../../../../packages/contracts/src/teacher-attendance-calendar";
import { readAttendance } from "../../../attendance/staff-attendance";
import { MiniPeopleSearch } from "../../../directory/people-search";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  loadStaffBindingQueue,
  reviewStaffBinding,
  type StaffBindingDecision,
  type StaffBindingQueueItem,
} from "../../../binding/staff-binding-review";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后查看。";
    if (statusCode === 403) return "当前账号没有关系审核权限。";
    if (statusCode === 409) return "申请已被处理或版本已变化，请刷新列表后再试。";
    if (statusCode === 503) return "机构服务暂未连接，请稍后再试。";
  }
  return "待审核申请暂时无法读取，请稍后重试。";
}

function submittedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toLocaleString("zh-CN");
}

export default function StaffWorkbenchPage() {
  const inviteSession = useOrganizationPageSession();
  const [canAuthorNotice,setCanAuthorNotice]=useState(false);
  const [canReportHealth,setCanReportHealth]=useState(false);
  const [services,setServices]=useState<string[]>([]);
  const [attendance, setAttendance] = useState<ReturnType<typeof staffAttendanceSummary>>();
  const [attendanceError, setAttendanceError] = useState(false);
  const [sections, setSections] = useState<Record<string,StaffProgress[]>>({});
  const [expanded, setExpanded] = useState(false);
  const [arrivals, setArrivals] = useState<{ day:string; count:number | null; overlap:number }>();
  const [drafts, setDrafts] = useState(false);
  const followUp = [...(sections.workbench ?? []), ...(sections.leave ?? []), ...(sections.care ?? [])];
  const records = ["supplies","daily","monthly","child-monthly"].flatMap(key => sections[key] ?? []);
  const progress = (drafts && records.length > 0) || !followUp.length ? records : followUp;
  const today = attendanceClock().day;
  const retries = useRef(new Set<string>());
  const progressRead = useRef(0);
  const [savedOrder, setSavedOrder] = useState<unknown>([]);
  const [moving, setMoving] = useState("");
  const preference = useRef("");
  const pressed = useRef("");
  const attendanceRead = useRef(0);
  const servicesRef=useRef<string[]>([]);
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取老师任务…");
  const [queue, setQueue] = useState<StaffBindingQueueItem[]>([]);
  const [busyId, setBusyId] = useState("");
  const mounted = useRef(false);
  const hasShown = useRef(false);
  const initialLoadDone = useRef(false);
  const queueRefreshInFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void loadInitial();
    return () => {
      mounted.current = false;
      initialLoadDone.current = false;
      attendanceRead.current++;
      progressRead.current++;
    };
  }, []);

  useDidShow(() => {
    if (hasShown.current && initialLoadDone.current) void refreshQueue();
    hasShown.current = true;
  });

  async function loadInitial() {
    const session = await inviteSession.restore();
    if (!mounted.current) return;
    if (!hasRoleAccess(session, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    try{
      const me=await inviteSession.getAuthenticated("/me"),identity=resolveWebsiteIdentity(me);
      if(identity?.role!=="staff")throw new Error();
      if (!mounted.current || !directoryObject(me) || typeof me.actor_id !== "string") return;
      setCanAuthorNotice(identity.noticeAuthor === true);
      servicesRef.current = identity.services.map(s => s.href);
      setServices(servicesRef.current);
      const organization = inviteSession.organization?.selected;
      preference.current = organization ? menuKey(me.actor_id, organization.id) : "";
      try {
        setSavedOrder(preference.current ? Taro.getStorageSync(preference.current) : []);
      } catch {
        setSavedOrder([]);
      }
      setCanReportHealth(directoryObject(me)&&Array.isArray(me.memberships)&&me.memberships.some(m=>directoryObject(m)&&m.status==="ACTIVE"&&Array.isArray(m.capabilities)&&m.capabilities.includes("health:create")));
      await refreshQueue();initialLoadDone.current = true;
    }catch{setQueue([]);setStatus("ERROR");setMessage("老师任务暂时无法读取，请重试。");}
  }

  function attendanceEnabled() {
    return inviteSession.organization?.license?.attendanceEnabled === true;
  }

  async function refreshAttendance() {
    if (!attendanceEnabled() || !servicesRef.current.includes("/web/staff/attendance")) return;
    const sequence = ++attendanceRead.current;
    try {
      const view = await readAttendance(path => inviteSession.getAuthenticated(path));
      if (mounted.current && attendanceRead.current === sequence) {
        setAttendance(staffAttendanceSummary(view));
        setAttendanceError(false);
      }
    } catch {
      if (mounted.current && attendanceRead.current === sequence) {
        setAttendance(undefined);
        setAttendanceError(true);
      }
    }
  }

  async function countArrivals(sequence: number) {
    if (!servicesRef.current.includes("/web/staff/arrivals")) return;
    const { day } = attendanceClock();
    let count: number | null = null;
    let overlap = 0;
    try {
      const [directoryData, attendanceData] = await Promise.all([
        inviteSession.getAuthenticated("/staff/directory"),
        inviteSession.getAuthenticated("/staff/attendance-records?service_date=" + day),
      ]);
      const directory = parseDirectoryPayload(directoryData);
      const rows = parseAttendanceStaffList(attendanceData, day);
      if (directory && rows) {
        const records = new Map(rows.map(row => [row.student_id, row]));
        overlap = rows.filter(row => row.leave_overlap === true).length;
        count = directory.students.filter(student => canArrive(student, records.get(student.id), day)).length;
      }
    } catch { /* 缺少任一来源时不用 0 代替。 */ }
    if (mounted.current && progressRead.current === sequence && hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      setArrivals({day, count, overlap});
    }
  }

  async function refreshProgress(only?: string) {
    const path = "/web/staff/" + only;
    if (only && (!servicesRef.current.includes(path) || retries.current.has(only))) return;
    if (!only) {
      progressRead.current++;
      retries.current.clear();
      setSections({});
      setArrivals(undefined);
      void countArrivals(progressRead.current);
    } else retries.current.add(only);
    const sequence = progressRead.current;
    await loadStaffProgress(inviteSession.getAuthenticated, only ? [path] : servicesRef.current, (service, rows) => {
      if (mounted.current && sequence === progressRead.current && hasRoleAccess(inviteSession.snapshot, "STAFF")) {
        setSections(current => ({ ...current, [service]: rows }));
      }
    });
    if (only && sequence === progressRead.current) retries.current.delete(only);
  }

  async function refreshQueue(resultMessage?: string) {
    if (queueRefreshInFlight.current) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    void refreshAttendance();
    void refreshProgress();
    if(!servicesRef.current.includes("/web/staff/binding")){setQueue([]);setStatus("READY");setMessage("");return;}
    queueRefreshInFlight.current = true;
    setStatus("LOADING");
    try {
      const next = await loadStaffBindingQueue((path) => inviteSession.getAuthenticated(path));
      if (!mounted.current) return;
      setQueue(next);
      setMessage(
        resultMessage ??
          (next.length ? "待审核家长关系申请 " + next.length + " 份" : ""),
      );
      setStatus("READY");
    } catch (error) {
      if (!mounted.current) return;
      setQueue([]);
      setMessage(errorMessage(error));
      setStatus("ERROR");
    } finally {
      queueRefreshInFlight.current = false;
    }
  }

  async function decide(item: StaffBindingQueueItem, action: StaffBindingDecision) {
    if (busyId) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const decisionName = action === "approve" ? "通过" : "驳回";
    const confirmation = await Taro.showModal({
      title: `确认${decisionName}申请`,
      content: `将${decisionName}${item.applicantLabel}提交的${item.studentLabel}关系申请。`,
      confirmText: decisionName,
      cancelText: "再看看",
    });
    if (!confirmation.confirm) return;

    setBusyId(item.id);
    try {
      await reviewStaffBinding(
        (path, body) => inviteSession.postAuthenticated(path, body),
        { id: item.id, version: item.version },
        action,
      );
      if (!mounted.current) return;
      await refreshQueue(
        action === "approve" ? "已通过申请；列表已更新。" : "已驳回申请；列表已更新。",
      );
    } catch (error) {
      if (!mounted.current) return;
      setMessage(errorMessage(error));
      setStatus("ERROR");
    } finally {
      if (mounted.current) setBusyId("");
    }
  }

  async function switchAccount() {
    await inviteSession.logout();
    void Taro.redirectTo({ url: "/pages/auth/login/index" });
  }

  const entries: StaffEntry[] = [];
  const shortcuts: [string, string, string][] = [
    ["/web/staff/attendance","/pages/staff/attendance/index","考勤打卡"],
    ["/web/staff/supplies","/pages/staff/supplies/index","物资申请"],
    ["/web/staff/students","/pages/staff/students/index","班级学生名单"],
    ["/web/staff/arrivals","/pages/staff/arrivals/index","登记到校"],
    ["/web/staff/daily","/pages/staff/daily-report/index","工作日报"],
    ["/web/staff/care","/pages/staff/care-record/index","发布成长记录"],
    ["/web/staff/monthly","/pages/staff/monthly/index","班级月度总结"],
    ["/web/staff/child-monthly","/pages/staff/child-monthly/index","孩子个人月报"],
    ["/web/staff/pickup","/pages/staff/pickup/index","接送核验"],
    ["/web/staff/leave","/pages/staff/leave/index","请假审核"],
  ];
  for (const [service, url, label] of shortcuts) {
    if (!services.includes(service)) continue;
    if (service === "/web/staff/attendance" && !attendanceEnabled()) continue;
    entries.push([url, label]);
  }
  if (canAuthorNotice) entries.push(["/pages/staff/notices/index", "通知起草"]);
  if (canReportHealth) entries.push(["/pages/staff/health-report/index", "健康事项上报"]);
  if (services.includes("/web/staff/care")) entries.push(["/pages/staff/learning/index", "学习跟进与摘要复核"]);
  entries.push(["/pages/usage-guide/index", "使用指导"]);
  // Keep the two on-site actions together on first use. An explicit saved order always wins.
  if (services.includes("/web/staff/pickup") && services.includes("/web/staff/arrivals")) {
    const rank = ([url]: StaffEntry) => url.includes("/arrivals/") ? 0 : url.includes("/pickup/") ? 1 : 2;
    entries.sort((a,b) => rank(a) - rank(b));
  }
  const menu = orderMenu(entries, savedOrder);
  function storeOrder(order: string[]) {
    setSavedOrder(order);
    setMoving("");
    pressed.current = "";
    try {
      if (!preference.current) throw new Error();
      Taro.setStorageSync(preference.current, order);
    } catch {
      void Taro.showToast({ title: "本次排序仅当前页面有效", icon: "none" });
    }
  }
  function openEntry(url: string) {
    if (pressed.current === url || moving === url) return;
    if (moving) storeOrder(moveMenu(menu, moving, url));
    else void Taro.navigateTo({ url });
  }

  return (
    <View className="staff-workbench-page">
      <View className="staff-brand">
        {inviteSession.brand.logo ? <Image className="staff-brand-logo" src={inviteSession.brand.logo} mode="widthFix" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
        <Button className="staff-secondary-button staff-home-button mini-home-return" onClick={()=>void Taro.redirectTo({url:inviteSession.publicHome})}>返回首页</Button>
      </View>

      {services.length > 0 ? <View className="staff-menu">
        <View className="staff-intro">
          <View>
            <Text className="staff-date">{today} · 老师工作台</Text>
            <Text className="staff-title">{!services.includes("/web/staff/arrivals") ? "今日工作"
              : arrivals?.day !== today ? "正在读取到校进度…"
              : arrivals.count === null ? "到校进度暂不可用"
              : arrivals.count + " 人待登记"}</Text>
            {arrivals?.day === today && arrivals.overlap > 0 &&
              <Text className="mini-status">请假与离校时间重叠 {arrivals.overlap} 人，请在登记到校中核对。</Text>}
          </View>
          {inviteSession.brand.original && <Image className="staff-scene" src={welcome} mode="aspectFit" aria-hidden/>}
        </View>
        <View className="staff-menu-grid">
          {menu.map(([url, title], index) => (
            <Button key={url}
              hidden={index > 1 && !moving && !expanded}
              style={index > 1 && !moving && !expanded ? {display:"none"} : undefined}
              className={moving === url ? "staff-menu-active" : index === 0 ? "mini-primary" : ""}
              onLongPress={() => { pressed.current = url; setMoving(url); }}
              onClick={() => openEntry(url)}
            >{title}</Button>
          ))}
        </View>
        {moving ? <View className="staff-sort-tools">
          <Text>点目标位置即可移动并保存</Text>
          <Button size="mini" onClick={() => storeOrder([])}>恢复默认</Button>
          <Button size="mini" onClick={() => { pressed.current = ""; setMoving(""); }}>取消</Button>
        </View> : menu.length > 2 ? <View className="staff-tools">
          <Text className="staff-menu-tip">长按可调整顺序</Text>
          <Button size="mini" onClick={()=>setExpanded(!expanded)}>{expanded ? "收起" : "全部功能"}</Button>
        </View> : null}
      </View> : null}

      {attendanceEnabled() && services.includes("/web/staff/attendance") && <View className="staff-attendance-summary">
        <Text className="staff-section-title">我的排班与打卡</Text>
        {!attendance ? <Text className="staff-copy">{attendanceError ? "考勤暂时无法读取，可进入「考勤打卡」重试。" : "正在读取考勤…"}</Text> : <>
          <Text className="staff-copy">{attendance.campus} · 本月排班 {attendance.scheduledDays} 天 · 已打卡 {attendance.punchedDays} 天</Text>
          {attendance.rows.length ? attendance.rows.map(slot => <View className="staff-attendance-row" key={slot.id}>
            <Text>{slot.name} · {slot.target}</Text><Text>{slot.result}</Text>
          </View>) : <Text className="staff-copy">今日未排班{attendance.nextDate && " · 下次排班 " + attendance.nextDate}</Text>}
        </>}
      </View>}

      <View className="staff-section-heading">
        <View>
          <Text className="staff-section-title">我的工作任务</Text>
          {status === "READY" && message ? <Text className="staff-message">{message}</Text> : null}
        </View>
        <Button
          className="staff-refresh-button mini-refresh-button"
          disabled={status === "LOADING"}
          onClick={() => void refreshQueue()}
        >
          刷新
        </Button>
      </View>

      {status === "LOADING" ? (
        <View className="staff-state-card">
          <Text className="staff-state-title">正在读取</Text>
          <Text className="staff-copy">{message}</Text>
        </View>
      ) : null}

      {status === "ERROR" ? (
        <View className="staff-state-card">
          <Text className="staff-state-title">暂时无法读取</Text>
          <Text className="staff-copy">{message}</Text>
          <Button className="staff-primary-button mini-refresh-button" onClick={() => void loadInitial()}>
            重新读取
          </Button>
        </View>
      ) : null}

      {followUp.length > 0 && records.length > 0 && <View className="mini-home-tabs">
        <Button size="mini" className={!drafts ? "mini-tab-current" : ""} onClick={()=>setDrafts(false)}>待办</Button>
        <Button size="mini" className={drafts ? "mini-tab-current" : ""} onClick={()=>setDrafts(true)}>申请与草稿</Button>
      </View>}
      {progress.length > 0 ? <View className="staff-progress">
        {progress.map((item, index) => (
          <View key={index} className="staff-progress-row">
            <View aria-hidden className={"mini-glyph " + (item.url?.includes("/supplies/") ? "glyph-box"
              : item.url?.includes("/leave/") ? "glyph-calendar" : "glyph-doc")} />
            <View>
              <Text className="staff-section-title">{item.title}</Text>
              <Text className="staff-copy">{item.detail}</Text>
            </View>
            {item.retry && <Button className="mini-refresh-button" size="mini" onClick={() => void refreshProgress(item.retry)}>重试</Button>}
            {item.url ? <Button size="mini" onClick={() => void Taro.navigateTo({ url: item.url! })}>查看</Button> : null}
          </View>
        ))}
      </View> : null}

      {status === "READY" && services.includes("/web/staff/binding")
        ? queue.map((item) => (
            <View className="staff-application-card" key={item.id}>
              <Text className="staff-application-eyebrow">关系申请 · 待审核</Text>
              <Text className="staff-application-title">{item.applicantLabel}</Text>
              <Text className="staff-copy">申请关联：{item.studentLabel}</Text>
              <Text className="staff-copy">关系类型：监护人</Text>
              <Text className="staff-application-date">
                提交时间：{submittedAt(item.submittedAt)}
              </Text>
              <View className="staff-decision-row">
                <Button
                  className="staff-primary-button staff-decision-button"
                  disabled={!!busyId}
                  loading={busyId === item.id}
                  onClick={() => void decide(item, "approve")}
                >
                  通过申请
                </Button>
                <Button
                  className="staff-secondary-button staff-decision-button mini-danger"
                  disabled={!!busyId}
                  onClick={() => void decide(item, "reject")}
                >
                  驳回申请
                </Button>
              </View>
            </View>
          ))
        : null}


      {status === "READY" && <MiniPeopleSearch role="STAFF" />}
      <View className="staff-utility-actions">
       <Button className="staff-secondary-button staff-signout-button" onClick={()=>void switchAccount()}>退出登录</Button>
      </View>
      <View className="mini-dock-space" />
      <View className="mini-dock">
        <Button className="dock-active" onClick={()=>void Taro.pageScrollTo({scrollTop:0,duration:0})}><View aria-hidden className="mini-glyph glyph-home"/>工作台</Button>
        {services.includes("/web/staff/students") && <Button onClick={()=>void Taro.navigateTo({url:"/pages/staff/students/index"})}>
          <View aria-hidden className="mini-glyph glyph-people"/>班级
        </Button>}
        <Button onClick={()=>{setExpanded(true); void Taro.pageScrollTo({scrollTop:0,duration:0});}}><View aria-hidden className="mini-glyph glyph-more"/>全部</Button>
        <Button ariaLabel="我的账号" onClick={()=>void Taro.navigateTo({url:"/pages/account/index"})}><View aria-hidden className="mini-glyph glyph-user"/>我的</Button>
      </View>
    </View>
  );
}
