"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { parseManagedAccountEditDetail, parseManagedAccountEditReceipt, type ManagedAccountEditDetail } from "../../../../../../packages/contracts/src/managed-account-edit";
import { parseCampusCatalog,parseDirectoryPayload,type CampusCatalog,type DirectoryPayload } from "../../../../../../packages/contracts/src/campus-directory";
import styles from "./managed-accounts.module.css";
import { switchWebsiteCampus } from "../../../../../user-web/src/app/web/campus-selector";

type Membership = Readonly<{
  tenant_id: string;
  campus_ids: readonly string[];
  status: string;
  capabilities: readonly string[];
}>;
type Account = Readonly<{
  actor_id: string;
  username: string;
  display_name: string;
  account_status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  memberships: readonly Membership[];
}>;
type ManagedRole = "GUARDIAN" | "STAFF" | "INSTITUTION_ADMIN";
type ManagedAccount = Readonly<{
  actor_id: string;
  username: string;
  display_name: string;
  account_status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  role: ManagedRole;
}>;
type ApiPayload = { readonly data?: unknown; readonly error?: { readonly code?: string } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAccount(value: unknown): value is Account {
  return isRecord(value) && typeof value.actor_id === "string" &&
    typeof value.username === "string" && typeof value.display_name === "string" &&
    Array.isArray(value.memberships) && value.memberships.every((membership) =>
      isRecord(membership) && typeof membership.tenant_id === "string" &&
      Array.isArray(membership.campus_ids) && typeof membership.status === "string" &&
      Array.isArray(membership.capabilities));
}

function isManagedAccount(value: unknown): value is ManagedAccount {
  return isRecord(value) && typeof value.actor_id === "string" &&
    typeof value.username === "string" && typeof value.display_name === "string" &&
    ["ACTIVE", "SUSPENDED", "REVOKED"].includes(String(value.account_status)) &&
    ["GUARDIAN", "STAFF", "INSTITUTION_ADMIN"].includes(String(value.role));
}

function errorMessage(status: number, code?: string): string {
  if (code === "ACCOUNT_EDIT_CONFLICT") return "账号或班级资料已更新，请重新读取资料后再保存。";
  if (code === "CANNOT_EDIT_SELF") return "本人及最高管理员的资料请通过“我的账号”处理，不能在这里修改归属。";
  if (code === "GUARDIAN_CAMPUS_LOCKED") return "家长所属校区与学生绑定关联，请通过学生名单和关系审核调整。";
  if (status === 401) return "登录状态已失效，请重新登录。";
  if (status === 403 || code === "FORBIDDEN_SCOPE") return "当前账号没有管理所选机构的权限。";
  if (code === "CANNOT_DISABLE_SELF") return "不能停用当前登录的管理员账号。";
  if (code === "LAST_ADMIN_REQUIRED") return "机构至少需要保留一名可用管理员。";
  if (code === "ACCOUNT_SCOPE_CONFLICT") return "该账号关联多个机构或校区，不能在当前范围直接修改或停用。";
  if (code === "USERNAME_UNAVAILABLE") return "这个用户名已被使用，请换一个用户名。";
  if (status === 409) return "账号状态已变化，请刷新列表后重试。";
  return "账号服务暂时无法完成请求，请稍后重试。";
}

async function request(
  path: string,
  method: "GET" | "POST" | "PATCH",
  body?: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(`/api/admin/${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = (await response.json().catch(() => ({}))) as ApiPayload;
  if (!response.ok) throw new Error(errorMessage(response.status, payload.error?.code));
  return payload.data;
}

const ROLE_LABEL: Readonly<Record<ManagedRole, string>> = {
  GUARDIAN: "家长",
  STAFF: "老师",
  INSTITUTION_ADMIN: "机构管理员",
};

function ClassChoices({ id, classes, labels = {}, value, disabled, onChange }: { readonly id: string; readonly classes: readonly string[]; readonly labels?: Readonly<Record<string,string>>; readonly value: readonly string[]; readonly disabled: boolean; readonly onChange: (value: string[]) => void }) {
  return <fieldset className={styles.classChoices} disabled={disabled}>
    <legend>负责班级（可多选）</legend>
    {classes.length ? <ul>{classes.map((name, index) => <li key={name}><label htmlFor={`${id}-${index}`}><span>{labels[name]??name}</span><input id={`${id}-${index}`} type="checkbox" checked={value.includes(name)} onChange={e => onChange(e.currentTarget.checked ? [...value, name] : value.filter(c => c !== name))} /></label></li>)}</ul> : <p>当前校区暂无可选班级，请先在“班级清单”创建班级。</p>}
  </fieldset>;
}

export function ManagedAccountsPanel({ roleFilter }: { readonly roleFilter?: ManagedRole } = {}) {
  const [account, setAccount] = useState<Account | null>(null);
  const [tenantId, setTenantId] = useState("");
  const [campuses,setCampuses]=useState<CampusCatalog>();
  const [directory,setDirectory]=useState<DirectoryPayload>();
  const [campusId,setCampusId]=useState("");
  const [classRefs,setClassRefs]=useState<string[]>([]);
  const [studentId,setStudentId]=useState("");
  const [relation,setRelation]=useState("");
  const [phone,setPhone]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [rows, setRows] = useState<ManagedAccount[]>([]);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<ManagedRole>(roleFilter ?? "GUARDIAN");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("正在读取账号和机构范围…");
  const [busy, setBusy] = useState(false);
  const [editDetail, setEditDetail] = useState<ManagedAccountEditDetail>();
  const [editName, setEditName] = useState("");
  const [editCampusId, setEditCampusId] = useState("");
  const [editClasses, setEditClasses] = useState<string[]>([]);
  const [editBusy, setEditBusy] = useState(false);
  const [editMessage, setEditMessage] = useState("");
  const editHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (editDetail) editHeading.current?.focus(); }, [editDetail]);
  const manageableMemberships = useMemo(
    () => account?.memberships.filter((item) =>
      item.status === "ACTIVE" && item.capabilities.includes("memberships:manage")) ?? [],
    [account],
  );

  const visibleRows = rows.filter(row => !roleFilter || row.role === roleFilter);

  async function loadRows(tenant: string) {
    const value = await request(`identity/managed-accounts?tenant_id=${encodeURIComponent(tenant)}`, "GET");
    if (!Array.isArray(value) || !value.every(isManagedAccount)) {
      throw new Error("账号列表格式不正确，请刷新后重试。");
    }
    setRows(value);
  }

  async function loadAccount() {
    setBusy(true);
    try {
      const value = await request("identity/account", "GET");
      if (!isAccount(value)) throw new Error("账号资料格式不正确，请重新登录后重试。");
      setAccount(value);
      const manageable = value.memberships.filter((item) =>
        item.status === "ACTIVE" && item.capabilities.includes("memberships:manage"));
      const selected = manageable.find((item) => item.tenant_id === tenantId) ?? manageable[0];
      if (!selected) {
        setRows([]);
        setTenantId("");
        setMessage("当前账号没有机构账号管理权限。");
        return;
      }
      setTenantId(selected.tenant_id);
      const catalog=parseCampusCatalog(await request("identity/campuses","GET"));
      const roster=parseDirectoryPayload(await request("directory","GET"));
      if(!catalog||!roster||catalog.selected_id!==roster.campus.id)throw new Error("请先选择有权管理的校区。");
      setCampuses(catalog);setDirectory(roster);setCampusId(catalog.selected_id);setClassRefs([]);setStudentId("");setConfirmed(false);
      await loadRows(selected.tenant_id);
      setMessage("账号列表已加载。账号范围由登录身份和机构成员关系确定。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号服务暂时无法连接。");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void loadAccount(); }, []);

  async function selectCampus(id: string) {
    if (busy || !id || id === campusId || !campuses?.campuses.some(c => c.id === id && c.tenant_id === tenantId)) return;
    setBusy(true);
    setMessage("正在切换校区并重新读取账号名单…");
    setDirectory(undefined);setRows([]);setClassRefs([]);setStudentId("");setRelation("");setPhone("");setConfirmed(false);setPassword("");
    try {
      await switchWebsiteCampus(true, id);
      window.location.reload();
    } catch (error) {
      await loadAccount();
      setMessage(error instanceof Error ? error.message : "校区切换未完成，请重试。");
      setBusy(false);
    }
  }

  async function selectTenant(nextTenant: string) {
    setTenantId(nextTenant);
    setBusy(true);
    try {
      await loadRows(nextTenant);
      setMessage("已刷新所选机构的账号列表。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号列表未能读取。");
    } finally {
      setBusy(false);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenantId || !campusId || !directory || campusId!==directory.campus.id) return;
    setBusy(true);
    try {
      const value = await request(
        `identity/managed-accounts?tenant_id=${encodeURIComponent(tenantId)}`,
        "POST",
        { username: username.trim(), display_name: displayName.trim(), role, password,campus_id:campusId,
          ...(role==="STAFF"?{class_refs:classRefs}:{}),
          ...(role==="GUARDIAN"?{guardian:{student_id:studentId,relation:relation.trim(),phone:phone.trim(),confirmed}}:{}) },
      );
      if (!isManagedAccount(value)) throw new Error("账号已创建，但响应内容无法确认。请刷新列表核对。");
      setUsername("");
      setDisplayName("");
      setPassword("");setStudentId("");setRelation("");setPhone("");setConfirmed(false);setClassRefs([]);
      await loadRows(tenantId);
      setMessage("账号已创建。初始密码不会显示在列表中。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号创建未能完成。");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(row: ManagedAccount, status: "ACTIVE" | "SUSPENDED") {
    if (!tenantId) return;
    setBusy(true);
    try {
      await request(
        `identity/managed-accounts/${encodeURIComponent(row.actor_id)}/status?tenant_id=${encodeURIComponent(tenantId)}`,
        "PATCH",
        { status },
      );
      await loadRows(tenantId);
      setMessage(status === "SUSPENDED" ? "账号已停用，历史记录已保留。" : "账号已恢复，可以重新登录。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号状态更新未能完成。");
    } finally {
      setBusy(false);
    }
  }

  async function openEditor(row: ManagedAccount) {
    if (!tenantId || busy || editBusy) return;
    setEditBusy(true); setEditMessage("");
    try {
      const value = await request(`identity/managed-accounts/${encodeURIComponent(row.actor_id)}?tenant_id=${encodeURIComponent(tenantId)}`, "GET"), detail = parseManagedAccountEditDetail(value);
      if (!detail || detail.actor_id !== row.actor_id || detail.campus_id !== campuses?.selected_id) throw new Error("账号编辑资料与当前校区不一致，请刷新列表后重试。");
      setEditDetail(detail); setEditName(detail.display_name); setEditCampusId(detail.campus_id); setEditClasses(detail.class_refs);
    } catch (e) { setMessage(e instanceof Error ? e.message : "暂时无法读取账号编辑资料。"); }
    finally { setEditBusy(false); }
  }

  async function saveEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editDetail || !tenantId || editBusy) return;
    setEditBusy(true); setEditMessage(""); let saved = false;
    try {
      const value = await request(`identity/managed-accounts/${encodeURIComponent(editDetail.actor_id)}?tenant_id=${encodeURIComponent(tenantId)}`, "PATCH", { display_name: editName.trim(), campus_id: editCampusId, class_refs: editDetail.role === "STAFF" ? editClasses : [], revision: editDetail.revision });
      const receipt = parseManagedAccountEditReceipt(value);
      if (!receipt || receipt.actor_id !== editDetail.actor_id || receipt.campus_id !== editCampusId) throw new Error("保存响应无法确认，请重新读取账号资料核对。");
      saved = true;
      if (editCampusId !== campuses?.selected_id) { await switchWebsiteCampus(true, editCampusId); window.location.reload(); return; }
      await loadRows(tenantId); setEditDetail(undefined); setMessage("账号已更新，该账号需要重新登录后使用新的资料与班级范围。");
    } catch (e) { setEditMessage((saved ? "账号已保存，名单或当前校区尚未刷新；请从菜单底部重新选择校区。" : "") + (e instanceof Error ? e.message : "保存暂时未能完成，请重试。")); }
    finally { setEditBusy(false); }
  }

  return (
    <section className={styles.page} aria-labelledby="managed-accounts-title" aria-busy={busy}>
      <header className={styles.header} data-page-hero>
        <p className={styles.eyebrow}>机构管理 · 账号与权限</p>
        <h1 id="managed-accounts-title">{roleFilter === "STAFF" ? "老师账号" : "账号管理"}</h1>
        <p>创建家长、老师和机构管理员账号，并管理账号的登录状态。</p>
        <p className={styles.status} role="status" aria-live="polite">{message}</p>
      </header>

      {!account ? (
        <section className={styles.card}>
          <a className={styles.secondary} href="/admin/login?next=%2Fadmin%2Faccounts">前往登录</a>
          <button className={styles.secondary} type="button" onClick={() => void loadAccount()} disabled={busy}>重新读取</button>
        </section>
      ) : manageableMemberships.length === 0 ? (
        <section className={styles.card}>
          <h2>需要机构管理权限</h2>
          <p>当前账号不能查看或修改机构账号。</p>
        </section>
      ) : (
        <>
          {manageableMemberships.length > 1 ? (
            <section className={styles.card}>
              <label htmlFor="managed-accounts-tenant">管理机构</label>
              <select id="managed-accounts-tenant" value={tenantId} onChange={(event) => void selectTenant(event.currentTarget.value)} disabled={busy}>
                {manageableMemberships.map((membership, index) => (
                  <option key={membership.tenant_id} value={membership.tenant_id}>机构范围 {index + 1}</option>
                ))}
              </select>
            </section>
          ) : null}

          <section className={styles.card} aria-labelledby="managed-account-create-title">
            <h2 id="managed-account-create-title">创建账号</h2>
            <p>选择校区后显示对应的账号、班级和学生。新账号将归入所选校区。</p>
            <form className={styles.form} onSubmit={(event) => void createAccount(event)}>
              <label htmlFor="managed-account-campus">所属校区</label>
              <select id="managed-account-campus" value={campusId} onChange={e=>void selectCampus(e.currentTarget.value)} required disabled={busy}>
                <option value="">请选择校区</option>
                {campuses?.campuses.filter(c=>c.tenant_id===tenantId).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label htmlFor="managed-account-username">登录用户名</label>
              <input id="managed-account-username" autoComplete="off" pattern="\s*\S.{4,}\S\s*" title="用户名至少 6 个字符" value={username} onChange={(event) => setUsername(event.currentTarget.value)} required />
              <label htmlFor="managed-account-display-name">显示姓名</label>
              <input id="managed-account-display-name" autoComplete="name" maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.currentTarget.value)} required />
              <label htmlFor="managed-account-role">角色</label>
              <select id="managed-account-role" disabled={!!roleFilter} value={role} onChange={(event) => setRole(event.currentTarget.value as ManagedRole)}>
                <option value="GUARDIAN">家长</option>
                <option value="STAFF">老师</option>
                <option value="INSTITUTION_ADMIN">机构管理员</option>
              </select>
              {role === "STAFF" ? <ClassChoices id="create-class" labels={Object.fromEntries((directory?.classes??[]).map(c=>[c.name,c.display_name??c.name]))} classes={directory?.classes.filter(c => c.status === "ACTIVE").map(c => c.name) ?? []} value={classRefs} disabled={busy} onChange={setClassRefs} /> : null}
              {role==="GUARDIAN"?<>
                <label htmlFor="managed-account-student">绑定学生</label>
                <select id="managed-account-student" value={studentId} onChange={e=>setStudentId(e.currentTarget.value)} required><option value="">请选择同校区学生</option>
                  {directory?.students.filter(s=>s.record_status==="ACTIVE").map(s=><option key={s.id} value={s.id}>{s.name} · {s.class_ref}</option>)}</select>
                <label htmlFor="managed-account-relation">与学生的关系（可自定义）</label><input id="managed-account-relation" value={relation} onChange={e=>setRelation(e.currentTarget.value)} maxLength={40} required />
                <label htmlFor="managed-account-phone">家长联系电话</label><input id="managed-account-phone" type="tel" value={phone} onChange={e=>setPhone(e.currentTarget.value)} maxLength={30} required />
                <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.currentTarget.checked)} required />我已核对学生与监护人关系，并已取得所需授权。</label>
              </>:null}
              <label htmlFor="managed-account-password">初始密码</label>
              <input id="managed-account-password" type="password" autoComplete="new-password" pattern="(?=.*[A-Za-z])(?=.*[0-9]).+" title="密码须包含英文字母和数字" value={password} onChange={(event) => setPassword(event.currentTarget.value)} required />
              <p className={styles.help}>用户名至少 6 个字符。密码须包含英文字母和数字。</p>
              <button className={styles.primary} type="submit" disabled={busy || !tenantId || !campusId || (role==="STAFF"&&!classRefs.length) || (role==="GUARDIAN"&&(!studentId||!confirmed))}>创建账号</button>
            </form>
          </section>

          {editDetail ? <section className={styles.card} aria-labelledby="managed-account-edit-title" data-account-editor>
            <h2 id="managed-account-edit-title" ref={editHeading} tabIndex={-1}>编辑账号 · {editDetail.username}</h2>
            <p>角色为{ROLE_LABEL[editDetail.role]}。保存后该账号需重新登录，历史业务记录保留。</p>
            <form className={styles.form} onSubmit={event => void saveEditor(event)}>
              <label htmlFor="edit-account-name">显示姓名</label><input id="edit-account-name" value={editName} maxLength={80} onChange={e => setEditName(e.currentTarget.value)} required disabled={editBusy} />
              <label htmlFor="edit-account-campus">所属校区</label><select id="edit-account-campus" value={editCampusId} disabled={editBusy || !editDetail.campus_change_allowed} onChange={e => { setEditCampusId(e.currentTarget.value); setEditClasses([]); }}>
                {editDetail.campus_choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {editDetail.role === "GUARDIAN" ? <p className={styles.help}>家长所属校区与学生绑定关联；如需调整，请通过学生名单和关系审核办理，此处不会迁移孩子或解除监护关系。</p> : null}
              {editDetail.role === "STAFF" ? <ClassChoices id="edit-class" labels={editDetail.campus_choices.find(c=>c.id===editCampusId)?.class_labels??{}} classes={editDetail.campus_choices.find(c => c.id === editCampusId)?.class_refs ?? []} value={editClasses} disabled={editBusy} onChange={setEditClasses} /> : null}
              <p className={styles.editNote} role={editMessage ? "alert" : "status"}>{editMessage}</p>
              <div className={styles.editActions}><button className={styles.primary} type="submit" disabled={editBusy || !editName.trim() || editDetail.role === "STAFF" && !editClasses.length}>保存修改</button><button className={styles.secondary} type="button" disabled={editBusy} onClick={() => { setEditDetail(undefined); setEditMessage(""); }}>取消编辑</button><button className={styles.secondary} type="button" disabled={editBusy} onClick={() => void openEditor(editDetail)}>重新读取资料</button></div>
            </form>
          </section> : null}

          <section className={styles.card} aria-labelledby="managed-account-list-title">
            <div className={styles.listHeader}>
              <div><h2 id="managed-account-list-title">当前校区账号</h2><p>显示当前授权范围内的账号；停用保留历史和审计记录。</p></div>
              <button className={styles.secondary} type="button" onClick={() => void selectTenant(tenantId)} disabled={busy || !tenantId}>刷新列表</button>
            </div>
            <p className={styles.mobileScrollHint}>在账号列表左右滑动，可查看角色、状态和操作。</p>
            {visibleRows.length ? (
              <div className={styles.tableScroll} data-managed-accounts-table>
                <table>
                  <caption className={styles.visuallyHidden}>当前授权范围内的机构账号</caption>
                  <thead><tr><th scope="col">用户名</th><th scope="col">显示姓名</th><th scope="col">角色</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr data-managed-account={row.actor_id} key={row.actor_id}>
                        <td>{row.username}</td><td>{row.display_name}</td><td>{ROLE_LABEL[row.role]}</td>
                        <td>{row.account_status === "ACTIVE" ? "正常" : row.account_status === "SUSPENDED" ? "已停用" : "不可用"}</td>
                        <td><div className={styles.rowActions}>
                          {row.actor_id !== account.actor_id && row.account_status !== "REVOKED" ? <button className={styles.secondary} type="button" onClick={() => void openEditor(row)} disabled={busy || editBusy}>编辑</button> : null}
                          {row.account_status === "ACTIVE" && row.actor_id !== account.actor_id ? (
                            <button className={styles.danger} type="button" onClick={() => void updateStatus(row, "SUSPENDED")} disabled={busy}>停用</button>
                          ) : row.account_status === "SUSPENDED" ? (
                            <button className={styles.secondary} type="button" onClick={() => void updateStatus(row, "ACTIVE")} disabled={busy}>恢复</button>
                          ) : row.actor_id === account.actor_id ? <span>当前账号</span> : <span>—</span>}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className={styles.empty} role="status">当前授权范围内暂无其他账号。</p>}
          </section>
        </>
      )}
    </section>
  );
}
