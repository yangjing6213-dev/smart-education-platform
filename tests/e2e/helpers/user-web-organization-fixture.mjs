/* global fetch, URL, AbortSignal */
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { resolveWebsiteIdentity } from "../../../packages/contracts/src/website-role.ts";

const org = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "synthetic-school",
  name: "同芯学园",
};
const roles = { admin: "INSTITUTION_ADMIN", parent: "GUARDIAN", staff: "STAFF" };

// These single-institution business fixtures already authenticate their own members via /me.
// Their business requests stay on the original server. The monthly database test uses its real license.
export async function startOrganizationFixture(t, { memberApi, publicRef, features = [] } = {}) {
  const upstream = memberApi ? new URL(memberApi) : undefined;
  if (upstream) {
    assert.equal(upstream.protocol, "http:");
    assert.equal(upstream.hostname, "127.0.0.1");
    assert.equal(upstream.origin + "/", upstream.href);
  }
  let publicEnabled = Boolean(publicRef);
  const site = createServer(async (req, res) => {
    const json = (status, value) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(value));
    };
    const fail = (status, code) => json(status, { error: { code } });
    const path = req.url ?? "/";
    if (!path.startsWith("/licensing/")) {
      if (!upstream) return fail(503, "SYNTHETIC_API_UNAVAILABLE");
      const forwarded = request(
        upstream,
        {
          path,
          method: req.method,
          headers: { ...req.headers, host: upstream.host },
        },
        (reply) => {
          res.writeHead(reply.statusCode, reply.headers);
          reply.pipe(res);
        },
      );
      forwarded.on("error", () => fail(503, "SYNTHETIC_API_UNAVAILABLE"));
      req.pipe(forwarded);
      return;
    }
    if (
      req.method === "GET" &&
      (path === "/licensing/public-entry" ||
        path.startsWith("/licensing/public/") ||
        path.startsWith("/licensing/public-ref/"))
    ) {
      if (
        path === "/licensing/public/" + org.slug ||
        (publicRef && path === "/licensing/public-ref/" + publicRef) ||
        (publicEnabled && path === "/licensing/public-entry")
      ) {
        return json(200, { data: { ...org, publicRef, available: true, brand: {} } });
      }
      return fail(404, "PUBLIC_ENTRY_UNCONFIGURED");
    }
    const authorization = req.headers.authorization;
    if (!upstream || !/^Bearer [A-Za-z0-9_-]{40,160}$/u.test(authorization ?? ""))
      return fail(401, "UNAUTHENTICATED");
    try {
      const identityReply = await fetch(new URL("/me", upstream), {
        headers: { authorization },
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (!identityReply.ok) return fail(identityReply.status, "UNAUTHENTICATED");
      const { data } = await identityReply.json();
      const memberships = data?.memberships?.filter((m) => m.status === "ACTIVE") ?? [];
      const identity = resolveWebsiteIdentity(data);
      const organizations =
        identity && memberships.length === 1
          ? [{ ...org, id: memberships[0].tenant_id ?? org.id, role: roles[identity.role] }]
          : [];
      const selected = organizations[0];
      const context = { owner: false, organizations, selectedId: selected?.id ?? null };
      if (path === "/licensing/context" && req.method === "GET")
        return json(200, { data: context });
      if (!selected) return fail(403, "ORGANIZATION_MEMBERSHIP_REQUIRED");
      if (path === "/licensing/select" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        if (JSON.parse(body).organizationId !== selected.id) return fail(403, "FORBIDDEN");
        return json(200, { data: context });
      }
      if (path === "/licensing/status" && req.method === "GET") {
        const pinned = req.headers["x-organization-selection"];
        if (pinned !== undefined && pinned !== selected.id) return fail(409, "ORGANIZATION_CHANGED");
        return json(200, {
          data: {
            organizationId: selected.id, name: selected.name, status: "ACTIVE", brand: {},
            ...(selected.role === "STAFF" ? { attendanceEnabled: features.includes("attendance") } : {}),
            ...(selected.role === "INSTITUTION_ADMIN" && features.length ? { features } : {}),
          },
        });
      }
      return fail(404, "NOT_FOUND");
    } catch {
      return fail(503, "SYNTHETIC_API_UNAVAILABLE");
    }
  });
  await new Promise((ready, reject) => site.once("error", reject).listen(0, "127.0.0.1", ready));
  t.after(
    () =>
      new Promise((done) => {
        site.closeAllConnections();
        site.close(done);
      }),
  );
  return {
    origin: "http://127.0.0.1:" + site.address().port,
    disablePublicEntry() {
      publicEnabled = false;
    },
  };
}
