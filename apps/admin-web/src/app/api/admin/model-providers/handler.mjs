/* global Response, fetch, URL, AbortSignal */
import { readWebsiteSession } from "../../../../../../../packages/contracts/src/website-session.ts";
import { known, probe, ProviderError, readSmallJson } from "./providers.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const messages = {
  400: "请核对配置字段和模型编号。",
  401: "请先登录管理端。",
  403: "当前账号无权管理该机构的模型配置。",
  409: "配置已发生变化，请刷新后再试。",
  422: "当前账号登录密码不正确。",
  429: "操作过于频繁，请稍后再试。",
  502: "服务商未返回有效结果，请核对凭据、模型和额度。",
  503: "模型配置服务尚未就绪。",
};
const json = (status, value) =>
  Response.json(value, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });

async function verifyAccess(request, tenant, actor, password, origin, send) {
  const session = readWebsiteSession(request.headers.get("cookie"), "student_care_admin_session");
  if (!session) throw new ProviderError(401);
  if (!origin) throw new ProviderError(503);
  const response = await send(new URL("/identity/account/verify-model-access", origin), {
    method: "POST",
    headers: {
      authorization: "Bearer " + session.token,
      "x-organization-selection": tenant,
      "content-type": "application/json",
    },
    body: JSON.stringify({ current_password: password }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
  });
  if (response.status !== 200 && response.status !== 401) {
    await response.body?.cancel();
    throw new ProviderError([403, 409, 429].includes(response.status) ? response.status : 503);
  }
  const result = await readSmallJson(response.body, 4096, 503);
  if (response.status === 401)
    throw new ProviderError(result?.error?.code === "REAUTH_FAILED" ? 422 : 401);
  const proof = result?.data;
  if (proof?.verified !== true || proof.actor_id !== actor || proof.tenant_id !== tenant)
    throw new ProviderError(403);
}

export function makeHandler({
  identity, store, transport = fetch, operatorAllowed = () => false, apiOrigin, identityTransport = fetch,
}) {
  return async function handle(request) {
    try {
      const url = new URL(request.url);
      if (url.search || !["GET", "PUT", "POST"].includes(request.method))
        throw new ProviderError(400);
      if (request.method !== "GET") {
        const host = request.headers.get("host");
        if (
          !host ||
          request.headers.get("origin") !== url.protocol + "//" + host ||
          request.headers.get("sec-fetch-site") === "cross-site"
        )
          throw new ProviderError(403);
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
          throw new ProviderError(400);
      }
      const { status, account } = await identity(request);
      if (status !== 200) throw new ProviderError([401, 403, 409].includes(status) ? status : 503);
      if (
        account?.account_status !== "ACTIVE" ||
        !uuid.test(account.actor_id) ||
        !Array.isArray(account.memberships)
      )
        throw new ProviderError(403);
      const tenants = new Set(
        account.memberships
          .filter(
            (m) =>
              m.status === "ACTIVE" &&
              uuid.test(m.tenant_id) &&
              Array.isArray(m.capabilities) &&
              ["memberships:manage", "learning:institution-setting"].every((c) =>
                m.capabilities.includes(c),
              ),
          )
          .map((m) => m.tenant_id),
      );
      if (tenants.size !== 1) throw new ProviderError(403);
      const [tenant] = tenants;
      if (!operatorAllowed(tenant, account.actor_id)) throw new ProviderError(403);
      const storage = store();
      if (request.method !== "GET") {
        const value = await readSmallJson(request.body, 4096, 400);
        if (!value || typeof value !== "object" || Array.isArray(value))
          throw new ProviderError(400);
        if (request.method === "PUT") storage.save(tenant, account.actor_id, value);
        else if (value.action === "reveal") {
          const { id, revision, currentPassword } = value;
          if (
            !known(id) || !Number.isSafeInteger(revision) || revision < 1 ||
            typeof currentPassword !== "string" || !currentPassword ||
            Object.keys(value).some(k => !["id", "revision", "action", "currentPassword"].includes(k))
          ) throw new ProviderError(400);
          storage.reserveReveal(tenant, account.actor_id, id, revision);
          await verifyAccess(request, tenant, account.actor_id, currentPassword, apiOrigin?.(), identityTransport);
          if (request.signal.aborted) throw new ProviderError(409);
          return json(200, { data: { apiKey: storage.reveal(tenant, account.actor_id, id, revision) } });
        } else {
          if (
            !known(value.id) ||
            !["chat", "image"].includes(value.capability) ||
            !Number.isSafeInteger(value.revision) ||
            Object.keys(value).some((k) => !["id", "capability", "revision"].includes(k))
          )
            throw new ProviderError(400);
          const { config, key } = storage.reserveProbe(
            tenant,
            account.actor_id,
            value.id,
            value.capability,
            value.revision,
          );
          try {
            await probe(config, value.capability, key, transport);
          } catch {
            throw new ProviderError(502);
          }
          return json(200, { data: { ok: true } });
        }
      }
      return json(200, { data: { tenantId: tenant, providers: storage.list(tenant) } });
    } catch (error) {
      const status = error instanceof ProviderError ? error.status : 503;
      return json(status, { error: { message: messages[status] } });
    }
  };
}
