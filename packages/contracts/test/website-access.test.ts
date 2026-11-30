import assert from "node:assert/strict";
import test from "node:test";
import { resolveWebsiteIdentity, websiteRouteAllowed } from "../src/website-role.js";
import {
  readWebsiteSession,
  websiteSessionCookie,
  clearWebsiteSessionCookies,
} from "../src/website-session.js";

const identity = (capabilities: readonly string[]) => ({
  actor_id: "00000000-0000-4000-8000-000000000901",
  display_name: "角色核验",
  memberships: [{ status: "ACTIVE", capabilities }],
});

test("supply navigation requires the teacher role and all workflow capabilities",()=>{
 const caps=["supply:read","supply:create","supply:submit","supply:claim"];
 const has=(values:readonly string[])=>resolveWebsiteIdentity(identity(values))?.services.some(s=>s.href==="/web/staff/supplies")??false;
 assert.equal(has(["care:write",...caps]),true);
 for(const omitted of caps)assert.equal(has(["care:write",...caps.filter(c=>c!==omitted)]),false);
 assert.equal(has(["binding:read",...caps]),false);
 assert.equal(has(["memberships:manage",...caps]),false);
});

test("shared record reads never make a teacher a parent", () => {
  const result = resolveWebsiteIdentity(
    identity(["care:read", "care:write", "task:read", "leave:review"]),
  );
  assert.equal(result?.role, "staff");
  assert.equal(result?.workbenchHref, "/web/staff/workbench");
  assert.equal(
    result?.services.some((service) => service.href.startsWith("/web/parent/")),
    false,
  );
  assert.equal(
    result?.services.some((service) => service.href === "/web/staff/leave"),
    true,
  );
});

test("parent and administrator identities have separate destinations", () => {
  const parent = resolveWebsiteIdentity(
    identity(["binding:apply", "binding:read", "care:read", "leave:apply", "leave:read"]),
  );
  const admin = resolveWebsiteIdentity(identity(["memberships:manage", "care:read", "task:read"]));
  assert.equal(parent?.workbenchHref, "/web/parent/home");
  assert.equal(
    parent?.services.every((service) => service.href.startsWith("/web/parent/")),
    true,
  );
  assert.equal(admin?.workbenchHref, "/admin/institution");
  assert.equal(
    admin?.services.every((service) => service.href.startsWith("/admin/")),
    true,
  );
  assert.equal(resolveWebsiteIdentity(null), null);
  assert.equal(
    resolveWebsiteIdentity({
      ...identity(["care:write"]),
      memberships: [{ status: "REVOKED", capabilities: ["care:write"] }],
    }),
    null,
  );
});

test("website role checks reject other roles even when read capabilities overlap", () => {
  assert.equal(websiteRouteAllowed("staff", "/web/staff/leave"), true);
  assert.equal(websiteRouteAllowed("staff", "/web/parent/home"), false);
  assert.equal(websiteRouteAllowed("staff", "/admin/institution"), false);
  assert.equal(websiteRouteAllowed("parent", "/web/staff/care"), false);
  assert.equal(websiteRouteAllowed("admin", "/web/parent/home"), false);
  assert.equal(websiteRouteAllowed("admin", "/admin/accounts"), true);
  for (const role of ["parent", "staff", "admin"] as const)
    assert.equal(websiteRouteAllowed(role, "/web/account"), true);
});

test("the current website session takes precedence over both legacy identities", () => {
  const current = "c".repeat(48),
    previous = "p".repeat(48);
  assert.deepEqual(
    readWebsiteSession(
      "student_care_session=" + current + "; student_care_admin_session=" + previous,
      "student_care_admin_session",
    ),
    { token: current, legacy: false },
  );
  assert.deepEqual(
    readWebsiteSession("student_care_local_session=" + previous, "student_care_local_session"),
    { token: previous, legacy: true },
  );
  assert.equal(
    readWebsiteSession(
      "student_care_session=bad; student_care_local_session=" + previous,
      "student_care_local_session",
    ),
    null,
  );
  assert.equal(readWebsiteSession(null, "student_care_local_session"), null);
  const cookie = websiteSessionCookie(current, 3600, "https://care.example.invalid/web/login");
  assert.match(cookie, /Path=\/; HttpOnly; SameSite=Lax; Max-Age=3600; Secure/u);
  assert.doesNotMatch(
    websiteSessionCookie(current, undefined, "http://127.0.0.1:18888"),
    /Secure|Max-Age/u,
  );
  const headers = new Headers();
  clearWebsiteSessionCookies(headers, "https://care.example.invalid");
  assert.equal(headers.getSetCookie().length, 4);
  assert(
    headers.getSetCookie().every((item) => item.includes("Max-Age=0") && item.includes("HttpOnly")),
  );
});
