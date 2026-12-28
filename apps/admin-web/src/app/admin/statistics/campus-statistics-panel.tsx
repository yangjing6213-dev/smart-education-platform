"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  STATISTICS_KIND_LABELS,
  parseStatisticsFilter,
  parseCampusStatistics,
  statisticsToday,
  type CampusStatistics,
} from "../../../../../../packages/contracts/src/campus-statistics";
import styles from "./statistics-panel.module.css";
const states: Record<string, string> = {
  ASSIGNED: "待领取",
  CLAIMED: "已领取",
  IN_PROGRESS: "进行中",
  COMPLETED: "已完成",
  CHECKED: "已验收",
  RETURNED: "已退回",
  CANCELLED: "已取消",
  NOT_ARRIVED: "未到校",
  ARRIVED: "已到校",
  DEPARTED: "已离校",
  OPEN: "待处理",
  FOLLOWING: "跟进中",
  RESOLVED: "已结案",
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  CONFIRMED: "已确认",
  EXCEPTION_PENDING: "待补充",
  PUBLISHED: "已发布",
  REVOKED: "已撤回发布",
  WITHDRAWN: "已撤回",
};
export function CampusStatisticsPanel() {
  const today = statisticsToday(),
    [input, setInput] = useState({ from: today, to: today, classRef: "" }),
    [data, setData] = useState<CampusStatistics | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取当前校区统计…"),
    [visible, setVisible] = useState(50);
  const [classes, setClasses] = useState<readonly string[]>([]);
  const [chooseAgain, setChooseAgain] = useState(false);
  const active = useRef(false),
    inFlight = useRef(false);
  async function load(raw: unknown, signal?: AbortSignal) {
    if (inFlight.current) return;
    const filter = parseStatisticsFilter(raw);
    if (chooseAgain) { setMessage("请重新选择有权查看的班级。"); return; }
    setData(null);
    setVisible(50);
    if (!filter) {
      setMessage("请选择有效日期，统计范围包含首尾日期且最多31天。");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setMessage("正在读取统计…");
    try {
      const response = await fetch(
        "/api/admin/campus-statistics?" + new URLSearchParams({ ...filter }),
        { cache: "no-store", ...(signal ? { signal } : {}) },
      );
      if ((response.status === 401 || response.status === 403) && active.current && !signal?.aborted) {
        setClasses([]);
        if (filter.classRef) setChooseAgain(true);
        throw new Error(response.status === 401 ? "登录已过期，请重新登录。" :
          filter.classRef ? "当前班级已不可选，请重新选择范围。" : "当前账号没有此校区统计权限。");
      }
      if (!response.ok)
        throw new Error(
          response.status === 401
            ? "登录已过期，请重新登录。"
            : response.status === 403
              ? "当前账号没有此校区统计权限。"
              : "统计暂时无法读取，请确认日期或缩小日期和班级范围后重试。",
        );
      const payload: unknown = await response.json();
      const value = parseCampusStatistics(
        typeof payload === "object" && payload !== null && "data" in payload
          ? payload.data
          : undefined,
      );
      if (
        !value ||
        value.filters.from !== filter.from ||
        value.filters.to !== filter.to ||
        value.filters.classRef !== filter.classRef
      )
        throw new Error("统计响应与筛选条件不一致，请刷新核对。");
      if (active.current) {
        setClasses(value.classes);
        if (filter.classRef && !value.classes.includes(filter.classRef)) {
          setChooseAgain(true);
          setMessage("当前班级已不可选，请重新选择范围。");
          return;
        }
        setData(value);
        setMessage("");
      }
    } catch (error) {
      if (active.current && !signal?.aborted)
        setMessage(error instanceof Error ? error.message : "暂时无法读取统计。");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    const abort = new AbortController();
    void load({ from: today, to: today }, abort.signal);
    return () => {
      active.current = false;
      abort.abort();
    };
  }, []);
  function apply(event?: FormEvent) {
    event?.preventDefault();
    void load({
      from: input.from,
      to: input.to,
      ...(input.classRef ? { classRef: input.classRef } : {}),
    });
  }
  return (
    <section className={styles.panel} data-campus-statistics>
      <header className={styles.header} data-page-hero>
        <div>
          <h1>运营统计</h1>
          <p className={styles.description}>
            按当前授权校区、日期和班级查看任务、考勤、接送与健康异常汇总。
          </p>
        </div>
      </header>
      <form className={styles.filterForm} onSubmit={apply}>
        <label>
          开始日期
          <input
            type="date"
            aria-label="开始日期"
            value={input.from}
            disabled={busy}
            required
            onChange={(e) => setInput({ ...input, from: e.target.value })}
          />
        </label>
        <label>
          结束日期
          <input
            type="date"
            aria-label="结束日期"
            value={input.to}
            disabled={busy}
            required
            onChange={(e) => setInput({ ...input, to: e.target.value })}
          />
        </label>
        <label>
          班级
          <select
            aria-label="班级筛选"
            value={chooseAgain ? "__unavailable__" : input.classRef}
            disabled={busy}
            onChange={(e) => { setChooseAgain(false); setInput({ ...input, classRef: e.target.value }); }}
          >
            {chooseAgain && <option value="__unavailable__" disabled>请选择班级</option>}
            <option value="">全部班级</option>
            {classes.map((c) => (
              <option value={c} key={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button className={styles.primaryButton} type="submit" disabled={busy}>
          应用筛选
        </button>
        <button
          className={styles.secondaryButton}
          type="button"
          disabled={busy}
          onClick={() => apply()}
        >
          刷新统计
        </button>
      </form>
      <p className={styles.message} role="status" aria-live="polite">
        {message}
      </p>
      {data ? (
        <div className={styles.results}>
          <h2>{data.campusName} · 校区运营概况</h2>
          <p>
            {data.filters.from} 至 {data.filters.to}
            {data.filters.classRef ? " · " + data.filters.classRef : " · 全部班级"}
          </p>
          <dl className={styles.totals}>
            {Object.entries(STATISTICS_KIND_LABELS).map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd data-statistics-total={key}>
                  {data.totals[key as keyof typeof STATISTICS_KIND_LABELS]}
                </dd>
              </div>
            ))}
            <div>
              <dt>统计总数</dt>
              <dd data-statistics-total="total">{data.totals.total}</dd>
            </div>
          </dl>
          {data.groups.length ? (
            <>
              <div className={styles.groupList} aria-label="统计明细">
                {data.groups.slice(0, visible).map((group) => (
                  <article
                    className={styles.groupCard}
                    key={JSON.stringify([group.date, group.classRef, group.kind, group.status])}
                    data-statistics-group
                  >
                    <div className={styles.groupHeading}>
                      <div>
                        <p>{group.date}</p>
                        <h3>{group.classRef}</h3>
                      </div>
                      <strong>{group.count} 条</strong>
                    </div>
                    <p>
                      {STATISTICS_KIND_LABELS[group.kind]} · {states[group.status]}
                    </p>
                    <details>
                      <summary>核对来源编号</summary>
                      <ul className={styles.sourceList}>
                        {group.sources.map((source) => (
                          <li key={source.id} data-statistics-source={source.id}>
                            来源编号 {source.id}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </article>
                ))}
              </div>
              {visible < data.groups.length ? (
                <button
                  className={styles.secondaryButton}
                  type="button"
                  onClick={() => setVisible((n) => n + 50)}
                >
                  显示更多分组（{visible}/{data.groups.length}）
                </button>
              ) : null}
            </>
          ) : (
            <p className={styles.emptyState} data-statistics-empty>
              当前筛选条件下暂无统计。
            </p>
          )}
        </div>
      ) : null}
      <p className={styles.footnote}>
        任务按到期日，考勤与接送按业务日期统计；健康按北京时间最近更新时间和学生当前班级归集。每次最多31天。统计数量仅用于核对运营记录。
      </p>
    </section>
  );
}
