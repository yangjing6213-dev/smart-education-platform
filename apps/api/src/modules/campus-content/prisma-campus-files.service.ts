import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  CAMPUS_FILE_PART_BYTES,
  isCampusFileId,
  type CampusFile,
  type CampusFileFolder,
  type parseCampusFileEdit,
  type parseCampusFileStart,
} from "@student-care/contracts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { readOnlyBusinessSnapshot } from "../../nest/licensed-database.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";
import type { CampusMediaContext } from "./prisma-campus-media.service.js";
import type { PrivateCampusMedia } from "./private-media.js";

type Db = Prisma.TransactionClient;
type Draft = NonNullable<ReturnType<typeof parseCampusFileStart>>;
type Edit = NonNullable<ReturnType<typeof parseCampusFileEdit>>;
type StoredFile = {
  id: string;
  filename: string;
  title: string;
  description: string;
  size_bytes: bigint;
  received_bytes: bigint;
  mime: string;
  state: "UPLOADING" | "READY" | "DELETED";
  version: number;
  created_by: string;
  replacement_of: string | null;
  replacement_version: number | null;
  updated_at: Date;
};
type Chunk = { checksum: string; encrypted_payload: Uint8Array };

function reject(statusCode: 400 | 403 | 404 | 409 | 503, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}
const unavailable = () => reject(404, "NOT_FOUND_SCOPED");
const conflict = () => reject(409, "CONFLICT_STATE");
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function project(file: StoredFile): CampusFile {
  return {
    id: file.id,
    name: file.filename,
    title: file.title,
    description: file.description,
    sizeBytes: Number(file.size_bytes),
    mime: file.mime,
    version: file.version,
    updatedAt: file.updated_at.toISOString(),
  };
}

