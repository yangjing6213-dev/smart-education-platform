import { Button, Image, Input, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useRouter } from "@tarojs/taro";
import { useRef, useState } from "react";
import { inviteSession, organizationAccess, publicEntry } from "../../auth/runtime-session";
import { communityId } from "../../community/client";
import { accountHomeForRoles } from "../../navigation";
import {
  licenseErrorMessage,
  record,
  reminder,
  type AccessState,
  type LicenseStatus,
} from "../../organization/access";
import { sharePath } from "../../organization/public-entry";
import "../../organization/organization.css";

const labels: Record<LicenseStatus, string> = {
  ACTIVE: "有效",
  EXPIRED: "已到期",
  SUSPENDED: "已暂停",
  REVOKED: "已撤销",
  UNACTIVATED: "未激活",
  UNAVAILABLE: "暂不可用",
};
const featureNames: Record<string, string> = {
  core: "机构日常业务",
  fees: "收费管理",
  attendance: "老师上下班考勤",
};
const eventNames: Record<string, string> = {
  ACTIVATE: "激活",
  RENEW: "续期",
  REDEEM: "兑换",
  SUSPEND: "暂停",
  RESUME: "恢复",
  REVOKE: "撤销",
  REAUTHORIZE: "重新授权",
  CONFIGURE: "调整功能",
  CODE_REDEEMED: "兑换授权码",
  LICENSE_ACTIVATED: "激活",
  LICENSE_RENEWED: "续期",
};
function beijing(value: string | null | undefined) {
  if (!value) return "—";
  const ms = Date.parse(value);
  return Number.isFinite(ms)
    ? new Date(ms + 8 * 3600_000).toISOString().slice(0, 16).replace("T", " ")
    : "—";
}
const empty = (): AccessState => ({
  organizations: [],
  selected: null,
  license: null,
  problem: "",
});
export default function OrganizationPage() {
  const featureDenied = useRouter().params.reason === "feature";
  const [state, setState] = useState<AccessState>(empty),
    [logged, setLogged] = useState(false),
    [ready, setReady] = useState(false),
    [code, setCode] = useState("");
  const [history, setHistory] = useState<Awaited<ReturnType<typeof inviteSession.licenseHistory>>>(
      [],
    ),
    [historyProblem, setHistoryProblem] = useState(false);
  const [entryInfo, setEntryInfo] = useState<Awaited<
      ReturnType<typeof inviteSession.organizationEntryCode>
    > | null>(null),
    [entryImage, setEntryImage] = useState("");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const version = useRef(0),
    lock = useRef(false),
    receipt = useRef<{ input: string; organization: string; requestId: string } | null>(null);
  async function loadHistory(expected: number) {
    setHistory([]);
    setHistoryProblem(false);
    setEntryInfo(null);
    setEntryImage("");
    if (organizationAccess.state.selected?.role !== "INSTITUTION_ADMIN") return;
    void inviteSession.organizationEntryCode().then(
      (info) => {
        if (expected === version.current) setEntryInfo(info);
      },
      () => {},
    );
    try {
      const events = await inviteSession.licenseHistory();
      if (expected === version.current) setHistory(events);
    } catch {
      if (expected === version.current) setHistoryProblem(true);
    }
  }
  async function refresh() {
    const expected = ++version.current;
    setReady(false);
    setCode("");
    setMessage("");
    setState(empty());
    setHistory([]);
    try {
      const snapshot = await inviteSession.restore();
      if (expected !== version.current) return;
      setLogged(snapshot.status === "READY");
      setState(organizationAccess.state);
      setReady(true);
      if (snapshot.status === "READY") await loadHistory(expected);
    } catch {
      if (expected === version.current) {
        setMessage("授权状态暂时无法确认，请稍后重试。");
        setReady(true);
      }
    }
  }
  useDidShow(() => {
    void refresh();
  });
  useDidHide(() => {
    version.current++;
    receipt.current = null;
    setEntryImage("");
    setEntryInfo(null);
    setCode("");
    setMessage("");
    setHistory([]);
    setState(empty());
    setReady(false);
  });
  async function select(id: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    receipt.current = null;
    setCode("");
    setHistory([]);
    setMessage("");
    setState(empty());
    setReady(false);
    try {
      const session = await inviteSession.selectOrganization(id);
      const selected = organizationAccess.state.selected;
      if (selected) {
        publicEntry.clear();
        await publicEntry.open({ kind: "slug", value: selected.slug });
      }
      const roles = session.roles;
      await Taro.reLaunch({
        url: roles.length ? accountHomeForRoles(roles) : "/pages/organization/index",
      });
    } catch (error) {
      setMessage(record(error) && error.code === "ORGANIZATION_RELOGIN_REQUIRED"
        ? "此机构的账号权限已变更，切换前请重新登录。当前机构仍可使用。"
        : "未能确认此机构，请重新读取。");
      setState(organizationAccess.state);
      setReady(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function redeem() {
    const selected = state.selected,
      input = code.trim();
    if (lock.current || !input || !selected) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    const expected = version.current;
    try {
      const prior = receipt.current;
      const requestId =
        prior?.input === input && prior.organization === selected.id
          ? prior.requestId
          : await communityId();
      if (expected !== version.current || selected.id !== organizationAccess.state.selected?.id)
        return;
      receipt.current = { input, organization: selected.id, requestId };
      await inviteSession.redeemOrganizationCode(input, requestId);
      if (expected !== version.current) return;
      receipt.current = null;
      setCode("");
      setMessage("授权已更新。");
      setState(organizationAccess.state);
      await loadHistory(expected);
    } catch (e) {
      if (expected === version.current)
        setMessage(licenseErrorMessage(record(e) ? String(e.code) : ""));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    version.current++;
    receipt.current = null;
    setCode("");
    setHistory([]);
    setState(empty());
    await inviteSession.logout();
    publicEntry.clear();
    await Taro.reLaunch({ url: "/pages/auth/login/index" });
  }
  const { selected, license } = state,
    admin = selected?.role === "INSTITUTION_ADMIN";
  return (
    <View className="org-page">
      <View className="org-card">
        <Text className="org-title">{admin ? "授权码管理" : "我的机构"}</Text>
        {!ready ? (
          <Text className="org-meta">正在确认机构与授权…</Text>
        ) : !logged ? (
          <Button
            className="org-primary"
            onClick={() => void Taro.reLaunch({ url: "/pages/auth/login/index" })}
          >
            登录账号
          </Button>
        ) : (
          <>
            {selected && <Text className="org-subtitle">{selected.name}</Text>}
            {state.problem === "UNVERIFIED" ? (
              <Text className="org-notice">授权状态暂时无法确认，请稍后重试。</Text>
            ) : state.problem === "FEATURE" || featureDenied ? (
              <Text className="org-notice">当前机构未开通此功能，请联系机构管理员。</Text>
            ) : null}
            {logged && !selected && !state.organizations.length && !state.problem && (
              <Text className="org-meta">此账号尚未加入机构，请联系机构管理员获取邀请。</Text>
            )}
            {admin && license ? (
              <>
                <Text className="org-meta">授权状态　{labels[license.status]}</Text>
                <Text className="org-meta">
                  套餐　{license.plan === "STANDARD" ? "标准套餐" : "尚未配置"}
                </Text>
                <Text className="org-meta">
                  已开通功能　
                  {license.features?.map((f) => featureNames[f] || f).join("、") || "无"}
                </Text>
                <Text className="org-meta">
                  使用到期时间（北京时间）　{beijing(license.endsAt)}
                </Text>
                {license.status === "ACTIVE" && typeof license.remainingDays === "number" && (
                  <Text className="org-meta">剩余时间　{license.remainingDays} 天</Text>
                )}
                {license.status === "ACTIVE" && reminder(license.remainingDays) && (
                  <Text className="org-notice">{reminder(license.remainingDays)}</Text>
                )}
                {license.status === "SUSPENDED" || license.status === "REVOKED" ? (
                  <Text className="org-notice">请联系产品服务方处理此授权状态。</Text>
                ) : (
                  <>
                    <Input
                      className="org-input"
                      ariaLabel="激活或续期授权码"
                      placeholder="输入产品方提供的授权码"
                      maxlength={160}
                      value={code}
                      onInput={(e) => setCode(e.detail.value)}
                    />
                    <Button
                      className="org-primary"
                      loading={busy}
                      disabled={busy || !code.trim()}
                      onClick={() => void redeem()}
                    >
                      {license.status === "UNACTIVATED" ? "激活机构" : "兑换续期码"}
                    </Button>
                  </>
                )}
                {license.contact && <Text className="org-meta">联系产品方　{license.contact}</Text>}
              </>
            ) : selected && license?.status !== "ACTIVE" && !state.problem ? (
              <>
                <Text className="org-notice">服务暂不可用，请联系机构管理员。</Text>
                {license?.brand.phone && <Text className="org-meta">{license.brand.phone}</Text>}
              </>
            ) : null}
            {license?.status === "ACTIVE" && (
              <Button
                className="org-primary"
                onClick={() =>
                  void Taro.reLaunch({ url: accountHomeForRoles(inviteSession.snapshot.roles) })
                }
              >
                进入工作台
              </Button>
            )}
          </>
        )}
        {message && (
          <Text className="org-notice" aria-live="polite">
            {message}
          </Text>
        )}
        {ready && (
          <Button className="mini-refresh-button" disabled={busy} onClick={() => void refresh()}>
            重新读取
          </Button>
        )}
      </View>
      {ready && logged && state.organizations.length > 1 && (
        <View className="org-card">
          <Text className="org-subtitle">{selected ? "切换机构" : "请选择要进入的机构"}</Text>
          {state.organizations.map((org) => (
            <Button
              key={org.id}
              disabled={busy || org.id === selected?.id}
              onClick={() => void select(org.id)}
            >
              {org.name}
              {org.id === selected?.id ? "（当前机构）" : ""}
            </Button>
          ))}
        </View>
      )}
      {ready && admin && selected && (
        <View className="org-card">
          <Text className="org-subtitle">本机构授权记录</Text>
          {historyProblem ? (
            <Text className="org-meta">记录暂时无法读取。</Text>
          ) : !history.length ? (
            <Text className="org-meta">暂无授权记录。</Text>
          ) : (
            history.map((e) => (
              <Text key={e.id} className="org-meta">
                {beijing(e.createdAt)}　{eventNames[e.action] || "授权变更"}
              </Text>
            ))
          )}
          <Button
            onClick={() =>
              void Taro.setClipboardData({ data: entryInfo?.path || sharePath(selected.slug) })
            }
          >
            复制机构小程序路径
          </Button>
          {entryInfo?.officialCodeAvailable ? (
            <Button
              disabled={busy}
              onClick={async () => {
                if (lock.current) return;
                lock.current = true;
                setBusy(true);
                const expected = version.current;
                try {
                  const image = await inviteSession.organizationEntryImage();
                  if (expected === version.current) setEntryImage(image);
                } catch {
                  if (expected === version.current) setMessage("微信小程序码暂时无法读取。");
                } finally {
                  lock.current = false;
                  setBusy(false);
                }
              }}
            >
              获取微信小程序码
            </Button>
          ) : entryInfo ? (
            <Text className="org-meta">微信小程序码服务尚未配置，可先分享机构入口。</Text>
          ) : null}
          {entryImage && (
            <Image src={entryImage} mode="aspectFit" ariaLabel="当前机构的微信小程序码" />
          )}
        </View>
      )}
      {logged && ready && (
        <Button disabled={busy} onClick={() => void logout()}>
          退出登录
        </Button>
      )}
    </View>
  );
}
