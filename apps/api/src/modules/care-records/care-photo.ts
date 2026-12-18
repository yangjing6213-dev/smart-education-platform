import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { inspectCampusMedia, type PrivateCampusMedia } from "../campus-content/private-media.js";

type Db = Prisma.TransactionClient | PrismaClient;
type ScopedRecord = { tenantId: string; campusId: string; id: string };
type Photo = { bytes: Buffer; checksum: string };

// The attachment travels with the same version-checked transaction as its six observations.
// Remove metadata (including GPS, EXIF thumbnails and comments) before encryption.
export function decodeCarePhoto(input: {photo_base64?: string | null; photo_authorized?: true}): Photo | null | undefined | false {
  const raw = input.photo_base64;
  if (raw === undefined || raw === null) return "photo_authorized" in input ? false : raw;
  if (input.photo_authorized !== true || typeof raw !== "string" || !raw || raw.length > 61440) return false;
  try {
    const src = Buffer.from(raw, "base64");
    if (src.toString("base64") !== raw) return false;
    inspectCampusMedia("image/jpeg", src, 45 * 1024);
    const chunks = [src.subarray(0, 2)];
    let at = 2;
    let framed = false;
    let scanned = false;
    while (at < src.length - 2) {
      const start = at;
      if (src[at++] !== 0xff) return false;
      while (src[at] === 0xff) at++;
      const tag = src[at++]!;
      const len = src.readUInt16BE(at);
      if (len < 2 || at + len > src.length - 2) return false;
      if (tag === 0xc0 || tag === 0xc1 || tag === 0xc2) {
        if (framed || src.readUInt16BE(at+3) > 2048 || src.readUInt16BE(at+5) > 2048) return false;
        framed = true;
      }
      at += len;
      if (tag === 0xfe || (tag >= 0xe0 && tag <= 0xef)) continue;
      if (![0xc0,0xc1,0xc2,0xc4,0xdb,0xdd,0xda].includes(tag)) return false;
      if (tag === 0xda) {
        if (!framed || len < 6) return false;
        const scan = at;
        while (at < src.length-2) {
          if (src[at] !== 0xff) { at++; continue; }
          const next = src[at+1]!;
          if (next !== 0 && (next < 0xd0 || next > 0xd7)) break;
          at += 2;
        }
        if (at === scan) return false;
        scanned = true;
      }
      chunks.push(src.subarray(start, at));
    }
    if (!scanned || at !== src.length-2) return false;
    chunks.push(src.subarray(at));
    const bytes = Buffer.concat(chunks);
    return { bytes, checksum: inspectCampusMedia("image/jpeg", bytes, 45 * 1024).checksum };
  } catch { return false; }
}

export async function savePhoto(db: Db, row: ScopedRecord, codec: PrivateCampusMedia | undefined, photo: Photo | null | undefined) {
  if (photo === undefined) return;
  if (photo === null) {
    await db.$executeRaw`DELETE FROM care_record_photos WHERE tenant_id=${row.tenantId}::uuid
      AND campus_id=${row.campusId}::uuid AND record_id=${row.id}::uuid`;
    return;
  }
  if (!codec) throw new Error("Care photo storage unavailable");
  const encrypted = codec.seal(photo.bytes, { ...row, fileId: row.id }, photo.checksum);
  await db.$executeRaw`INSERT INTO care_record_photos (tenant_id, campus_id, record_id, checksum, encrypted)
      VALUES (${row.tenantId}::uuid,${row.campusId}::uuid,${row.id}::uuid,${photo.checksum},${encrypted})
      ON CONFLICT (tenant_id, campus_id, record_id)
      DO UPDATE SET checksum=EXCLUDED.checksum, encrypted=EXCLUDED.encrypted`;
}

export async function photoFlags<T extends {id:string}>(db: Db, rows: ScopedRecord[], visible: T[]) {
  if (!visible.length) return visible;
  const allowed = new Set(visible.map(r => r.id));
  const ids = rows.filter(r=>allowed.has(r.id)).map(({tenantId,campusId,id}) =>
    ({tenant_id:tenantId,campus_id:campusId,record_id:id}));
  const found = await db.$queryRaw<{record_id:string}[]>`SELECT p.record_id FROM care_record_photos p
    JOIN jsonb_to_recordset(${JSON.stringify(ids)}::jsonb) AS s(tenant_id uuid, campus_id uuid, record_id uuid)
    USING (tenant_id,campus_id,record_id)`;
  const attached = new Set(found.map(p=>p.record_id));
  return visible.map(v=>attached.has(v.id) ? {...v, has_photo:true as const} : v);
}

export async function readPhoto(db: Db, row: ScopedRecord, codec: PrivateCampusMedia | undefined) {
  const [file] = await db.$queryRaw<{encrypted:Uint8Array;checksum:string}[]>`SELECT encrypted, checksum FROM care_record_photos
    WHERE tenant_id=${row.tenantId}::uuid AND campus_id=${row.campusId}::uuid AND record_id=${row.id}::uuid`;
  if (!file) return null;
  if (!codec) throw new Error("Care photo storage unavailable");
  return codec.open(file.encrypted, {...row, fileId:row.id}, file.checksum).toString("base64");
}
