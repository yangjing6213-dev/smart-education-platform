import { StaffJobs } from "../../../components/staff-jobs";
import { CarePhoto, chooseCarePhoto } from "../../../components/care-photo";
import { Button, Canvas, Checkbox, CheckboxGroup, Image, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { navigateBackOrRedirect } from "../../../navigation";
import {
  CARE_RECORD_FIELDS,
  careRecordValueLabel,
  createStaffCareRecord,
  loadStaffCareRecords,
  runStaffCareAction,
  type CareRecordValues,
  type CareReviewDecision,
  type CareRecordStudent,
  type StaffCareRecord,
} from "../../../care-record/care-record";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";

const INITIAL_VALUES: CareRecordValues = {
  arrival: "ARRIVED_AS_PLANNED",
  homework: "COMPLETED",
  meal: "FINISHED",
  rest: "RESTED",
  activity: "PARTICIPATED",
  wellbeing: "ROUTINE",
};

const STATUS_LABEL: Record<StaffCareRecord["status"], string> = {
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  RETURNED: "退回修改",
  CONFIRMED: "审核通过",
  CANCELLED: "已撤回",
  EXCEPTION_PENDING: "待复核",
};

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const code = Number(error.statusCode);
    if (code === 401) return "登录状态已过期，请重新登录后查看。";
    if (code === 403) return "当前账号没有成长记录审核或填写权限。";
    if (code === 409) return "记录状态已变化，请刷新后再试。";
    if (code === 503) return "机构服务暂未连接，请稍后再试。";
  }
  return error instanceof Error && error.message.includes("成长记录")
    ? error.message
    : "成长记录暂时无法读取或提交，请稍后重试。";
}

