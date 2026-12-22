/* global Headers, Request, URL */
import { Buffer } from "node:buffer";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { apiOrigin, GET as getIdentity } from "../[...path]/handler.ts";
import { makeHandler } from "./handler.mjs";
import { ProviderStore } from "./store.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let storage;

function privateStore() {
  if (storage) return storage;
  const dir = process.env.MODEL_PROVIDER_STATE_DIR;
  const credentials = process.env.CREDENTIALS_DIRECTORY;
  if (
    !dir ||
    !credentials ||
    !isAbsolute(dir) ||
    !isAbsolute(credentials) ||
    realpathSync(dir) !== resolve(dir)
  )
    throw new Error("Private store unavailable");
  const info = lstatSync(dir);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0)
    throw new Error("Private directory required");
  const keyPath = join(credentials, "model-provider-key");
  const keyInfo = lstatSync(keyPath);
  if (!keyInfo.isFile() || keyInfo.size !== 32 || (keyInfo.mode & 0o077) !== 0)
    throw new Error("Invalid service credential");
  const key = readFileSync(keyPath);
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error("Invalid key");
  storage = new ProviderStore(new DatabaseSync(join(dir, "providers.sqlite")), key);
  return storage;
}

const handle = makeHandler({
  store: privateStore,
  apiOrigin,
  // Separate permission for paid provider diagnostics. A shared review account
  // receives no access merely by holding an institution administrator role.
  operatorAllowed: (tenant, actor) =>
    (process.env.MODEL_PROVIDER_OPERATORS ?? "").split(",").includes(tenant + "/" + actor),
  identity: async (request) => {
    const headers = new Headers({ cookie: request.headers.get("cookie") ?? "" });
    const pinned = request.headers.get("x-organization-selection");
    if (pinned) headers.set("x-organization-selection", pinned);
    const license = await getIdentity(new Request(new URL("/api/admin/licensing/status", request.url), {headers}), {
      params: Promise.resolve({path:["licensing","status"]}),
    });
    if (!license.ok) return {status:license.status};
    const current=(await license.json()).data;
    if (current?.status!=="ACTIVE" || !current.features?.includes("core") || !current.organizationId) return {status:403};
    const reader = new Request(new URL("/api/admin/identity/account", request.url), {
      headers,
    });
    const response = await getIdentity(reader, {
      params: Promise.resolve({ path: ["identity", "account"] }),
    });
    if (!response.ok) return {status:response.status};
    const account=(await response.json()).data;
    return {status:response.status,account:{...account,memberships:account?.memberships?.filter(m=>m.tenant_id===current.organizationId)}};
  },
});

export { handle as GET, handle as PUT, handle as POST };
