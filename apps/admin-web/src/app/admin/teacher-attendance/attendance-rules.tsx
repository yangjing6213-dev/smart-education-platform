"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ATTENDANCE_RADII_M,
  DEFAULT_ATTENDANCE_RADIUS_M,
  isAttendanceRadius,
  parseAttendanceMapMarker,
  type AdminAttendanceView,
} from "../../../../../../packages/contracts/src/teacher-attendance";
import {
  addDays,
  defaultSlots,
  firstWorkday,
  order,
  ruleIssue,
  slotNames,
  weekNames,
  type RuleSlot,
  type Slot,
} from "./attendance-client";
import type { SaveAction } from "./attendance-panel";
import styles from "./attendance.module.css";

type Props = { view: AdminAttendanceView; save: SaveAction; busy: boolean };
type Point = { latitude: number; longitude: number; accuracy: number };

function RuleEditor({ view, save, busy }: Props) {
  const history = [...view.rules].sort((a, b) => b.effective_date.localeCompare(a.effective_date));
  const earliest = addDays(view.today, 1);
  const [date, setDate] = useState(earliest);
  const [requested, setRequested] = useState(earliest);
  const [edited, setEdited] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const form = useRef<HTMLDivElement>(null);
  const current = history.find(rule => rule.effective_date <= view.today);
  const selected = history.find(rule => rule.id === editingId);
  const lockedDate = !!selected && selected.effective_date > view.today;
  const versionAt = (day: string) => history.find((rule) => rule.effective_date <= day);
  const base = selected ?? versionAt(date);
  const switching = requested !== date;
  const valid = (day: string) => /^20\d\d-\d\d-\d\d$/.test(day) && day >= earliest;
  function choose(next: string) {
    setRequested(next);
    if (!valid(next)) return;
    const changed = !selected && versionAt(next)?.id !== base?.id;
    if (changed && edited) return;
    if (changed) setEdited(false);
    setDate(next);
  }
  function select(rule?: AdminAttendanceView["rules"][number]) {
    if (edited && rule?.id !== selected?.id && !window.confirm("放弃当前未保存的修改？")) return;
    const targetDate = rule && rule.effective_date > view.today ? rule.effective_date : earliest;
    setEditingId(rule?.id);
    setDate(targetDate);
    setRequested(targetDate);
    setEdited(false);
    form.current?.scrollIntoView({ block: "start" });
  }
  function command(action: "DISABLE" | "DELETE", rule: AdminAttendanceView["rules"][number]) {
    const disable = action === "DISABLE";
    const effective = rule.effective_date > view.today ? rule.effective_date : earliest;
    const prompt = disable
      ? "确定从 " + effective + " 起停用这条规则？历史打卡保留。"
      : "删除 " + rule.effective_date + " 的规则？这段时间将按其他有效规则排班。";
    if (!window.confirm(prompt)) return;
    void save("/rules", { action, rule_id: rule.id }, disable ? "考勤规则已安排停用。" : "考勤规则已删除。");
  }
  return (
    <>
      <section className="workspace-card" ref={form}>
        <header className={styles.ruleCardHeader}>
          <div>
            <h2>{selected ? "编辑考勤规则" : view.campus_name + " · 新建考勤规则"}</h2>
            <p>按校区设置打卡范围。新规则最早从次日生效。</p>
          </div>
          {selected && <button data-action-kind="create" type="button" disabled={busy} onClick={() => select()}>新建考勤规则</button>}
        </header>
        <div className={styles.form}>
          <label>
            生效日期
            <input
              type="date" value={requested} min={earliest} max="2099-12-31"
              required disabled={busy || lockedDate} onChange={(e) => choose(e.target.value)}
            />
          </label>
          {switching && valid(requested) && (
            <div className={styles.preview}>
              <p>{date} 的班表有未保存的修改。载入 {requested} 的规则会放弃这份草稿。</p>
              <div className="workspace-actions">
                <button type="button" onClick={() => { setEdited(false); setDate(requested); }}>载入所选日期的规则</button>
                <button type="button" onClick={() => setRequested(date)}>继续编辑原日期</button>
              </div>
            </div>
          )}
        </div>
        <RuleForm
          key={(base?.id ?? "new") + (selected ? "-edit" : "-new")}
          base={base}
          date={date}
          busy={busy || switching}
          save={selected
            ? (path, input, message) => save(path, { action: "EDIT", rule_id: selected.id, rule: input }, message)
            : save}
          onEdit={() => setEdited(true)}
        />
      </section>
      <section aria-label="已保存考勤规则" className={styles.ruleCards}>
        <h2>已保存考勤规则</h2>
        {history.length === 0 && <p>当前校区暂无考勤规则。</p>}
        {history.map(rule => {
          const scheduled = rule.effective_date > view.today;
          const editable = scheduled || rule.id === current?.id;
          const status = scheduled
            ? rule.enabled === false ? "已安排停用" : "待生效"
            : editable ? rule.enabled === false ? "已停用" : "生效中" : "历史规则";
          return (
            <article className="workspace-card workspace-compact" key={rule.id} data-attendance-rule-id={rule.id}>
              <details className="workspace-disclosure">
                <summary><strong>{rule.point_name}</strong><span>{rule.effective_date} · {status}</span></summary>
              <dl className={styles.ruleFacts}>
                <div><dt>生效日期</dt><dd>{rule.effective_date}</dd></div>
                <div><dt>打卡范围</dt><dd>{rule.radius_m ?? DEFAULT_ATTENDANCE_RADIUS_M} 米</dd></div>
                <div><dt>考勤点坐标</dt><dd>{rule.latitude.toFixed(6)}, {rule.longitude.toFixed(6)}</dd></div>
                <div><dt>采点精度</dt><dd>{rule.accuracy} 米</dd></div>
                <div><dt>考勤日</dt><dd>{rule.weekdays.map(day => weekNames[day]).join("、")}</dd></div>
              </dl>
              <div className={styles.ruleSlots}>
                {rule.slots.map(slot => (
                  <div key={slot.slot}>
                    <strong>{slotNames[slot.slot]}</strong>
                    <span>{slot.enabled ? "规定 " + slot.target : "未启用"}</span>
                    {slot.enabled && <span>{slot.open}–{slot.close} · 宽限 {slot.grace} 分钟</span>}
                  </div>
                ))}
              </div>
              {editable && <div className="workspace-actions">
                <button type="button" disabled={busy} onClick={() => select(rule)}>编辑规则</button>
                {rule.enabled !== false && <button data-action-kind="danger" type="button" disabled={busy} onClick={() => command("DISABLE", rule)}>停用规则</button>}
                {scheduled && <button data-action-kind="danger" type="button" disabled={busy} onClick={() => command("DELETE", rule)}>删除规则</button>}
              </div>}
              </details>
            </article>
          );
        })}
      </section>
    </>
  );
}

