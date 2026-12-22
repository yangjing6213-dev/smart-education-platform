import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import { catalogue, ProviderError, validate } from "./providers.mjs";

export class ProviderStore {
  constructor(db, encryptionKey) {
    this.db = db;
    this.key = encryptionKey;
    db.exec(`PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS provider_config(
        tenant TEXT NOT NULL, id TEXT NOT NULL, chatModel TEXT NOT NULL, imageModel TEXT NOT NULL,
        workspaceId TEXT NOT NULL, enabled INTEGER NOT NULL, revision INTEGER NOT NULL,
        credential TEXT, PRIMARY KEY(tenant,id));
      CREATE TABLE IF NOT EXISTS provider_events(
        tenant TEXT NOT NULL, actor TEXT NOT NULL, id TEXT NOT NULL, action TEXT NOT NULL,
        at INTEGER NOT NULL, revision INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS provider_event_lookup ON provider_events(tenant,id,action,at);`);
  }

  #transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  list(tenant) {
    const rows = this.db
      .prepare(
        `SELECT id,chatModel,imageModel,workspaceId,enabled,revision,credential IS NOT NULL AS hasKey,
         (SELECT MAX(at) FROM provider_events e WHERE e.tenant=c.tenant AND e.id=c.id AND e.action='save') AS updatedAt
         FROM provider_config c WHERE tenant=?`,
      )
      .all(tenant);
    return Object.entries(catalogue).map(([id, meta]) => {
      const row = rows.find((r) => r.id === id);
      return {
        id,
        ...meta,
        chatModel: row?.chatModel ?? "",
        imageModel: row?.imageModel ?? "",
        workspaceId: row?.workspaceId ?? "",
        enabled: !!row?.enabled,
        revision: row?.revision ?? 0,
        hasKey: !!row?.hasKey,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  }

  save(tenant, actor, v) {
    validate(v);
    this.#transaction(() => {
      const old = this.db
        .prepare("SELECT revision,credential FROM provider_config WHERE tenant=? AND id=?")
        .get(tenant, v.id);
      if ((old?.revision ?? 0) !== v.revision) throw new ProviderError(409);
      let credential = old?.credential ?? null;
      if (v.apiKey !== undefined) {
        const iv = randomBytes(12);
        const cipher = createCipheriv("aes-256-gcm", this.key, iv);
        cipher.setAAD(Buffer.from(tenant + "/" + v.id));
        const encrypted = Buffer.concat([cipher.update(v.apiKey, "utf8"), cipher.final()]);
        credential = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
      }
      if (v.enabled && !credential) throw new ProviderError(400);
      this.db
        .prepare(
          `INSERT INTO provider_config VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(tenant,id) DO UPDATE SET chatModel=excluded.chatModel,imageModel=excluded.imageModel,
          workspaceId=excluded.workspaceId,enabled=excluded.enabled,revision=excluded.revision,credential=excluded.credential`,
        )
        .run(
          tenant,
          v.id,
          v.chatModel,
          v.imageModel,
          v.workspaceId ?? "",
          Number(v.enabled),
          v.revision + 1,
          credential,
        );
      this.db
        .prepare("INSERT INTO provider_events VALUES (?,?,?,?,?,?)")
        .run(tenant, actor, v.id, "save", Date.now(), v.revision + 1);
    });
  }

  #decrypt(tenant, id, credential) {
    const sealed = Buffer.from(credential, "base64");
    const cipher = createDecipheriv("aes-256-gcm", this.key, sealed.subarray(0, 12));
    cipher.setAAD(Buffer.from(tenant + "/" + id));
    cipher.setAuthTag(sealed.subarray(12, 28));
    return Buffer.concat([cipher.update(sealed.subarray(28)), cipher.final()]).toString("utf8");
  }

  reserveReveal(tenant, actor, id, revision) {
    this.#transaction(() => {
      const current = this.db.prepare(
        "SELECT 1 FROM provider_config WHERE tenant=? AND id=? AND revision=? AND credential IS NOT NULL",
      ).get(tenant, id, revision);
      if (!current) throw new ProviderError(409);
      // Reserve before the async password check, including concurrent or failed requests.
      const now = Date.now();
      const recent = this.db.prepare(
        "SELECT COUNT(*) AS total FROM provider_events WHERE tenant=? AND actor=? AND action='verify' AND at>?",
      ).get(tenant, actor, now - 60000);
      if (recent.total >= 5) throw new ProviderError(429);
      this.db.prepare("INSERT INTO provider_events VALUES (?,?,?,?,?,?)")
        .run(tenant, actor, id, "verify", now, revision);
    });
  }

  reveal(tenant, actor, id, revision) {
    return this.#transaction(() => {
      const row = this.db.prepare(
        "SELECT credential FROM provider_config WHERE tenant=? AND id=? AND revision=?",
      ).get(tenant, id, revision);
      if (!row?.credential) throw new ProviderError(409);
      const key = this.#decrypt(tenant, id, row.credential);
      this.db.prepare("INSERT INTO provider_events VALUES (?,?,?,?,?,?)")
        .run(tenant, actor, id, "reveal", Date.now(), revision);
      return key;
    });
  }

  reserveProbe(tenant, actor, id, capability, revision) {
    return this.#transaction(() => {
      const row = this.db
        .prepare("SELECT * FROM provider_config WHERE tenant=? AND id=?")
        .get(tenant, id);
      if (!row || row.revision !== revision || !row.enabled) throw new ProviderError(409);
      if (
        !catalogue[id].capabilities.includes(capability) ||
        !(capability === "chat" ? row.chatModel : row.imageModel)
      )
        throw new ProviderError(400);
      const now = Date.now();
      const recent = this.db
        .prepare(
          "SELECT MAX(at) last,COUNT(*) total FROM provider_events WHERE tenant=? AND id=? AND action='probe' AND at>?",
        )
        .get(tenant, id, now - 86400000);
      if (recent.total >= 10 || recent.last > now - 60000) throw new ProviderError(429);
      const key = this.#decrypt(tenant, id, row.credential);
      this.db
        .prepare("INSERT INTO provider_events VALUES (?,?,?,?,?,?)")
        .run(tenant, actor, id, "probe", now, revision);
      return {
        config: {
          id,
          chatModel: row.chatModel,
          imageModel: row.imageModel,
          workspaceId: row.workspaceId,
        },
        key,
      };
    });
  }
}
