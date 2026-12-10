import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { lockLicenseForBusiness } from "../modules/licensing/store.js";
import { LicensingError } from "../modules/licensing/types.js";
import { businessScope, type BusinessScope } from "./licensing-guard.js";

type Tx = Prisma.TransactionClient;
type TxConfig = {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
};
async function recheck(tx: Tx, scope: BusinessScope) {
  await lockLicenseForBusiness(tx, scope.organizationId, scope.feature);
  if (!scope.actorId) return;
  const rows = await tx.$queryRaw<{ role: string | null }[]>`SELECT m.role FROM memberships m
    JOIN users u ON u.id=m.user_id JOIN tenants t ON t.id=m.tenant_id
    WHERE m.tenant_id=${scope.organizationId}::uuid AND m.user_id=${scope.actorId}::uuid
    AND m.status='ACTIVE' AND u.status='ACTIVE' AND t.status='ACTIVE'
    AND EXISTS (SELECT 1 FROM invite_auth_sessions s WHERE s.user_id=u.id AND s.token_hash=${scope.sessionHash ?? ""} AND s.expires_at>clock_timestamp())
    AND (${scope.campusId ?? null}::uuid IS NULL OR EXISTS
      (SELECT 1 FROM membership_campuses mc JOIN campuses c ON c.tenant_id=mc.tenant_id AND c.id=mc.campus_id
       WHERE mc.tenant_id=m.tenant_id AND mc.membership_id=m.id AND mc.campus_id=${scope.campusId ?? null}::uuid AND c.status='ACTIVE'))
    FOR SHARE OF m,u,t`;
  if (rows.length !== 1 || (rows[0]!.role !== null && rows[0]!.role !== scope.role))
    throw new LicensingError("ORGANIZATION_UNAVAILABLE", 403, "服务暂不可用，请联系机构管理员。");
}
const rawClients = new WeakMap<PrismaClient, PrismaClient>();
// A read-only snapshot cannot take row locks. Validate outside it, and on a fresh snapshot
// after it completes so a revocation during a long report prevents delivery.
export async function readOnlyBusinessSnapshot<T>(
  client: PrismaClient,
  read: (tx: Tx) => Promise<T>,
): Promise<T> {
  const database = rawClients.get(client) ?? client;
  const scope = rawClients.has(client) ? businessScope.getStore() : undefined;
  if (scope) await database.$transaction((tx) => recheck(tx, scope));
  const result = await database.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      return read(tx);
    },
    { isolationLevel: "RepeatableRead" },
  );
  if (scope) await database.$transaction((tx) => recheck(tx, scope));
  return result;
}
type Operation = (tx: Tx) => Promise<unknown>;
const command = Symbol("replay on licensed transaction");
interface LazyOperation extends Promise<unknown> {
  [command]: Operation;
}
function lazy(run: () => Promise<unknown>, onTx: Operation): LazyOperation {
  let started: Promise<unknown> | undefined;
  const execute = () => (started ??= run());
  return {
    [command]: onTx,
    [Symbol.toStringTag]: "PrismaPromise",
    then(resolve, reject) {
      return execute().then(resolve, reject);
    },
    catch(reject) {
      return execute().catch(reject);
    },
    finally(done) {
      return execute().finally(done);
    },
  };
}
function call(receiver: object, method: string, args: unknown[]): Promise<unknown> {
  return Reflect.apply(Reflect.get(receiver, method), receiver, args);
}
// Preserve the application's transaction options. Direct ORM/raw operations and batches get
// the same membership and license fence as an existing interactive business transaction.
export function licensedDatabase(db: PrismaClient): PrismaClient {
  function guarded(scope: BusinessScope, op: Operation, opts?: TxConfig) {
    return db.$transaction(async (tx) => {
      await recheck(tx, scope);
      const result = await op(tx);
      await recheck(tx, scope); // clock_timestamp after a slow write, before committing.
      return result;
    }, opts);
  }
  function wrapDelegate(receiver: object, model: string) {
    return new Proxy(receiver, {
      get(target, key) {
        const member = Reflect.get(target, key);
        if (typeof key !== "string" || typeof member !== "function") return member;
        return (...args: unknown[]) => {
          const scope = businessScope.getStore();
          if (!scope) return Reflect.apply(member, target, args);
          const op: Operation = (tx) => call(Reflect.get(tx, model), key, args);
          return lazy(() => guarded(scope, op), op);
        };
      },
    });
  }
  const client = new Proxy(db, {
    get(target, key) {
      const member = Reflect.get(target, key);
      if (typeof key !== "string") return member;
      if (key === "$transaction")
        return (work: Operation | LazyOperation[], opts?: TxConfig) => {
          const scope = businessScope.getStore();
          if (!scope) return Reflect.apply(member, target, [work, opts]);
          if (typeof work === "function") return guarded(scope, work, opts);
          return guarded(
            scope,
            async (tx) => {
              const results = [];
              for (const query of work) {
                if (typeof query?.[command] !== "function")
                  throw new Error(
                    "Transaction operation did not originate from this database context.",
                  );
                results.push(await query[command](tx));
              }
              return results;
            },
            opts,
          );
        };
      if (/^\$(?:queryRaw|executeRaw)(?:Unsafe)?$/.test(key))
        return (...args: unknown[]) => {
          const scope = businessScope.getStore();
          if (!scope) return Reflect.apply(member, target, args);
          const op: Operation = (tx) => call(tx, key, args);
          return lazy(() => guarded(scope, op), op);
        };
      if (member && typeof member === "object" && "findMany" in member)
        return wrapDelegate(member, key);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
  rawClients.set(client, db);
  return client;
}
