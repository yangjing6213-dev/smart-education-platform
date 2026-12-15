"use client";

import { useEffect, useRef, useState } from "react";
import {
  authorList,
  authoredNotice,
  authorStatuses,
  classActivity,
  type AuthorList,
  type AuthoredNotice,
} from "../../../../../../../packages/brand-assets/website-notice-author";
import styles from "../../parent/home/parent-home.module.css";
import buttons from "../../parent/binding/parent-binding-panel.module.css";
import layout from "./staff-workbench.module.css";

const endpoint = "/api-local/staff/notices";
const format = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Shanghai",
});

export function NoticeAuthorPanel() {
  const [list, setList] = useState<AuthorList | null>(null);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const ongoing = useRef<AbortController | null>(null);

  async function update(action: "read" | "create" | AuthoredNotice) {
    if (ongoing.current) return;
    const create = action === "create";
    const submit = typeof action === "object";
    if (create && !list?.classRefs.includes(selected)) return;
    if (
      submit &&
      !window.confirm("确认将“" + action.classRef + "”的班级活动通知送交校区负责人审核？")
    )
      return;
    const controller = new AbortController();
    ongoing.current = controller;
    setBusy(true);
    setMessage(action === "read" ? "正在读取我的通知…" : "正在保存…");
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
    let saved = "";
    async function request(url: string, body?: object) {
      const response = await fetch(url, {
        method: body ? "POST" : "GET",
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        signal,
        ...(body
          ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
          : {}),
      });
      if (!response.ok) throw response.status;
      return (await response.json()).data as unknown;
    }
    try {
      if (create || submit) {
        const result = authoredNotice(
          await request(
            submit ? endpoint + "/" + action.id + "/submit" : endpoint,
            submit
              ? { version: action.version }
              : { templateCode: classActivity.templateCode, classRef: selected },
          ),
        );
        if (
          !result ||
          (submit
            ? result.id !== action.id ||
              result.version !== action.version + 1 ||
              result.status !== "SUBMITTED" ||
              result.classRef !== action.classRef
            : result.classRef !== selected || result.status !== "DRAFT" || result.version !== 1)
        )
          throw Error();
        saved = submit
          ? "已送审，等待校区负责人审核发布。"
          : "草稿已保存，请核对班级和内容后送审。";
      }
      const next = authorList(await request(endpoint));
      if (!next) throw Error();
      if (controller.signal.aborted) return;
      setList(next);
      setSelected((value) => (next.classRefs.includes(value) ? value : ""));
      setMessage(
        saved ||
          (next.classRefs.length
            ? "仅校区负责人审核并发布后，家长才能看到通知。"
            : "当前没有可起草通知的班级。"),
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      setList(null);
      setSelected("");
      setMessage(
        error === 401
          ? "登录已过期，请重新登录。"
          : error === 403
            ? "当前账号或班级未获起草授权，请联系校区负责人。"
            : error === 409
              ? "通知已变化，请刷新后核对。"
              : saved
                ? saved + "请刷新列表核对。"
                : action === "read"
                  ? "暂时无法读取通知，请重试。"
                  : "暂时无法确认保存结果，请先刷新通知，避免重复操作。",
      );
    } finally {
      if (ongoing.current === controller) {
        ongoing.current = null;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    void update("read");
    return () => {
      ongoing.current?.abort();
      ongoing.current = null;
    };
  }, []);

  return (
    <section
      className={styles.recordCard}
      data-notice-author
      aria-busy={busy}
      aria-label="我的班级通知"
    >
      <div className={layout.toolbar}>
        <h3>我的班级通知</h3>
        <button
          className={buttons.secondaryButton}
          type="button"
          disabled={busy}
          onClick={() => void update("read")}
        >
          刷新通知
        </button>
      </div>
      <p className={styles.recordMeta} role="status">
        {message}
      </p>
      {!!list?.classRefs.length && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void update("create");
          }}
        >
          <h4>起草班级活动通知</h4>
          <p>{classActivity.body}</p>
          <div className={layout.toolbar}>
            <label>
              通知班级
              <select
                value={selected}
                disabled={busy}
                required
                onChange={(e) => setSelected(e.currentTarget.value)}
              >
                <option value="">请选择负责班级</option>
                {list.classRefs.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <button className={buttons.primaryButton} disabled={busy || !selected} type="submit">
              保存草稿
            </button>
          </div>
        </form>
      )}
      {list?.notices.map((row) => (
        <article className={styles.recordCard} key={row.id}>
          <h4>
            {row.classRef} · {classActivity.title} · {authorStatuses[row.status]}
          </h4>
          <p className={styles.recordMeta}>
            第 {row.version} 版 · 更新于{" "}
            <time dateTime={row.updatedAt}>{format.format(new Date(row.updatedAt))}</time>
          </p>
          <p>{classActivity.body}</p>
          {["DRAFT", "RETURNED"].includes(row.status) && (
            <button
              className={buttons.primaryButton}
              type="button"
              disabled={busy}
              onClick={() => void update(row)}
            >
              {row.status === "RETURNED" ? "核对后重新送审" : "确认送审"}
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
