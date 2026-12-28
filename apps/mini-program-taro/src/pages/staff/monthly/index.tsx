import { selectedCampus } from "../../../campus/current-campus";
import { resolveWebsiteIdentity, staffClassAssignmentMissing, STAFF_CLASS_REQUIRED_MESSAGE } from "../../../../../../packages/contracts/src/website-role";
import { Button, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { useRef, useState } from "react";
import { useReportChoices } from "../../../components/report-choices";
import { DiscardDraftButton } from "../../../components/discard-draft-button";
import { useOrganizationPageSession, type inviteSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  STAFF_MONTHLY_FIELDS, schoolMonth,
  monthlyNoteIssue,
  createStaffMonthlyDraft,
  editStaffMonthlyDraft,
  loadStaffMonthlyReports,
  staffMonthlyValueLabel,
  submitStaffMonthlyDraft,
  type MonthlySupplements,
  type StaffMonthlyRecord,
} from "../../../monthly-feedback/staff-monthly";
import "./index.css";

type Session = typeof inviteSession.snapshot;
type ViewState = {
  status: "LOADING" | "READY" | "ERROR" | "DENIED";
  records: readonly StaffMonthlyRecord[];
  focusedRecordId?: string;
  canCreate: boolean;
  writer?: { scope: string; classes: readonly string[]; labels?: readonly string[] };
  message: string;
};
type Form = { month: string; supplements: MonthlySupplements };
type Operation =
  | { action: "create"; form: Form }
  | { action: "edit"; record: StaffMonthlyRecord; form: Form }
  | { action: "submit"; record: StaffMonthlyRecord };
const statusLabels: Record<StaffMonthlyRecord["status"], string> = {
  DRAFT: "草稿",
  SUBMITTED: "待负责人审核",
  RETURNED: "退回修改",
  CONFIRMED: "已确认，待内部发布",
  PUBLISHED: "已内部发布",
  REVIEW_REQUIRED: "来源已变化，需重新核对",
};
function initialForm(): Form {
  return {
    month: schoolMonth(),
    supplements: {
      learningParticipation: "KEEP_WATCHING",
      dailyHabits: "KEEP_WATCHING",
      activityParticipation: "KEEP_WATCHING",
      familySchoolCollaboration: "KEEP_WATCHING",
    },
  };
}
function allowed(session: Session): boolean {
  return hasRoleAccess(session, "STAFF") && session.canReadMonthlyFeedback;
}
function statusCode(error: unknown): number {
  return typeof error === "object" && error !== null && "statusCode" in error
    ? Number(error.statusCode)
    : 0;
}
const empty: ViewState = {
  status: "LOADING",
  records: [],
  canCreate: false,
  message: "正在读取班级月度总结…",
};

export default function StaffMonthlyPage() {
  const inviteSession = useOrganizationPageSession();
  const [view, setView] = useState<ViewState>(empty);
  const [form, setForm] = useState<Form>(initialForm);
  const [editing, setEditing] = useState<StaffMonthlyRecord | null>(null);
  const viewRef = useRef(view);
  const [classRef, setClassRef] = useState("");
  const draftScope = useRef<string | undefined>(undefined);
  const localScope = () => JSON.stringify([inviteSession.organization?.selected?.id, selectedCampus()]);
  const scopeAtOpen = useRef(localScope());
  const formRef = useRef(form);
  const editingRef = useRef(editing);
  const context = useRef({ active: false, generation: 0, busy: false });
  const verified = useRef<Session | null>(null);
  const draftLogin = useRef<object | null>(null);
  const restoring = useRef<ReturnType<typeof inviteSession.restore> | null>(null);

  function updateView(next: ViewState) {
    viewRef.current = next;
    setView(next);
  }
  function updateForm(next: Form) {
    formRef.current = next;
    setForm(next);
  }
  function clearEditor(month?: string) {
    editingRef.current = null;
    setEditing(null);
    const next = initialForm();
    updateForm(month ? { ...next, month } : next);
  }
  function hide() {
    context.current.active = false;
    context.current.generation += 1;
    context.current.busy = false;
    updateView(empty);
  }
  function clearPage() {
    hide();
    verified.current = null;
    draftScope.current = undefined;
    setClassRef("");
    clearEditor();
  }
  function deny(message: string) {
    verified.current = null;
    clearEditor();
    updateView({ status: "DENIED", records: [], canCreate: false, message });
  }
  useDidShow(() => {
    context.current.active = true;
    void perform();
  });
  useDidHide(hide);
  useUnload(clearPage);

  async function perform(operation?: Operation) {
    const state = context.current;
    if (!state.active || state.busy) return;
    // 返回时，其他页面可能已复核过原登录。仅重读时接续，读回后再比对负责班级。
    if (!operation && verified.current && verified.current !== inviteSession.snapshot &&
      draftLogin.current && draftLogin.current === inviteSession.preferenceScope() &&
      scopeAtOpen.current === localScope() && allowed(inviteSession.snapshot)) {
      verified.current = inviteSession.snapshot;
    }
    if (scopeAtOpen.current !== localScope() || (verified.current && verified.current !== inviteSession.snapshot)) {
      scopeAtOpen.current = localScope();
      verified.current = null;
      setClassRef("");
      draftScope.current = undefined;
      clearEditor();
      if (operation) { deny("账号或校区已变化，请重新读取后操作。"); return; }
    }
    if (operation) {
      if (
        !verified.current ||
        inviteSession.snapshot !== verified.current ||
        !allowed(verified.current)
      ) {
        deny("登录或权限已变化，请重新读取后操作。");
        return;
      }
      const current = viewRef.current;
      if (current.status !== "READY") return;
      if (operation.action === "create") {
        if (
          !current.canCreate ||
          editingRef.current ||
          (current.writer && !current.writer.classes.includes(selectedClass)) ||
          current.records.some(row => row.month === operation.form.month && (!current.writer || row.classRef === selectedClass))
        )
          return;
      } else {
        const row = current.records.find(
          (record) =>
            record.id === operation.record.id && record.version === operation.record.version,
        );
        if (!row?.actions.includes(operation.action)) return;
        if (operation.action === "submit" && editingRef.current) return;
        if (operation.action === "edit" && editingRef.current?.id !== row.id) return;
      }
    }
    state.busy = true;
    const generation = ++state.generation;
    const isCurrent = () => state.active && state.generation === generation;
    const previousSession = verified.current;
    let session =
      previousSession && inviteSession.snapshot === previousSession && allowed(previousSession)
        ? previousSession
        : null;
    let focusedRecordId = session ? viewRef.current.focusedRecordId : undefined;
    const sameSession = () => {
      if (!isCurrent()) return false;
      if (session && inviteSession.snapshot === session && allowed(session) && scopeAtOpen.current === localScope()) return true;
      deny("登录或权限已变化，请重新读取后操作。");
      return false;
    };
    const chosenMonth =
      operation?.action === "submit" ? operation.record.month : formRef.current.month;
    if (!session) { clearEditor(); setClassRef(""); draftScope.current = undefined; }
    updateView({ ...empty, message: operation ? "正在保存班级月度总结…" : empty.message });
    try {
      if (!session) {
        const pending = restoring.current ?? inviteSession.restore();
        restoring.current = pending;
        try {
          session = await pending;
        } finally {
          if (restoring.current === pending) restoring.current = null;
        }
      }
      if (!isCurrent() || !session) return;
      if (
        session.status === "CHECKING" ||
        session.status === "BUSY" ||
        session.status === "ERROR"
      ) {
        verified.current = null;
        updateView({ ...empty, status: "ERROR", message: "登录状态暂时无法读取，请稍后重试。" });
        return;
      }
      if (!allowed(session)) {
        deny("请使用具有班级月度总结权限的老师账号登录。");
        return;
      }
      if (!sameSession()) return;
      let message = "";
      if (operation) {
        try {
          if (operation.action === "create") {
            const saved = await createStaffMonthlyDraft(
              (path, body) => inviteSession.postAuthenticated(path, body),
              operation.form.month,
              operation.form.supplements,
              view.writer ? { classRef: selectedClass, scope: view.writer.scope } : undefined,
            );
            focusedRecordId = saved.id;
            message = "总结草稿已保存，请核对后提交审核。";
          } else if (operation.action === "edit") {
            const saved = await editStaffMonthlyDraft(
              (path, body) => inviteSession.patchAuthenticated(path, body),
              operation.record.id,
              operation.record.version,
              operation.form.supplements,
            );
            focusedRecordId = saved.id;
            message = "修改已保存，请核对后提交审核。";
          } else {
            const submitted = await submitStaffMonthlyDraft(
              (path, body) => inviteSession.postAuthenticated(path, body),
              operation.record.id,
              operation.record.version,
            );
            focusedRecordId = submitted.id;
            message = "已提交审核。";
          }
          if (!sameSession()) return;
          clearEditor(chosenMonth);
        } catch (error) {
          if (statusCode(error) !== 409) throw error;
          focusedRecordId = operation.action === "create" ? undefined : operation.record.id;
          message = "本次操作未保存，记录或来源已变化，已重新读取，请重新核对后操作。";
        }
        if (!sameSession()) return;
      }
      const listing = await loadStaffMonthlyReports((path) => inviteSession.getAuthenticated(path));
      if (!sameSession()) return;
      if (draftScope.current !== listing.writer?.scope || session !== previousSession) {
        clearEditor();
        setClassRef("");
      }
      draftScope.current = listing.writer?.scope;
      draftLogin.current = inviteSession.preferenceScope();
      verified.current = session;
      updateView({
        ...listing,
        status: "READY",
        message,
        focusedRecordId: listing.records.find((row) => row.id === focusedRecordId)?.id,
      });
    } catch (error) {
      if (!isCurrent()) return;
      const code = statusCode(error);
      let missingClass = false;
      if (code === 403) {
        try {
          const me = await inviteSession.getAuthenticated("/me"), identity = resolveWebsiteIdentity(me);
          if (identity?.role === "staff" && identity.campusDirectory &&
              identity.services.some(service => service.href === "/web/staff/monthly"))
            missingClass = staffClassAssignmentMissing(me, await inviteSession.getAuthenticated("/staff/directory"));
        } catch { /* Failed scope lookup must not be mistaken for an unassigned class. */ }
      }
      if (!isCurrent() || (code === 403 && !sameSession())) return;
      if ([401, 403, 404].includes(code) || verified.current !== inviteSession.snapshot) {
        verified.current = null;
        setClassRef("");
        clearEditor();
      }
      updateView({
        status: !missingClass && [401, 403, 404].includes(code) ? "DENIED" : "ERROR",
        records: [],
        canCreate: false,
        message:
          missingClass ? STAFF_CLASS_REQUIRED_MESSAGE : code === 401
            ? "登录已过期，请重新登录。"
            : code === 403 || code === 404
              ? "总结或权限已变化，请重新读取或切换账号。"
              : "班级月度总结暂时无法读取或保存，请稍后重试。",
      });
    } finally {
      if (isCurrent()) state.busy = false;
    }
  }

  async function switchTarget(month: string, nextClass: string) {
    const state = context.current;
    if (state.busy || !state.active || editingRef.current || (formRef.current.month === month && nextClass === selectedClass)) return;
    if (dirty) {
      const generation = state.generation;
      const result = await Taro.showModal({
        title: "放弃未保存的内容？", content: "切换月份或班级后将清空填写。可先取消并保存草稿。",
        confirmText: "放弃并切换", cancelText: "保留填写",
      });
      if (!result.confirm || state.generation !== generation || !state.active || state.busy ||
          verified.current !== inviteSession.snapshot || scopeAtOpen.current !== localScope()) return;
    }
    clearEditor(month);
    setClassRef(nextClass);
  }

  function startEditing(record: StaffMonthlyRecord) {
    if (
      context.current.busy ||
      viewRef.current.status !== "READY" ||
      !record.actions.includes("edit")
    )
      return;
    if (
      !verified.current ||
      inviteSession.snapshot !== verified.current ||
      !allowed(verified.current)
    ) {
      deny("登录或权限已变化，请重新读取后操作。");
      return;
    }
    if (dirty || editing || !context.current.active) return;
    setClassRef(record.classRef);
    editingRef.current = record;
    setEditing(record);
    updateForm({ month: record.month, supplements: { ...record.supplements } });
  }
  function save() {
    if (!showFields || stale || !validClass) return;
    const issue = monthlyNoteIssue(formRef.current.supplements);
    if (issue) { updateView({ ...viewRef.current, message: issue }); return; }
    const record = editingRef.current;
    void perform(
      record
        ? { action: "edit", record, form: formRef.current }
        : { action: "create", form: formRef.current },
    );
  }
  function back() {
    clearPage();
    void Taro.redirectTo({ url: "/pages/staff/workbench/index" });
  }
  const classes = view.writer?.classes ?? [];
  const labelFor = (ref: string) => view.writer?.labels?.[classes.indexOf(ref)] ?? ref;
  const selectedClass = classes.length === 1 ? classes[0]! : classRef;
  const validClass = !view.writer || classes.includes(selectedClass);
  const selectedRecords = view.records.filter(record => record.month === form.month && (!view.writer || record.classRef === selectedClass));
  const focusedRecord = selectedRecords.find(record => record.id === view.focusedRecordId);
  const original = editing?.supplements ?? initialForm().supplements;
  const dirty = STAFF_MONTHLY_FIELDS.some(f => form.supplements[f.key] !== original[f.key]) ||
    (form.supplements.reportNote ?? "") !== (original.reportNote ?? "");
  const stale = editing ? !selectedRecords.some(r => r.id === editing.id && r.version === editing.version &&
    r.actions.includes("edit")) : selectedRecords.length > 0;
  const showFields = validClass && (!!editing || (view.canCreate && (!stale || dirty)));
  const reportPicker = useReportChoices(inviteSession, "monthly", view.status !== "READY" || context.current.busy || !showFields);
  const records = [
    ...(focusedRecord ? [focusedRecord] : []),
    ...selectedRecords.filter((record) => record !== focusedRecord),
    ...view.records.filter(record => !selectedRecords.includes(record)),
  ];

  return (
    <View className="staff-monthly-page staff-surface" data-monthly-state={view.status}>
      <Button className="staff-return" onClick={back}>返回工作台</Button>
      <View className="staff-monthly-card">
        <Text className="staff-monthly-eyebrow">{inviteSession.brand.name} · 内部协作</Text>
        <Text className="staff-monthly-title">班级月度总结</Text>
        <Text className="staff-monthly-copy">
          按月份整理班级整体情况。这里只填写和提交，审核与内部发布由负责人在管理网页完成。
        </Text>
      </View>
      {view.message ? <Text className="staff-monthly-copy" aria-live="polite">{view.message}</Text> : null}
      {view.status === "ERROR" || view.status === "DENIED" ? (
        <View className="staff-monthly-actions">
          {view.status === "DENIED" ? (
            <Button
              className="staff-monthly-button staff-monthly-secondary"
              onClick={() => {
                clearPage();
                void Taro.redirectTo({ url: "/pages/auth/login/index" });
              }}
            >
              重新登录
            </Button>
          ) : null}
          <Button
            className="staff-monthly-button mini-refresh-button"
            onClick={() => void perform()}
          >
            重新读取
          </Button>
        </View>
      ) : null}
      {view.status === "READY" && (view.canCreate || editing || records.length > 0) ? (
        <View className="staff-monthly-card" data-monthly-form>
          <Text className="staff-monthly-heading">
            {editing ? "修改总结草稿" : showFields ? "填写总结草稿" : "查看班级总结"}
          </Text>
          {!!view.writer && <>
            <Text className="staff-monthly-label">负责班级</Text>
            <Picker data-monthly-field="class" mode="selector" range={classes.map(labelFor)}
              disabled={!!editing || classes.length === 1} value={Math.max(0, classes.indexOf(selectedClass))}
              onChange={event => {
                const name = classes[Number(event.detail.value)];
                if (name) void switchTarget(formRef.current.month, name);
              }}>
              <View className="staff-monthly-picker">{labelFor(selectedClass) || "请选择班级"} ▾</View>
            </Picker>
          </>}
          <Text className="staff-monthly-label">月份</Text>
          <Picker
            data-monthly-field="month"
            mode="date"
            fields="month"
            value={form.month}
            disabled={!!editing}
            onChange={(event) => {
              const month = String(event.detail.value);
              if (!editingRef.current && /^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/u.test(month))
                void switchTarget(month, selectedClass);
            }}
          >
            <View className="staff-monthly-picker">{form.month}</View>
          </Picker>
          {showFields &&
            STAFF_MONTHLY_FIELDS.map((field) => (
              <View className="staff-monthly-field" key={field.key}>
                <Text className="staff-monthly-label">{field.label}：</Text>
                {reportPicker(field, field.options, form.supplements[field.key], form.supplements.reportNote, (code, reportNote) => {
                  if (context.current.busy || !context.current.active || viewRef.current.status !== "READY") return;
                  updateForm({
                    ...formRef.current,
                    supplements: { ...formRef.current.supplements, [field.key]: code, reportNote },
                  });
                })}
              </View>
            ))}
          {showFields && (
            <View className="staff-monthly-field">
              <Text className="staff-monthly-label">补充说明</Text>
              <Textarea className="mini-report-note" maxlength={500} value={form.supplements.reportNote ?? ""}
                placeholder="填写本月工作内容或补充说明，最多500字" disabled={context.current.busy}
                onInput={event => {
                  if (context.current.busy || !context.current.active) return;
                  updateForm({ ...formRef.current, supplements: { ...formRef.current.supplements, reportNote: event.detail.value } });
                }} />
            </View>
          )}
          {!showFields ? (
            <Text className="staff-monthly-copy">
              {!validClass ? "请先选择班级。" : selectedRecords.length
                ? "所选月份的总结已列在下方。"
                : "该月暂无总结，可切换月份查看。"}
            </Text>
          ) : null}
          {editing ? (
            <Text className="staff-monthly-copy">请先保存或取消修改，再提交审核。</Text>
          ) : null}
          {showFields ? (
            <View className="staff-monthly-actions">
            {stale ? <>
              <Text>这份总结已变化。请保留需要的文字，核对下方记录后重新编辑。</Text>
              {!editing && <Button onClick={() => clearEditor(form.month)}>放弃未保存的修改</Button>}
            </> : (
              <Button className="staff-monthly-button" onClick={save}>
                {editing ? "保存修改" : "保存总结草稿"}
              </Button>
            )}
              {editing ? (
                <Button
                  className="staff-monthly-button staff-monthly-secondary"
                  onClick={() => clearEditor(formRef.current.month)}
                >
                  取消修改
                </Button>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {view.status === "READY" && view.records.length === 0 ? (
        <View className="staff-monthly-card">
          <Text className="staff-monthly-heading">暂无班级月度总结</Text>
          <Text className="staff-monthly-copy">保存后可在这里查看草稿和处理进度。</Text>
        </View>
      ) : null}
      {view.status === "READY"
        ? records.map((record) => (
            <View
              className="staff-monthly-card"
              key={record.id}
              data-monthly-row={record.id}
              data-monthly-status={record.status}
            >
              <Text className="staff-monthly-heading">
                {record.month} · {labelFor(record.classRef)}
              </Text>
              <Text className="staff-monthly-status">
                {statusLabels[record.status]}
              </Text>
              {STAFF_MONTHLY_FIELDS.map((field) => (
                <Text className="staff-monthly-copy" key={field.key}>
                  {field.label}：{staffMonthlyValueLabel(field.key, record.supplements[field.key])}
                </Text>
              ))}
              {record.supplements.reportNote ? <Text className="staff-monthly-copy mini-saved-note">补充说明：{record.supplements.reportNote}</Text> : null}
              <Text className="staff-monthly-copy">
                来源汇总：成长记录 {record.sourceCounts.GROWTH_RECORD} 条，到校记录{" "}
                {record.sourceCounts.ATTENDANCE_OVERVIEW} 条，工作日报{" "}
                {record.sourceCounts.STAFF_DAILY} 条。
              </Text>
              <View className="staff-monthly-actions">
                {record.actions.includes("edit") ? (
                  <Button
                    className="staff-monthly-button staff-monthly-secondary"
                    disabled={!!editing || dirty}
                    onClick={() => startEditing(record)}
                  >
                    {record.status === "DRAFT" ? "编辑草稿" : "核对并修改"}
                  </Button>
                ) : null}
                {(record.status === "DRAFT" || record.status === "RETURNED") && (record.actions.includes("edit")) && (
                  <DiscardDraftButton path={"/staff/monthly-feedback/" + record.id} version={record.version}
                    patch={inviteSession.patchAuthenticated} disabled={!!editing || dirty}
                    onDiscarded={() => void perform()} />
                )}
                {record.actions.includes("submit") ? (
                  <Button
                    className="staff-monthly-button"
                    disabled={!!editing || dirty}
                    onClick={() => void perform({ action: "submit", record })}
                  >
                    提交审核
                  </Button>
                ) : null}
              </View>
            </View>
          ))
        : null}
      <Text className="staff-monthly-footnote">班级内部总结，不作为孩子个人报告向家长展示。</Text>
    </View>
  );
}
