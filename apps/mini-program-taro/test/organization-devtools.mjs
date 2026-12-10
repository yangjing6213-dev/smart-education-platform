// Dedicated loopback fixture for the compiled Mini and DevTools. No real accounts or external calls.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
const host = "127.0.0.1",
  port = Number(process.env.MINI_FIXTURE_PORT || "44731");
const A = {
  id: "00000000-0000-4000-8000-000000000a01",
  name: "模拟甲校",
  slug: "demo-school-a",
  publicRef: "fixture-a",
  role: "INSTITUTION_ADMIN",
};
const B = {
  id: "00000000-0000-4000-8000-000000000b01",
  name: "模拟乙校",
  slug: "demo-school-b",
  publicRef: "fixture-b",
  role: "GUARDIAN",
};
const issued = new Map(),
  events = [],
  states = new Map([
    [A.id, "UNACTIVATED"],
    [B.id, "ACTIVE"],
  ]);
const license = (org) => ({
  organizationId: org.id,
  name: org.name,
  status:
    org === A ? states.get(org.id) : states.get(org.id) === "ACTIVE" ? "ACTIVE" : "UNAVAILABLE",
  brand: { name: org.name },
  ...(org === A
    ? {
        plan: "STANDARD",
        features: ["core", "fees", "attendance"],
        endsAt: states.get(org.id) === "ACTIVE" ? "2099-01-01T00:00:00Z" : null,
        remainingDays: 7,
        contact: "模拟产品服务台",
      }
    : {}),
});
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + host),
    path = url.pathname,
    session = issued.get((req.headers.authorization || "").slice(7)),
    data = [];
  for await (const part of req) data.push(part);
  let body = {};
  try {
    body = JSON.parse(Buffer.concat(data).toString() || "{}");
  } catch {}
  const reply = (data, statusCode = 200) => {
    res.writeHead(statusCode, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(statusCode < 400 ? { data } : { error: { code: data } }));
  };
  if (
    path === "/licensing/public-entry" ||
    path.startsWith("/licensing/public/") ||
    path.startsWith("/licensing/public-ref/")
  ) {
    const slug = path.split("/").pop(),
      org =
        path === "/licensing/public-entry"
          ? null
          : [A, B].find((o) => o.slug === slug || o.publicRef === slug);
    return org
      ? reply({
          ...org,
          available: states.get(org.id) === "ACTIVE",
          brand: { name: org.name, shareText: "模拟公开机构入口" },
        })
      : reply("NOT_FOUND", 404);
  }
  if (
    path === "/identity/login" &&
    req.method === "POST" &&
    body.password === "fixture-only" &&
    ["demo-admin", "demo-multi", "demo-parent"].includes(body.username)
  ) {
    const t = randomBytes(32).toString("base64url"),
      orgs = body.username === "demo-multi" ? [A, B] : [body.username === "demo-admin" ? A : B];
    issued.set(t, { orgs, selected: orgs.length === 1 ? orgs[0] : null });
    return reply({
      access_token: t,
      token_type: "Bearer",
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
  }
  if (!session) return reply("UNAUTHENTICATED", 401);
  if (path === "/identity/logout") {
    issued.delete(req.headers.authorization.slice(7));
    return reply({});
  }
  if (path === "/licensing/context")
    return reply({
      owner: false,
      organizations: session.orgs,
      selectedId: session.selected?.id ?? null,
    });
  if (path === "/licensing/select") {
    const o = session.orgs.find((v) => v.id === body.organizationId);
    if (!o) return reply("FORBIDDEN", 403);
    session.selected = o;
    return reply({ selectedId: o.id });
  }
  const org = session.selected;
  if (!org || req.headers["x-organization-selection"] !== org.id)
    return reply("ORGANIZATION_CHANGED", 409);
  if (path === "/licensing/status") return reply(license(org));
  if (path === "/licensing/history" && org === A) return reply(events);
  if (path === "/licensing/redeem" && org === A) {
    if (body.code !== "SYNTHETIC-ONLY") return reply("INVALID_CREDENTIAL", 409);
    states.set(org.id, "ACTIVE");
    events.push({ id: "event-fixture", action: "ACTIVATE", createdAt: new Date().toISOString() });
    return reply(license(org));
  }
  if (path === "/me")
    return reply({
      actor_id: "00000000-0000-4000-8000-000000000901",
      display_name: "模拟成员",
      memberships: [
        {
          tenant_id: org.id,
          status: "ACTIVE",
          capabilities: org === A ? ["memberships:manage"] : ["binding:apply", "binding:read"],
        },
      ],
    });
  return reply("NOT_FOUND", 404);
});
server.listen(port, host, () =>
  process.stdout.write("Synthetic Mini fixture is listening on " + host + ":" + port + "\n"),
);
