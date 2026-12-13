"use client";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import {
  clearOrganizationViews,
  licensing,
  roleNames,
  type OrganizationContext,
  type Organization,
  type LicenseStatus,
} from "./licensing-client";
import styles from "./organization.module.css";

let documentOrganization: { id: string; reads: AbortController } | undefined;

type WebsiteBrand = { name: string; homeHref: string; logo?: string | undefined };
const ActiveOrganization = createContext<Pick<Organization, "id" | "name"> | null>(null);
export function useActiveOrganization() {
  return useContext(ActiveOrganization);
}
const IdentityBrand = createContext<WebsiteBrand | undefined>(undefined);
export function useOrganizationBrand() {
  return useContext(IdentityBrand);
}
export function OrganizationDocument({
  organizationId,
  organizationName,
  brand,
  children,
}: {
  organizationId: string;
  organizationName?: string;
  brand?: WebsiteBrand;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const [boundId, setBoundId] = useState("");
  useLayoutEffect(() => {
    const original = window.fetch;
    const lifetime = new AbortController();
    if (documentOrganization?.id !== organizationId || documentOrganization.reads.signal.aborted) {
      documentOrganization?.reads.abort();
      documentOrganization = { id: organizationId, reads: new AbortController() };
    }
    const organizationChange = documentOrganization.reads;
    const reload = () => {
      if (lifetime.signal.aborted) return;
      organizationChange.abort();
      lifetime.abort();
      setLeaving(true);
      window.location.replace("/web/workspace");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "student-care-organization-change") reload();
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onShow);
    const scoped: typeof fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input.toString(),
        window.location.href,
      );
      if (
        url.origin !== window.location.origin ||
        !/^\/(?:api-local|api\/admin|local|staff-local)\//u.test(url.pathname)
      )
        return original.call(window, input, init);
      lifetime.signal.throwIfAborted();
      const req = new Request(input instanceof Request ? input : url, init);
      const headers = new Headers(req.headers);
      headers.set("x-organization-selection", organizationId);
      // A read may finish during same-organization navigation. Its unmounted page must discard it.
      const scope = req.method === "GET" || req.method === "HEAD" ? organizationChange : lifetime;
      const result = await original.call(
        window,
        new Request(req, { headers, signal: AbortSignal.any([req.signal, scope.signal]) }),
      );
      if (lifetime.signal.aborted && !scope.signal.aborted && result.body) {
        // Drain an already-started read without retaining its bytes or exposing it to the old page.
        void result.body.pipeTo(new WritableStream(), { signal: scope.signal }).catch(() => {});
      }
      lifetime.signal.throwIfAborted();
      if (result.status === 409 && result.headers.get("x-organization-changed") === "1") reload();
      return result;
    };
    window.fetch = scoped;
    // Existing clients capture fetch when their components mount. Bind the document before mounting them.
    setBoundId(organizationId);
    return () => {
      lifetime.abort();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onShow);
      if (window.fetch === scoped) window.fetch = original;
    };
  }, [organizationId]);
  return leaving || boundId !== organizationId ? (
    <p className={styles.notice} role="status">
      正在加载…
    </p>
  ) : (
    <ActiveOrganization.Provider value={organizationName ? { id: organizationId, name: organizationName } : null}>
      <IdentityBrand.Provider value={brand}>{children}</IdentityBrand.Provider>
    </ActiveOrganization.Provider>
  );
}
function OrganizationBar({
  org,
  status,
  owner = false,
}: {
  org: Organization;
  status?: LicenseStatus;
  owner?: boolean;
}) {
  return (
    <nav className={styles.bar} aria-label="机构服务">
      <span>
        当前机构 <strong>{status?.brand?.name || org.name}</strong>
      </span>
      <a href="/web/organizations">选择机构</a>
      {org.role === "INSTITUTION_ADMIN" && <a href="/admin/licensing">授权码管理</a>}
      {owner && <a href="/admin/owner">平台所有者后台</a>}
    </nav>
  );
}
export function OrganizationPicker({ context }: { context: OrganizationContext }) {
  const [busy, setBusy] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === "student-care-organization-change") window.location.reload();
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  async function open(org: Organization) {
    if (busy) return;
    setBusy(org.id);
    setMessage("");
    try {
      const selected = await licensing<{ selectedId: string }>(false, "select", {
        organizationId: org.id,
      });
      if (selected.selectedId !== org.id) throw new Error("未能确认所选机构，请重新选择。");
      clearOrganizationViews();
      window.location.replace("/web/workspace");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "暂时无法切换机构。");
      setBusy("");
    }
  }
  return (
    <main className={styles.page} id="main-content">
      <header>
        <h1>选择机构</h1>
      </header>
      {context.organizations.length === 0 ? (
        <p>当前账号还未加入机构。请通过机构发给你的邀请入口完成绑定。</p>
      ) : (
        <ul className={styles.rows}>
          {context.organizations.map((org) => (
            <li key={org.id}>
              <div>
                <strong>{org.name}</strong>
                <small>
                  {org.role ? roleNames[org.role] : "机构成员"}
                  {context.selectedId === org.id ? " · 当前机构" : ""}
                </small>
              </div>
              <button data-action-kind="primary" type="button" disabled={!!busy} onClick={() => void open(org)}>
                {busy === org.id ? "正在进入…" : "进入机构"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="alert">{message}</p>
      <nav className={styles.bar}>
        <a href="/web/login">账号登录</a>
      </nav>
    </main>
  );
}
export function OrganizationUnavailable({
  org,
  status,
}: {
  org: Organization;
  status: LicenseStatus;
}) {
  return (
    <main id="main-content" className={styles.page}>
      <OrganizationBar org={org} status={status} />
      <h1>{status.brand?.name || org.name}</h1>
      <h2>机构服务暂不可用</h2>
      <p>请联系机构负责人了解服务恢复安排。</p>
      {status.brand?.phone && <p>机构联系电话 {status.brand.phone}</p>}
      <a className={styles.actionLink} href="/web/workspace">重新检查服务状态</a>
    </main>
  );
}
