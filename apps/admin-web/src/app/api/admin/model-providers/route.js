/* global Request, URL */
import { Buffer } from "node:buffer";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { GET as getIdentity } from "../[...path]/handler.ts";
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
  // Separate permission for paid provider diagnostics. A shared review account
  // receives no access merely by holding an institution administrator role.
  operatorAllowed: (tenant, actor) =>
    (process.env.MODEL_PROVIDER_OPERATORS ?? "").split(",").includes(tenant + "/" + actor),
  identity: async (request) => {
    const reader = new Request(new URL("/api/admin/identity/account", request.url), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
    });
    const response = await getIdentity(reader, {
      params: Promise.resolve({ path: ["identity", "account"] }),
    });
    return {
      status: response.status,
      account: response.ok ? (await response.json()).data : undefined,
    };
  },
});

export { handle as GET, handle as PUT, handle as POST };
