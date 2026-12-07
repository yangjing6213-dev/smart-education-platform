import Taro from "@tarojs/taro";
import { Button, Input, Text, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import { inviteSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import {
  parseDirectoryClassList,
  type DirectoryClassList,
  type DirectoryClassRow,
} from "../../../../packages/contracts/src/campus-directory";
export function ClassDirectory() {
  const [data, setData] = useState<DirectoryClassList>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取班级…"),
    [name, setName] = useState(""),
    [editing, setEditing] = useState<DirectoryClassRow>(),
    [query, setQuery] = useState("");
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
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      await inviteSession.postAuthenticated(
        "/admin/directory/classes" + (editing ? "/rename" : ""),
        editing
          ? { class_ref: editing.ref, name: name.trim(), version: editing.version }
          : { name: name.trim() },
      );
      await refresh();
      setEditing(undefined);
      setName("");
      setMessage("已保存，班级清单与名单已同步。");
    } catch {
      setMessage("未能保存，名称可能已使用或版本已更新，请刷新后重试。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="community-mini mini-workspace">
      <View className="mini-page-hero">
        <Text className="mini-title">班级清单</Text>
        <Text>创建班级，查看老师和在园人数，维护班级名称。</Text>
      </View>
      <Text className="mini-status">{message}</Text>
      <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
        刷新清单
      </Button>
      {data && (
        <>
          <Input
            className="mini-field"
            ariaLabel="查找班级"
            placeholder="班级或老师姓名"
            value={query}
            onInput={(e) => setQuery(e.detail.value)}
          />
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
                    setName(c.name);
                  }}
                >
                  编辑名称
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
              </View>
            ))}
          {!data.classes.length && <Text>当前校区暂无班级。</Text>}
          <View className="mini-community-row">
            <Text className="mini-section-title">{editing ? "修改班级名称" : "创建班级"}</Text>
            <Text>改名保留班级关联和历史记录；退园学生不计入在园人数。</Text>
            <Input
              className="mini-field"
              ariaLabel="班级名称"
              maxlength={80}
              value={name}
              disabled={busy}
              onInput={(e) => setName(e.detail.value)}
            />
            <Button
              className="mini-primary"
              disabled={busy || !name.trim()}
              onClick={() => void save()}
            >
              {editing ? "保存名称" : "创建班级"}
            </Button>
            {editing && (
              <Button
                disabled={busy}
                onClick={() => {
                  setEditing(undefined);
                  setName("");
                }}
              >
                取消
              </Button>
            )}
          </View>
        </>
      )}
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号与校区
      </Button>
    </View>
  );
}
