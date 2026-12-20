import { Button, Input, Text, View } from "@tarojs/components";
import { useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import type { InviteRole } from "../auth/invite-session";
import { selectedCampus } from "../campus/current-campus";
import { parseDirectoryPayload } from "../../../../packages/contracts/src/campus-directory";
import { findDirectoryPeople, type DirectoryPersonMatch } from "../../../../packages/contracts/src/directory-search";
import "./people-search.css";

const scopes = {
  ADMIN: { endpoint: "/admin/directory", label: "搜索老师、家长或学生" },
  STAFF: { endpoint: "/staff/directory", label: "搜索负责班级学生" },
  PARENT: { endpoint: "/parent/directory", label: "搜索已绑定孩子" },
} as const;

export function MiniPeopleSearch({ role }: { role: InviteRole }) {
  const inviteSession = useOrganizationPageSession();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [results, setResults] = useState<DirectoryPersonMatch[]>([]);
  const [selected, setSelected] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { generation.current += 1; }, []);

  function clearResults() {
    generation.current += 1;
    setStatus("");
    setResults([]);
    setSelected("");
  }

  useDidHide(() => { clearResults(); setQuery(""); });

  async function search() {
    const input = query.trim();
    if (!input) return;
    clearResults();
    const request = generation.current;
    const campus = selectedCampus();
    setStatus("正在查找…");
    try {
      const session = await inviteSession.restore();
      if (!hasRoleAccess(session, role)) throw new Error("当前账号无权查看此名单。");
      const directory = parseDirectoryPayload(await inviteSession.getAuthenticated(scopes[role].endpoint));
      if (request !== generation.current || campus !== selectedCampus()) return;
      if (!directory) throw new Error("暂时无法读取名单。");
      const matches = findDirectoryPeople(directory, input).filter((item) => role === "ADMIN" || item.role === "学生");
      setResults(matches.slice(0, 30));
      setStatus(matches.length > 30 ? "找到 " + matches.length + " 人，显示前 30 人。" : "找到 " + matches.length + " 人。");
    } catch (error) {
      if (request === generation.current && campus === selectedCampus()) {
        setStatus(error instanceof Error ? error.message : "暂时无法读取名单。");
      }
    }
  }

  return (
    <View className="mini-people-search">
      <View className="mini-people-search-form">
        <Input className="mini-field" cursorSpacing={role === "STAFF" ? 0 : 120} ariaLabel={scopes[role].label} placeholder={scopes[role].label} maxlength={80}
          value={query} confirmType="search" onConfirm={() => void search()}
          onInput={(event) => { clearResults(); setQuery(event.detail.value); }} />
        <Button type="default" disabled={!query.trim()} onClick={() => void search()}>搜索</Button>
      </View>
      {status && (
        <View className="mini-people-search-results">
          <View className="mini-people-search-form"><Text aria-live="polite">{status}</Text>
            <Button size="mini" onClick={clearResults}>清除结果</Button>
          </View>
          {results.map((result) => (
            <View key={result.key} className="mini-people-search-person">
              <Button type="default" onClick={() => setSelected((open) => open === result.key ? "" : result.key)}>
                {result.name} · {result.role}
              </Button>
              {selected === result.key && result.fields.map(([label, value]) => (
                <View key={label} className="mini-people-search-field"><Text>{label}</Text><Text>{value}</Text></View>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
