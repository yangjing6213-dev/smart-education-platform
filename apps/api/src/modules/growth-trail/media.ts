import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  CAMPUS_FILE_PART_BYTES as PART,
  type TrailInput,
  type TrailMedia,
  type TrailMime,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { inspectCampusMedia, type PrivateCampusMedia } from "../campus-content/private-media.js";
import {privateFile,writeHomeworkPart} from "./homework-media.js";
import { fail, viewer, visible, type TrailContext, type Viewer } from "./access.js";

type Tx = Prisma.TransactionClient;
type FileRow = {
  id: string;
  mime: TrailMime;
  size_bytes: bigint;
  received: bigint;
  class_ref: string;
  note_id: string | null;
  author_id: string;
};
const unavailable = (): never => fail(409, "MEDIA_UNAVAILABLE");
function mediaCrypto(crypto?: PrivateCampusMedia) {
  if (!crypto) fail(503, "MEDIA_NOT_CONFIGURED");
  return crypto;
}
function mayUpload(v: Viewer, ref: string) {
  if (v.role !== "staff" || !v.classes.some((c) => c.ref === ref)) fail(403);
}
function ownDraft(v: Viewer, id: string) {
  return Prisma.sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND id=${id}::uuid AND author_id=${v.member}::uuid AND note_id IS NULL`;
}
export async function startMedia(
  tx: Tx,
  v: Viewer,
  p: TrailInput["upload"],
  crypto?: PrivateCampusMedia,
) {
  mayUpload(v, p.classRef);
  mediaCrypto(crypto);
  const id = randomUUID();
  await tx.$executeRaw`DELETE FROM growth_trail_media WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid
    AND id IN (SELECT id FROM growth_trail_media WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid
      AND note_id IS NULL AND updated_at<now()-interval '24 hours' LIMIT 8 FOR UPDATE SKIP LOCKED)`;
  await tx.$executeRaw`INSERT INTO growth_trail_media (tenant_id,campus_id,id,author_id,class_ref,mime,size_bytes)
    VALUES (${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${v.member}::uuid,${p.classRef},${p.mime},${BigInt(p.size)})`;
  return { id };
}
export async function discardMedia(tx: Tx, v: Viewer, id: string) {
  if (v.role !== "staff") fail(403);
  const removed = await tx.$executeRaw`DELETE FROM growth_trail_media WHERE ${ownDraft(v, id)}`;
  if (!removed) fail(404);
  return { id };
}

// Inspect the container signature before storing a chunk. Never serve HTML, SVG, or an arbitrary claimed content type.
function inspect(f: FileRow, bytes: Buffer, offset: number) {
  const size = Number(f.size_bytes),
    first = offset === 0,
    last = offset + bytes.length === size;
  const invalid = (): never => fail(400, "INVALID_MEDIA");
  if (first && last && (f.mime === "video/mp4" || f.mime.startsWith("image/"))) {
    try {
      inspectCampusMedia(f.mime, bytes);
    } catch {
      invalid();
    }
    return;
  }
  if (first) {
    if (bytes.length < 24) invalid();
    switch (f.mime) {
      case "image/png":
        if (
          bytes.toString("hex", 0, 16) !== "89504e470d0a1a0a0000000d49484452" ||
          !bytes.readUInt32BE(16) ||
          !bytes.readUInt32BE(20)
        )
          invalid();
        break;
      case "image/jpeg":
        if (bytes.toString("hex", 0, 3) !== "ffd8ff") invalid();
        break;
      case "image/webp":
        if (
          bytes.toString("latin1", 0, 4) !== "RIFF" ||
          bytes.readUInt32LE(4) + 8 !== size ||
          !/^WEBPVP8[ LX]$/u.test(bytes.toString("latin1", 8, 16))
        )
          invalid();
        break;
      case "video/webm":
        if (bytes.toString("hex", 0, 4) !== "1a45dfa3" || !bytes.subarray(0, 128).includes("webm"))
          invalid();
        break;
      case "video/mp4":
      case "video/quicktime":
        if (
          bytes.toString("latin1", 4, 8) !== "ftyp" ||
          bytes.readUInt32BE(0) < 16 ||
          bytes.readUInt32BE(0) >= size ||
          !/^(qt {2}|isom|iso[2-9]|mp4[12]|avc1|M4V |dash|av01)$/u.test(
            bytes.toString("latin1", 8, 12),
          )
        )
          invalid();
        break;
    }
  }
  if (
    last &&
    f.mime === "image/jpeg" &&
    bytes.length >= 2 &&
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    invalid();
  if (
    last &&
    f.mime === "image/png" &&
    bytes.length >= 12 &&
    bytes.subarray(-12).toString("hex") !== "0000000049454e44ae426082"
  )
    invalid();
}
export async function writePart(
  tx: Tx,
  v: Viewer,
  id: string,
  index: number,
  bytes: Buffer,
  crypto?: PrivateCampusMedia,
) {
  if(v.role==="parent")return writeHomeworkPart(tx,v,id,index,bytes,mediaCrypto(crypto));
  if (v.role !== "staff") fail(403);
  const [file] = await tx.$queryRaw<
    FileRow[]
  >`SELECT * FROM growth_trail_media WHERE ${ownDraft(v, id)}
    AND updated_at>now()-interval '24 hours' FOR UPDATE`;
  if (!file) fail(404);
  mayUpload(v, file.class_ref);
  const offset = index * PART,
    size = Number(file.size_bytes),
    received = Number(file.received);
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset >= size ||
    Math.min(size - offset, PART) !== bytes.length
  )
    fail(400, "INVALID_MEDIA");
  const checksum = createHash("sha256").update(bytes).digest("hex");
  if (offset < received) {
    const [previous] = await tx.$queryRaw<
      { checksum: string }[]
    >`SELECT checksum FROM growth_trail_parts
      WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND file_id=${id}::uuid AND part_number=${BigInt(index)}`;
    if (previous?.checksum !== checksum) fail(409);
    return { received: offset + bytes.length };
  }
  if (offset !== received) fail(409);
  inspect(file, bytes, offset);
  const encrypted = mediaCrypto(crypto).seal(
    bytes,
    { ...v, fileId: id, partNumber: index },
    checksum,
  );
  await tx.$executeRaw`INSERT INTO growth_trail_parts (tenant_id,campus_id,file_id,part_number,checksum,encrypted)
    VALUES (${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${BigInt(index)},${checksum},${encrypted})`;
  await tx.$executeRaw`UPDATE growth_trail_media SET received=received+${bytes.length}, updated_at=clock_timestamp() WHERE ${ownDraft(v, id)}`;
  return { received: offset + bytes.length };
}

export async function attachMedia(tx: Tx, v: Viewer, id: string, ref: string, media: TrailMedia[]) {
  const ids = [...new Set(media.map((b) => b.id))];
  const campus = Prisma.sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid`;
  const selected = ids.length
    ? Prisma.sql`id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))})`
    : Prisma.sql`false`;
  if (ids.length) {
    const files = await tx.$queryRaw<
      FileRow[]
    >`SELECT * FROM growth_trail_media WHERE ${campus} AND ${selected}
      AND author_id=${v.member}::uuid AND class_ref=${ref} AND received=size_bytes
      AND (note_id=${id}::uuid OR (note_id IS NULL AND updated_at>now()-interval '24 hours')) ORDER BY id FOR UPDATE`;
    const kinds = new Map(files.map((f) => [f.id, f.mime.split("/")[0]]));
    if (media.some((item) => kinds.get(item.id) !== item.type)) unavailable();
    await tx.$executeRaw`UPDATE growth_trail_media SET note_id=${id}::uuid WHERE ${campus} AND ${selected}`;
  }
  await tx.$executeRaw`DELETE FROM growth_trail_media WHERE ${campus} AND note_id=${id}::uuid AND NOT (${selected})`;
}
function byteRange(header: string | undefined, size: number) {
  if (!header) return { start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/u.exec(header);
  if (!match || (!match[1] && !match[2])) fail(416);
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start > end ||
    start >= size
  )
    fail(416);
  return { start, end };
}

async function accessible(tx: Tx, v: Viewer, id: string) {
  const [row] = await tx.$queryRaw<
    FileRow[]
  >`SELECT * FROM growth_trail_media m WHERE m.tenant_id=${v.tenantId}::uuid AND m.campus_id=${v.campusId}::uuid
    AND m.id=${id}::uuid AND m.received=m.size_bytes AND
    ((m.note_id IS NULL AND m.author_id=${v.member}::uuid AND m.updated_at>now()-interval '24 hours')
      OR EXISTS(SELECT 1 FROM growth_trail_notes n WHERE ${visible(v, null)} AND n.id=m.note_id AND n.class_ref=m.class_ref))`;
  if(!row)return privateFile(tx,v,id);
  if (
    !v.classes.some((cl) => cl.ref === row.class_ref) ||
    (!row.note_id && v.role !== "staff")
  )
    fail(404);
  return {...row,homework:false};
}
export async function readMedia(
  db: PrismaClient,
  c: TrailContext,
  id: string,
  range: string | undefined,
  crypto?: PrivateCampusMedia,
) {
  const key = mediaCrypto(crypto);
  const file = await db.$transaction(async (tx) => accessible(tx, await viewer(tx, c), id), {
    isolationLevel: "RepeatableRead",
  });
  const size = Number(file.size_bytes),
    { start, end } = byteRange(range, size);
  // Recheck each part during long playback. A withdrawn note or a released relationship stops the stream.
  const stream = Readable.from(
    (async function* () {
      for (let i = Math.floor(start / PART); i <= Math.floor(end / PART); i++) {
        const part = await db.$transaction(
          async (tx) => {
            const current=await accessible(tx, await viewer(tx, c), id);
            if(current.homework!==file.homework)fail(404);
            const [row] = await tx.$queryRaw<
              { checksum: string; encrypted: Uint8Array }[]
            >`SELECT checksum,encrypted FROM ${file.homework?Prisma.sql`homework_parts`:Prisma.sql`growth_trail_parts`}
          WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND file_id=${id}::uuid AND part_number=${BigInt(i)}`;
            if (!row) fail(404);
            return key.open(row.encrypted, { ...c, fileId: id, partNumber: i }, row.checksum);
          },
          { isolationLevel: "RepeatableRead" },
        );
        if (part.byteLength !== Math.min(PART, size - i * PART)) unavailable();
        yield part.subarray(Math.max(0, start - i * PART), Math.min(PART, end + 1 - i * PART));
      }
    })(),
    { objectMode: false, highWaterMark: PART },
  );
  return { stream, mime: file.mime, size, start, end };
}
