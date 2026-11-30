import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { directoryObject } from "@student-care/contracts";
export class PrivateDirectory {
  private readonly key: Buffer;
  constructor(key: Uint8Array) {
    if (key.byteLength !== 32) throw new Error("Directory encryption key is unavailable.");
    this.key = Buffer.from(key);
  }
  seal(value: unknown, scope: string): string {
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    cipher.setAAD(Buffer.from(scope));
    const bytes = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return [
      "v1",
      nonce.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      bytes.toString("base64url"),
    ].join(".");
  }
  open(value: string, scope: string): Record<string, unknown> {
    const [version, nonce, tag, payload, ...extra] = value.split(".");
    if (version !== "v1" || !nonce || !tag || !payload || extra.length || value.length > 32768)
      throw new Error("Directory data is unavailable.");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(nonce, "base64url"));
    decipher.setAAD(Buffer.from(scope));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    const parsed: unknown = JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(payload, "base64url")),
        decipher.final(),
      ]).toString("utf8"),
    );
    if (!directoryObject(parsed)) throw new Error("Directory data is unavailable.");
    return parsed;
  }
}
