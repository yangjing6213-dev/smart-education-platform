/* global Response, fetch, URL */
import { known, probe, ProviderError, readSmallJson } from "./providers.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const messages = {
  400: "请核对配置字段和模型编号。",
  401: "请先登录管理端。",
  403: "当前账号无权管理该机构的模型配置。",
  409: "配置已发生变化，请刷新后再试。",
  429: "测试过于频繁，请稍后再试。",
  502: "服务商未返回有效结果，请核对凭据、模型和额度。",
  503: "模型配置服务尚未就绪。",
};
const json = (status, value) =>
  Response.json(value, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });

export function makeHandler({ identity, store, transport = fetch, operatorAllowed = () => true }) {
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
      if (status !== 200) throw new ProviderError([401, 403].includes(status) ? status : 503);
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
        else {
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
