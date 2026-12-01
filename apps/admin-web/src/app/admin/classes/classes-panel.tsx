"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  parseDirectoryClassList,
  type DirectoryClassList,
  type DirectoryClassRow,
} from "../../../../../../packages/contracts/src/campus-directory";
const base = "/api/admin/directory/classes";
async function request(path = "", body?: unknown) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    cache: "no-store",
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    throw new Error("网络连接中断，请检查网络后重试。");
  });
  const v: unknown = await r.json().catch(() => null);
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? "登录已失效，请重新登录。"
        : r.status === 403
          ? "当前账号无权管理此校区。"
          : r.status === 409
            ? "班级已更新或名称已被使用，请刷新后重试。"
            : "暂时无法读取班级，请稍后重试。",
    );
  return v && typeof v === "object" && "data" in v ? v.data : undefined;
}
export function ClassesPanel() {
  const [data, setData] = useState<DirectoryClassList>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取班级…"),
    [query, setQuery] = useState(""),
    [editing, setEditing] = useState<DirectoryClassRow>(),
    [name, setName] = useState("");
  async function refresh() {
    const parsed = parseDirectoryClassList(await request());
    if (!parsed) throw new Error("班级资料格式不正确，请稍后重试。");
    setData(parsed);
    return parsed;
  }
  async function load() {
    setBusy(true);
    try {
      await refresh();
      setMessage("班级清单已更新。");
    } catch (e) {
      setData(undefined);
      setMessage(e instanceof Error ? e.message : "班级读取失败。");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>, rename = false) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      await request(
        rename ? "/rename" : "",
        rename
          ? { class_ref: editing!.ref, name: name.trim(), version: editing!.version }
          : { name: String(new FormData(form).get("name") ?? "").trim() },
      );
      await refresh();
      setEditing(undefined);
      setName("");
      form.reset();
      setMessage(
        rename ? "班级名称已保存，相关名单已同步。" : "班级已创建，可在账号管理中分配老师。",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "保存未完成，请重试。");
    } finally {
      setBusy(false);
    }
  }
  const rows =
    data?.classes.filter(
      (c) =>
        !query.trim() ||
        [c.name, ...c.teachers.map((t) => t.name)].some((v) =>
          v.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    ) ?? [];
  return (
    <section
      className="workspace-card class-directory"
      aria-busy={busy}
      data-class-list-state={data ? "READY" : busy ? "LOADING" : "ERROR"}
    >
      <div className="workspace-card-heading">
        <div>
          <h2>当前校区的班级</h2>
          <p>在园人数包含正常与请假学生，退园学生保留在历史名单。</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy}>
          刷新清单
        </button>
      </div>
      <p role="status" aria-live="polite">
        {message}
      </p>
      <div className="workspace-toolbar">
        <label>
          查找班级或老师
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入班级或老师姓名"
          />
        </label>
        <details className="class-create">
          <summary>创建班级</summary>
          <form onSubmit={(e) => void save(e)}>
            <label>
              班级名称
              <input name="name" required maxLength={80} disabled={busy} />
            </label>
            <button type="submit" className="workspace-primary" disabled={busy}>
              创建班级
            </button>
          </form>
        </details>
      </div>
      {data && (
        <>
          <div className="workspace-table-scroll">
            <table className="workspace-table">
              <caption className="visually-hidden">班级、校区、负责老师和人数</caption>
              <thead>
                <tr>
                  <th scope="col">班级名称</th>
                  <th scope="col">所属校区</th>
                  <th scope="col">负责老师</th>
                  <th scope="col">在园人数</th>
                  <th scope="col">状态人数</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.ref} data-class-ref={c.ref}>
                    <th scope="row" data-label="班级名称">
                      {c.name}
                    </th>
                    <td data-label="所属校区">{data.campus.name}</td>
                    <td data-label="负责老师">
                      {c.teachers.map((t) => t.name).join("、") || "待分配老师"}
                    </td>
                    <td data-label="在园人数">{c.students} 人</td>
                    <td data-label="状态人数">
                      正常 {c.normal} · 请假 {c.on_leave}
                      <br />
                      退园 {c.withdrawn}
                    </td>
                    <td data-label="操作">
                      <div className="workspace-actions">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditing(c);
                            setName(c.name);
                          }}
                        >
                          编辑名称
                        </button>
                        <a href={"/admin/campus-people?class=" + encodeURIComponent(c.ref)}>
                          查看名单
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <p className="workspace-empty">
              {query ? "没有符合条件的班级。" : "当前校区暂无班级，可先创建班级。"}
            </p>
          )}
        </>
      )}
      {editing && (
        <form
          className="workspace-edit-form"
          onSubmit={(e) => void save(e, true)}
          aria-label="修改班级名称"
        >
          <h2>修改班级名称</h2>
          <p>修改当前显示名称，班级关联与历史记录保留。</p>
          <label>
            班级名称
            <input
              autoFocus
              required
              maxLength={80}
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="workspace-actions">
            <button type="submit" className="workspace-primary" disabled={busy}>
              保存名称
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(undefined)}>
              取消
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
