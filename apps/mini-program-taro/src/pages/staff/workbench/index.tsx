import { directoryObject } from "../../../../../../packages/contracts/src/campus-directory";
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
  const [canReportHealth,setCanReportHealth]=useState(false);
  const [services,setServices]=useState<string[]>([]);
  const [attendance, setAttendance] = useState<ReturnType<typeof staffAttendanceSummary>>();
  const [attendanceError, setAttendanceError] = useState(false);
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
      servicesRef.current=identity.services.map(s=>s.href);setServices(servicesRef.current);
      setCanReportHealth(directoryObject(me)&&Array.isArray(me.memberships)&&me.memberships.some(m=>directoryObject(m)&&m.status==="ACTIVE"&&Array.isArray(m.capabilities)&&m.capabilities.includes("health:create")));
      await refreshQueue();initialLoadDone.current = true;
    }catch{setQueue([]);setStatus("ERROR");setMessage("老师任务暂时无法读取，请重试。");}
  }

  function attendanceEnabled() {
    return inviteSession.organization?.license?.features?.includes("attendance") === true;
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

  async function refreshQueue(resultMessage?: string) {
    if (queueRefreshInFlight.current) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    void refreshAttendance();
    if(!servicesRef.current.includes("/web/staff/binding")){setQueue([]);setStatus("READY");setMessage("请选择下方已开通的老师任务。");return;}
    queueRefreshInFlight.current = true;
    setStatus("LOADING");
    try {
      const next = await loadStaffBindingQueue((path) => inviteSession.getAuthenticated(path));
      if (!mounted.current) return;
      setQueue(next);
      setMessage(
        resultMessage ??
          (next.length ? "仅显示当前账号有权审核的申请。" : "当前校区暂无待审核关系申请。"),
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

  return (
    <View className="staff-workbench-page">
      <View className="staff-brand">
        {inviteSession.brand.logo ? <Image className="staff-brand-logo" src={inviteSession.brand.logo} mode="widthFix" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
        <Button className="staff-secondary-button staff-home-button mini-home-return" onClick={()=>void Taro.redirectTo({url:inviteSession.publicHome})}>返回首页</Button>
      </View>

      {status === "READY" && <MiniPeopleSearch role="STAFF" />}
      <View className="staff-intro">
        <Text className="staff-title">老师工作台</Text>
        <Text className="staff-copy">
          查看当前校区、负责班级和已开通的工作任务。
        </Text>
      </View>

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
          <Text className="staff-section-title">{services.includes("/web/staff/binding")?"家长关系申请":"我的工作任务"}</Text>
          <Text className="staff-message">{message}</Text>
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

      {status === "READY" && services.includes("/web/staff/binding") && queue.length === 0 ? (
        <View className="staff-state-card">
          <Text className="staff-state-title">暂无待审核申请</Text>
          <Text className="staff-copy">家长提交申请后，会显示在这里。无需切换到其他页面查找。</Text>
        </View>
      ) : null}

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
                  className="staff-secondary-button staff-decision-button"
                  disabled={!!busyId}
                  onClick={() => void decide(item, "reject")}
                >
                  驳回申请
                </Button>
              </View>
            </View>
          ))
        : null}


      <View className="staff-footer-actions">
       {[
        ["/web/staff/attendance","/pages/staff/attendance/index","考勤打卡"],
        ["/web/staff/supplies","/pages/staff/supplies/index","物资申请"],
        ["/web/staff/students","/pages/staff/students/index","班级学生名单"],
        ["/web/staff/daily","/pages/staff/daily-report/index","工作日报"],
        ["/web/staff/care","/pages/staff/care-record/index","发布成长记录"],
        ["/web/staff/monthly","/pages/staff/monthly/index","班级月度总结"],
        ["/web/staff/child-monthly","/pages/staff/child-monthly/index","孩子个人月报"],
        ["/web/staff/pickup","/pages/staff/pickup/index","接送核验"],
        ["/web/staff/leave","/pages/staff/leave/index","请假审核"],
       ].filter(([service])=>services.includes(service!)).map(([,url,label])=><Button className="staff-primary-button" key={url} onClick={()=>void Taro.navigateTo({url:url!})}>{label}</Button>)}
       {canReportHealth?<Button className="staff-primary-button" onClick={()=>void Taro.navigateTo({url:"/pages/staff/health-report/index"})}>健康事项上报</Button>:null}
       {services.includes("/web/staff/care")?<Button className="staff-primary-button" onClick={()=>void Taro.navigateTo({url:"/pages/staff/learning/index"})}>学习跟进与摘要复核</Button>:null}
       <Button className="staff-secondary-button" onClick={() => void Taro.navigateTo({ url: "/pages/usage-guide/index" })}>使用指导</Button>
      </View>
      <View className="staff-utility-actions">
       <Button className="staff-secondary-button" onClick={()=>void Taro.navigateTo({url:"/pages/account/index"})}>我的账号</Button>
       {inviteSession.organization?.selected && <Button className="staff-secondary-button" onClick={()=>void Taro.reLaunch({url:"/pages/organization/index"})}>{inviteSession.organization.selected.name} · 切换机构</Button>}
       <Button className="staff-secondary-button staff-signout-button" onClick={()=>void switchAccount()}>退出登录</Button>
      </View>
      <Text className="staff-footnote">
        所有操作按当前校区和负责班级确认范围。
      </Text>
    </View>
  );
}
