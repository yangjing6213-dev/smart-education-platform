import Taro from "@tarojs/taro";
import { Button, Input, Text, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import {
  parseDirectoryClassList,
  type DirectoryClassList,
  type DirectoryClassRow,
} from "../../../../packages/contracts/src/campus-directory";
export function ClassDirectory() {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<DirectoryClassList>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取班级…"),
    [name, setName] = useState(""),
    [editing, setEditing] = useState<DirectoryClassRow>(),
    [query, setQuery] = useState(""),
    [creating, setCreating] = useState(false),
    [teachers, setTeachers] = useState<string[]>([]);
  async function refresh() {
    const session = await inviteSession.restore();
    if (!hasRoleAccess(session, "ADMIN")) throw new Error("当前账号无权管理班级。");
    const parsed = parseDirectoryClassList(
      await inviteSession.getAuthenticated("/admin/directory/classes"),
    );
    if (!parsed) throw new Error("班级资料格式不正确。");
    setData(parsed);
  }
  async function load() {
    setBusy(true);
    try {
      await refresh();
      setEditing(undefined);
      setName("");
      setTeachers([]);
      setMessage("班级清单已更新。");
    } catch {
      setData(undefined);
      setMessage("暂时无法读取班级，请确认登录和校区后重试。");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function save() {
    if (busy || !data || !name.trim()) return;
    setBusy(true);
    try {
      const assignment = data.teacher_choices && (!editing || editing.assignment_revision)
        ? { teacher_actor_ids: teachers }
        : {};
      await inviteSession.postAuthenticated(
        "/admin/directory/classes" + (editing ? "/rename" : ""),
        editing
          ? { class_ref: editing.ref, name: name.trim(), version: editing.version, assignment_revision: editing.assignment_revision, ...assignment }
          : { name: name.trim(), ...(data.teacher_choices ? { campus_id: data.campus.id } : {}), ...assignment },
      );
      await refresh();
      setEditing(undefined);
      setName("");
      setTeachers([]);
      setCreating(false);
      setMessage("已保存，班级清单与名单已同步。");
    } catch {
      setMessage("未能保存，名称可能已使用或记录已更新，请刷新后重试。");
    } finally {
      setBusy(false);
    }
  }
  async function archive(row: DirectoryClassRow) {
    if (busy || !data || row.withdrawn) return;
    setBusy(true);
    try {
      const confirm = await Taro.showModal({ title: "删除班级", content: "该班将从当前清单移除，历史记录保留。" });
      if (!confirm.confirm) return;
      const result = await inviteSession.postAuthenticated("/admin/directory/classes/archive", {
        class_ref: row.ref, campus_id: data.campus.id, version: row.version,
      }) as { saved?: boolean } | null;
      if (result?.saved !== true) throw new Error();
      await refresh();
      setEditing(undefined);
      setMessage("班级已归档。");
    } catch { setMessage("请核对班级是否还有学生、退园档案或负责老师，再刷新清单。"); }
    finally { setBusy(false); }
  }
  return (
    <View className="community-mini mini-workspace">
      <View className="mini-page-hero">
        <Text className="mini-title">班级清单</Text>
        <Text>创建班级，分配负责老师，查看在园人数。</Text>
      </View>
      <Text className="mini-status">{message}</Text>
      <View className="mini-action-grid">
        {data && <Button className="mini-primary mini-create" disabled={busy} onClick={() => {
          setEditing(undefined);
          setName("");
          setTeachers([]);
          setCreating(!creating || !!editing);
        }}>创建班级</Button>}
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>刷新清单</Button>
      </View>
      {data && (
        <>
          <Input
            className="mini-field"
            ariaLabel="查找班级"
            placeholder="班级或老师姓名"
            value={query}
            onInput={(e) => setQuery(e.detail.value)}
          />
          {(creating || editing) && (
          <View className="mini-community-row">
            <Text className="mini-section-title">{editing ? "编辑班级" : "创建班级"}</Text>
            <Text>在当前校区选择负责老师。班级权限将随保存更新。</Text>
            <Input
              className="mini-field"
              ariaLabel="班级名称"
              maxlength={80}
              value={name}
              disabled={busy}
              onInput={(e) => setName(e.detail.value)}
            />
            {data.teacher_choices && (!editing || editing.assignment_revision) && <View>
              <Text>负责老师（可多选）</Text>
              {data.teacher_choices.map((teacher) => <Button key={teacher.actor_id} size="mini" disabled={busy} ariaLabel={(teachers.includes(teacher.actor_id) ? "已选择 " : "选择 ") + teacher.name} onClick={() => setTeachers((current) => current.includes(teacher.actor_id) ? current.filter((id) => id !== teacher.actor_id) : [...current, teacher.actor_id])}>{teachers.includes(teacher.actor_id) ? "已选 · " : ""}{teacher.name}</Button>)}
              {data.teacher_choices.length === 0 && <Text>当前校区暂无可分配的老师。</Text>}
            </View>}
            <Button
              className="mini-primary"
              disabled={busy || !name.trim()}
              onClick={() => void save()}
            >
              {editing ? "保存班级" : "确认创建"}
            </Button>
            {(
              <Button
                disabled={busy}
                onClick={() => {
                  setCreating(false);
                  setEditing(undefined);
                  setName("");
                  setTeachers([]);
                }}
              >
                取消
              </Button>
            )}
          </View>
          )}
          {data.classes
            .filter(
              (c) =>
                !query.trim() ||
                [c.name, ...c.teachers.map((t) => t.name)].some((v) => v.includes(query.trim())),
            )
            .map((c) => (
              <View className="mini-community-row" key={c.ref}>
                <Text className="mini-section-title">{c.name}</Text>
                <Text>校区：{data.campus.name}</Text>
                <Text>负责老师：{c.teachers.map((t) => t.name).join("、") || "待分配老师"}</Text>
                <Text>
                  在园 {c.students} 人 · 正常 {c.normal} · 请假 {c.on_leave} · 退园 {c.withdrawn}
                </Text>
                <Button
                  disabled={busy}
                  onClick={() => {
                    setEditing(c);
                    setCreating(false);
                    setName(c.name);
                    setTeachers(c.teachers.map((teacher) => teacher.actor_id));
                  }}
                >
                  编辑班级
                </Button>
                <Button
                  onClick={() =>
                    void Taro.navigateTo({
                      url: "/pages/admin/campus-people/index?class=" + encodeURIComponent(c.ref),
                    })
                  }
                >
                  查看名单
                </Button>
                {c.withdrawn > 0 && <Text>有 {c.withdrawn} 份退园档案，暂不能删除该班。</Text>}
                      {c.students === 0 && c.withdrawn === 0 && c.teachers.length === 0 && <Button className="mini-danger" disabled={busy}
                  onClick={() => void archive(c)}>删除班级</Button>}
              </View>
            ))}
          {!data.classes.length && <Text>当前校区暂无班级。</Text>}
        </>
      )}
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号与校区
      </Button>
    </View>
  );
}
