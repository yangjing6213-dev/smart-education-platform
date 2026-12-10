import type { PublicOrganization } from "../../../organization/public-entry";
import { scopedPublicReference } from "../../../auth/runtime-session";
import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { Button, Image, Input, Picker, Switch, Text, View } from "@tarojs/components";
import { useState } from "react";
import {
  WEB_CONTACT_TOPICS,
  parseWebContactInput,
} from "../../../../../../packages/contracts/src/web-contact";
import { communityId } from "../../../community/client";
import { INSTITUTION_CULTURE, INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
const topics = Object.entries(WEB_CONTACT_TOPICS);
function ContactPage({organization}:{organization?:PublicOrganization}) {
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [topic, setTopic] = useState(0),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function submit() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const id = await communityId(),
        input = parseWebContactInput({
          request_id: id,
          contact_name: name.trim(),
          phone,
          topic: topic ? topics[topic - 1]![0] : null,
          consent,
        });
      if (!input) throw new Error("请核对联系人、手机号，并同意联系方式用途。");
      const base = new URL(__TARO_API_BASE_URL__);
      if (
        base.protocol !== "https:" &&
        !(__TARO_ALLOW_LOCAL_HTTP__ && ["127.0.0.1", "localhost"].includes(base.hostname))
      )
        throw new Error("咨询服务尚未配置。");
      const target = new URL("/public/contact-requests", base);
      if(!organization?.publicRef || scopedPublicReference()!==organization.publicRef) throw new Error("机构已切换，请重新填写。");
      target.searchParams.set("public_ref", organization.publicRef);
      const response = await Taro.request({
        url: target.toString(),
        method: "POST",
        data: input,
        timeout: 8000,
        header: { "content-type": "application/json" },
      });
      if (response.statusCode === 429) throw new Error("提交较频繁，请稍后再试。");
      if (response.statusCode !== 201 || response.data?.data?.accepted !== true)
        throw new Error("提交未完成，请稍后重试。");
      setMessage("咨询已提交，老师将与你联系。");
      setName("");
      setPhone("");
      setConsent(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "提交未完成，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }
  const questions = [
    ["同芯学园是一家怎样的机构？", INSTITUTION_INTRODUCTION],
    [
      "同芯学园的教育理念是什么？",
      INSTITUTION_CULTURE.find((x) => x.title === "理念")?.description ??
        "做有温度的教育 温暖孩子成长路",
    ],
    ["同芯学园重点培养哪些方面？", "学习能力、学习习惯与学习兴趣。"],
    ["同芯学园有哪些校区？", "请查看学园介绍中的校区信息，或提交咨询了解适合的校区。"],
    [
      "同芯学园坚持哪些价值观？",
      INSTITUTION_CULTURE.find((x) => x.title === "价值观")?.description ??
        "向善向上，学生至上。至诚守信，谦虚感恩。创新协作，修己达人。",
    ],
  ];
  return (
    <View className="community-mini">
      <View className="mini-home-header"><Button className="mini-home-return" onClick={() => void Taro.reLaunch({ url: "/pages/visitor/home/index" })}>返回首页</Button></View>
      <Image
        className="mini-page-banner"
        src="https://www.enhe-tongxin.com/assets/banner-contact.png"
        mode="widthFix"
        ariaLabel="想进一步了解同芯？"
      />
      <Text className="mini-section-title">预约咨询</Text>
      <Text>在下方填写联系方式，老师将与你联系。</Text>
      <Text>联系人</Text>
      <Input
        ariaLabel="联系人"
        className="mini-field"
        maxlength={40}
        value={name}
        onInput={(e) => setName(e.detail.value)}
      />
      <Text>手机号码</Text>
      <Input
        ariaLabel="手机号码"
        type="number"
        className="mini-field"
        maxlength={20}
        value={phone}
        onInput={(e) => setPhone(e.detail.value)}
      />
      <Picker
        mode="selector"
        range={["请选择", ...topics.map((t) => t[1])]}
        value={topic}
        onChange={(e) => setTopic(Number(e.detail.value))}
      >
        <View className="mini-field">
          想了解的方向（选填）：{topic ? topics[topic - 1]?.[1] : "请选择"} ▼
        </View>
      </Picker>
      <View className="mini-switch">
        <Switch checked={consent} color="#1c7039" onChange={(e) => setConsent(e.detail.value)} />
        <Text>我同意将联系人、手机号和咨询方向发送给同芯学园授权管理员，用于本次咨询联系。</Text>
      </View>
      <Button
        className="mini-primary"
        loading={busy}
        disabled={busy || !consent}
        onClick={() => void submit()}
      >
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
