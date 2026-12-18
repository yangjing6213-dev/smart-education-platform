import type { PublicOrganization } from "../../../organization/public-entry";
import { scopedPublicReference } from "../../../auth/runtime-session";
import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { Button, Input, Picker, Switch, Text, View } from "@tarojs/components";
import { useRef, useState } from "react";
import {
  WEB_CONTACT_TOPICS,
  normalizeWebContactPhone,
  parseWebContactInput,
} from "../../../../../../packages/contracts/src/web-contact";
import { communityId } from "../../../community/client";
import { campusServiceText } from "../../../public/campus-content-client";
import { usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import "./index.css";

const topics = Object.entries(WEB_CONTACT_TOPICS);
const questions = [
  ["工作日和假期的托管时段一样吗？", "请先选意向校区，咨询时说明需要的上学日或假期时段，由校区确认。"],
  ["托管费用包含哪些项目？", "可选择“费用咨询”，向校区核对托管、餐食和接送各项费用及请假退费规则。"],
  ["是否提供餐食和课后点心？", "供餐方式请向校区确认。若有过敏或忌口，请与负责老师单独沟通。"],
  ["孩子临时请假怎么办？", "已绑定的家长可登录后提交请假申请并查看审核结果。当天临时变动请及时联系老师。"],
  ["接送人临时变更怎么办？", "请监护人提前联系校区老师，确认变更后再安排交接。"],
];

function initialCampus() {
  const name = Taro.getCurrentInstance().router?.params.campus;
  try {
    return name ? decodeURIComponent(name) : "";
  } catch {
    return "";
  }
}

async function returnHome() {
  const home = "pages/visitor/home/index";
  const pages = Taro.getCurrentPages();
  for (let i = pages.length - 2; i >= 0; i--) {
    const route = pages[i]?.route;
    if (!route?.startsWith("pages/visitor/")) break;
    if (route !== home) continue;
    try {
      await Taro.navigateBack({ delta: pages.length - 1 - i });
      return;
    } catch {
      // The original page may already have left the stack.
      break;
    }
  }
  void Taro.reLaunch({ url: "/" + home });
}

function ContactPage({ organization }: { organization?: PublicOrganization }) {
  const { campusNames, introductions, error } = usePublicCampusIntroductions(true, "contact");
  const [campus, setCampus] = useState(initialCampus);
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [topic, setTopic] = useState(0),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [invalid, setInvalid] = useState<"name" | "phone" | "campus" | "">(""),
    [message, setMessage] = useState("");
  const sending = useRef(false), requestId = useRef("");
  const selected = campusNames.includes(campus) ? campus : "";
  const campusInfo = introductions?.find(row => row.name === selected);
  function edit() {
    requestId.current = "";
    setInvalid("");
    setMessage("");
  }

  async function submit() {
    if (sending.current || !consent) return;
    setMessage("");
    if (!name.trim() || name.trim().length > 40 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name.trim())) {
      setInvalid("name");
      return;
    }
    if (!/^1[3-9]\d{9}$/u.test(normalizeWebContactPhone(phone))) {
      setInvalid("phone");
      return;
    }
    if (campus && !selected) {
      setInvalid("campus");
      return;
    }
    sending.current = true;
    setBusy(true);
    setInvalid("");
    try {
      requestId.current ||= await communityId();
      const input = parseWebContactInput({
        request_id: requestId.current,
        contact_name: name.trim(),
        phone,
        topic: topic ? topics[topic - 1]![0] : null,
        consent,
        ...(selected ? { campus_preference: selected } : {}),
      });
      if (!input) {
        setMessage("请核对称呼、手机号码和意向校区。");
        return;
      }
      const base = new URL(__TARO_API_BASE_URL__);
      if (base.protocol !== "https:" &&
        !(__TARO_ALLOW_LOCAL_HTTP__ && base.protocol === "http:" && ["127.0.0.1", "localhost"].includes(base.hostname))) {
        setMessage("咨询服务尚未配置。");
        return;
      }
      if (!organization?.publicRef || scopedPublicReference() !== organization.publicRef) {
        setMessage("机构入口已变化，请返回首页核对。");
        return;
      }
      const target = new URL("/public/contact-requests", base);
      target.searchParams.set("public_ref", organization.publicRef);
      const response = await Taro.request({
        url: target.toString(),
        method: "POST",
        data: input,
        timeout: 8000,
        header: { "content-type": "application/json" },
      });
      if (response.statusCode === 429) {
        setMessage("提交较频繁，请稍后再试。");
        return;
      }
      if (response.statusCode === 409) {
        setMessage("校区信息可能已变化，请重新进入咨询页或选择“还不确定”，确认后重试。");
        return;
      }
      if (response.statusCode !== 201 || response.data?.data?.accepted !== true) {
        setMessage("咨询提交结果尚未确认，请核对信息后重试。");
        return;
      }
      requestId.current = "";
      setMessage("咨询已提交，预约时间以校区联系确认为准。");
      setName("");
      setPhone("");
      setConsent(false);
      setTopic(0);
    } catch {
      setMessage("暂时无法确认提交结果，请稍后重试。");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <View className="community-mini mini-contact">
      <View className="mini-home-header">
        <Button className="mini-home-return" onClick={returnHome}>返回首页</Button>
      </View>
      <Text className="mini-section-title">预约咨询</Text>
      <Text>称呼</Text>
      <Input ariaLabel="称呼" className="mini-field" maxlength={40} placeholder="例如：陈女士"
        value={name} disabled={busy} focus={invalid === "name"} adjustPosition={true} cursorSpacing={96} confirmType="next"
        onInput={e => { edit(); setName(e.detail.value); }} />
      {invalid === "name" && <Text className="contact-error" aria-live="polite">请填写称呼，最多 40 个字。</Text>}
      <Text>手机号码</Text>
      <Input ariaLabel="手机号码" type="number" className="mini-field" maxlength={20} placeholder="请输入 11 位手机号"
        value={phone} disabled={busy} focus={invalid === "phone"} adjustPosition={true} cursorSpacing={96} confirmType="done"
        onInput={e => { edit(); setPhone(e.detail.value); }} />
      {invalid === "phone" && <Text className="contact-error" aria-live="polite">请检查手机号码，应为 11 位数字。</Text>}
      <Picker mode="selector" disabled={busy} range={["还不确定", ...campusNames]} value={campusNames.indexOf(selected) + 1}
        onChange={e => { edit(); setCampus(campusNames[Number(e.detail.value) - 1] ?? ""); }}>
        <View className="mini-field">意向校区（选填）：{selected || (campus ? "请重新选择" : "还不确定")} ▼</View>
      </Picker>
      {error && <Text aria-live="polite">{error} 可选“还不确定”继续咨询。</Text>}
      {invalid === "campus" && <Text className="contact-error" aria-live="polite">当前校区暂未确认，请重新选择或选“还不确定”。</Text>}
      {campusInfo && <Text className="contact-campus">{[campusInfo.description, campusServiceText(campusInfo)].filter(Boolean).join("\n")}</Text>}
      {introductions?.length === 0 && <Text>校区介绍整理中，具体服务请向校区确认。</Text>}
      <Picker mode="selector" disabled={busy} range={["请选择", ...topics.map(t => t[1])]} value={topic}
        onChange={e => { edit(); setTopic(Number(e.detail.value)); }}>
        <View className="mini-field">咨询方向（选填）：{topic ? topics[topic - 1]?.[1] : "请选择"} ▼</View>
      </Picker>
      <View className="contact-privacy">
        <Text className="mini-section-title">隐私与个人信息保护</Text>
        <Text>称呼、手机号、意向校区和咨询方向仅供同芯学园授权管理员安排本次回访，仅在处理咨询所需期限内保留。请勿填写孩子的身份或健康信息。</Text>
        <Text>可联系校区申请查看、更正、删除咨询信息或撤回同意。{organization?.brand.phone ? "校区咨询电话 " + organization.brand.phone : ""}</Text>
        <View className="mini-switch">
          <Switch ariaLabel="同意用于本次咨询" disabled={busy} checked={consent} color="#1c7039"
            onChange={e => setConsent(e.detail.value)} />
          <Text>我已阅读并同意以上用途。</Text>
        </View>
      </View>
      <Button className="mini-primary" loading={busy} disabled={busy || !consent} onClick={() => void submit()}>
        提交
      </Button>
      <Text aria-live="polite">{message}</Text>
      <Text className="mini-section-title">常见问题</Text>
      {questions.map(([q, a]) => (
        <View className="mini-community-row" key={q}>
          <Text className="mini-section-title">{q}</Text>
          <Text>{a}</Text>
        </View>
      ))}
    </View>
  );
}

export default withPublicOrganization(ContactPage, "contact");
