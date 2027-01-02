import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { directoryUuid } from "../../../../packages/contracts/src/campus-directory";
import type { InviteSessionSnapshot } from "../auth/invite-session";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { selectedCampus } from "../campus/current-campus";

type Role = "parent" | "staff" | "admin";
type Message = { id: string; kind: string; target?: string; title: string; at: string };
type Scope = {
  snapshot: InviteSessionSnapshot;
  role: Role;
  campus?: string;
  resolvedCampus?: string;
  serverScope?: string;
};
type Response = { messages: Message[]; more: boolean; role: Role; scope: string; campusId: string };
type Batch = { messages: Message[]; more: boolean; owner: Scope };
function isMessage(value: unknown): value is Message {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Message>;
  return (
    typeof row.id === "string" &&
    row.id.length > 0 &&
    typeof row.kind === "string" &&
    (row.target === undefined || (row.kind === "homework" && directoryUuid(row.target))) &&
    typeof row.title === "string" &&
    !!row.title.trim() &&
    typeof row.at === "string" &&
    Number.isFinite(Date.parse(row.at))
  );
}
const destinations: Record<Role, Record<string, string>> = {
  parent: {
    homework: "/trail/homework",
    monthly: "/pages/parent/child-monthly/index",
    leave: "/pages/parent/leave/index",
    care: "/pages/parent/care-record/index",
    health: "/pages/parent/health-notices/index",
  },
  staff: {
    attendance: "/pages/staff/attendance/index",
    teacherLeave: "/pages/staff/attendance/index?leave=1",
    supply: "/pages/staff/supplies/index",
    leave: "/pages/staff/leave/index",
    homework: "/trail/homework",
  },
  admin: { homework: "/trail/homework", supply: "/pages/admin/supplies/index" },
};
export function OperationInbox({ role, compact = false }: { role: Role; compact?: boolean }) {
  const session = useOrganizationPageSession();
  const snapshot = session.snapshot;
  const [loaded, setBatch] = useState<Batch>();
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(!compact);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const visible = useRef(false);
  const scope = useRef<Scope>();
  const previous = useRef<number[]>([]);
  const offsetShown = useRef(0);
  const loading = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval>>();
  function current(owner?: Scope): owner is Scope {
    return (
      !!owner &&
      owner.snapshot === session.snapshot &&
      owner.campus === selectedCampus() &&
      owner.role === role
    );
  }
  function resetPage() {
    setBatch(undefined);
    setPage(0);
    previous.current = [];
    offsetShown.current = 0;
  }
  async function load(offset = 0, background = false) {
    if (!visible.current) return;
    const id = ++run.current;
    const changed = !current(scope.current);
    if (changed || !scope.current) {
      scope.current = { snapshot: session.snapshot, campus: selectedCampus(), role };
      resetPage();
      setExpanded(!compact);
      offset = 0;
    }
    const owner = scope.current;
    loading.current = true;
    if (!background || changed) {
      setBatch(undefined);
      setError("");
      setBusy(true);
    }
    try {
      if (
        !hasRoleAccess(
          owner.snapshot,
          role === "parent" ? "PARENT" : role === "staff" ? "STAFF" : "ADMIN",
        )
      ) {
        resetPage();
        return;
      }
      const result = (await session.postAuthenticated("/growth-trail/feed", {
        inbox: "operations",
        includeCampus: true,
        offset,
      })) as Partial<Response> | null;
      if (!visible.current || id !== run.current || !current(owner)) return;
      if (
        !result ||
        result.role !== role ||
        !directoryUuid(result.campusId) ||
        (owner.campus !== undefined && result.campusId !== owner.campus) ||
        (owner.resolvedCampus !== undefined && result.campusId !== owner.resolvedCampus) ||
        typeof result.scope !== "string" ||
        !/^[a-f0-9]{32}$/u.test(result.scope) ||
        (owner.serverScope !== undefined && result.scope !== owner.serverScope) ||
        !Array.isArray(result.messages) ||
        !result.messages.every(isMessage) ||
        typeof result.more !== "boolean" ||
        (result.more && !result.messages.length)
      )
        throw new Error();
      owner.serverScope = result.scope;
      owner.resolvedCampus = result.campusId;
      setBatch({ messages: result.messages, more: result.more, owner });
      setPage(offset);
      offsetShown.current = offset;
      setError("");
    } catch {
      if (visible.current && run.current === id) {
        resetPage();
        setError("暂时无法读取消息，请重新读取。");
      }
    } finally {
      if (visible.current && run.current === id) {
        loading.current = false;
        setBusy(false);
      }
    }
  }
  function show() {
    if (visible.current) return;
    visible.current = true;
    previous.current = [];
    offsetShown.current = 0;
    setExpanded(!compact);
    void load();
    timer.current = setInterval(() => {
      if (!loading.current && (offsetShown.current === 0 || !current(scope.current)))
        void load(0, true);
    }, 60000);
  }
  function hide() {
    visible.current = false;
    run.current++;
    scope.current = undefined;
    loading.current = false;
    if (timer.current !== undefined) clearInterval(timer.current);
    timer.current = undefined;
    setBatch(undefined);
    setPage(0);
    setError("");
  }
  useEffect(() => {
    show();
    return hide;
  }, [role]);
  useEffect(() => {
    if (visible.current && snapshot.status === "READY" && scope.current?.snapshot !== snapshot)
      void load();
  }, [snapshot]);
  useDidShow(show);
  useDidHide(hide);
  const batch = loaded && current(loaded.owner) ? loaded : undefined;
  const rows = batch?.messages ?? [];
  return (
    <View className="mini-leave">
      <Text className="mini-section-title">
        {role === "parent" && compact ? "学园消息" : "站内消息"}
      </Text>
      {busy && <Text className="mini-status">正在读取消息…</Text>}
      {error && (
        <Text className="mini-status" aria-live="polite">
          {error}
        </Text>
      )}
      {!busy && !error && batch && !rows.length && <Text className="mini-status">暂无消息。</Text>}
      {(expanded ? rows : rows.slice(0, 3)).map((row) => (
        <View className="mini-community-row" key={row.id}>
          <Text>{row.title}</Text>
          <Text className="mini-status">
            {new Date(Date.parse(row.at) + 28800000).toISOString().slice(0, 16).replace("T", " ")}
            （北京时间）
          </Text>
          {!!destinations[role][row.kind] && (
            <Button
              size="mini"
              onClick={() => {
                if (visible.current && current(batch?.owner))
                  void Taro.navigateTo({
                      url: destinations[role][row.kind]! +
                        (row.kind === "homework" && row.target ? "?id=" + row.target + (row.title.startsWith("作业批阅") ? "&receipt="+encodeURIComponent(row.id):"") : ""),
                    });
              }}
            >
              查看相关记录
            </Button>
          )}
        </View>
      ))}
      {!expanded && (rows.length > 3 || batch?.more) && (
        <Button size="mini" className="mini-centered-action" onClick={() => setExpanded(true)}>
          展开更多消息
        </Button>
      )}
      {expanded && batch && page > 0 && (
        <Button size="mini" disabled={busy} onClick={() => void load(previous.current.pop() ?? 0)}>
          上一页
        </Button>
      )}
      {expanded && batch?.more && (
        <Button
          size="mini"
          disabled={busy}
          onClick={() => {
            previous.current.push(page);
            void load(page + rows.length);
          }}
        >
          下一页
        </Button>
      )}
      {(role !== "parent" || error) && (
      <Button
        className="mini-refresh-button"
        size="mini"
        disabled={busy}
        onClick={() => {
          previous.current = [];
          void load();
        }}
      >
        {role === "parent" ? "重试" : "刷新消息"}
      </Button>
      )}
    </View>
  );
}
