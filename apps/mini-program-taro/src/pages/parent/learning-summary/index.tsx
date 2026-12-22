import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  loadParentLearningSummary,
  selectParentLearningStudent,
  requestParentLearningContact,
  type ParentLearningControl,
  type ParentLearningProjection,
  type ParentLearningStudentSummary,
} from "../../../learning/parent-learning-summary";
import { navigateBackOrRedirect } from "../../../navigation";
import "../home/index.css";

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后查看。";
    if (statusCode === 403) return "当前账号没有查看家长学习摘要的权限。";
  }
  return "学习摘要暂时无法读取，请稍后重试。";
}

function updatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toLocaleString("zh-CN");
}

function SummaryCard({ summary }: { readonly summary: ParentLearningStudentSummary }) {
  return (
    <View className="parent-summary-card">
      <Text className="parent-student-name">{summary.studentLabel}</Text>
      <View className="parent-stats">
        <View className="parent-stat">
          <Text className="parent-stat-value">{summary.usedMinutes} 分钟</Text>
          <Text className="parent-stat-label">学习时长</Text>
        </View>
        <View className="parent-stat">
          <Text className="parent-stat-value">
            {summary.completedSessions}/{summary.sessionCount}
          </Text>
          <Text className="parent-stat-label">完成练习</Text>
        </View>
        <View className="parent-stat">
          <Text className="parent-stat-value">{summary.attentionCount}</Text>
          <Text className="parent-stat-label">教师复核后需关注</Text>
        </View>
      </View>

      <View className="parent-knowledge">
        <Text className="parent-section-label">知识点摘要</Text>
        {summary.knowledgePoints.length ? (
          <View className="parent-knowledge-list">
            {summary.knowledgePoints.map((point) => (
              <View className="parent-knowledge-item" key={point.label}>
                <Text className="parent-knowledge-name">{point.label}</Text>
                <Text className="parent-knowledge-count">
                  完成 {point.completedSessions}/{point.sessionCount} 次
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text className="parent-muted">暂无已审核的知识点摘要。</Text>
        )}
      </View>
    </View>
  );
}

function ContactTeacher({ control, disabled, inFlight, onBusyChange, onSaved }: {
  control: ParentLearningControl;
  disabled: boolean;
  inFlight: { current: boolean };
  onBusyChange: (busy: boolean) => void;
  onSaved: (value: ParentLearningControl) => void;
}) {
  const session = useOrganizationPageSession();
  const [feedback, setFeedback] = useState("");
  const [showReceipts, setShowReceipts] = useState(false);
  const active = useRef(false);
  const receipts = control.contactReceipts ?? [];
  const localTime = (value: string) =>
    new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function contact() {
    if (disabled || inFlight.current || control.contactStatus === "RECORDED_LOCAL") return;
    const auth = session.snapshot;
    if (!hasRoleAccess(auth, "PARENT")) {
      setFeedback("请重新登录后操作。");
      return;
    }
    inFlight.current = true;
    onBusyChange(true);
    setFeedback("");
    const current = () => active.current && session.snapshot === auth;
    try {
      const result = await requestParentLearningContact(
        (path, body) => session.postAuthenticated(path, body), control,
      );
      if (current()) {
        onSaved(result);
        setFeedback("联系意向已记录，请通过机构现有方式联系老师。");
      }
    } catch {
      if (current()) setFeedback("联系意向暂时无法确认，请刷新摘要后重试。");
    } finally {
      inFlight.current = false;
      onBusyChange(false);
    }
  }

  return (
    <View className="parent-summary-card">
      <Text className="parent-section-title">联系老师</Text>
      <Button className="parent-button parent-button-secondary"
        disabled={disabled || control.contactStatus === "RECORDED_LOCAL"}
        onClick={() => void contact()}>
        {control.contactStatus === "RECORDED_LOCAL" ? "意向已记录" : receipts.length ? "再次联系老师" : "记录联系意向"}
      </Button>
      {feedback && <Text className="parent-muted" aria-live="polite">{feedback}</Text>}
      {control.contactStatus === "RECORDED_LOCAL" && !receipts.length && (
        <Text className="parent-muted">可在这里查看办结回执。</Text>
      )}
      {receipts.length > 0 && (
        <View>
          <Text className="parent-section-label">联系回执 · 北京时间</Text>
          {receipts.slice(0, showReceipts ? receipts.length : 1).map(receipt => (
            <View key={receipt.requestedAt + receipt.resolvedAt}>
              <Text className="parent-muted">申请于 {localTime(receipt.requestedAt)}</Text>
              <Text className="parent-muted">老师已办结 {localTime(receipt.resolvedAt)}</Text>
            </View>
          ))}
          {receipts.length > 1 && (
            <Button className="parent-button parent-button-secondary" onClick={() => setShowReceipts(!showReceipts)}>
              {showReceipts ? "收起回执" : "查看最近 " + receipts.length + " 条回执"}
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

export default function ParentLearningSummaryPage() {
  const session = useOrganizationPageSession();
  const [projection, setProjection] = useState<ParentLearningProjection | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const contactInFlight = useRef(false);
  const [contactBusy, setContactBusy] = useState(false);

  async function load() {
    const request = ++generation.current;
    setLoading(true);
    setProjection(null);
    setProblem("");
    try {
      const auth = await session.restore();
      if (request !== generation.current) return;
      if (!hasRoleAccess(auth, "PARENT")) {
        if (auth.status === "READY") setProblem("当前账号没有家长学习摘要权限。");
        else if (auth.status === "SIGNED_OUT") void Taro.redirectTo({ url: "/pages/auth/login/index" });
        else setProblem("学习摘要暂时无法读取，请稍后重试。");
        return;
      }
      const result = await loadParentLearningSummary(path => session.getAuthenticated(path));
      if (request === generation.current && session.snapshot === auth) setProjection(result);
    } catch (error) {
      if (request === generation.current) setProblem(errorMessage(error));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  useDidShow(() => void load());
  useDidHide(() => {
    generation.current += 1;
    setProjection(null);
    setStudentId(null);
  });

  const student = selectParentLearningStudent(projection, studentId);
  const summary = projection?.parentSummary.find(row => row.studentId === student?.studentId);
  const contact = projection?.parentControls?.find(row => row.studentId === student?.studentId);

  return (
    <View className="parent-learning-page">
      <Button className="parent-button parent-page-back"
        onClick={() => navigateBackOrRedirect(Taro.getCurrentPages().length, "/pages/parent/home/index",
          () => void Taro.navigateBack(), url => void Taro.redirectTo({ url }))}>返回首页</Button>
      <View className="parent-results-heading">
        <Text className="parent-section-title">孩子学习摘要</Text>
        <Button className="parent-refresh-button mini-refresh-button"
          disabled={loading || contactBusy} loading={loading} onClick={() => void load()}>刷新</Button>
      </View>
      {(loading || problem) ? (
        <View className="parent-state-card">
          <Text className="parent-muted" aria-live="polite">{problem || "正在读取学习摘要…"}</Text>
        </View>
      ) : projection && !student ? (
        <View className="parent-state-card">
          <Text className="parent-muted">暂无已审核关联。通过家长关系审核后，即可查看孩子的学习摘要。</Text>
        </View>
      ) : student && projection ? (
        <>
          {projection.approvedStudents.length > 1 && (
            <View className="parent-child-selector">
              <Text className="parent-child-selector-label">选择要查看的孩子</Text>
              <View className="parent-child-options">
                {projection.approvedStudents.map(child => (
                  <Button key={child.studentId}
                    className={child.studentId === student.studentId ? "parent-child-option parent-child-option-active" : "parent-child-option"}
                    disabled={contactBusy} onClick={() => setStudentId(child.studentId)}>{child.studentLabel}</Button>
                ))}
              </View>
            </View>
          )}
          {summary ? <SummaryCard summary={summary} /> : (
            <View className="parent-summary-card">
              <Text className="parent-student-name">{student.studentLabel}</Text>
              <Text className="parent-muted">暂无已审核的学习摘要。</Text>
            </View>
          )}
          {contact && (
            <ContactTeacher key={contact.studentId} control={contact} disabled={contactBusy}
              inFlight={contactInFlight} onBusyChange={setContactBusy}
              onSaved={saved => setProjection(current => current && ({
                ...current,
                parentControls: current.parentControls?.map(value => value.studentId === saved.studentId ? saved : value),
              }))} />
          )}
          <Text className="parent-updated">更新时间：{updatedAt(projection.parentSummaryUpdatedAt)}</Text>
        </>
      ) : null}
    </View>
  );
}
