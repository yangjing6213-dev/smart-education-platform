"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  parseCommunityPayload,
  type ManagedCommunity,
  type ManagedTeacher,
  type ManagedReview,
} from "../../../../../packages/contracts/src/website-community";
const labels = { SUBMITTED: "待审核", APPROVED: "已通过", REJECTED: "已退回", WITHDRAWN: "已撤回" };
class CommunityFailure extends Error {}
const communityError=(status:number)=>status===401?"登录已失效，请重新登录。":status===403?"当前账号无权访问此校区或功能。":status===409?"记录版本已变化，请重新读取后核对。":"暂时无法读取或保存，请稍后重试。";
const empty = {
  name: "",
  education: "",
  position: "",
  specialties: "",
  status: "DRAFT" as const,
  version: 0,
};
export function CommunityPanel({ mode }: { mode: "teachers" | "reviews" | "parent" }) {
  const admin = mode !== "parent",
    base = admin ? "/api/admin/community" : "/api-local/parent/community";
  const [data, setData] = useState<ManagedCommunity | null>(null),
    [message, setMessage] = useState("正在读取…");
  const [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<ManagedTeacher | null>(null);
  const [campus, setCampus] = useState(""),
    [review, setReview] = useState<ManagedReview | null>(null);
  const [consent, setConsent] = useState(false),
    [rating, setRating] = useState(5),
    [body, setBody] = useState("");
  const [reviewFilter,setReviewFilter]=useState("ALL");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const response = await fetch(base, { cache: "no-store", ...(signal ? { signal } : {}) });
        const payload = await response.json(),
          projected = parseCommunityPayload(payload.data, admin ? "admin" : "parent");
        if (!response.ok || !projected || !("campuses" in projected))
          throw new CommunityFailure(communityError(response.status));
        if(signal?.aborted)return;
        setData(projected);
        setCampus((current) => current || projected.campuses[0]?.id || "");
        setMessage("");
      } catch (e) {
        if (!signal?.aborted){setData(null);setMessage(e instanceof CommunityFailure ? e.message : "暂时无法读取，请检查网络后重试。");}
      }
    },
    [base, admin],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  async function send(path: string, input: unknown, photo?: File, version?: number) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(base + path, {
        method: "POST",
        headers: photo
          ? { "content-type": "image/png", "x-record-version": String(version) }
          : { "content-type": "application/json" },
        body: photo ?? JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok || result.data?.saved !== true)
        throw new CommunityFailure(communityError(response.status));
      await load();
      setMessage("已保存。");
      return true;
    } catch (e) {
      setMessage(e instanceof CommunityFailure ? e.message : "未能保存，请检查网络后重试。");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function saveTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const id = editing?.id ?? crypto.randomUUID();
    const ok = await send("/teachers/" + id, {
      campus_id: editing?.campus_id ?? campus,
      version: editing?.version ?? 0,
      name: String(values.get("name") ?? "")
        .trim()
        .normalize("NFC"),
      education: String(values.get("education") ?? "")
        .trim()
        .normalize("NFC"),
      position: String(values.get("position") ?? "")
        .trim()
        .normalize("NFC"),
      specialties: String(values.get("specialties") ?? "")
        .trim()
        .normalize("NFC"),
      status: String(values.get("status")),
    });
    if (ok) setEditing(null);
  }
  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prior = review ?? data?.reviews.find((row) => row.campus_id === campus);
    const ok = await send("/reviews/" + (prior?.id ?? crypto.randomUUID()), {
      campus_id: prior?.campus_id ?? campus,
      body: body.trim().normalize("NFC"),
      rating,
      consent,
      version: prior?.version ?? 0,
    });
    if (ok) {
      setReview(null);
      setBody("");
      setConsent(false);
    }
  }
  function decision(row: ManagedReview, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clicked = (event.nativeEvent as SubmitEvent).submitter;
    const action = clicked instanceof HTMLButtonElement ? clicked.value : "approve";
    const note = String(new FormData(event.currentTarget).get("note") ?? "")
      .trim()
      .normalize("NFC");
    void send("/reviews/" + row.id, {
      version: row.version,
      status: action === "reject" ? "REJECTED" : "APPROVED",
      featured: action === "feature",
      note,
    });
  }
  return (
    <div className="community-panel" data-community-state={data ? "READY" : "LOADING"}>
      {message ? (
        <p role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
      {mode!=="reviews"?<button
        type="button"
        className="button button-secondary"
        disabled={busy}
        onClick={() => void load()}
      >
        重新读取
      </button>:null}
      {!data ? null : (
        <>
          {mode==="reviews"?null:data.campuses.length ? (
            <label>
              所属校区
              <select
                aria-label="所属校区"
                value={campus}
                disabled={busy || !!editing || !!review}
                onChange={(e) => setCampus(e.target.value)}
              >
                {data.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>当前账号没有可操作的校区，请联系机构管理员。</p>
          )}
          {mode === "teachers" ? (
            <>
              <h2>{editing ? "编辑老师资料" : "新增老师资料"}</h2>
              <form
                key={editing?.id ?? "new"}
                onSubmit={(e) => void saveTeacher(e)}
                className="community-form"
              >
                {(["name", "education", "position", "specialties"] as const).map((key, index) => (
                  <label key={key}>
                    {["姓名", "学历", "职位", "专长"][index]}
                    <input
                      name={key}
                      required
                      maxLength={key === "specialties" ? 240 : key === "name" ? 60 : 80}
                      defaultValue={(editing ?? empty)[key]}
                      disabled={busy}
                    />
                  </label>
                ))}
                <label>
                  公开状态
                  <select
                    aria-label="公开状态"
                    name="status"
                    defaultValue={editing?.status ?? "DRAFT"}
                    disabled={busy}
                  >
                    <option value="DRAFT">草稿</option>
                    <option value="PUBLISHED">公开展示</option>
                    <option value="ARCHIVED">已撤下</option>
                  </select>
                </label>
                <div className="community-actions">
                  <button data-action-kind="confirm" className="button" disabled={busy || !campus}>
                    保存资料
                  </button>
                  {editing ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => setEditing(null)}
                      disabled={busy}
                    >
                      取消编辑
                    </button>
                  ) : null}
                </div>
              </form>
              <h2>教师团队</h2>
              <div className="community-teacher-grid">
                {data.teachers.map((row) => (
                  <article key={row.id} className="community-teacher-card" data-teacher-id={row.id}>
                    {row.has_photo ? (
                      <img
                        src={base + "/teachers/" + row.id + "/photo"}
                        alt={row.name + "的照片"}
                        width={180}
                        height={240}
                      />
                    ) : (
                      <p>尚未上传照片</p>
                    )}
                    <h3>{row.name}</h3>
                    <p>
                      {row.education} · {row.position}
                    </p>
                    <p>专长：{row.specialties}</p>
                    <p>
                      {row.status === "PUBLISHED"
                        ? "公开展示中"
                        : row.status === "DRAFT"
                          ? "草稿"
                          : "已归档"}
                    </p>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() => {
                        setEditing(row);
                        setCampus(row.campus_id);
                      }}
                    >
                      编辑资料
                    </button>
                    {row.status !== "ARCHIVED" && <button data-action-kind="danger"
                      type="button"
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm("确定删除「" + row.name + "」的展示资料？删除后撤下公开展示，可重新编辑和发布。")) return;
                        void send("/teachers/" + row.id, {
                          name: row.name, education: row.education, position: row.position, specialties: row.specialties,
                          campus_id: row.campus_id, version: row.version, status: "ARCHIVED",
                        });
                      }}
                    >删除资料</button>}
                    <label>
                      更新照片（PNG，不超过 3 MB）
                      <input
                        type="file"
                        accept="image/png"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          if (file.type !== "image/png" || file.size > 3145728) {
                            setMessage("请选择不超过 3 MB 的 PNG 照片。");
                            return;
                          }
                          void send("/teachers/" + row.id + "/photo", null, file, row.version);
                        }}
                      />
                    </label>
                  </article>
                ))}
              </div>
              {!data.teachers.length ? <p>暂无教师资料。</p> : null}
            </>
          ) : mode === "parent" ? (
            <>
              <h2>{review ? "修改并重新提交评价" : "分享你的评价"}</h2>
              <p>
                请勿填写孩子姓名、联系方式、健康等私人信息。评价通过审核且获选后，会以“家长”匿名展示；你可以随时撤回。
              </p>
              <form className="community-form" onSubmit={(e) => void saveReview(e)}>
                <label>
                  评价内容
                  <textarea
                    required
                    maxLength={600}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label>
                  评分
                  <select
                    aria-label="评分"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    disabled={busy}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} 分
                      </option>
                    ))}
                  </select>
                </label>
                <label className="community-consent">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    disabled={busy}
                  />
                  我同意将本条评价交由机构审核，并在审核通过后匿名公开展示。
                </label>
                <button className="button" disabled={busy || !campus || !consent}>
                  提交评价
                </button>
              </form>
              <h2>我的评价</h2>
              {!data.reviews.length ? (
                <p>你还没有提交评价。</p>
              ) : (
                data.reviews.map((row) => (
                  <article key={row.id} className="community-review-card" data-review-id={row.id}>
                    <p>{row.body}</p>
                    <p>
                      {row.rating} 分 · {labels[row.status]}
                      {row.featured ? " · 首页展示中" : ""}
                    </p>
                    {row.review_note ? <p>审核说明：{row.review_note}</p> : null}
                    <div className="community-actions">
                      <button
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => {
                          setReview(row);
                          setCampus(row.campus_id);
                          setBody(row.body);
                          setRating(row.rating);
                          setConsent(false);
                        }}
                      >
                        修改评价
                      </button>
                      {row.status !== "WITHDRAWN" ? (
                        <button data-action-kind="danger"
                          className="button button-secondary"
                          disabled={busy}
                          onClick={() =>
                            void send("/reviews/" + row.id + "/withdraw", { version: row.version })
                          }
                        >
                          撤回评价
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))
              )}
            </>
          ) : (
            <>
              <div className="community-review-toolbar">
                <div><h2>评价列表</h2><p>共{data.reviews.length}条 · 待审核{data.reviews.filter(r=>r.status==="SUBMITTED").length}条 · 首页展示{data.reviews.filter(r=>r.featured).length}条</p></div>
                <label>审核状态<select value={reviewFilter} onChange={e=>setReviewFilter(e.target.value)} disabled={busy}><option value="ALL">全部评价</option>{Object.entries(labels).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>
                <button type="button" className="button button-secondary" disabled={busy} onClick={()=>void load()}>重新读取</button>
              </div>
              <p>
                核对公开用途和隐私后再审核。通过审核和是否在首页展示可以分别决定，原评价内容不能由管理员改写。
              </p>
              {!data.reviews.some(row=>reviewFilter==="ALL"||row.status===reviewFilter) ? (
                <p>{data.reviews.length?"当前状态暂无评价。":"暂无家长评价。"}</p>
              ) : (
                data.reviews.filter(row=>reviewFilter==="ALL"||row.status===reviewFilter).map((row) => (
                  <article className="community-review-card" key={row.id} data-review-id={row.id}>
                    <h3>家长匿名评价</h3>
                    <p>{row.body}</p>
                    <p>
                      {row.rating} 分 · {labels[row.status]}
                      {row.featured ? " · 首页展示中" : " · 未在首页展示"}
                    </p>
                    <form onSubmit={(e) => decision(row, e)} className="community-form">
                      <label>
                        审核说明（选填）
                        <input
                          name="note"
                          maxLength={300}
                          defaultValue={row.review_note}
                          disabled={busy || row.status === "WITHDRAWN"}
                        />
                      </label>
                      <div className="community-actions">
                        <button
                          className="button"
                          name="decision"
                          value="approve"
                          disabled={busy || row.status === "WITHDRAWN"}
                        >
                          通过，不在首页展示
                        </button>
                        <button
                          type="submit"
                          className="button"
                          name="decision"
                          value="feature"
                          disabled={busy || row.status === "WITHDRAWN"}
                        >
                          通过并在首页展示
                        </button>
                        <button data-action-kind="secondary"
                          type="submit"
                          className="button button-secondary"
                          name="decision"
                          value="reject"
                          disabled={busy || row.status === "WITHDRAWN"}
                        >
                          退回评价
                        </button>
                      </div>
                    </form>
                  </article>
                ))
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
