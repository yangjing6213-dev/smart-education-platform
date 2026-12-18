"use client";

import Link from "next/link";

import type { PublicCampusIntroduction } from "../../../../../../packages/contracts/src/campus-content";
import { ServiceFacts } from "./campus-choice";
import { normalizeWebContactPhone, parseWebContactInput, WEB_CONTACT_TOPICS } from "@student-care/contracts";
import { useEffect, useRef, useState, type FormEvent } from "react";

export function ContactIntent({ campusNames, introductions = [] }: { campusNames: readonly string[]; introductions?: readonly PublicCampusIntroduction[] }) {
  const [feedback, setFeedback] = useState<{ readonly error: boolean; readonly text: string }>();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [campus, setCampus] = useState("");
  const busy = useRef(false);
  const attempt = useRef<{ id: string; fields: string }>(undefined);

  // The form and FAQ can arrive after the router has already tried to follow the fragment.
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#faq" || hash === "#contact-intent") {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
    }
  }, []);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("campus");
    setCampus(requested && campusNames.includes(requested) ? requested : "");
  }, [campusNames]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !Object.keys(errors).length) return;
    function revealError() {
      const field = document.activeElement;
      if (!viewport || !(field instanceof HTMLElement) || !field.closest("[data-contact-intent-form]")) return;
      const name = field.getAttribute("name");
      if (!name || !errors[name]) return;
      const box = field.getBoundingClientRect();
      const hint = document.getElementById(field.getAttribute("aria-describedby") ?? "");
      const bottom = hint?.getBoundingClientRect().bottom ?? box.bottom;
      if (box.top < viewport.offsetTop || bottom > viewport.offsetTop + viewport.height) {
        window.scrollBy({
          top: box.top - viewport.offsetTop - Math.max(0, (viewport.height - (bottom - box.top)) / 2),
          behavior: "instant",
        });
      }
    }
    viewport.addEventListener("resize", revealError);
    return () => viewport.removeEventListener("resize", revealError);
  }, [errors]);

  function edited(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    setFeedback(undefined);
    if (errors[target.name]) {
      const next = { ...errors };
      delete next[target.name];
      setErrors(next);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const preference = String(data.get("contactCampus") ?? "");
    const fields = {
      contact_name: String(data.get("contactName") ?? "").trim(),
      phone: normalizeWebContactPhone(String(data.get("contactPhone") ?? "")),
      topic: data.get("contactTopic") || null,
      consent: data.get("contactConsent") === "yes",
      ...(preference ? { campus_preference: preference } : {}),
    };
    const invalid: Record<string, string> = {};
    if (!fields.contact_name || fields.contact_name.length > 40 || /[\p{C}\p{Zl}\p{Zp}]/u.test(fields.contact_name))
      invalid.contactName = "请填写称呼，例如“家长”。";
    if (!/^1[3-9]\d{9}$/u.test(fields.phone)) invalid.contactPhone = "请输入有效的 11 位手机号。";
    if (preference && !campusNames.includes(preference)) invalid.contactCampus = "请重新选择校区。";
    if (!fields.consent) invalid.contactConsent = "请阅读并勾选同意后再提交。";
    setErrors(invalid);
    setFeedback(undefined);
    const first = Object.keys(invalid)[0];
    if (first) {
      const control = form.elements.namedItem(first);
      if (control instanceof HTMLElement) {
        control.focus({ preventScroll: true });
        requestAnimationFrame(() => {
          if (document.activeElement === control)
            control.scrollIntoView({ block: "center", behavior: "instant" });
        });
      }
      return;
    }
    const identity = JSON.stringify(fields);
    const id = attempt.current?.fields === identity ? attempt.current.id : crypto.randomUUID();
    const input = parseWebContactInput({ ...fields, request_id: id });
    if (!input) {
      setFeedback({ error: true, text: "请核对校区和咨询方向后重新提交。" });
      return;
    }

    attempt.current = { id, fields: identity };
    busy.current = true;
    setPending(true);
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
      if (response.status === 409) {
        setCampus("");
        attempt.current=undefined;
        setFeedback({error:true,text:"校区或申请信息已变化。请刷新查看最新校区，或选“还不确定”后再提交。"});
        return;
      }
      if (response.status === 429) {
        setFeedback({ error: true, text: "提交次数较多，请稍后再试。" });
        return;
      }
      if (!response.ok || (await response.json()).data?.accepted !== true) throw new Error();
      form.reset();
      setCampus("");
      attempt.current = undefined;
      setFeedback({ error: false, text: "已提交。请留意老师的回电，来访时间需要另行确认。" });
    } catch {
      setFeedback({ error: true, text: "暂时无法提交，请稍后重试。" });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form method="post" action="/api-local/public/contact-requests" className="contact-intent-form" data-contact-intent-form onInput={edited} onSubmit={(event) => void submit(event)} noValidate>
      <div className="contact-intent-fields">
        <div className="contact-intent-field">
          <label htmlFor="contact-intent-name">联系人</label>
          <input id="contact-intent-name" name="contactName" autoComplete="name" maxLength={40} required
            disabled={pending} placeholder="怎么称呼您？" aria-invalid={!!errors.contactName}
            aria-describedby={errors.contactName ? "contact-intent-name-error" : undefined} />
          {errors.contactName && <small className="contact-intent-field-error" role="alert" id="contact-intent-name-error">{errors.contactName}</small>}
        </div>
        <div className="contact-intent-field">
          <label htmlFor="contact-intent-phone">手机号码</label>
          <input id="contact-intent-phone" name="contactPhone" type="tel" autoComplete="tel" maxLength={20} required
            disabled={pending} placeholder="11 位手机号" aria-invalid={!!errors.contactPhone}
            aria-describedby={errors.contactPhone ? "contact-intent-phone-error" : undefined} />
          {errors.contactPhone && <small className="contact-intent-field-error" role="alert" id="contact-intent-phone-error">{errors.contactPhone}</small>}
        </div>
        <div className="contact-intent-field">
          <label htmlFor="contact-intent-campus">意向校区（选填）</label>
          <select id="contact-intent-campus" name="contactCampus" value={campus} disabled={pending}
            onChange={event => setCampus(event.currentTarget.value)} aria-invalid={!!errors.contactCampus}
            aria-describedby={errors.contactCampus ? "contact-intent-campus-error" : undefined}>
            <option value="">还不确定</option>
            {campusNames.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          {errors.contactCampus && <small className="contact-intent-field-error" role="alert" id="contact-intent-campus-error">{errors.contactCampus}</small>}
        </div>
        <label className="contact-intent-field">
          想了解的方向（选填）
          <select id="contact-intent-topic" name="contactTopic" disabled={pending}>
            <option value="">请选择</option>
            {Object.entries(WEB_CONTACT_TOPICS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <div>
        {campus && introductions.filter(item => item.name === campus).map(item =>
          <ServiceFacts item={item} key={item.id} />)}
        <label className="contact-intent-consent">
          <input name="contactConsent" type="checkbox" value="yes" required disabled={pending}
            aria-invalid={!!errors.contactConsent}
            aria-describedby={errors.contactConsent ? "contact-intent-consent-error" : undefined} />
          同意将以上信息发送给同芯学园的授权管理员，用于本次咨询联系。
        </label>
        {errors.contactConsent && <small className="contact-intent-field-error" role="alert" id="contact-intent-consent-error">{errors.contactConsent}</small>}
        <Link href="/web/visitor/terms#privacy" className="text-link">隐私与个人信息保护</Link>
      </div>
      <button className="button button-dark contact-intent-submit" id="contact-intent-submit" type="submit" disabled={pending}>
        {pending ? "提交中…" : "请老师回电"}
      </button>
      {feedback ? (
        <p className={feedback.error ? "contact-intent-error" : "contact-intent-note"} role={feedback.error ? "alert" : "status"}>
          {feedback.text}
        </p>
      ) : null}
    </form>
  );
}
