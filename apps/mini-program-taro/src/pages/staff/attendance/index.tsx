import { TeacherLeaves } from "../../../components/teacher-leaves";
import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Image, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { useRef, useState } from "react";
import type {
  AttendanceSlotRecord,
  StaffAttendanceView,
  TeacherCorrectionInput,
} from "../../../../../../packages/contracts/src/teacher-attendance";
import {
  attendanceCalendar,
  attendanceDayLabels,
  attendanceWeekdays,
  selectedAttendanceDay,
} from "../../../../../../packages/contracts/src/teacher-attendance-calendar";
import {
  ATTENDANCE_PATH,
  describeAttendanceError,
  isAbnormal,
  canOfferCorrection,
  isLocationFailure,
  locationPermissionDenied,
  postAttendancePunch,
  readAttendance,
  slotNames,
  statusNames,
} from "../../../attendance/staff-attendance";
import { hasRoleAccess } from "../../../auth/role-gate";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import "./index.css";

const reviewLabels = { PENDING: "待审核", APPROVED: "已通过", RETURNED: "已退回" };
type Tab = "today" | "history" | "leave";

export default function StaffAttendancePage() {
  const inviteSession = useOrganizationPageSession();
  const [tab, setTab] = useState<Tab>(Taro.getCurrentInstance?.().router?.params.leave === "1" ? "leave" : "today");
  const [leaveReload, setLeaveReload] = useState(0);
  const [locationFailed, setLocationFailed] = useState(false);
  const [report, setReport] = useState<StaffAttendanceView | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("正在读取考勤…");
  const [offerSettings, setOfferSettings] = useState(false);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [expandedDate, setExpandedDate] = useState("");
  const [draft, setDraft] = useState<TeacherCorrectionInput | null>(null);
  const lifecycle = useRef({ active: false, generation: 0, busy: false, native: false });
  const verified = useRef<typeof inviteSession.snapshot | null>(null);

  function begin() {
    const state = lifecycle.current;
    if (!state.active || state.busy) return null;
    state.busy = true;
    setLocationFailed(false);
    setBusy(true);
    setOfferSettings(false);
    return ++state.generation;
  }
  function alive(id: number) {
    return lifecycle.current.active && lifecycle.current.generation === id;
  }
  function finish(id: number) {
    if (lifecycle.current.generation !== id) return;
    lifecycle.current.busy = false;
    lifecycle.current.native = false;
    setBusy(false);
  }
  function clearPage() {
    lifecycle.current = {
      active: false,
      generation: lifecycle.current.generation + 1,
      native: false,
      busy: false,
    };
    verified.current = null;
    setReport(null);
    setDraft(null);
    setExpandedDate("");
    setOnlyIssues(false);
    setOfferSettings(false);
    setBusy(false);
    setMessage("正在读取考勤…");
  }
  function fail(error: unknown) {
    if (
      inviteSession.snapshot !== verified.current ||
      (typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        [401, 403].includes(Number(error.statusCode)))
    ) {
      verified.current = null;
      setReport(null);
      setDraft(null);
    }
    setMessage(describeAttendanceError(error));
    setOfferSettings(locationPermissionDenied(error));
  }
  async function load(month?: string, nextTab: Tab = tab) {
    const id = begin();
    if (id === null) return;
    setMessage("正在读取考勤…");
    setDraft(null);
    try {
      const session =
        verified.current === inviteSession.snapshot
          ? verified.current
          : await inviteSession.restore();
      if (!alive(id)) return;
      if (!session || !hasRoleAccess(session, "STAFF")) {
        setReport(null);
        setMessage("请使用有考勤权限的老师账号登录。");
        if (session?.status === "SIGNED_OUT")
          void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      verified.current = session;
      const view = await readAttendance((path) => inviteSession.getAuthenticated(path), month);
      if (!alive(id) || inviteSession.snapshot !== session) return;
      setReport(view);
      setTab(nextTab);
      setExpandedDate("");
      setOnlyIssues(false);
      setMessage("");
    } catch (error) {
      if (alive(id)) fail(error);
    } finally {
      finish(id);
    }
  }

  useDidShow(() => {
    lifecycle.current.active = true;
    if (!lifecycle.current.native) void load();
  });
  useDidHide(() => {
    lifecycle.current.active = false;
    if (!lifecycle.current.native) clearPage();
  });
  useUnload(clearPage);

  async function mutate(mode: "punch" | "correct") {
    if (!report || !verified.current || inviteSession.snapshot !== verified.current) {
      setMessage("登录状态已变化，请重新读取考勤。");
      return;
    }
    const id = begin();
    if (id === null) return;
    const session = verified.current;
    const samePage = () => alive(id) && inviteSession.snapshot === session;
    let saved = false;
    try {
      if (mode === "punch") {
        if (!report.current_slot || report.month !== report.today.slice(0, 7)) return;
        setMessage("正在核对本次打卡的位置…");
        lifecycle.current.native = true;
        await postAttendancePunch(
          report.today,
          report.current_slot,
          (options) => Taro.getLocation(options),
          (path, input) => inviteSession.postAuthenticated(path, input),
          samePage,
        );
      } else {
        if (!draft || !draft.reason.trim() || !draft.actual_time) return;
        setMessage("正在提交申请…");
        await inviteSession.postAuthenticated(ATTENDANCE_PATH + "/corrections", {
          ...draft,
          reason: draft.reason.trim(),
        });
      }
      saved = true;
      if (!samePage()) return;
      setDraft(null);
      const updated = await readAttendance(
        (path) => inviteSession.getAuthenticated(path),
        report.month,
      );
      if (!samePage()) return;
      setReport(updated);
      setMessage(mode === "punch" ? "打卡已记录。" : "申请已提交，可在下方查看审核结果。");
    } catch (error) {
      if (!alive(id)) return;
      fail(error);
      setLocationFailed(!saved && mode === "punch" && isLocationFailure(error));
      if (saved && verified.current) setMessage("已提交，最新记录暂未读回，请点「刷新」。");
    } finally {
      finish(id);
    }
  }

  const today = report?.days.find((day) => day.date === report.today);
  const openSlot = today?.slots.find(
    (row) => row.campus_id === report?.campus_id && row.slot === report?.current_slot && row.status === "PENDING",
  );
  const upcoming = today?.slots.find((row) => row.status === "PENDING");
  const calendar = report && tab === "history" ? attendanceCalendar(report) : null;
  const day = calendar && report
    ? selectedAttendanceDay(calendar.days, report.today, expandedDate, onlyIssues)
    : undefined;

  const editor = draft && (
    <View className="att-editor">
      <Text className="att-label">{slotNames[draft.slot]} · 补卡或纠错</Text>
      <Text className="att-note">实际打卡时间（北京时间）</Text>
      <Picker
        mode="time"
        value={draft.actual_time}
        disabled={busy}
        onChange={(e) => setDraft({ ...draft, actual_time: String(e.detail.value) })}
      >
        <View className="att-picker">{draft.actual_time}</View>
      </Picker>
      <Text className="att-note">申请原因</Text>
      <Textarea
        className="att-reason"
        maxlength={200}
        value={draft.reason}
        disabled={busy}
        placeholder="请说明需要补卡或纠错的原因"
        onInput={(e) => setDraft({ ...draft, reason: e.detail.value })}
      />
      <View className="att-tabs">
        <Button disabled={busy} onClick={() => setDraft(null)}>
          取消
        </Button>
        <Button
          className="att-selected"
          disabled={busy || !draft.reason.trim() || !draft.actual_time}
          onClick={() => void mutate("correct")}
        >
          提交申请
        </Button>
      </View>
    </View>
  );

  function slotRow(date: string, row: AttendanceSlotRecord, history: boolean) {
    return (
      <View className="att-row" key={row.campus_id + row.slot}>
        <View className="att-line">
          <Text className="att-label">{slotNames[row.slot]}</Text>
          <Text className={isAbnormal(row) ? "att-issue" : "att-chip"}>
            {statusNames[row.status]}
          </Text>
        </View>
        <Text className="att-note">
          {row.campus_name} · 应打 {row.target} · 可打 {row.open}–{row.close}
        </Text>
        {row.actual_time && (
          <Text className="att-note">
            {row.source === "MANUAL" ? "人工补卡" : "现场打卡"} {row.actual_time}
          </Text>
        )}
        {row.source === "MANUAL" && typeof row.onsite_time === "string" && (
          <Text className="att-note">原现场打卡 {row.onsite_time}</Text>
        )}
        {(history || row.status === "MISSING" || (locationFailed && row === openSlot)) &&
          canOfferCorrection(row, locationFailed && row === openSlot) && (
          <Button
            className="att-action"
            disabled={busy}
            onClick={() =>
              setDraft({
                date,
                slot: row.slot,
                actual_time: row.actual_time?.slice(0, 5) || row.target,
                reason: "",
              })
            }
          >
            {row.status === "PENDING" ? "申请补卡" : "申请补卡或纠错"}
          </Button>
        )}
      </View>
    );
  }

  return (
    <View className="att-page staff-surface">
      <StaffJobs />
      <View className="att-line att-header">
        {inviteSession.brand.logo ? <Image className="att-logo" src={inviteSession.brand.logo} mode="aspectFit" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
      </View>
      <View className="att-panel">
        <View className="att-line">
          <Text className="att-title">考勤管理</Text>
          <Button
            className="att-action mini-refresh-button"
            disabled={busy}
            onClick={() => tab === "leave" ? setLeaveReload(n => n + 1) : void load(tab === "history" ? report?.month : undefined)}
          >
            刷新
          </Button>
        </View>
        {report && (
          <Text className="att-note">
            {report.campus_name} · {report.today} · 北京时间
          </Text>
        )}
        <View className="att-tabs att-sections">
          <Button
            className={tab === "today" ? "att-selected" : ""}
            disabled={busy}
            onClick={() => void load(undefined, "today")}
          >
            今日打卡
          </Button>
          <Button
            className={tab === "history" ? "att-selected" : ""}
            disabled={busy}
            onClick={() => void load(undefined, "history")}
          >
            我的记录
          </Button>
          <Button className={tab === "leave" ? "att-selected" : ""} disabled={busy}
            onClick={() => void load(undefined, "leave")}>我的请假</Button>
        </View>
        {tab !== "today" && message && <Text className="att-note">{message}</Text>}
      </View>
      {!report && tab === "today" && message && <Text className="att-note">{message}</Text>}
      {report && tab === "leave" && <TeacherLeaves mode="teacher" reload={leaveReload} />}
      {report && tab === "today" && (
        <>
          <View className="att-panel att-punch-card">
            <Text className="att-heading">
              {openSlot
                ? slotNames[openSlot.slot] + "打卡"
                : upcoming
                  ? "下一次 · " + slotNames[upcoming.slot]
                  : "今日安排"}
            </Text>
            {openSlot ? (
              <>
                <Text className="att-note">
                  应打 {openSlot.target}，可在 {openSlot.close}{" "}
                  前提交。点击后仅获取一次位置，核对是否在校区 {report.radius_m} 米内。
                </Text>
                <Button className="att-main" disabled={busy} onClick={() => void mutate("punch")}>
                  {slotNames[openSlot.slot]}打卡
                </Button>
              </>
            ) : (
              <Text className="att-note">
                {upcoming
                  ? upcoming.open + " 开始打卡，届时请刷新。"
                  : today?.slots.length
                    ? "当前没有待打卡的时段。"
                    : report.enrolled_from
                      ? "今天没有应打的班次。"
                      : "当前尚未启用个人排班，请联系校区管理员。"}
              </Text>
            )}

            {message && <Text className="att-note">{message}</Text>}
            {offerSettings && (
              <Button
                className="att-action"
                onClick={() =>
                  void Taro.openSetting({}).catch(() =>
                    setMessage("请在微信的小程序设置中开启定位权限。"),
                  )
                }
              >
                查看定位权限
              </Button>
            )}
          </View>
          {today && today.slots.length > 0 && (
            <View className="att-panel">
              <Text className="att-heading">今日打卡记录</Text>
              {today.slots.map((row) => slotRow(today.date, row, false))}
              {draft?.date === today.date && editor}
            </View>
          )}
        </>
      )}
      {report && calendar && (
        <>
          <View className="att-panel">
            <Text className="att-heading">我的月度考勤</Text>
            <Picker
              mode="date"
              fields="month"
              start="2000-01"
              end={report.today.slice(0, 7)}
              value={report.month}
              disabled={busy}
              onChange={(e) => void load(String(e.detail.value), "history")}
            >
              <View className="att-picker">选择月份　{report.month}</View>
            </Picker>
            <View className="att-metrics">
              {(
                [
                  ["应勤天数", report.summary.scheduled_days],
                  ["已打卡天数", report.summary.punched_days],
                  ["完整天数", report.summary.complete_days],
                  ["异常天数", report.summary.abnormal_days],
                ] as const
              ).map(([label, value]) => (
                <View className="att-metric" key={label}>
                  <Text className="att-count">{value}</Text>
                  <Text>{label}</Text>
                </View>
              ))}
            </View>
            <Text className="att-note">
              截至今日应勤 {report.summary.due_days} 天，现场打卡 {report.summary.onsite_days}{" "}
              天，人工补卡 {report.summary.manual_count} 次。
            </Text>
            <Text className="att-note">
              迟到 {report.summary.late_count} 次 · 早退 {report.summary.early_count} 次 · 缺卡{" "}
              {report.summary.missing_count} 次
            </Text>
            <Button
              className="att-action"
              onClick={() => {
                setOnlyIssues(!onlyIssues);
                setExpandedDate("");
                setDraft(null);
              }}
            >
              {onlyIssues ? "查看全部日期" : "查看异常日期"}
            </Button>
          </View>
          <View className="att-panel">
            <Text className="att-heading">考勤日历</Text>
            <View className="att-calendar">
              {attendanceWeekdays.map((name) => (
                <Text key={name} className="att-weekday">周{name}</Text>
              ))}
              {Array.from({ length: calendar.firstWeekday }, (_, index) => (
                <View key={index} />
              ))}
              {calendar.days.map((cell) => (
                <Button
                  key={cell.date}
                  className={
                    "att-calendar-day att-calendar-" + cell.status +
                    (day?.date === cell.date ? " att-calendar-selected" : "") +
                    (report.today === cell.date ? " att-calendar-today" : "")
                  }
                  ariaLabel={cell.date + " " + attendanceDayLabels[cell.status]}
                  disabled={busy || (onlyIssues && cell.status !== "abnormal")}
                  onClick={() => {
                    setExpandedDate(cell.date);
                    setDraft(null);
                  }}
                >
                  <Text className="att-calendar-number">{Number(cell.date.slice(8))}</Text>
                  <Text className="att-calendar-status">{attendanceDayLabels[cell.status]}</Text>
                </Button>
              ))}
            </View>
          </View>
          <View className="att-panel">
            <Text className="att-heading">班次明细</Text>
            {day && <Text className="att-note">{day.date} · {attendanceDayLabels[day.status]}</Text>}
            {day?.slots.length ? day.slots.map((row) => slotRow(day.date, row, true)) : (
              <Text className="att-note">
                {onlyIssues ? "当月暂无异常。" : "该日期暂无排班。"}
              </Text>
            )}
            {day && report.corrections.filter((item) => item.date === day.date).map((item) => (
              <Text key={item.id} className="att-note">
                {slotNames[item.slot]} · 补卡申请{reviewLabels[item.status]}
              </Text>
            ))}
            {draft?.date === day?.date && editor}
          </View>
          <View className="att-panel">
            <Text className="att-heading">本月补卡申请</Text>
            {report.corrections.length === 0 && (
              <Text className="att-note">本月暂无补卡申请。</Text>
            )}
            {report.corrections.map((request) => (
              <View className="att-row" key={request.id}>
                <Text className="att-label">
                  {request.date} · {slotNames[request.slot]} · {reviewLabels[request.status]}
                </Text>
                <Text className="att-note">
                  申报时间 {request.actual_time} · {request.reason}
                </Text>
                {request.review_reason && (
                  <Text className="att-note">审核意见　{request.review_reason}</Text>
                )}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