function displayMime(name: string, bytes: Buffer) {
  const ext = name.toLowerCase().split(".").at(-1);
  if (ext === "png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if ((ext === "jpg" || ext === "jpeg") && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (ext === "webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (ext === "pdf" && bytes.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  if (ext === "txt" && !bytes.includes(0)) return "text/plain";
  return "application/octet-stream";
}

export class PrismaCampusFilesService {
  constructor(private readonly prisma: PrismaClient, private readonly crypto: PrivateCampusMedia) {}

  private async actor(db: Db, c: CampusMediaContext, write = false) {
    if (!c.capabilities.includes("memberships:manage") || (write && !c.capabilities.includes("content:write")))
      reject(403, "FORBIDDEN_SCOPE");
    const access = await resolveCampusClassAccess(db, c);
    if (!access?.allClasses) reject(403, "FORBIDDEN_SCOPE");
    return access.membershipId;
  }

  private async find(db: Db, c: CampusMediaContext, folder: CampusFileFolder, id: string, lock = false) {
    if (!isCampusFileId(id)) return unavailable();
    const query = lock
      ? db.$queryRaw<StoredFile[]>`SELECT * FROM campus_files WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND folder=${folder} AND id=${id}::uuid FOR UPDATE`
      : db.$queryRaw<StoredFile[]>`SELECT * FROM campus_files WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND folder=${folder} AND id=${id}::uuid`;
    const [file] = await query;
    if (!file || file.state === "DELETED") return unavailable();
    return file;
  }

  async list(c: CampusMediaContext, folder: CampusFileFolder) {
    return readOnlyBusinessSnapshot(this.prisma, async (db) => {
      await this.actor(db, c);
      const rows = await db.$queryRaw<StoredFile[]>`SELECT * FROM campus_files
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND folder=${folder} AND state='READY'
        ORDER BY updated_at DESC,id`;
      return rows.map(project);
    });
  }

  async start(c: CampusMediaContext, folder: CampusFileFolder, draft: Draft) {
    return this.prisma.$transaction(async (db) => {
      const actor = await this.actor(db, c, true);
      // Reclaim abandoned uploads from this administrator without touching published files.
      const stale = await db.$queryRaw<{ id: string }[]>`SELECT id FROM campus_files WHERE
        tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND folder=${folder}
        AND created_by=${actor}::uuid AND state='UPLOADING' AND updated_at < clock_timestamp()-interval '1 day'
        LIMIT 4 FOR UPDATE SKIP LOCKED`;
      for (const { id } of stale) await this.removeLocked(db, c, id, actor);
      if (draft.replace) {
        const current = await this.find(db, c, folder, draft.replace.id);
        if (current.state !== "READY" || current.version !== draft.replace.version) return conflict();
      }
      const id = randomUUID();
      await db.$executeRaw`INSERT INTO campus_files (tenant_id,campus_id,id,folder,filename,title,size_bytes,created_by,updated_by,replacement_of,replacement_version)
        VALUES (${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${folder},${draft.name},${draft.name},${BigInt(draft.sizeBytes)},${actor}::uuid,${actor}::uuid,${draft.replace?.id ?? null}::uuid,${draft.replace?.version ?? null})`;
      return { id };
    });
  }

  async uploadPart(c: CampusMediaContext, folder: CampusFileFolder, id: string, part: number, bytes: Buffer) {
    if (!Number.isSafeInteger(part) || part < 0 || part > Math.floor(Number.MAX_SAFE_INTEGER / CAMPUS_FILE_PART_BYTES))
      reject(400, "INVALID_FILE_PART");
    const checksum = sha256(bytes);
    return this.prisma.$transaction(async (db) => {
      const actor = await this.actor(db, c, true);
      const file = await this.find(db, c, folder, id, true);
      if (file.state !== "UPLOADING" || file.created_by !== actor) return unavailable();
      const start = part * CAMPUS_FILE_PART_BYTES;
      const size = Number(file.size_bytes);
      const before = Number(file.received_bytes);
      if (start >= size || bytes.length !== Math.min(CAMPUS_FILE_PART_BYTES, size - start))
        reject(400, "INVALID_FILE_PART");
      if (start < before) {
        const [old] = await db.$queryRaw<{ checksum: string }[]>`SELECT checksum FROM campus_file_parts
          WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND file_id=${id}::uuid AND part_number=${BigInt(part)}`;
        if (old?.checksum !== checksum) return conflict();
        return { receivedBytes: before };
      }
      if (start !== before) return conflict();
      const encrypted = this.crypto.seal(bytes, { ...c, fileId: id, partNumber: part }, checksum);
      await db.$executeRaw`INSERT INTO campus_file_parts (tenant_id,campus_id,file_id,part_number,checksum,encrypted_payload)
        VALUES (${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${BigInt(part)},${checksum},${encrypted})`;
      const receivedBytes = before + bytes.length;
      const mime = part === 0 ? displayMime(file.filename, bytes) : file.mime;
      await db.$executeRaw`UPDATE campus_files SET received_bytes=${BigInt(receivedBytes)},mime=${mime},updated_at=clock_timestamp()
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      return { receivedBytes };
    });
  }

  async finish(c: CampusMediaContext, folder: CampusFileFolder, id: string) {
    return this.prisma.$transaction(async (db) => {
      const actor = await this.actor(db, c, true);
      const file = await this.find(db, c, folder, id, true);
      if (file.created_by !== actor) return unavailable();
      if (file.state === "READY") return project(file);
      if (file.received_bytes !== file.size_bytes) return conflict();
      let title = file.title;
      let description = file.description;
      if (file.replacement_of) {
        const previous = await this.find(db, c, folder, file.replacement_of, true);
        if (previous.state !== "READY" || previous.version !== file.replacement_version) return conflict();
        title = previous.title;
        description = previous.description;
        await this.removeLocked(db, c, previous.id, actor);
      }
      const [saved] = await db.$queryRaw<StoredFile[]>`UPDATE campus_files SET state='READY',title=${title},description=${description},updated_at=clock_timestamp()
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid RETURNING *`;
      return project(saved!);
    });
  }

  async edit(c: CampusMediaContext, folder: CampusFileFolder, id: string, edit: Edit) {
    return this.prisma.$transaction(async (db) => {
      const actor = await this.actor(db, c, true);
      const file = await this.find(db, c, folder, id, true);
      if (file.state !== "READY") return unavailable();
      if (file.version !== edit.version) return conflict();
      const [saved] = await db.$queryRaw<StoredFile[]>`UPDATE campus_files SET title=${edit.title},description=${edit.description},
        version=version+1,updated_by=${actor}::uuid,updated_at=clock_timestamp()
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid RETURNING *`;
      return project(saved!);
    });
  }

  private async removeLocked(db: Db, c: CampusMediaContext, id: string, actor: string) {
    await db.$executeRaw`DELETE FROM campus_file_parts
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND file_id=${id}::uuid`;
    await db.$executeRaw`UPDATE campus_files SET state='DELETED',version=version+1,updated_at=clock_timestamp(),updated_by=${actor}::uuid
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
  }

  async remove(c: CampusMediaContext, folder: CampusFileFolder, id: string, version: number, draftOnly = false) {
    return this.prisma.$transaction(async (db) => {
      const actor = await this.actor(db, c, true);
      const file = await this.find(db, c, folder, id, true);
      if ((draftOnly && file.state !== "UPLOADING") ||
        (file.state === "UPLOADING" && file.created_by !== actor)) return unavailable();
      if (file.version !== version) return conflict();
      await this.removeLocked(db, c, id, actor);
      return { deleted: true };
    });
  }

  async read(c: CampusMediaContext, folder: CampusFileFolder, id: string) {
    const file = await readOnlyBusinessSnapshot(this.prisma, async (db) => {
      await this.actor(db, c);
      const row = await this.find(db, c, folder, id);
      if (row.state !== "READY") return unavailable();
      return project(row);
    });
    const service = this;
    const stream = Readable.from((async function* () {
      for (let part = 0, start = 0; start < file.sizeBytes; part++, start += CAMPUS_FILE_PART_BYTES) {
        const bytes = await readOnlyBusinessSnapshot(service.prisma, async (db) => {
          await service.actor(db, c);
          const [chunk] = await db.$queryRaw<Chunk[]>`SELECT p.checksum,p.encrypted_payload
            FROM campus_file_parts p JOIN campus_files f
              ON (p.tenant_id,p.campus_id,p.file_id)=(f.tenant_id,f.campus_id,f.id)
            WHERE p.tenant_id=${c.tenantId}::uuid AND p.campus_id=${c.campusId}::uuid AND p.file_id=${id}::uuid
              AND f.folder=${folder} AND f.state='READY' AND p.part_number=${BigInt(part)}`;
          if (!chunk) return unavailable();
          return service.crypto.open(chunk.encrypted_payload, { ...c, fileId: id, partNumber: part }, chunk.checksum);
        });
        if (bytes.length !== Math.min(CAMPUS_FILE_PART_BYTES, file.sizeBytes - start))
          reject(503, "FILE_UNAVAILABLE");
        yield bytes;
      }
    })(), { objectMode: false, highWaterMark: CAMPUS_FILE_PART_BYTES });
    return { file, stream };
  }
}
