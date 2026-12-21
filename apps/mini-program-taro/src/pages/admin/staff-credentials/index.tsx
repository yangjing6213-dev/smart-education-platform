import { STAFF_CREDENTIAL_IMAGE_BYTES } from "../../../../../../packages/contracts/src/staff-credentials";
import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { loadStaffCredentials, saveStaffCredential } from "../../../staff-credentials/client";
import {
  parseStaffCredentialProjection,
  STAFF_CREDENTIAL_CATEGORY_LABELS,
  STAFF_CREDENTIAL_RESPONSIBLE_LABELS,
  STAFF_CREDENTIAL_EXPIRY_LABELS,
  type StaffCredentialProjection,
  type StaffCredentialRow,
  type CredentialCategory,
  type CredentialResponsibleRole,
} from "../../../../../../packages/contracts/src/staff-credentials";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import "./index.css";
const categories = Object.keys(STAFF_CREDENTIAL_CATEGORY_LABELS) as CredentialCategory[],
  responsibilities = Object.keys(
    STAFF_CREDENTIAL_RESPONSIBLE_LABELS,
  ) as CredentialResponsibleRole[];
type Photo = { path: string; name: string; mime: string };
const photoTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
    [data, setData] = useState<StaffCredentialProjection | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取资格材料…"),
    [selected, setSelected] = useState<StaffCredentialRow | null>(null),
    [photo, setPhoto] = useState<Photo | null>(null),
    [staffId, setStaffId] = useState(""),
    [category, setCategory] = useState<CredentialCategory>("TEACHING_QUALIFICATION"),
    [issueDate, setIssueDate] = useState(today),
    [expiryDate, setExpiryDate] = useState(today),
    [responsibleRole, setResponsibleRole] = useState<CredentialResponsibleRole>("CAMPUS_OWNER");
  const active = useRef(false),
    inFlight = useRef(false),
    choosing = useRef(false),
    shown = useRef(false),
    session = useRef(inviteSession.snapshot);
  const current = () =>
    active.current &&
    inviteSession.snapshot === session.current &&
    hasRoleAccess(inviteSession.snapshot, "ADMIN");
  function project(value: StaffCredentialProjection) {
    setData(value);
    setSelected(null);
    setPhoto(null);
    setStaffId(value.staff.find((s) => s.status === "ACTIVE")?.id ?? "");
    setCategory("TEACHING_QUALIFICATION");
    setIssueDate(today);
    setExpiryDate(today);
    setResponsibleRole("CAMPUS_OWNER");
  }
  async function load() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setData(null);
    setMessage("正在读取…");
    try {
      const restored = await inviteSession.restore();
      if (!active.current) return;
      if (!hasRoleAccess(restored, "ADMIN")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      session.current = inviteSession.snapshot;
      const identity = resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"));
      if (identity?.role !== "admin") throw new Error("当前账号没有机构管理权限。");
      const value = await loadStaffCredentials((path) => inviteSession.getAuthenticated(path));
      if (current()) {
        project(value);
        setMessage("");
      }
    } catch (error) {
      if (active.current)
        setMessage(error instanceof Error ? error.message : "资格材料暂时无法读取，请刷新重试。");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
    };
  }, []);
  useDidShow(() => {
    if (shown.current && !choosing.current && !photo) void load();
    shown.current = true;
  });
  function choose(row: StaffCredentialRow) {
    setPhoto(null);
    setSelected(row);
    setStaffId(row.staffId);
    setCategory(row.category);
    setIssueDate(row.issueDate);
    setExpiryDate(row.expiryDate);
    setResponsibleRole(row.responsibleRole);
  }
  async function choosePhoto() {
    if (inFlight.current || choosing.current || !current()) return;
    choosing.current = true;
    try {
      const { tempFiles } = await new Promise<Taro.chooseMessageFile.SuccessCallbackResult>((resolve, reject) => {
        void Promise.resolve(
          Taro.chooseMessageFile({ count: 1, type: "all", success: resolve, fail: reject }),
        ).catch(reject);
      });
      const file = tempFiles[0];
      if (!current() || !file) return;
      const mime = photoTypes[file.name.split(".").pop()?.toLowerCase() ?? ""];
      if (!mime || file.size < 1 || file.size > STAFF_CREDENTIAL_IMAGE_BYTES) {
        setMessage("请选择不超过 10 MB 的 PNG、JPEG 或 WebP 照片。");
        return;
      }
      setPhoto({ path: file.path, name: file.name, mime });
      setMessage("");
    } catch (error) {
      if (current() && !String((error as { errMsg?: string })?.errMsg).includes("cancel"))
        setMessage("无法选择照片，请重试。");
    } finally {
      choosing.current = false;
    }
  }

  async function voidCredential(row: StaffCredentialRow) {
    if (inFlight.current || !current()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const confirmation = await Taro.showModal({
        title: "作废资格材料", content: "作废后从有效材料中移除，保留机构操作记录。",
      });
      if (!confirmation.confirm || !current()) return;
      const value = parseStaffCredentialProjection(await inviteSession.postAuthenticated(
        "/admin/staff-credentials/" + row.id + "/void", { discard: true, version: row.version },
      ));
      if (!value || value.records.some(item => item.id === row.id)) throw new Error("作废结果无法确认。");
      if (current()) {
        project(value);
        setMessage("资格材料已作废。");
      }
    } catch {
      if (current()) setMessage("无法作废，请刷新后重试。");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function save(photoOnly = false) {
    if (inFlight.current || !current()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (photoOnly && (!selected || !photo)) return;
      const confirmation = await Taro.showModal({
        title: photoOnly ? "保存照片" : selected ? "确认保存修改" : "确认登记材料",
        content: "期限只作提醒，材料真伪和实际从业资格由机构人工核实。",
      });
      if (!confirmation.confirm || !current()) return;
      const input = selected
        ? { version: selected.version, issueDate, expiryDate, responsibleRole }
        : { staffId, category, issueDate, expiryDate, responsibleRole };
      let value: StaffCredentialProjection;
      if (photo && (!selected || photoOnly)) {
        const bytes = await new Promise<ArrayBuffer>((resolve, reject) =>
          Taro.getFileSystemManager().readFile({
            filePath: photo.path,
            success: ({ data }) => typeof data === "string" ? reject(new Error("无法读取照片。")) : resolve(data),
            fail: () => reject(new Error("无法读取照片，请重新选择。")),
          }),
        );
        if (!current()) return;
        const projection = parseStaffCredentialProjection(await inviteSession.saveCredentialPhoto(
          bytes, photo.mime, input, selected ? { id: selected.id, version: selected.version } : undefined,
        ));
        const row = projection?.records.find((record) => record.staffId === staffId && record.category === category);
        if (!projection || !row || row.version !== (selected ? selected.version + 1 : 2))
          throw new Error("照片保存回执不正确，请刷新核对。");
        value = projection;
      } else {
        value = await saveStaffCredential(
          (path, body) => inviteSession.postAuthenticated(path, body), selected?.id ?? null, input,
        );
      }
      if (current()) {
        project(value);
        setMessage(photoOnly ? "证照照片已保存。" : photo && !selected
          ? "资格材料及照片已保存。" : "资格材料已保存，修改历史已保留。");
      }
    } catch (error) {
      if (active.current) {
        setMessage(error instanceof Error ? error.message : "材料暂时无法保存，请刷新核对。");
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  const staff = data?.staff.filter((s) => s.status === "ACTIVE") ?? [];
  return (
    <View className="mini-credentials-page">
      <View className="mini-home-header">
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
          返回首页
        </Button>
      </View>
      <View className="mini-credentials-card">
        <Text className="mini-credentials-title">资格证管理</Text>
        <Text>管理当前校区资格材料，保留每次修改历史。</Text>
        <Text>到期只作提醒，不会自动停用老师账号或改变服务权限。</Text>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
          刷新资格材料
        </Button>
        <Text>{message}</Text>
      </View>
      {data ? (
        <>
          <View className="mini-credentials-card">
            <Text>北京时间 {data.asOf}</Text>
            {Object.entries(STAFF_CREDENTIAL_EXPIRY_LABELS).map(([v, l]) => (
              <Text key={v}>
                {l}：{data.records.filter((r) => r.expiryStatus === v).length}
              </Text>
            ))}
          </View>
          {staff.length ? (
            <View className="mini-credentials-card">
              <Text className="mini-credentials-subtitle">
                {selected ? "编辑资格材料" : "登记资格材料"}
              </Text>
              <Picker
                mode="selector"
                range={staff.map((s) => s.label)}
                value={Math.max(
                  0,
                  staff.findIndex((s) => s.id === staffId),
                )}
                disabled={busy || !!selected}
                onChange={(e) => setStaffId(staff[Number(e.detail.value)]?.id ?? "")}
              >
                <View className="mini-field">
                  所属老师：{staff.find((s) => s.id === staffId)?.label ?? "请选择"}
                </View>
              </Picker>
              <Picker
                mode="selector"
                range={categories.map((k) => STAFF_CREDENTIAL_CATEGORY_LABELS[k])}
                value={categories.indexOf(category)}
                disabled={busy || !!selected}
                onChange={(e) =>
                  setCategory(categories[Number(e.detail.value)] ?? "TEACHING_QUALIFICATION")
                }
              >
                <View className="mini-field">
                  材料类别：{STAFF_CREDENTIAL_CATEGORY_LABELS[category]}
                </View>
              </Picker>
              <Picker
                mode="date"
                value={issueDate}
                disabled={busy}
                onChange={(e) => setIssueDate(e.detail.value)}
              >
                <View className="mini-field">签发日期：{issueDate}</View>
              </Picker>
              <Picker
                mode="date"
                value={expiryDate}
                disabled={busy}
                onChange={(e) => setExpiryDate(e.detail.value)}
              >
                <View className="mini-field">到期日期：{expiryDate}</View>
              </Picker>
              <Picker
                mode="selector"
                range={responsibilities.map((k) => STAFF_CREDENTIAL_RESPONSIBLE_LABELS[k])}
                value={responsibilities.indexOf(responsibleRole)}
                disabled={busy}
                onChange={(e) =>
                  setResponsibleRole(responsibilities[Number(e.detail.value)] ?? "CAMPUS_OWNER")
                }
              >
                <View className="mini-field">
                  责任岗位：{STAFF_CREDENTIAL_RESPONSIBLE_LABELS[responsibleRole]}
                </View>
              </Picker>
              <Button disabled={busy} onClick={() => void choosePhoto()}>
                {photo ? "更换资格证照片" : "选择资格证照片"}
              </Button>
              {photo ? (
                <View>
                  <Text>{photo.name}</Text>
                  <Button className="mini-danger" disabled={busy} onClick={() => setPhoto(null)}>移除所选照片</Button>
                  {selected && <Button className="mini-primary" disabled={busy} onClick={() => void save(true)}>保存照片</Button>}
                </View>
              ) : <Text>支持 PNG、JPEG、WebP，最大 10 MB。</Text>}
              <Button
                className="mini-primary"
                disabled={busy || !staffId || (!!selected && !!photo)}
                onClick={() => void save()}
              >
                {selected ? "保存修改" : "登记材料"}
              </Button>
              {selected ? (
                <Button disabled={busy} onClick={() => project(data)}>
                  取消编辑
                </Button>
              ) : null}
            </View>
          ) : (
            <Text>当前校区没有可登记材料的有效老师账号。</Text>
          )}
          {data.records.map((row) => (
            <View className="mini-credentials-card" key={row.id + "/" + row.version}>
              <Text className="mini-credentials-subtitle">
                {row.staffLabel} · {STAFF_CREDENTIAL_CATEGORY_LABELS[row.category]}
              </Text>
              <Text>
                {STAFF_CREDENTIAL_EXPIRY_LABELS[row.expiryStatus]} · 第{row.version}版
              </Text>
              <Text>
                签发：{row.issueDate} · 到期：{row.expiryDate}
              </Text>
              <Text>责任岗位：{STAFF_CREDENTIAL_RESPONSIBLE_LABELS[row.responsibleRole]}</Text>
              {staff.some((s) => s.id === row.staffId) ? (
                <Button disabled={busy} onClick={() => choose(row)}>
                  编辑资格材料
                </Button>
              ) : (
                <Text>所属人员当前未启用，保留历史。</Text>
              )}
              <Button className="mini-danger" disabled={busy} onClick={() => void voidCredential(row)}>作废材料</Button>
              <Text>修改历史</Text>
              {row.history.map((h) => (
                <Text key={h.version}>
                  第{h.version}版 · {h.issueDate} 至 {h.expiryDate} ·{" "}
                  {STAFF_CREDENTIAL_RESPONSIBLE_LABELS[h.responsibleRole]} · {h.byLabel}
                </Text>
              ))}
            </View>
          ))}
          {!data.records.length ? <Text>当前校区暂无资格材料。</Text> : null}
        </>
      ) : null}
      <View className="mini-credentials-footer">
        <Button onClick={() => void Taro.redirectTo({ url: "/pages/admin/community/index" })}>
          机构管理工作台
        </Button>
        <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
          我的账号
        </Button>
      </View>
    </View>
  );
}
