const campusContentUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);

export const CAMPUS_GALLERY_PRESETS = ["encouragement", "clean-plate", "reading-trip", "learning-environment", "autumn-outing"] as const;
export type CampusGalleryPhoto = { source: "preset" | "media"; id: string; alt: string };
export type CampusGalleryDraft = { version: number; photos: CampusGalleryPhoto[] };
export type CampusGalleryRow = {
  id: string; version: number; status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  draft: CampusGalleryDraft; published: CampusGalleryPhoto[] | null;
  publishedVersion: number; updatedAt: string;
};
export type PublicCampusGallery = {
  configured: boolean; version: number; status: "PUBLISHED" | "UNPUBLISHED" | null;
  photos: CampusGalleryPhoto[];
};
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const keys = (v: Record<string, unknown>, wanted: string[]) => Object.keys(v).length === wanted.length && wanted.every(k => Object.prototype.hasOwnProperty.call(v, k));
const version = (v: unknown, minimum: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= minimum && v < 2147483647;
function photos(value: unknown): CampusGalleryPhoto[] | undefined {
  if (!Array.isArray(value) || value.length > 20) return;
  const result: CampusGalleryPhoto[] = [], seen = new Set<string>();
  for (const v of value) {
    if (!object(v) || !keys(v, ["source", "id", "alt"]) || typeof v.id !== "string" || typeof v.alt !== "string" || !v.alt.trim() || v.alt.length > 160 || Array.from(v.alt).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)) return;
    if (v.source !== "preset" && v.source !== "media") return;
    if (v.source === "preset" ? !(CAMPUS_GALLERY_PRESETS as readonly string[]).includes(v.id) : !campusContentUuid(v.id)) return;
    const id = v.source === "media" ? v.id.toLowerCase() : v.id, key = v.source + ":" + id;
    if (seen.has(key)) return;
    seen.add(key); result.push({ source: v.source, id, alt: v.alt.trim() });
  }
  return result;
}
export function parseCampusGalleryDraft(v: unknown): CampusGalleryDraft | undefined {
  if (!object(v) || !keys(v, ["version", "photos"]) || !version(v.version, 0)) return;
  const list = photos(v.photos);
  return list ? { version: v.version, photos: list } : undefined;
}
export function parseCampusGalleryRow(v: unknown): CampusGalleryRow | undefined {
  if (!object(v) || !keys(v, ["id", "version", "status", "draft", "published", "publishedVersion", "updatedAt"]) || !campusContentUuid(v.id) || !version(v.version, 1) || !version(v.publishedVersion, 0) || v.publishedVersion > v.version || !["DRAFT", "PUBLISHED", "UNPUBLISHED"].includes(String(v.status)) || typeof v.updatedAt !== "string" || !Number.isFinite(Date.parse(v.updatedAt))) return;
  const draft = parseCampusGalleryDraft(v.draft), snapshot = v.published === null ? null : photos(v.published);
  if (!draft || draft.version !== v.version || snapshot === undefined || (v.status === "PUBLISHED" && (!snapshot?.length || v.publishedVersion < 1))) return;
  return { id: v.id, version: v.version, status: v.status as CampusGalleryRow["status"], draft, published: snapshot, publishedVersion: v.publishedVersion, updatedAt: v.updatedAt };
}
export function parsePublicCampusGallery(v: unknown): PublicCampusGallery | undefined {
  if (!object(v) || !keys(v, ["configured", "version", "status", "photos"]) || typeof v.configured !== "boolean" || !version(v.version, 0)) return;
  const list = photos(v.photos);
  if (!list) return;
  if (!v.configured) return v.version === 0 && v.status === null && !list.length ? { configured: false, version: 0, status: null, photos: [] } : undefined;
  if (v.version < 1 || (v.status !== "PUBLISHED" && v.status !== "UNPUBLISHED") || (v.status === "PUBLISHED" ? !list.length : list.length !== 0)) return;
  return { configured: true, version: v.version, status: v.status, photos: list };
}