function today(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function StaffCareRecordPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取当前老师有权处理的成长记录…");
  const [records, setRecords] = useState<StaffCareRecord[]>([]);
  const [history, setHistory] = useState(false);
  const visibleRecords = records.filter(record => history || record.status !== "CANCELLED");
  const [students, setStudents] = useState<CareRecordStudent[]>([]);
  const [studentId, setStudentId] = useState("");
  const [serviceDate, setServiceDate] = useState(today());
  const [values, setValues] = useState<CareRecordValues>(INITIAL_VALUES);
  const [resubmitId, setResubmitId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>();
  const [authorized, setAuthorized] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [photoIncomplete, setPhotoIncomplete] = useState(false);
  const decoded = useRef<Record<string, number>>({});
  const [decodedList, setDecodedList] = useState(decoded.current);
  function markDecoded(record: StaffCareRecord, ready: boolean) {
    if (!ready && decoded.current[record.id] !== record.version) return;
    const next = { ...decoded.current };
    if (ready) next[record.id] = record.version;
    else delete next[record.id];
    decoded.current = next;
    if (mounted.current) setDecodedList(next);
  }
  function clearDecoded() {
    decoded.current = {};
    setDecodedList(decoded.current);
  }
  const picking = useRef(false);
  const sequence = useRef(0);
  const selectionRun = sequence.current;
  const resetPhoto = (remove = false, incomplete = false) => {
    setPhotoIncomplete(incomplete);
    sequence.current++;
    setPhoto(remove ? null : undefined);
    setAuthorized(false);
  };
  useDidHide(() => {
    clearDecoded();
    if (!picking.current) resetPhoto(photo === null, photoIncomplete || !!photo);
  });
  async function choose(source: "album" | "camera") {
    if (picking.current || inFlight.current) return;
    resetPhoto(false, true);
    const run = sequence.current;
    const session = inviteSession.snapshot;
    picking.current = true;
    setChoosing(true);
    try {
      const selected = await chooseCarePhoto(source);
      if (mounted.current && run === sequence.current && inviteSession.snapshot === session) {
        setPhoto(selected);
        setPhotoIncomplete(false);
        setAuthorized(false);
      }
    } catch (error) {
      if (mounted.current && run === sequence.current && !String((error as {errMsg?:string})?.errMsg).includes("cancel"))
        setMessage("照片处理失败，请检查相机或相册权限，或选择较小的照片。");
    } finally {
      picking.current = false;
      if (mounted.current) setChoosing(false);
    }
  }
  const mounted = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void loadInitial();
    return () => {
      mounted.current = false;
    };
  }, []);

  async function loadInitial() {
    const session = await inviteSession.restore();
    if (!mounted.current) return;
    if (!hasRoleAccess(session, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    await refresh();
  }

  async function refresh(resultMessage?: string) {
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    resetPhoto();
    clearDecoded();
    setResubmitId("");
    setStatus("LOADING");
    try {
      const result = await loadStaffCareRecords(
        (path) => inviteSession.getAuthenticated(path),
        inviteSession.snapshot.canWriteCareRecords,
      );
      if (!mounted.current) return;
      setRecords(result.records);
      setStudents(result.students);
      setStudentId(current => result.students.some(student => student.id === current) ? current : result.students[0]?.id ?? "");
      setMessage(
        resultMessage ??
          (result.records.length ? "仅显示当前老师有权处理的记录。" : "当前范围内暂无成长记录。"),
      );
      setStatus("READY");
    } catch (error) {
      if (!mounted.current) return;
      setMessage(errorMessage(error));
      setStatus("ERROR");
    }
  }

  function updateValue<K extends keyof CareRecordValues>(key: K, value: CareRecordValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function createDraft() {
    if (inFlight.current || !studentId || picking.current || photoIncomplete || (photo && !authorized)) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const record = await createStaffCareRecord(
        (path, body) => inviteSession.postAuthenticated(path, body),
        students,
        studentId,
        serviceDate,
        values,
        photo ? {base64:photo, authorized} : undefined,
      );
      if (!mounted.current) return;
      setRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]);
      setMessage("成长记录草稿已保存。请核对后提交审核。");
      resetPhoto();
      setValues(INITIAL_VALUES);
      setServiceDate(today());
    } catch (error) {
      if (mounted.current) setMessage(errorMessage(error));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function submitAction(
    record: StaffCareRecord,
    action: "submit" | "resubmit" | "publish" | "withdraw" | "revoke-publication",
    decision?: CareReviewDecision,
  ) {
    if (inFlight.current) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    if (action === "resubmit" && (picking.current || photoIncomplete || (photo && !authorized) || record.student_id !== studentId)) return;
    const title =
      action === "submit"
        ? "提交审核"
        : action === "resubmit"
          ? "提交修改"
          : action === "publish"
            ? "单独发布"
            : action === "withdraw"
              ? "删除记录"
              : "撤销发布";
    const content =
      action === "publish"
        ? `将已审核的${record.student_display_ref}成长记录单独发布给家长。`
        : action === "revoke-publication"
          ? `撤销后，家长将立即无法查看${record.student_display_ref}的这条成长记录；重新发布后会产生新的待查看回执。`
          : action === "withdraw"
            ? `撤回后将取消${record.student_display_ref}的这条成长记录，家长无法查看。`
            : action === "resubmit"
              ? `将${record.student_display_ref}修改后的成长记录重新提交审核。`
              : `将${record.student_display_ref}的成长记录提交给其他老师审核。`;
    inFlight.current = true;
    setBusyId(record.id);
    try {
      const confirmation = await Taro.showModal({
        title,
        content,
        confirmText: title,
        cancelText: "再检查",
      });
      if (!confirmation.confirm) return;
      const updated = await runStaffCareAction(
        (path, body) => inviteSession.postAuthenticated(path, body),
        record,
        action,
        decision,
        action === "resubmit" ? values : undefined,
        action === "resubmit" ? (typeof photo === "string" ? {base64:photo, authorized} : photo) : undefined,
      );
      if (!mounted.current) return;
      setRecords((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage(
        action === "publish"
          ? "成长记录已发布，家长可以查看。"
          : action === "withdraw"
            ? "成长记录已撤回。"
            : action === "revoke-publication"
              ? "发布已撤销，家长暂时无法查看。"
              : action === "submit" || action === "resubmit"
                ? "成长记录已提交审核。"
                : "审核结果已保存。请由授权老师单独发布。",
      );
      if (action === "resubmit") { resetPhoto(); setResubmitId(""); }
    } catch (error) {
      if (mounted.current) setMessage(errorMessage(error));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusyId("");
    }
  }

  async function review(record: StaffCareRecord, decision: CareReviewDecision) {
    if (inFlight.current) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const verify = decision === "confirm" && record.has_photo;
    if (verify && decoded.current[record.id] !== record.version) return;
    const label = decision === "confirm" ? "审核通过" : "退回修改";
    inFlight.current = true;
    setBusyId(record.id);
    try {
      const confirmation = await Taro.showModal({
        title: `确认${label}`,
        content: verify
          ? `请确认照片仅含${record.student_display_ref}，与本次记录相符且已获监护人授权。`
          : `确认${record.student_display_ref}的成长记录并${label}？`,
        confirmText: label,
        cancelText: "再检查",
      });
      if (!confirmation.confirm || !mounted.current) return;
      if (verify && decoded.current[record.id] !== record.version) return;
      const updated = await runStaffCareAction(
        (path, body) => inviteSession.postAuthenticated(path, body),
        record,
        "review",
        decision,
        undefined,
        undefined,
        verify ? record : undefined,
      );
      if (!mounted.current) return;
      setRecords((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage(
        decision === "confirm"
          ? "审核已通过；发布还需由授权老师单独完成。"
          : "已退回修改，填写老师可以更新后重新提交。",
      );
    } catch (error) {
      if (mounted.current) setMessage(errorMessage(error));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusyId("");
    }
  }

  function prepareResubmit(record: StaffCareRecord) {
    resetPhoto();
    setStudentId(record.student_id);
    setResubmitId(record.id);
    setServiceDate(record.service_date);
    setValues(record.values);
    setMessage(`已载入${record.student_display_ref}的退回记录；调整固定选项后重新提交。`);
  }

  return (
    <View className="staff-care-page">
      <StaffJobs />
      <View className="staff-care-intro">
        <Text className="staff-care-eyebrow">老师端 · 成长记录</Text>
        <Text className="staff-care-title">填写与审核</Text>
        <Text className="staff-care-copy">
          记录使用固定选项；提交后由其他授权老师审核，通过后再单独发布给家长。
        </Text>
      </View>

      <View className="staff-care-heading">
        <View>
          <Text className="staff-care-section-title">建立每日记录</Text>
          <Text className="staff-care-message">{message}</Text>
        </View>
        <Button
          className="staff-care-refresh mini-refresh-button"
          disabled={status === "LOADING" || busy}
          onClick={() => void refresh()}
        >
          刷新
        </Button>
      </View>

      {status === "LOADING" ? (
        <View className="staff-care-state">
          <Text className="staff-care-copy">正在读取…</Text>
        </View>
      ) : null}
      {status === "ERROR" ? (
        <View className="staff-care-state">
          <Text className="staff-care-state-title">暂时无法读取</Text>
          <Text className="staff-care-copy">{message}</Text>
          <Button className="staff-care-button mini-refresh-button" onClick={() => void refresh()}>
            重新读取
          </Button>
        </View>
      ) : null}

      {status === "READY" ? (
        <View className="staff-care-form">
          <Text className="staff-care-form-title">填写一份成长记录草稿</Text>
          {!students.length ? (
            <Text className="staff-care-copy">
              当前账号没有填写权限或可选学生；仍可处理下方有权审核的记录。
            </Text>
          ) : (
            <>
              <Text className="staff-care-field-label">学生</Text>
              <Picker
                mode="selector"
                disabled={!!resubmitId || busy || choosing}
                range={students.map(
                  (student) => `${student.student_display_ref} · ${student.class_ref}`,
                )}
                value={Math.max(
                  0,
                  students.findIndex((student) => student.id === studentId),
                )}
                onChange={(event) => {
                  const selected = students[Number(event.detail.value)];
                  if (selected && studentId !== selected.id) { resetPhoto(); setStudentId(selected.id); }
                }}
              >
                <View className="staff-care-picker">
                  <Text>
                    {students.find((student) => student.id === studentId)?.student_display_ref ??
                      "选择负责范围内的学生"}
                  </Text>
                  <Text className="staff-care-picker-arrow">⌄</Text>
                </View>
              </Picker>

              <Text className="staff-care-field-label">记录日期</Text>
              <Picker
                mode="date"
                disabled={!!resubmitId || busy || choosing}
                value={serviceDate}
                onChange={(event) => { resetPhoto(); setServiceDate(event.detail.value); }}
              >
                <View className="staff-care-picker">
                  <Text>{serviceDate}</Text>
                  <Text className="staff-care-picker-arrow">⌄</Text>
                </View>
              </Picker>

              {CARE_RECORD_FIELDS.map((field) => {
                const selected = field.options.findIndex(
                  (option) => option.value === values[field.key],
                );
                return (
                  <View className="staff-care-field" key={field.key}>
                    <Text className="staff-care-field-label">{field.label}</Text>
                    <Picker
                      mode="selector"
                      range={field.options.map((option) => option.label)}
                      value={Math.max(0, selected)}
                      onChange={(event) => {
                        const option = field.options[Number(event.detail.value)];
                        if (option)
                          updateValue(
                            field.key,
                            option.value as CareRecordValues[typeof field.key],
                          );
                      }}
                    >
                      <View className="staff-care-picker">
                        <Text>{careRecordValueLabel(field.key, values[field.key])}</Text>
                        <Text className="staff-care-picker-arrow">⌄</Text>
                      </View>
                    </Picker>
                  </View>
                );
              })}

              <Text className="staff-care-field-label">成长照片（选填一张）</Text>
              <Canvas type="2d" id="care-photo-canvas" style={{position:"fixed",left:"-3000px",width:"1px",height:"1px"}} />
              <View className="mini-leave-pair">
                <Button disabled={busy || !!busyId || choosing} onClick={() => void choose("album")}>从相册选择</Button>
                <Button disabled={busy || !!busyId || choosing} onClick={() => void choose("camera")}>拍照</Button>
              </View>
              {photoIncomplete && !choosing && <>
                <Text>未能选取新照片，请重新选择或不附照片。</Text>
                <Button onClick={() => resetPhoto(true)}>不附照片</Button>
              </>}
              {photo && <>
                <Image key={selectionRun} mode="widthFix" style={{width:"100%"}} src={"data:image/jpeg;base64," + photo} ariaLabel="待上传照片"
                  onError={() => { if (selectionRun === sequence.current) resetPhoto(false, true); }} />
                <CheckboxGroup onChange={e => setAuthorized(e.detail.value.includes("authorized"))}>
                  <Checkbox value="authorized" checked={authorized} disabled={busy || choosing || !!busyId} />
                  <Text>我已取得监护人授权，照片中仅有当前孩子。</Text>
                </CheckboxGroup>
              </>}
              {!photoIncomplete && (photo || (photo === undefined && records.some(item => item.id === resubmitId && item.has_photo))) &&
                <Button disabled={busy || choosing || !!busyId} onClick={() => resetPhoto(true)}>移除照片</Button>}
              {photo === null && resubmitId && <Text>重新提交时将移除照片。</Text>}
              {resubmitId ? (
                <View className="staff-care-form-actions">
                  <Button
                    className="staff-care-button"
                    disabled={busy || !!busyId || choosing || photoIncomplete || (!!photo && !authorized)}
                    loading={busy}
                    onClick={() => {
                      const target = records.find((record) => record.id === resubmitId);
                      if (target) void submitAction(target, "resubmit");
                    }}
                  >
                    提交修改并复审
                  </Button>
                  <Button
                    className="staff-care-button staff-care-button-secondary"
                    disabled={busy}
                    onClick={() => { resetPhoto(); setResubmitId(""); }}
                  >
                    取消修改
                  </Button>
                </View>
              ) : (
                <Button
                  className="staff-care-button"
                  disabled={busy || choosing || photoIncomplete || (!!photo && !authorized) || !studentId}
                  loading={busy}
                  onClick={() => void createDraft()}
                >
                  保存为草稿
                </Button>
              )}
            </>
          )}
        </View>
      ) : null}

      <View className="staff-care-list-heading">
        <Text className="staff-care-section-title">记录与审核进度</Text>
        <Text className="staff-care-copy">列表和操作均来自机构服务当前授权范围。</Text>
      </View>
      {status === "READY" && records.some(row => row.status === "CANCELLED") && (
        <Button onClick={() => setHistory(!history)}>{history ? "收起撤回记录" : "查看撤回记录"}</Button>
      )}
      {status === "READY" && visibleRecords.length === 0 ? (
        <View className="staff-care-state">
          <Text className="staff-care-copy">当前范围内暂无成长记录。</Text>
        </View>
      ) : null}
      {status === "READY"
        ? visibleRecords.map((record) => (
            <View className="staff-care-card" key={record.id}>
              <View className="staff-care-card-heading">
                <View>
                  <Text className="staff-care-record-title">{record.student_display_ref}</Text>
                  <Text className="staff-care-meta">
                    {record.class_ref} · {record.service_date}
                  </Text>
                </View>
                <Text
                  className={`staff-care-status staff-care-status-${record.status.toLowerCase()}`}
                >
                  {record.published ? "已发布" : STATUS_LABEL[record.status]}
                </Text>
              </View>
              <View className="staff-care-values">
                {CARE_RECORD_FIELDS.map((field) => (
                  <Text className="staff-care-value" key={field.key}>
                    {field.label} {careRecordValueLabel(field.key, record.values[field.key])}
                  </Text>
                ))}
              </View>
              {record.has_photo && <CarePhoto key={record.id + record.version} record={record} role="staff"
                onDecoded={record.actions.includes("review") ? ready => markDecoded(record, ready) : undefined} />}
              {record.has_photo && record.actions.includes("review") && decodedList[record.id] !== record.version &&
                <Text className="staff-care-copy">请先打开并核对当前照片，再确认通过。</Text>}
              <View className="staff-care-actions">
                {record.actions.includes("submit") ? (
                  <Button
                    className="staff-care-button"
                    disabled={!!busyId}
                    loading={busyId === record.id}
                    onClick={() => void submitAction(record, "submit")}
                  >
                    提交审核
                  </Button>
                ) : null}
                {record.actions.includes("review") ? (
                  <>
                    <Button
                      className="staff-care-button"
                      disabled={!!busyId || (!!record.has_photo && decodedList[record.id] !== record.version)}
                      loading={busyId === record.id}
                      onClick={() => void review(record, "confirm")}
                    >
                      审核通过
                    </Button>
                    <Button
                      className="staff-care-button staff-care-button-secondary"
                      disabled={!!busyId}
                      onClick={() => void review(record, "return")}
                    >
                      退回修改
                    </Button>
                  </>
                ) : null}
                {record.actions.includes("resubmit") ? (
                  <Button
                    className="staff-care-button"
                    disabled={!!busyId}
                    onClick={() => prepareResubmit(record)}
                  >
                    {resubmitId === record.id ? "正在修改" : "修改并重新提交"}
                  </Button>
                ) : null}
                {record.actions.includes("publish") ? (
                  <Button
                    className="staff-care-button"
                    disabled={!!busyId}
                    loading={busyId === record.id}
                    onClick={() => void submitAction(record, "publish")}
                  >
                    单独发布
                  </Button>
                ) : null}
                {record.actions.includes("withdraw") ? (
                  <Button
                    className="staff-care-button staff-care-button-secondary mini-danger"
                    disabled={!!busyId}
                    loading={busyId === record.id}
                    onClick={() => void submitAction(record, "withdraw")}
                  >
                    删除记录
                  </Button>
                ) : null}
                {record.actions.includes("revoke-publication") ? (
                  <Button
                    className="staff-care-button staff-care-button-secondary mini-danger"
                    disabled={!!busyId}
                    loading={busyId === record.id}
                    onClick={() => void submitAction(record, "revoke-publication")}
                  >
                    撤销发布
                  </Button>
                ) : null}
                {!record.actions.some((action) => action !== "edit") ? (
                  <Text className="staff-care-no-action">
                    当前步骤暂不可操作；如刚完成审核，请刷新记录。
                  </Text>
                ) : null}
              </View>
            </View>
          ))
        : null}

      <Button
        className="staff-care-button staff-care-button-secondary staff-care-back"
        onClick={() =>
          navigateBackOrRedirect(
            Taro.getCurrentPages().length,
            "/pages/staff/workbench/index",
            () => void Taro.navigateBack(),
            (url) => void Taro.redirectTo({ url }),
          )
        }
      >
        返回工作台
      </Button>
    </View>
  );
}
