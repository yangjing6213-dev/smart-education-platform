import { createHash, randomUUID } from "node:crypto";
import {
  CAMPUS_FILE_PART_BYTES as PART,
  homeworkLimit,
  type HomeworkInput,
  type HomeworkFile,
  type TrailMime,
} from "@student-care/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import { inspectCampusMedia, type PrivateCampusMedia } from "../campus-content/private-media.js";
import { fail, type Viewer } from "./access.js";
import { collectionJoin, slotJoin, slotScope, activeReviewer, type Tx } from "./homework-access.js";

const sql = Prisma.sql;
type Upload = Extract<HomeworkInput, { op: "file" }>;
const invalid = (): never => fail(400, "INVALID_MEDIA");
const videoError = (): never => fail(400, "WORK_VIDEO");
const tooLarge = (): never => fail(413, "WORK_LIMIT");
const unavailable = (): never => fail(409, "MEDIA_UNAVAILABLE");
const checksum = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const owner = (v: Viewer, slot: string) =>
  sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND slot_id=${slot}::uuid`;
const pending = (v: Viewer, slot: string) =>
  sql`${owner(v, slot)} AND author_id=${v.member}::uuid AND attached_turn IS NULL`;
const columns = sql`id,split_part(mime,'/',1) AS type,size_bytes AS size,seconds`;
export async function uploads(tx: Tx, v: Viewer, slot: string) {
  return tx.$queryRaw<HomeworkFile[]>`SELECT ${columns} FROM homework_files
    WHERE ${pending(v, slot)} AND seconds IS NOT NULL AND updated_at>now()-interval '24 hours' ORDER BY updated_at,id`;
}
export async function startWorkMedia(tx: Tx, v: Viewer, p: Upload, crypto?: PrivateCampusMedia) {
  if (!crypto) fail(503, "MEDIA_NOT_CONFIGURED");
  const id = randomUUID();
  await tx.$executeRaw`DELETE FROM homework_files WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid
    AND id IN (SELECT id FROM homework_files WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND attached_turn IS NULL
      AND updated_at<now()-interval '24 hours' ORDER BY updated_at LIMIT 12 FOR UPDATE SKIP LOCKED)`;
  const [row] = await tx.$queryRaw<
    { count: number; size: bigint }[]
  >`SELECT count(*)::int AS count,coalesce(sum(size_bytes),0) AS size
    FROM homework_files WHERE ${pending(v, p.slot)} AND updated_at>now()-interval '24 hours'`;
  // A bounded amount of spare space lets a parent replace a picture after a broken upload.
  if (!row || row.count >= 20 || Number(row.size) + p.size > 2 * homeworkLimit) tooLarge();
  await tx.$executeRaw`INSERT INTO homework_files(tenant_id,campus_id,id,author_id,slot_id,size_bytes,mime)
    VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${v.member}::uuid,${p.slot}::uuid,${p.size},${p.mime})`;
  return id;
}
export async function discardWorkMedia(tx: Tx, v: Viewer, slot: string, file: string) {
  const n = await tx.$executeRaw`DELETE FROM homework_files WHERE ${pending(v, slot)} AND id=${file}::uuid`;
  if (!n) fail(404);
}
export async function submissionFiles(
  tx: Tx,
  v: Viewer,
  slot: string,
  ids: string[],
  previous: HomeworkFile[],
) {
  const files = await tx.$queryRaw<
    (HomeworkFile & { attached: boolean })[]
  >`SELECT ${columns},attached_turn IS NOT NULL AS attached
    FROM homework_files WHERE ${owner(v, slot)} AND id IN (${Prisma.join(ids.map((id) => sql`${id}::uuid`))}) AND seconds IS NOT NULL
      AND (attached_turn IS NOT NULL OR (author_id=${v.member}::uuid AND updated_at>now()-interval '24 hours')) ORDER BY id FOR UPDATE`;
  if (files.length !== ids.length || files.some((f) => f.attached && !previous.some((p) => p.id === f.id)))
    unavailable();
  if (
    files.filter((f) => f.type === "video").length > 1 ||
    files.filter((f) => f.type === "image").length > 9 ||
    files.reduce((a, f) => a + f.size, 0) > homeworkLimit
  )
    tooLarge();
  return ids.map((id) => {
    const f = files.find((file) => file.id === id)!;
    return { id, type: f.type, size: f.size, seconds: f.seconds };
  });
}
export async function commitFiles(tx: Tx, v: Viewer, slot: string, turn: number, files: HomeworkFile[]) {
  await tx.$executeRaw`UPDATE homework_files SET attached_turn=${turn} WHERE ${pending(v, slot)}
    AND id IN (${Prisma.join(files.map((f) => sql`${f.id}::uuid`))})`;
}

// Walk bounded ISO BMFF boxes, never searching binary samples for text. Keep byte offsets
// intact when removing container metadata so range playback still works on iOS.
// Read the movie and video track independently. A movie header alone can describe
// an empty, truncated or much longer clip. Offsets are absolute, so replace
// location metadata with equal-length free space before encrypting each part.
function videoDuration(b: Buffer) {
  type Range = { start: number; end: number };
  type Track = {
    video?: boolean;
    clock?: Range;
    description?: Range;
    sizes?: Range;
    offsets?: Range;
    wide?: boolean;
  };
  const data: Range[] = [],
    tracks: Track[] = [];
  let mv = 0,
    headers = 0;
  function duration({ start, end }: Range) {
    const version = b[start],
      offset = start + (version === 1 ? 20 : 12);
    if (!(version === 0 || version === 1) || offset + (version === 1 ? 12 : 8) > end) videoError();
    const ticks = b.readUInt32BE(offset);
    const seconds =
      (version === 1 ? Number(b.readBigUInt64BE(offset + 4)) : b.readUInt32BE(offset + 4)) / ticks;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 60) videoError();
    return seconds;
  }
  function boxes(start: number, end: number, parent: string, track?: Track) {
    let p = start;
    while (p < end) {
      if (p + 8 > end || ++headers > 4096) videoError();
      let size = b.readUInt32BE(p),
        body = p + 8;
      const tag = b.toString("latin1", p + 4, p + 8);
      if (size === 1) {
        if (body + 8 > end) videoError();
        size = Number(b.readBigUInt64BE(body));
        body += 8;
      }
      if (size === 0) size = end - p;
      const next = p + size;
      if (!Number.isSafeInteger(next) || next > end || next < body) videoError();
      if (
        p === 0 &&
        (tag !== "ftyp" ||
          body + 8 > next ||
          !/^(qt {2}|isom|iso[2-9]|mp4[12]|avc1|M4V |dash|av01)$/u.test(b.toString("latin1", body, body + 4)))
      )
        videoError();
      const range = { start: body, end: next };
      if (!parent && tag === "mdat" && next > body) data.push(range);
      if (!parent && tag === "moov") boxes(body, next, tag);
      if (parent === "moov" && tag === "mvhd") {
        if (mv) videoError();
        mv = duration(range);
      }
      if (parent === "moov" && tag === "trak") {
        const item: Track = {};
        tracks.push(item);
        boxes(body, next, tag, item);
      }
      if (track) {
        if (
          (parent === "trak" && tag === "mdia") ||
          (parent === "mdia" && tag === "minf") ||
          (parent === "minf" && tag === "stbl")
        )
          boxes(body, next, tag, track);
        if (parent === "mdia") {
          if (tag === "hdlr" && body + 12 <= next)
            track.video = b.toString("latin1", body + 8, body + 12) === "vide";
          if (tag === "mdhd") track.clock = range;
        }
        if (parent === "stbl") {
          if (tag === "stsd") track.description = range;
          if (tag === "stsz") track.sizes = range;
          if (tag === "stco" || tag === "co64") {
            track.offsets = range;
            track.wide = tag === "co64";
          }
        }
      }
      if (["udta", "meta", "uuid", "©xyz", "loci", "XMP_"].includes(tag)) {
        b.write("free", p + 4, 4, "latin1");
        b.fill(0, body, next);
      }
      p = next;
    }
  }
  boxes(0, b.length, "");
  const videos = tracks.filter((t) => t.video);
  const payload = data.reduce((n, d) => n + d.end - d.start, 0);
  if (!mv || !videos.length || !payload) videoError();
  for (const { clock, description, sizes, offsets, wide } of videos) {
    if (!clock || !description || !sizes || !offsets) return videoError();
    mv = Math.max(mv, duration(clock));
    const entry = description.start + 8;
    if (
      entry + 86 > description.end ||
      !b.readUInt32BE(entry - 4) ||
      b.readUInt32BE(entry) < 86 ||
      entry + b.readUInt32BE(entry) > description.end ||
      !b.readUInt16BE(entry + 32) ||
      !b.readUInt16BE(entry + 34)
    )
      videoError();
    if (sizes.start + 12 > sizes.end || offsets.start + 8 > offsets.end) videoError();
    const unit = b.readUInt32BE(sizes.start + 4),
      count = b.readUInt32BE(sizes.start + 8);
    const width = wide ? 8 : 4,
      chunks = b.readUInt32BE(offsets.start + 4);
    if (
      !count ||
      count > 65536 ||
      !chunks ||
      chunks > count ||
      offsets.start + 8 + chunks * width !== offsets.end ||
      sizes.start + 12 + (unit ? 0 : count * 4) !== sizes.end
    )
      videoError();
    let bytes = 0;
    for (let i = 0; i < count; i++) bytes += unit || b.readUInt32BE(sizes.start + 12 + i * 4);
    if (!bytes || bytes > payload) videoError();
    for (let i = 0; i < chunks; i++) {
      const p = offsets.start + 8 + i * width;
      const offset = wide ? Number(b.readBigUInt64BE(p)) : b.readUInt32BE(p);
      if (!data.some((d) => offset >= d.start && offset < d.end)) videoError();
    }
  }
  return mv;
}
export function inspectWorkFile(mime: TrailMime, b: Buffer) {
  if (mime === "video/mp4" || mime === "video/quicktime") return videoDuration(b);
  if (!mime.startsWith("image/")) invalid();
  try {
    inspectCampusMedia(mime, b, homeworkLimit);
  } catch {
    invalid();
  }
  // Pictures are exported upright on the device. Disallow sidecar metadata in
  // alt formats and remove camera metadata from JPEG before accepting it.
  if (mime === "image/jpeg") {
    for (let p = 2; p + 4 < b.length;) {
      if (b[p] !== 255) invalid();
      while (b[p] === 255) p++;
      const type = b[p++]!;
      if (type === 0xda) break;
      if (type === 1 || (type >= 0xd0 && type <= 0xd7)) continue;
      const n = b.readUInt16BE(p);
      if (n < 2 || p + n > b.length) invalid();
      if ((type >= 0xe1 && type <= 0xef && type !== 0xee) || type === 0xfe) b.fill(0, p + 2, p + n);
      p += n;
    }
  } else if (mime === "image/webp") {
    for (let p = 12; p + 8 <= b.length;) {
      const len = b.readUInt32LE(p + 4);
      if (["EXIF", "XMP "].includes(b.toString("latin1", p, p + 4))) invalid();
      p += 8 + len + (len % 2);
    }
  } else {
    for (let p = 8; p + 12 <= b.length; p += 12 + b.readUInt32BE(p))
      if (["eXIf", "iTXt", "tEXt", "zTXt", "acTL"].includes(b.toString("latin1", p + 4, p + 8))) invalid();
  }
  return 0;
}

const fileKey = (v: Viewer, id: string) =>
  sql`tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND file_id=${id}::uuid`;
const joinFiles = sql`FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
    JOIN homework_files f ON (f.tenant_id,f.campus_id,f.slot_id)=(r.tenant_id,r.campus_id,r.id)`;
export async function privateFile(tx: Tx, v: Viewer, id: string) {
  if (v.role === "admin") fail(404);
  const [file] = await tx.$queryRaw<
    { mime: TrailMime; size_bytes: number }[]
  >`SELECT f.mime,f.size_bytes ${joinFiles}
    WHERE f.id=${id}::uuid AND f.seconds IS NOT NULL AND ${slotScope(v)}
    AND (f.attached_turn IS NOT NULL OR (${v.role === "parent"} AND f.author_id=${v.member}::uuid AND f.updated_at>now()-interval '24 hours'))`;
  if (!file) fail(404);
  return { ...file, homework: true };
}
type Part = { part_number: number; checksum: string; encrypted: Uint8Array };
export async function writeHomeworkPart(
  tx: Tx,
  v: Viewer,
  id: string,
  index: number,
  bytes: Buffer,
  key: PrivateCampusMedia,
) {
  if (v.role !== "parent") fail(403);
  const [f] = await tx.$queryRaw<{ mime: TrailMime; size_bytes: number; received: number }[]>`
    SELECT f.mime,f.size_bytes,f.received ${joinFiles} WHERE ${slotScope(v)} AND NOT h.closed AND ${activeReviewer} AND r.state IN ('missing','pending','revise')
      AND f.author_id=${v.member}::uuid AND f.id=${id}::uuid AND f.attached_turn IS NULL AND f.updated_at>now()-interval '24 hours'
      FOR UPDATE OF f`;
  // Preserve the existing parent write denial without revealing whether an id exists.
  if (!f) fail(403);
  const offset = index * PART,
    size = f.size_bytes,
    end = offset + bytes.length;
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset >= size ||
    Math.min(size - offset, PART) !== bytes.length
  )
    invalid();
  const digest = checksum(bytes),
    where = fileKey(v, id);
  if (offset < f.received) {
    const [stored] = await tx.$queryRaw<
      { original_checksum: string }[]
    >`SELECT original_checksum FROM homework_parts WHERE ${where} AND part_number=${index}`;
    if (stored?.original_checksum !== digest) fail(409);
    return { received: end };
  }
  if (offset !== f.received) fail(409);
  let seconds: number | null = null;
  if (end === size) {
    const all = Buffer.alloc(size),
      digests: string[] = [];
    for (let start = 0; start < index; start += 6) {
      const parts = await tx.$queryRaw<
        Part[]
      >`SELECT part_number,checksum,encrypted FROM homework_parts WHERE ${where}
        AND part_number>=${start} AND part_number<${Math.min(index, start + 6)} ORDER BY part_number`;
      for (const part of parts) {
        if (part.part_number !== digests.length) unavailable();
        key
          .open(part.encrypted, { ...v, fileId: id, partNumber: part.part_number }, part.checksum)
          .copy(all, part.part_number * PART);
        digests.push(part.checksum);
      }
    }
    if (digests.length !== index) unavailable();
    bytes.copy(all, offset);
    seconds = inspectWorkFile(f.mime, all);
    for (let i = 0; i < index; i++) {
      const chunk = all.subarray(PART * i, PART * (i + 1)),
        hash = checksum(chunk);
      if (hash !== digests[i]) {
        const data = key.seal(chunk, { ...v, fileId: id, partNumber: i }, hash);
        await tx.$executeRaw`UPDATE homework_parts SET encrypted=${data},checksum=${hash} WHERE ${where} AND part_number=${i}`;
      }
    }
    bytes = all.subarray(offset);
  }
  const hash = checksum(bytes),
    payload = key.seal(bytes, { ...v, fileId: id, partNumber: index }, hash);
  await tx.$executeRaw`INSERT INTO homework_parts(tenant_id,campus_id,file_id,part_number,original_checksum,checksum,encrypted)
    VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid,${index},${digest},${hash},${payload})`;
  await tx.$executeRaw`UPDATE homework_files SET received=${end},seconds=${seconds}::float8,updated_at=clock_timestamp()
    WHERE tenant_id=${v.tenantId}::uuid AND campus_id=${v.campusId}::uuid AND id=${id}::uuid`;
  return { received: end };
}
