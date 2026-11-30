"use client";

import { parseWebContactInput, WEB_CONTACT_TOPICS } from "@student-care/contracts";
import { useRef, useState, type FormEvent } from "react";

export function ContactIntent() {
  const [feedback, setFeedback] = useState<{ readonly error: boolean; readonly text: string }>();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const attempt = useRef<{ id: string; fields: string }>(undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const fields = {
      contact_name: String(data.get("contactName") ?? "").trim(),
      phone: String(data.get("contactPhone") ?? "").trim(),
      topic: data.get("contactTopic") || null,
      consent: data.get("contactConsent") === "yes",
    };
    const identity = JSON.stringify(fields);
    const id = attempt.current?.fields === identity ? attempt.current.id : crypto.randomUUID();
    const input = parseWebContactInput({ ...fields, request_id: id });
    if (!input) {
      setFeedback({ error: true, text: "请填写联系人和有效的手机号，并勾选联系方式用途。" });
      return;
    }

    attempt.current = { id, fields: identity };
    busy.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api-local/public/contact-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 429) {
        setFeedback({ error: true, text: "提交次数较多，请稍后再试。" });
        return;
      }
      if (!response.ok || (await response.json()).data?.accepted !== true) throw new Error();
      form.reset();
      attempt.current = undefined;
      setFeedback({ error: false, text: "已提交。老师会通过你填写的手机号联系你。" });
    } catch {
      setFeedback({ error: true, text: "暂时无法提交，请稍后重试。" });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form method="post" action="/api-local/public/contact-requests" className="contact-intent-form" data-contact-intent-form onSubmit={(event) => void submit(event)} noValidate>
      <div className="contact-intent-fields">
        <label className="contact-intent-field">
          联系人
          <input id="contact-intent-name" name="contactName" autoComplete="name" maxLength={40} required />
        </label>
        <label className="contact-intent-field">
          手机号码
          <input id="contact-intent-phone" name="contactPhone" type="tel" autoComplete="tel" maxLength={20} required />
        </label>
        <label className="contact-intent-field">
          想了解的方向（选填）
          <select id="contact-intent-topic" name="contactTopic">
            <option value="">请选择</option>
            {Object.entries(WEB_CONTACT_TOPICS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="contact-intent-consent">
        <input name="contactConsent" type="checkbox" value="yes" required />
        同意将联系人和手机号发送给同芯学园的授权管理员，用于本次咨询联系。
      </label>
      <button className="button button-dark contact-intent-submit" id="contact-intent-submit" type="submit" disabled={pending}>
        {pending ? "提交中…" : "提交"}
      </button>
      {feedback ? (
        <p className={feedback.error ? "contact-intent-error" : "contact-intent-note"} role={feedback.error ? "alert" : "status"}>
          {feedback.text}
        </p>
      ) : null}
    </form>
  );
}