function RuleForm({
  base,
  date,
  busy,
  save,
  onEdit,
}: {
  base: AdminAttendanceView["rules"][number] | undefined;
  date: string;
  busy: boolean;
  save: SaveAction;
  onEdit: () => void;
}) {
  const [enabled, setEnabled] = useState(base?.enabled !== false);
  const [point, setPoint] = useState<Point | null>(
    base ? { latitude: base.latitude, longitude: base.longitude, accuracy: base.accuracy } : null,
  );
  const [pointName, setPointName] = useState(base?.point_name ?? "");
  const [radius, setRadius] = useState(base?.radius_m ?? DEFAULT_ATTENDANCE_RADIUS_M);
  const [locating, setLocating] = useState(false);
  const [mapLink, setMapLink] = useState("");
  const [mapAccuracy, setMapAccuracy] = useState("");
  const [fromMap, setFromMap] = useState(false);
  const [message, setMessage] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [weekdays, setWeekdays] = useState<number[]>(base ? [...base.weekdays] : [1, 2, 3, 4, 5]);
  const [slots, setSlots] = useState<RuleSlot[]>(() =>
    order.map((name, i) => ({ ...(base?.slots.find((s) => s.slot === name) || defaultSlots[i]!) })),
  );
  const preview = firstWorkday(date, weekdays);
  function update(slot: Slot, changes: Partial<RuleSlot>) {
    setSlots((prev) => prev.map((s) => (s.slot === slot ? { ...s, ...changes } : s)));
  }
  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setMessage("当前浏览器无法读取定位。可在安全连接的网页允许定位，也可通过地图选点。");
      return;
    }
    onEdit();
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!alive.current) return;
        setLocating(false);
        const { latitude, longitude, accuracy } = position.coords;
        if (
          ![latitude, longitude, accuracy].every(Number.isFinite) ||
          accuracy <= 0 ||
          accuracy > 50
        ) {
          setMessage("采点精度不足，请携带手机到固定考勤点的开阔位置重试。");
          return;
        }
        setPoint({ latitude, longitude, accuracy });
        setFromMap(false);
        setMessage("已采集校区中心点，请核对考勤点名称并保存规则。");
      },
      (error) => {
        if (!alive.current) return;
        setLocating(false);
        setMessage(
          error.code === 1
            ? "未获得定位权限，请允许网站访问位置后再采点。"
            : error.code === 3 ? "定位超时。可在室外重试，或使用下方地图选点。" : "设备暂时无法获取定位。可使用地图选点。",
        );
      },
      { maximumAge: 0, enableHighAccuracy: true, timeout: 15000 },
    );
  }
  function applyMapMarker() {
    const marker = parseAttendanceMapMarker(mapLink);
    const accuracy = Number(mapAccuracy.trim());
    if (!marker || !Number.isInteger(accuracy) || accuracy < 1 || accuracy > 50) {
      setMessage("请粘贴带图钉的 OpenStreetMap 完整链接，并填写 1 至 50 米的估计误差。");
      return;
    }
    onEdit();
    setPoint({ ...marker, accuracy });
    setFromMap(true);
    setMessage("已读取地图图钉，请核对位置后保存考勤规则。");
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const issue = ruleIssue(slots, weekdays);
    if (busy) return;
    if (!point || !pointName.trim() || issue) {
      setMessage(
        issue || (!point ? "请定位或在地图上选择校区考勤点后再保存。" : "请核对考勤点名称及生效日期。"),
      );
      return;
    }
    setMessage("");
    await save(
      "/rules",
      {
        effective_date: date,
        enabled,
        point_name: pointName.trim(),
        radius_m: radius,
        ...point,
        weekdays: [...weekdays].sort(),
        slots,
      },
      "校区考勤规则已保存。",
    );
  }
  return (
    <form className={styles.form} onChange={onEdit} onSubmit={(e) => void submit(e)}>
      <fieldset disabled={busy}>
        <legend>考勤点</legend>
        <label>
          考勤点名称
          <input
            maxLength={80}
            value={pointName}
            onChange={(e) => setPointName(e.target.value)}
            placeholder="例如：校区正门"
            required
          />
        </label>
        <label>
          打卡范围
          <select
            value={radius}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (isAttendanceRadius(value)) setRadius(value);
            }}
          >
            {ATTENDANCE_RADII_M.map((metres) => (
              <option key={metres} value={metres}>
                {metres} 米
              </option>
            ))}
          </select>
        </label>
        <div className={styles.inline}>
          <button type="button" onClick={locate} disabled={locating}>
            {locating ? "正在定位…" : "在当前位置采点"}
          </button>
          {point ? (
            <span>
              中心点 {point.latitude.toFixed(5)}，{point.longitude.toFixed(5)} · {fromMap ? "地图估计误差" : "登记误差"}{" "}
              {Math.round(point.accuracy)} 米
            </span>
          ) : (
            <span>待采集校区中心点</span>
          )}
        </div>
        <details className={styles.mapPicker}>
          <summary>在地图上选点</summary>
          <p><a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer">打开 OpenStreetMap</a>，在分享面板勾选「包含标记」，将图钉拖到考勤点，再复制完整链接。</p>
          <label>带图钉的地图链接<input value={mapLink} maxLength={700} onChange={(e) => setMapLink(e.currentTarget.value)} /></label>
          <label>估计误差（米）<input inputMode="numeric" value={mapAccuracy} maxLength={2} onChange={(e) => setMapAccuracy(e.currentTarget.value)} /></label>
          <button type="button" disabled={locating} onClick={applyMapMarker}>应用地图位置</button>
        </details>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>启用状态与工作日</legend>
        <label className={styles.check}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          启用考勤
        </label>
        <div className={styles.checks}>
          {weekNames.slice(1).map((label, i) => (
            <label key={label}>
              <input
                type="checkbox"
                checked={weekdays.includes(i + 1)}
                onChange={(e) =>
                  setWeekdays(
                    e.target.checked ? [...weekdays, i + 1] : weekdays.filter((d) => d !== i + 1),
                  )
                }
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>每日打卡时段</legend>
        {slots.map((s) => (
          <div className={styles.slotEditor} key={s.slot}>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={(e) => update(s.slot, { enabled: e.target.checked })}
              />
              {slotNames[s.slot]}
            </label>
            <div className={styles.times}>
              {(
                [
                  ["open", "开放打卡"],
                  ["target", "应打时间"],
                  ["close", "截止打卡"],
                ] as const
              ).map(([field, label]) => (
                <label key={field}>
                  {label}
                  <input
                    type="time"
                    aria-label={slotNames[s.slot] + label}
                    value={s[field]}
                    required={s.enabled}
                    disabled={!s.enabled}
                    onChange={(e) => update(s.slot, { [field]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                宽限分钟
                <input
                  type="number"
                  aria-label={slotNames[s.slot] + "宽限分钟"}
                  min={0}
                  max={180}
                  step={1}
                  value={s.grace}
                  disabled={!s.enabled}
                  required={s.enabled}
                  onChange={(e) => update(s.slot, { grace: Number(e.target.value) })}
                />
              </label>
            </div>
          </div>
        ))}
      </fieldset>
      {!enabled && date && (
        <p className={styles.preview}>校区考勤将从 {date} 起停用。历史打卡与复核记录仍可查看。</p>
      )}
      {enabled && preview && (
        <p className={styles.preview}>
          <strong>首个排班日 {preview}</strong>{" "}
          {slots
            .filter((s) => s.enabled)
            .map((s) => slotNames[s.slot] + " " + s.target)
            .join(" ") || "尚未选择时段"}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <button data-action-kind="confirm" type="submit" className="workspace-primary" disabled={locating || busy}>
        保存规则
      </button>
    </form>
  );
}

function Exceptions({ view, save, busy }: Props) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [problem, setProblem] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget),
      reason = String(values.get("reason") || "").trim();
    if (!reason) {
      setProblem("请填写调休或免打原因。");
      return;
    }
    setProblem("");
    const date = String(values.get("date"));
    await save(
      "/exceptions",
      {
        date,
        teacher_id: values.get("teacher") || null,
        slots: order.filter((s) => slots.includes(s)),
        reason,
      },
      "考勤日历例外已保存。",
      date.slice(0, 7),
    );
  }
  return (
    <section className="workspace-card">
      <h2>考勤日历例外</h2>
      <p>选择当天仍需打卡的时段。全天休息或请假时，所有时段留空。</p>
      <form className={styles.form} onSubmit={(e) => void submit(e)}>
        <fieldset disabled={busy}>
          <legend>调休与免打安排</legend>
          <div className={styles.inline}>
            <label>
              日期
              <input
                type="date"
                name="date"
                required
                min={view.today}
                max="2099-12-31"
                defaultValue={
                  view.month > view.today.slice(0, 7) ? view.month + "-01" : addDays(view.today, 1)
                }
              />
            </label>
            <label>
              适用老师
              <select name="teacher" defaultValue="">
                <option value="">校区全体老师</option>
                {view.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.checks}>
            {order.map((s) => (
              <label key={s}>
                <input
                  type="checkbox"
                  checked={slots.includes(s)}
                  onChange={(e) =>
                    setSlots(e.target.checked ? [...slots, s] : slots.filter((v) => v !== s))
                  }
                />
                {slotNames[s]}
              </label>
            ))}
          </div>
          <label>
            调整原因
            <input
              type="text"
              name="reason"
              maxLength={240}
              required
              placeholder="例如：校区调休或老师半日请假"
            />
          </label>
          <button data-action-kind="confirm" className="workspace-primary">保存日历例外</button>
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
      </form>
      <h3>{view.month} 已登记的例外</h3>
      {view.exceptions.length ? (
        <ul className={styles.history}>
          {view.exceptions.map((item) => (
            <li key={item.date + item.teacher_id}>
              <strong>
                {item.date} ·{" "}
                {item.teacher_id
                  ? view.teachers.find((t) => t.id === item.teacher_id)?.name || "该时段原校区老师"
                  : "校区全体老师"}
              </strong>
              <span>
                {item.slots.length ? item.slots.map((s) => slotNames[s]).join("、") : "全天免打"} ·{" "}
                {item.reason}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>当前没有日历例外。</p>
      )}
    </section>
  );
}

export function AttendanceRules(props: Props) {
  return (
    <>
      <RuleEditor {...props} />
      <Exceptions {...props} />
    </>
  );
}
