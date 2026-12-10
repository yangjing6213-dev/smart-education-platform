import { Button, Picker, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import type {
  PickupExceptionProjection,
  PickupExceptionCategoryValue,
} from "../../../../../../packages/contracts/src/pickup-exception.ts";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  loadStaffPickupExceptions,
  reportStaffPickupException,
} from "../../../pickup/pickup-exception";
const categories: [PickupExceptionCategoryValue, string][] = [
  ["NO_AUTHORIZATION", "未找到有效授权"],
  ["INFORMATION_MISMATCH", "现场信息不一致"],
  ["INVALID_CREDENTIAL", "凭证无效"],
  ["OVERDUE", "接送超时"],
];
const states = { OPEN: "待处理", FOLLOWING: "跟进中", RESOLVED: "已结案" };
export function PickupExceptionPanel({ blocked }: { blocked: boolean }) {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<PickupExceptionProjection | null>(null),
    [message, setMessage] = useState("正在读取异常记录…"),
    [busy, setBusy] = useState(false);
  const [student, setStudent] = useState(-1),
    [category, setCategory] = useState(-1);
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10),
    [date, setDate] = useState(today);
  const active = useRef(false),
    inFlight = useRef(false),
    session = useRef(inviteSession.snapshot);
  const current = () =>
    active.current &&
    session.current === inviteSession.snapshot &&
    hasRoleAccess(inviteSession.snapshot, "STAFF");
  useEffect(() => {
    active.current = true;
    void loadStaffPickupExceptions((path) => inviteSession.getAuthenticated(path))
      .then((value) => {
        if (current()) {
          setData(value);
          setMessage("");
        }
      })
      .catch(() => {
        if (active.current) setMessage("暂时无法读取异常记录，请刷新确认。");
      });
    return () => {
      active.current = false;
    };
  }, []);
  async function refresh() {
    if (inFlight.current || blocked) return;
    inFlight.current = true;
    setBusy(true);
    setData(null);
    setStudent(-1);
    setCategory(-1);
    try {
      const value = await loadStaffPickupExceptions((path) => inviteSession.getAuthenticated(path));
      if (current()) {
        setData(value);
        setMessage("");
      }
    } catch {
      if (active.current) setMessage("当前资料无法读取，请重新确认账号权限后再试。");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function submit() {
    const child = data?.candidates[student],
      kind = categories[category];
    if (inFlight.current || blocked || !current() || !child || !kind) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await Taro.showModal({
        title: "登记接送异常",
        content: `请确认已核对${child.label}的现场情况。登记异常不会办理离校。`,
        confirmText: "确认登记",
      });
      if (!result.confirm || !current()) return;
      await reportStaffPickupException(
        (path, body) => inviteSession.postAuthenticated(path, body),
        { studentId: child.id, date, category: kind[0] },
      );
      const value = await loadStaffPickupExceptions((path) => inviteSession.getAuthenticated(path));
      if (current()) {
        setData(value);
        setStudent(-1);
        setCategory(-1);
        setMessage("异常已登记，等待机构管理员跟进；尚未办理离校。");
      }
    } catch (error) {
      if (active.current) {
        setData(null);
        const status =
          typeof error === "object" && error !== null && "statusCode" in error
            ? Number(error.statusCode)
            : 0;
        setMessage(
          status === 409
            ? "已有同类待处理异常或记录已更新，请刷新确认。"
            : status === 403
              ? "当前账号没有这项权限，请联系机构管理员。"
              : status === 401
                ? "登录已过期，请重新登录。"
                : "登记未完成，请刷新确认后重试。",
        );
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  return (
    <View className="staff-pickup-card staff-pickup-incidents">
      <Text className="staff-pickup-card-title">接送异常登记</Text>
      <Text>现场信息不一致时，请先联系负责人。登记或结案不会自动确认离校。</Text>
      <Text ariaRole="status">{message}</Text>
      <Button
        className="staff-pickup-secondary-button mini-refresh-button"
        disabled={busy || blocked}
        onClick={() => void refresh()}
      >
        刷新异常记录
      </Button>
      {data ? (
        <>
          <Picker
            mode="selector"
            range={data.candidates.map((item) => `${item.label} · ${item.classRef}`)}
            disabled={busy || blocked || !data.candidates.length}
            onChange={(event) => setStudent(Number(event.detail.value))}
          >
            <View className="staff-pickup-incident-field">
              <Text>学生</Text>
              <Text>{data.candidates[student]?.label ?? "请选择学生"}</Text>
            </View>
          </Picker>
          <Picker
            mode="date"
            value={date}
            end={today}
            disabled={busy || blocked}
            onChange={(event) => setDate(String(event.detail.value))}
          >
            <View className="staff-pickup-incident-field">
              <Text>发生日期</Text>
              <Text>{date}</Text>
            </View>
          </Picker>
          <Picker
            mode="selector"
            range={categories.map((item) => item[1])}
            disabled={busy || blocked}
            onChange={(event) => setCategory(Number(event.detail.value))}
          >
            <View className="staff-pickup-incident-field">
              <Text>异常类别</Text>
              <Text>{categories[category]?.[1] ?? "请选择类别"}</Text>
            </View>
          </Picker>
          <Button
            className="staff-pickup-primary-button"
            disabled={busy || blocked || !data.candidates[student] || !categories[category]}
            loading={busy}
            onClick={() => void submit()}
          >
            登记异常
          </Button>
          {data.records.map((item) => (
            <View className="staff-pickup-incident-row" key={item.id}>
              <Text>
                {item.studentLabel} · {states[item.status]}
              </Text>
              <Text>
                {item.date} · {categories.find((category) => category[0] === item.category)?.[1]}
              </Text>
            </View>
          ))}
          {!data.records.length ? <Text>当前负责班级暂无接送异常。</Text> : null}
        </>
      ) : null}
    </View>
  );
}
