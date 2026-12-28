"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { parseManagedAccountEditDetail, parseManagedAccountEditReceipt, type ManagedAccountEditDetail } from "../../../../../../packages/contracts/src/managed-account-edit";
import { type GuardianReview, guardianReview, directoryClassLabel, parseCampusCatalog,parseDirectoryPayload,type CampusCatalog,type DirectoryPayload } from "../../../../../../packages/contracts/src/campus-directory";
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
  if (code === "CANNOT_DISABLE_SELF") return "不能停用或删除当前登录的管理员账号。";
  if (code === "LAST_ADMIN_REQUIRED") return "机构至少需要保留一名可用管理员。";
  if (code === "ACCOUNT_SCOPE_CONFLICT") return "该账号关联多个机构或校区，不能在当前范围直接修改或停用。";
  if (code === "USERNAME_UNAVAILABLE") return "这个用户名已被使用，请换一个用户名。";
  if (code === "GUARDIAN_REVIEW_REQUIRED") return "学生或监护人资料已变化，请刷新名单后重新核对。";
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

const ACCOUNT_ROLES: readonly ManagedRole[] = ["STAFF", "GUARDIAN", "INSTITUTION_ADMIN"];

export function ManagedAccountsPanel() {
  const [account, setAccount] = useState<Account | null>(null);
  const [tenantId, setTenantId] = useState("");
  const [campuses,setCampuses]=useState<CampusCatalog>();
  const [directory,setDirectory]=useState<DirectoryPayload>();
  const [campusId,setCampusId]=useState("");
  const [studentId,setStudentId]=useState("");
  const [relation,setRelation]=useState("");
  const [phone,setPhone]=useState("");
  const [review,setReview] = useState<GuardianReview>();
  const [rows, setRows] = useState<ManagedAccount[]>([]);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<ManagedRole>("GUARDIAN");
  const [password, setPassword] = useState("");
  const [staffStartDate, setStaffStartDate] = useState("");
  const [createError, setCreateError] = useState("");
  const [message, setMessage] = useState("正在读取账号和机构范围…");
  const [busy, setBusy] = useState(false);
  const [editDetail, setEditDetail] = useState<ManagedAccountEditDetail>();
  const [editName, setEditName] = useState("");
  const [editCampusId, setEditCampusId] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editMessage, setEditMessage] = useState("");
  const chosen = directory?.students.find(s => s.id === studentId && s.record_status === "ACTIVE");
  const editHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (editDetail) editHeading.current?.focus(); }, [editDetail]);
  const manageableMemberships = useMemo(
    () => account?.memberships.filter((item) =>
      item.status === "ACTIVE" && item.capabilities.includes("memberships:manage")) ?? [],
    [account],
  );

  const childrenByGuardian = new Map<string, string[]>();
  if (directory) {
    for (const student of directory.students) {
      const label = student.name + "（" + directoryClassLabel(directory, student.class_ref) + "）";
      for (const guardian of student.bound_guardians) {
        childrenByGuardian.set(guardian.actor_id, [...(childrenByGuardian.get(guardian.actor_id) ?? []), label]);
      }
    }
  }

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
      if (!manageable.length) {
        setRows([]);
        setTenantId("");
        setMessage("当前账号没有机构账号管理权限。");
        return;
      }
      const catalog=parseCampusCatalog(await request("identity/campuses","GET"));
      const roster=parseDirectoryPayload(await request("directory","GET"));
      if(!catalog||!roster||catalog.selected_id!==roster.campus.id)throw new Error("请先选择有权管理的校区。");
      setCampuses(catalog);setDirectory(roster);setCampusId(catalog.selected_id);setStudentId("");setReview(undefined);
      if (!manageable.some((member) => member.tenant_id === roster.campus.tenant_id)) throw new Error("没有管理当前校区的权限。");
      setTenantId(roster.campus.tenant_id);
      await loadRows(roster.campus.tenant_id);
      setMessage("账号列表已加载。账号范围由登录身份和机构成员关系确定。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号服务暂时无法连接。");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void loadAccount(); }, []);

  async function selectCampus(id: string) {
    if (busy || !id || id === campusId || !campuses?.campuses.some(c => c.id === id)) return;
    setBusy(true);
    setMessage("正在切换校区并重新读取账号名单…");
    setCreateError("");
    setDirectory(undefined);setRows([]);setStudentId("");setRelation("");setPhone("");setReview(undefined);setPassword("");
    try {
      await switchWebsiteCampus(true, id);
      window.location.reload();
    } catch (error) {
      await loadAccount();
      setMessage(error instanceof Error ? error.message : "校区切换未完成，请重试。");
      setBusy(false);
    }
  }

  function showCreateValidation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>("input:invalid, select:invalid");
    if (!input || event.target !== input) return;
    const label = input.labels?.[0]?.textContent?.trim();
    setCreateError(input.validity.patternMismatch && input.title ? input.title : label ? "请填写" + label + "。" : "请补全账号资料。");
    input.focus();
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !tenantId || !campusId || !directory || campusId!==directory.campus.id) return;
    if (role === "GUARDIAN" && (!review || !chosen || !phone.trim() || !relation.trim())) {
      setCreateError("请先核对当前学生与监护人资料。"); return;
    }
    setCreateError("");
    setBusy(true);
    let created = false;
    try {
      const value = await request(
        `identity/managed-accounts?tenant_id=${encodeURIComponent(tenantId)}`,
        "POST",
        { username: username.trim(), display_name: displayName.trim(), role, password,campus_id:campusId,
          ...(role === "STAFF" && staffStartDate ? { staff_start_date: staffStartDate } : {}),
          ...(role==="GUARDIAN"?{guardian:{student_id:studentId,relation:relation.trim(),phone:phone.trim(),confirmed:true,review}}:{}) },
      );
      if (!isManagedAccount(value)) throw new Error("创建结果暂时无法确认，请刷新列表核对。");
      created = true;
      setUsername("");
      setDisplayName("");
      setStaffStartDate("");
      setPassword("");setStudentId("");setRelation("");setPhone("");setReview(undefined);
      if (role === "GUARDIAN") {
        const roster = parseDirectoryPayload(await request("directory", "GET"));
        const child = roster?.students.find(student => student.id === studentId);
        if (!roster || roster.campus.tenant_id !== tenantId || roster.campus.id !== campusId
          || !child?.bound_guardians.some(guardian => guardian.actor_id === value.actor_id)) {
          throw new Error("关联结果待核对");
        }
        setDirectory(roster);
      }
      await loadRows(tenantId);
      setMessage("账号已创建。初始密码不会显示在列表中。");
    } catch (error) {
      setCreateError(created
        ? (role === "GUARDIAN" ? "家长账号已创建，名单未更新。请刷新列表核对绑定学生，请勿重复创建。" : "账号已创建，请刷新列表查看。")
        : error instanceof Error ? error.message : "账号创建未能完成。");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(row: ManagedAccount, status: "ACTIVE" | "SUSPENDED" | "REVOKED") {
    if (!tenantId) return;
    if (status === "REVOKED" && !window.confirm("确定删除「" + row.display_name + "」的登录账号？此操作撤销账号登录，历史业务记录保留。")) return;
    setBusy(true);
    try {
      await request(
        `identity/managed-accounts/${encodeURIComponent(row.actor_id)}/status?tenant_id=${encodeURIComponent(tenantId)}`,
        "PATCH",
        { status },
      );
      await loadRows(tenantId);
      setMessage(status === "REVOKED" ? "账号已删除，历史业务记录已保留。" : status === "SUSPENDED" ? "账号已停用，历史记录已保留。" : "账号已恢复，可以重新登录。");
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
      setEditDetail(detail); setEditName(detail.display_name); setEditCampusId(detail.campus_id);
    } catch (e) { setMessage(e instanceof Error ? e.message : "暂时无法读取账号编辑资料。"); }
    finally { setEditBusy(false); }
  }

  async function saveEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editDetail || !tenantId || editBusy) return;
    setEditBusy(true); setEditMessage(""); let saved = false;
    try {
      const value = await request(`identity/managed-accounts/${encodeURIComponent(editDetail.actor_id)}?tenant_id=${encodeURIComponent(tenantId)}`, "PATCH", { display_name: editName.trim(), campus_id: editCampusId, revision: editDetail.revision });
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
        <h1 id="managed-accounts-title">账号管理</h1>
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
          <section className={styles.card} aria-labelledby="managed-account-list-title">
            <div className={styles.listHeader}>
              <div><h2 id="managed-account-list-title">当前校区账号</h2><p>显示当前授权范围内的账号；停用保留历史和审计记录。</p></div>
              <button className={styles.secondary} type="button" onClick={() => void loadAccount()} disabled={busy || !tenantId}>刷新列表</button>
            </div>
            <p className={styles.mobileScrollHint}>在账号列表左右滑动，可查看角色、状态和操作。</p>
            {rows.length ? ACCOUNT_ROLES.map((groupRole) => {
              const groupRows = rows.filter((row) => row.role === groupRole);
              return <section className={styles.accountRole} key={groupRole} aria-label={ROLE_LABEL[groupRole]}>
                <h3>{ROLE_LABEL[groupRole]}（{groupRows.length}）</h3>
                {groupRows.length ? <div className={styles.tableScroll} data-managed-accounts-table>
                <table>
                  <caption className={styles.visuallyHidden}>当前授权范围内的机构账号</caption>
                  <thead><tr><th scope="col">用户名</th><th scope="col">显示姓名</th>{groupRole === "GUARDIAN" && <th scope="col">绑定学生</th>}<th scope="col">状态</th><th scope="col">操作</th></tr></thead>
                  <tbody>
                    {groupRows.map((row) => (
                      <tr data-managed-account={row.actor_id} key={row.actor_id}>
                        <td>{row.username}</td><td>{row.display_name}</td>{groupRole === "GUARDIAN" && <td className={styles.studentNames}>{childrenByGuardian.get(row.actor_id)?.join("、") || "尚未绑定"}</td>}
                        <td>{row.account_status === "ACTIVE" ? "正常" : row.account_status === "SUSPENDED" ? "已停用" : "不可用"}</td>
                        <td><div className={styles.rowActions}>
                          {row.actor_id !== account.actor_id && row.account_status !== "REVOKED" ? <button className={styles.secondary} type="button" onClick={() => void openEditor(row)} disabled={busy || editBusy}>编辑</button> : null}
                          {row.account_status === "ACTIVE" && row.actor_id !== account.actor_id ? (
                            <button data-action-kind="danger" className={styles.danger} type="button" onClick={() => void updateStatus(row, "SUSPENDED")} disabled={busy}>停用</button>
                          ) : row.account_status === "SUSPENDED" ? (
                            <button className={styles.secondary} type="button" onClick={() => void updateStatus(row, "ACTIVE")} disabled={busy}>恢复</button>
                          ) : row.actor_id === account.actor_id ? <span>当前账号</span> : <span>—</span>}
                          {row.actor_id !== account.actor_id && row.account_status !== "REVOKED" && (
                            <button data-action-kind="danger" className={styles.danger} type="button" onClick={() => void updateStatus(row, "REVOKED")} disabled={busy || editBusy}>删除</button>
                          )}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div> : <p>当前校区暂无此角色账号。</p>}
              </section>;
            }) : <p className={styles.empty} role="status">当前授权范围内暂无其他账号。</p>}
          </section>

          {editDetail ? <section className={styles.card} aria-labelledby="managed-account-edit-title" data-account-editor>
            <h2 id="managed-account-edit-title" ref={editHeading} tabIndex={-1}>编辑账号 · {editDetail.username}</h2>
            <p>角色为{ROLE_LABEL[editDetail.role]}。保存后该账号需重新登录，历史业务记录保留。</p>
            <form className={styles.form} onSubmit={event => void saveEditor(event)}>
              <label htmlFor="edit-account-name">显示姓名</label><input id="edit-account-name" value={editName} maxLength={80} onChange={e => setEditName(e.currentTarget.value)} required disabled={editBusy} />
              <label htmlFor="edit-account-campus">所属校区</label><select id="edit-account-campus" value={editCampusId} disabled={editBusy || !editDetail.campus_change_allowed} onChange={e => setEditCampusId(e.currentTarget.value)}>
                {editDetail.campus_choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {editDetail.role === "GUARDIAN" ? <p className={styles.help}>家长所属校区与学生绑定关联；如需调整，请通过学生名单和关系审核办理，此处不会迁移孩子或解除监护关系。</p> : null}
              {editDetail.role === "STAFF" && <p className={styles.help}>{editCampusId === editDetail.campus_id ? "负责班级在班级清单调整。" : "老师转到新校区后，请到该校区的班级清单分配班级。"}</p>}
              <p className={styles.editNote} role={editMessage ? "alert" : "status"}>{editMessage}</p>
              <div className={styles.editActions}><button className={styles.primary} type="submit" disabled={editBusy || !editName.trim()}>保存修改</button><button className={styles.secondary} type="button" disabled={editBusy} onClick={() => { setEditDetail(undefined); setEditMessage(""); }}>取消编辑</button><button className={styles.secondary} type="button" disabled={editBusy} onClick={() => void openEditor(editDetail)}>重新读取资料</button></div>
            </form>
          </section> : null}

          <section className={styles.card} aria-labelledby="managed-account-create-title">
            <h2 id="managed-account-create-title">创建账号</h2>
            <p>新账号归入所选校区。老师的负责班级在「班级清单」设置。</p>
            <form className={styles.form} onSubmit={(event) => void createAccount(event)}
              onInvalid={showCreateValidation} onChange={() => { if (createError) setCreateError(""); }}>
              <label htmlFor="managed-account-campus">所属校区</label>
              <select id="managed-account-campus" value={campusId} onChange={e=>void selectCampus(e.currentTarget.value)} required disabled={busy}>
                <option value="">请选择校区</option>
                {campuses?.campuses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label htmlFor="managed-account-username">登录用户名</label>
              <input id="managed-account-username" autoComplete="off" pattern="\s*\S.{4,}\S\s*" title="用户名至少 6 个字符" value={username} onChange={(event) => { setReview(undefined); setUsername(event.currentTarget.value); }} required />
              <label htmlFor="managed-account-display-name">显示姓名</label>
              <input id="managed-account-display-name" autoComplete="name" maxLength={80} value={displayName} onChange={(event) => { setReview(undefined); setDisplayName(event.currentTarget.value); }} required />
              <label htmlFor="managed-account-role">角色</label>
              <select id="managed-account-role" value={role} onChange={(event) => { setReview(undefined); setRole(event.currentTarget.value as ManagedRole); }}>
                <option value="GUARDIAN">家长</option>
                <option value="STAFF">老师</option>
                <option value="INSTITUTION_ADMIN">机构管理员</option>
              </select>
              {role === "STAFF" && <>
                <label htmlFor="managed-account-staff-start">上岗日期（选填）</label>
                <input id="managed-account-staff-start" type="date" min="1900-01-01" max="2099-12-31"
                  value={staffStartDate} onChange={event => setStaffStartDate(event.currentTarget.value)} />
              </>}
              {role==="GUARDIAN"?<>
                <label htmlFor="managed-account-student">绑定学生</label>
                <select id="managed-account-student" value={studentId} onChange={e=> { setReview(undefined); setStudentId(e.currentTarget.value); }} required><option value="">请选择同校区学生</option>
                  {directory?.students.filter(s=>s.record_status==="ACTIVE").map(s=><option key={s.id} value={s.id}>{s.name} · {directoryClassLabel(directory, s.class_ref)} · {s.id.slice(-6)}</option>)}</select>
                <label htmlFor="managed-account-relation">与学生的关系（可自定义）</label><input id="managed-account-relation" value={relation} onChange={e=> { setReview(undefined); setRelation(e.currentTarget.value); }} maxLength={40} required />
                <label htmlFor="managed-account-phone">家长联系电话</label><input id="managed-account-phone" type="tel" value={phone} onChange={e=> { setReview(undefined); setPhone(e.currentTarget.value); }} maxLength={30} required />
                {directory && chosen && <p aria-live="polite">请核对：{directory.campus.name} · {chosen.name} · {directoryClassLabel(directory, chosen.class_ref)} · {chosen.id.slice(-6)}，监护人 {displayName || "未填写"}（{relation || "未填写"}），电话 {phone || "未填写"}</p>}
                <label><input type="checkbox" disabled={!chosen || !username.trim() || !displayName.trim() || !phone.trim() || !relation.trim()} checked={!!review} onChange={e=>setReview(e.currentTarget.checked && chosen ? guardianReview(chosen, campusId, username, displayName, phone, relation) : undefined)} required />我已核对学生与监护人关系，并已取得所需授权。</label>
              </>:null}
              <label htmlFor="managed-account-password">初始密码</label>
              <input id="managed-account-password" type="password" autoComplete="new-password" pattern="(?=.*[A-Za-z])(?=.*[0-9]).+" title="密码须包含英文字母和数字" value={password} onChange={(event) => setPassword(event.currentTarget.value)} required />
              <p className={styles.help}>用户名至少 6 个字符。密码须包含英文字母和数字。</p>
              <div className={styles.createActions}>
                <button data-action-kind="create" className={styles.primary} type="submit"
                  aria-describedby={createError ? "managed-account-create-error" : undefined}
                  disabled={busy || !tenantId || !campusId || (role==="GUARDIAN"&&(!studentId||!review))}>创建账号</button>
                {createError && <span className={styles.createError} id="managed-account-create-error" role="alert">{createError}</span>}
              </div>
            </form>
          </section>
        </>
      )}
    </section>
  );
}
