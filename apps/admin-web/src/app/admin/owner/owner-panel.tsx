"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  actionNames,
  beijingDate,
  featureNames,
  licensing,
  requestId,
  stateNames,
  type CodeRow,
  type HistoryRow,
  type InviteRow,
  type Issued,
  type LicenseStatus,
  type MiniEntry,
  type Organization,
} from "../../../../../user-web/src/app/organization/licensing-client";
import styles from "../../../../../user-web/src/app/organization/organization.module.css";
import platform from "./owner.module.css";

const base = "owner/organizations";
const string = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const message = (e: unknown) => (e instanceof Error ? e.message : "操作未完成，请重新检查。");
function Features({ values = [] }: { values?: readonly string[] }) {
  return (
    <fieldset>
      <legend>已开通功能</legend>
      <div className={styles.options}>
        {Object.entries(featureNames).map(([key, label]) => (
          <label key={key}>
            <input
              name="features"
              type="checkbox"
              value={key}
              defaultChecked={key === "core" || values.includes(key)}
              disabled={key === "core"}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
const configured = (d: FormData) => [
  "core",
  ...d
    .getAll("features")
    .map(String)
    .filter((k) => k !== "core"),
];
const featureText = (v?: string[]) => v?.map((k) => featureNames[k] ?? k).join("、") || "尚未开通";
function defaultDeadline() {
  return new Date(Date.now() + 7 * 86400000 + 8 * 3600000).toISOString().slice(0, 16);
}
function stateChange(s: Partial<LicenseStatus> | undefined) {
  if (!s) return "";
  return [
    s.status ? (stateNames[s.status] ?? s.status) : "",
    s.endsAt ? "到期 " + beijingDate(s.endsAt) : "",
    s.features?.length ? featureText(s.features) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function History({ items, owner = false }: { items: HistoryRow[]; owner?: boolean }) {
  return !items.length ? (
    <p>暂无授权记录。</p>
  ) : (
    <ul className={styles.rows}>
      {items.map((event) => (
        <li key={event.id}>
          <div>
            <strong>
              {actionNames[event.action] ??
                (event.action === "INITIAL_GRANT" ? "首次开通" : event.action)}
            </strong>{" "}
            · {event.result === "SUCCESS" ? "成功" : "未通过"}
            <small>{beijingDate(event.createdAt)}（北京时间）</small>
            {owner && (
              <>
                <small>
                  操作人 {event.actorId || "系统"} · 请求标识 {event.requestId || "—"}
                </small>
                {event.reason && <small>原因 {event.reason}</small>}
              </>
            )}
            {(stateChange(event.before) || stateChange(event.after)) && (
              <small>
                变更前 {stateChange(event.before) || "—"} · 变更后 {stateChange(event.after) || "—"}
              </small>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function OfficialMiniEntry({ path }: { path: string }) {
  const [image, setImage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    setError("");
    try {
      const data = await licensing<{ mimeType: "image/png" | "image/jpeg"; imageBase64: string }>(
        true,
        path,
        {},
      );
      setImage("data:" + data.mimeType + ";base64," + data.imageBase64);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {image ? (
        <img src={image} width={160} height={160} alt="本机构的微信官方小程序码" />
      ) : (
        <button type="button" disabled={busy} onClick={() => void generate()}>
          {busy ? "正在获取…" : "获取官方小程序码"}
        </button>
      )}
      <p role="alert">{error}</p>
    </div>
  );
}

export function OwnerPanel() {
  const [list, setList] = useState<Organization[]>([]),
    [query, setQuery] = useState(""),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState("");
  const [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [creating, setCreating] = useState(false),
    [signingOut, setSigningOut] = useState(false);
  const pending = useRef({ fingerprint: "", id: "" });
  const details = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selected) details.current?.focus();
  }, [selected]);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError("");
    void licensing<Organization[]>(
      true,
      base + "?q=" + encodeURIComponent(query),
      undefined,
      abort.signal,
    )
      .then((rows) => {
        if (!abort.signal.aborted) {
          setList(rows);
          setSelected(current => rows.some(row => row.id === current) ? current : "");
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setList([]);
          setSelected("");
          setLoading(false);
          setError(message(e));
        }
      });
    return () => abort.abort();
  }, [query, revision]);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = e.currentTarget,
      d = new FormData(form);
    const data = {
      name: string(d, "name"),
      slug: string(d, "slug"),
      contact: string(d, "contact"),
    };
    const fingerprint = JSON.stringify(data);
    if (pending.current.fingerprint !== fingerprint)
      pending.current = { fingerprint, id: requestId() };
    setError("");
    setNotice("");
    setCreating(true);
    try {
      const row = await licensing<Organization>(true, base, {
        ...data,
        requestId: pending.current.id,
      });
      pending.current = { fingerprint: "", id: "" };
      form.reset();
      setSelected(row.id);
      setQuery("");
      setRevision((n) => n + 1);
      setNotice("机构已创建，可以签发初始管理员邀请。");
    } catch (e) {
      setError(message(e));
    } finally {
      setCreating(false);
    }
  }
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const response = await fetch("/api/admin/licensing/owner/logout", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      window.location.replace("/admin/owner/login");
    } catch {
      setError("无法退出平台，请检查网络后重试。");
      setSigningOut(false);
    }
  }

  const active = list.filter((row) => row.status === "ACTIVE").length;
  const pendingActivation = list.filter((row) => row.status === "UNACTIVATED").length;

  return (
    <main id="main-content" className={`${styles.page} ${platform.dashboard}`}>
      <header className={platform.platformHeader}>
        <div>
          <img className={platform.platformLogo} src="/admin/owner/assets/enhe-logo.png" alt="ENHE" width={1024} height={341} />
          <h1>平台托管教育管理系统管理台</h1>
        </div>
        <button className={platform.signOut} type="button" disabled={signingOut} onClick={() => void signOut()}>
          {signingOut ? "正在退出…" : "退出平台"}
        </button>
      </header>
      {!loading && !error && (
        <dl className={platform.summary} aria-label={query ? "匹配机构概览" : "平台机构概览"}>
          <div><dt>{query ? "匹配机构" : "机构总数"}</dt><dd>{list.length}</dd></div>
          <div><dt>有效授权</dt><dd>{active}</dd></div>
          <div><dt>待激活</dt><dd>{pendingActivation}</dd></div>
          <div><dt>到期、暂停或撤销</dt><dd>{list.length - active - pendingActivation}</dd></div>
        </dl>
      )}
      <p role="status">{notice}</p>
      <p role="alert">{error}</p>
      <div className={platform.split} data-selected={Boolean(selected)}>
      <section className={platform.directory} aria-label="机构列表">
        <h2>机构管理</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSelected("");
            setNotice("");
            setQuery(string(new FormData(e.currentTarget), "query"));
            setRevision((n) => n + 1);
          }}
        >
          <label>
            搜索机构
            <input ref={search} name="query" type="search" maxLength={120} placeholder="名称或网址标识" />
          </label>
          <button>搜索</button>
        </form>
        {loading ? (
          <p role="status">正在读取机构…</p>
        ) : !list.length && error ? (
          <button type="button" onClick={() => setRevision(n => n + 1)}>重新读取机构</button>
        ) : !list.length ? (
          <p>没有符合条件的机构。</p>
        ) : (
          <ul className={styles.rows}>
            {list.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.name}</strong>
                  <small>
                    {row.slug} · {stateNames[row.status ?? ""]} · 到期 {beijingDate(row.endsAt)}
                  </small>
                </div>
                <button
                  type="button"
                  aria-label={"管理" + row.name}
                  aria-pressed={row.id === selected}
                  onClick={() => {
                    setSelected(row.id);
                    setNotice("");
                  }}
                >
                  管理机构
                </button>
              </li>
            ))}
          </ul>
        )}
        <details>
          <summary>新建机构</summary>
          <form onSubmit={create}>
            <fieldset disabled={creating}>
              <div className={styles.grid}>
                <label>
                  机构名称
                  <input required maxLength={100} name="name" />
                </label>
                <label>
                  网址标识
                  <input
                    name="slug"
                    required
                    minLength={2}
                    maxLength={32}
                    pattern="[a-z0-9][a-z0-9\-]*[a-z0-9]"
                    title="2 至 32 个小写字母、数字或中划线，首尾为字母或数字"
                  />
                </label>
                <label>
                  开通联系人
                  <input name="contact" maxLength={120} />
                </label>
              </div>
              <button data-action-kind="primary">{creating ? "正在创建…" : "创建机构"}</button>
            </fieldset>
          </form>
        </details>
      </section>
      <div className={platform.details} ref={details} tabIndex={-1} role="region" aria-label="机构授权">
      {selected ? (
        <>
        <button type="button" className={platform.back} onClick={() => {
          setSelected("");
          window.requestAnimationFrame(() => search.current?.focus());
        }}>返回机构列表</button>
        <OrganizationManagement
          key={selected}
          id={selected}
          onUpdate={() => setRevision((n) => n + 1)}
        />
        </>
      ) : (
        <p className={platform.prompt}>选择机构，查看授权详情。</p>
      )}
      </div>
      </div>
    </main>
  );
}

type Detail = {
  org: LicenseStatus;
  codes: CodeRow[];
  invites: InviteRow[];
  history: HistoryRow[];
  entry: MiniEntry;
};
const impacts: Record<string, string> = {
  SUSPEND: "立即暂停机构业务，原有数据保留。",
  RESUME: "按原到期日期恢复符合条件的业务。",
  REVOKE: "撤销本机构使用权，恢复需要显式重新授权。",
  REAUTHORIZE: "重新开通前需再次签发并兑换激活码；旧的未使用凭证失效。",
  CONFIGURE: "立即变更本机构可用的功能。",
};
function OrganizationManagement({ id, onUpdate }: { id: string; onUpdate: () => void }) {
  const [detail, setDetail] = useState<Detail>(),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [secret, setSecret] = useState<{ label: string; value: string } | null>(null),
    [filter, setFilter] = useState("ALL"),
    [kind, setKind] = useState("ACTIVATE"),
    [days, setDays] = useState(30),
    [stateAction, setStateAction] = useState(""),
    [tab, setTab] = useState("invites");
  const pending = useRef({ fingerprint: "", id: "" }),
    mounted = useRef(false);
  const target = base + "/" + id;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    const read = <T,>(p: string) => licensing<T>(true, target + p, undefined, abort.signal);
    void Promise.all([
      read<LicenseStatus>(""),
      read<CodeRow[]>("/codes"),
      read<InviteRow[]>("/invites"),
      read<HistoryRow[]>("/history"),
      read<MiniEntry>("/entry-code"),
    ])
      .then(([org, codes, invites, history, entry]) => {
        if (!abort.signal.aborted) {
          if (org.organizationId !== id || codes.some(code => code.organizationId !== id))
            throw new Error("机构资料未核对，请重新选择机构。");
          setDetail({ org, codes, invites, history, entry });
          setKind(org.startsAt ? "RENEW" : "ACTIVATE");
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setError(message(e));
          setDetail(undefined);
        }
      });
    return () => abort.abort();
  }, [revision, target, id]);
  async function perform(path: string, data: object, success: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    setSecret(null);
    const fingerprint = path + JSON.stringify(data);
    if (pending.current.fingerprint !== fingerprint)
      pending.current = { fingerprint, id: requestId() };
    try {
      const out = await licensing<Issued>(true, target + "/" + path, {
        ...data,
        requestId: pending.current.id,
      });
      if (!mounted.current) return;
      pending.current = { fingerprint: "", id: "" };
      if (out.code) setSecret({ label: "授权码", value: out.code });
      if (out.token) {
        const href = new URL("/web/organization-invite", window.location.origin);
        href.hash = new URLSearchParams({ token: out.token }).toString();
        setSecret({ label: "管理员邀请链接", value: href.href });
      }
      setNotice(
        out.replayed && (path === "codes" || path === "invites")
          ? "上一次签发已成功。完整凭证只显示一次，遗失时请作废并重新签发。"
          : success,
      );
      setRevision((n) => n + 1);
      onUpdate();
      setStateAction("");
    } catch (e) {
      if (mounted.current) setError(message(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  if (!detail)
    return (
      <section className={styles.card}>
        <p role={error ? "alert" : "status"}>{error || "正在读取机构详情…"}</p>
        {error && (
          <button
            onClick={() => {
              setError("");
              setRevision((n) => n + 1);
            }}
          >
            重试
          </button>
        )}
      </section>
    );
  const { org, codes, invites, history, entry } = detail;
  const stateOptions =
    org.status === "REVOKED"
      ? ["REAUTHORIZE"]
      : [
          ...(org.status === "SUSPENDED" ? ["RESUME"] : ["SUSPEND"]),
          ...(org.startsAt ? ["CONFIGURE"] : []),
          "REVOKE",
        ];
  return (
    <section className={styles.panel} aria-label="机构详情">
      <header>
        <h2>{org.name}</h2>
        <dl className={styles.record}>
          <dt>授权状态</dt>
          <dd>{stateNames[org.status]}</dd>
          <dt>开通联系人</dt>
          <dd>{org.contact || "未填写"}</dd>
          <dt>到期时间</dt>
          <dd>{beijingDate(org.endsAt)}（北京时间）</dd>
          <dt>当前功能</dt>
          <dd>{featureText(org.features)}</dd>
          <dt>网站入口</dt>
          <dd>
            <a href={"/web/org/" + org.slug}>{"/web/org/" + org.slug}</a>
          </dd>
          <dt>小程序页面路径</dt>
          <dd>
            {entry.path}
            {entry.officialCodeAvailable ? (
              <OfficialMiniEntry path={target + "/entry-code"} />
            ) : (
              "（正式小程序码尚未配置）"
            )}
          </dd>
        </dl>
      </header>
      <nav className={styles.tabs} aria-label="机构管理功能">
        {[
          ["invites", "管理员邀请"],
          ["codes", "授权码"],
          ["state", "授权调整"],
          ["history", "授权审计"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => {
              setTab(value!);
              setStateAction("");
              setSecret(null);
              setError("");
              setNotice("");
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <p role="status">{notice}</p>
      <p role="alert">{error}</p>
      {secret && (
        <div className={styles.secret}>
          <strong>{secret.label}仅显示这一次</strong>
          <code>{secret.value}</code>
          <div className={styles.actions}>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret.value);
                  setNotice("已复制，请通过你选择的渠道交给该机构。");
                } catch {
                  setError("浏览器未允许复制，请手动选中上方完整内容复制。");
                }
              }}
            >
              复制{secret.label}
            </button>
            <button type="button" onClick={() => setSecret(null)}>
              完成并隐藏
            </button>
          </div>
        </div>
      )}
      {tab === "invites" && (
        <div className={styles.card}>
          <h3>初始管理员邀请</h3>
          <p>接受邀请后，账号将成为{org.name}的机构管理员。</p>
          <button data-action-kind="primary"
            disabled={
              busy ||
              org.status === "REVOKED" ||
              org.status === "SUSPENDED" ||
              org.canIssueInitialInvite === false
            }
            onClick={() => void perform("invites", {}, "邀请已签发。")}
          >
            签发管理员邀请
          </button>
          {org.canIssueInitialInvite === false && <p>该机构当前无需或无法签发初始管理员邀请。</p>}
          {!invites.length ? (
            <p>暂无邀请。</p>
          ) : (
            <ul className={styles.rows}>
              {invites.map((inv) => (
                <li key={inv.id}>
                  <div>
                    <strong>邀请 ····{inv.suffix}</strong> · {stateNames[inv.status]}
                    <small>有效至 {beijingDate(inv.expiresAt)}（北京时间）</small>
                  </div>
                  {inv.status === "UNUSED" && (
                    <button data-action-kind="danger"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("作废" + org.name + "的这份管理员邀请？"))
                          void perform("invites/" + inv.id + "/void", {}, "邀请已作废。");
                      }}
                    >
                      作废邀请
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {tab === "codes" && (
        <div className={styles.card}>
          <h3>签发授权码</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void perform(
                "codes",
                {
                  kind,
                  days,
                  redeemBy: new Date(string(f, "deadline") + ":00+08:00").toISOString(),
                  features:
                    kind === "ACTIVATE"
                      ? configured(f)
                      : org.features?.length
                        ? org.features
                        : ["core"],
                },
                "授权码已签发。",
              );
            }}
          >
            <fieldset disabled={busy || org.status === "REVOKED"}>
              <div className={styles.grid}>
                <label>
                  凭证类型
                  <select value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="ACTIVATE">激活码</option>
                    <option value="RENEW">续期码</option>
                  </select>
                </label>
                <label>
                  授权时长（天）
                  <input
                    aria-label="授权时长（天）"
                    type="number"
                    min="1"
                    max="36500"
                    step="1"
                    required
                    value={days || ""}
                    onChange={(e) => setDays(Number(e.target.value))}
                  />
                </label>
                <label>
                  兑换截止时间（北京时间）
                  <input
                    required
                    name="deadline"
                    type="datetime-local"
                    defaultValue={defaultDeadline()}
                  />
                </label>
              </div>
              <div className={styles.actions}>
                {[30, 90, 365].map((n) => (
                  <button type="button" key={n} onClick={() => setDays(n)}>
                    {n} 天
                  </button>
                ))}
              </div>
              {kind === "ACTIVATE" ? (
                <Features values={["core", "fees", "attendance"]} />
              ) : (
                <p>续期沿用当前功能配置。</p>
              )}
              <button data-action-kind="primary">生成授权码</button>
            </fieldset>
          </form>
          <h3>已签发的码</h3>
          <label>
            筛选状态
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {["ALL", "UNUSED", "REDEEMED", "VOID", "EXPIRED"].map((s) => (
                <option key={s} value={s}>
                  {s === "ALL" ? "全部状态" : stateNames[s]}
                </option>
              ))}
            </select>
          </label>
          {!codes.filter((c) => filter === "ALL" || c.status === filter).length ? (
            <p>没有符合条件的码。</p>
          ) : (
            <ul className={styles.rows}>
              {codes
                .filter((c) => filter === "ALL" || c.status === filter)
                .map((c) => (
                  <li key={c.id}>
                    <div>
                      <strong>
                        {c.kind === "ACTIVATE" ? "激活" : "续期"}码 ····{c.suffix}
                      </strong>{" "}
                      · {stateNames[c.status]} · {c.days} 天
                      <small>
                        {org.name} · {featureText(c.features)} · 兑换截止 {beijingDate(c.redeemBy)}
                      </small>
                      <small>
                        签发 {beijingDate(c.createdAt)} · 操作人 {c.createdBy} · 兑换{" "}
                        {beijingDate(c.redeemedAt)}
                      </small>
                    </div>
                    {c.status === "UNUSED" && (
                      <button data-action-kind="danger"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("作废" + org.name + "的这枚未使用授权码？"))
                            void perform("codes/" + c.id + "/void", {}, "授权码已作废。");
                        }}
                      >
                        作废码
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
      {tab === "state" && (
        <div className={styles.card}>
          <h3>调整机构授权</h3>
          <label>
            操作
            <select
              aria-label="操作"
              value={stateAction}
              onChange={(e) => setStateAction(e.target.value)}
            >
              <option value="">请选择操作</option>
              {stateOptions.map((s) => (
                <option key={s} value={s}>
                  {actionNames[s]}
                </option>
              ))}
            </select>
          </label>
          {stateAction && (
            <form
              key={stateAction}
              className={styles.confirm}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const reason = string(f, "reason");
                const features = stateAction === "CONFIGURE" ? configured(f) : null;
                if (
                  window.confirm(
                    org.name + (org.slug ? "（" + org.slug + "）" : "") +
                      " · " +
                      actionNames[stateAction] +
                      "\n" +
                      impacts[stateAction] +
                      "\n当前到期时间：" + beijingDate(org.endsAt) + "（北京时间）" +
                      "\n当前功能：" + featureText(org.features) +
                      (features ? "\n调整后功能：" + featureText(features) : "") +
                      "\n原因：" +
                      reason,
                  )
                )
                  void perform(
                    "state",
                    {
                      action: stateAction,
                      reason,
                      ...(features ? { features } : {}),
                    },
                    "机构授权已更新。",
                  );
              }}
            >
              <strong>
                {org.name}（{org.slug}） · {actionNames[stateAction]}
              </strong>
              <p>当前到期时间为 {beijingDate(org.endsAt)}（北京时间）。{impacts[stateAction]}</p>
              {stateAction === "CONFIGURE" && <Features values={org.features ?? []} />}
              <label>
                操作原因
                <input name="reason" required minLength={2} maxLength={200} />
              </label>
              <button data-action-kind={["SUSPEND", "REVOKE", "REAUTHORIZE"].includes(stateAction) ? "destructive" : "primary"} disabled={busy}>确认{actionNames[stateAction]}</button>
            </form>
          )}
        </div>
      )}
      {tab === "history" && (
        <div className={styles.card}>
          <h3>授权审计</h3>
          <History items={history} owner />
        </div>
      )}
    </section>
  );
}
