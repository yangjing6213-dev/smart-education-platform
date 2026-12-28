export const CAMPUS_TEXT_PREVIEW_BYTES = 128 * 1024;

export const CAMPUS_FILE_PART_BYTES = 512 * 1024;
export const campusFileFolders = ["guides", "resources"] as const;
export type CampusFileFolder = typeof campusFileFolders[number];
export const campusFileHeadings: Record<CampusFileFolder, string> = {
  guides: "教师培训指南",
  resources: "校区资源",
};

export interface CampusFile {
  id: string;
  name: string;
  title: string;
  description: string;
  sizeBytes: number;
  mime: string;
  version: number;
  updatedAt: string;
}

export const isCampusFileFolder = (value: unknown): value is CampusFileFolder =>
  (campusFileFolders as readonly unknown[]).includes(value);
export const isCampusFileId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(value);

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const exact = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(v, key));
const safeText = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string" || /[\p{Cc}\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value)) return;
  const text = value.normalize("NFC").trim();
  return Array.from(text).length <= max ? text : undefined;
};
const validVersion = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value < 2147483647;

export function parseCampusFileStart(value: unknown) {
  if (!object(value) || !(exact(value, ["name", "sizeBytes"]) || exact(value, ["name", "sizeBytes", "replace"]))) return null;
  let replace: { id: string; version: number } | undefined;
  if ("replace" in value) {
    if (!object(value.replace) || !exact(value.replace, ["id", "version"]) ||
      !isCampusFileId(value.replace.id) || !validVersion(value.replace.version)) return null;
    replace = { id: value.replace.id, version: value.replace.version };
  }
  const name = safeText(value.name, 180);
  if (!name || name === "." || name === ".." || /[/\\]/u.test(name) ||
    typeof value.sizeBytes !== "number" || !Number.isSafeInteger(value.sizeBytes) || value.sizeBytes < 1) return null;
  return { name, sizeBytes: value.sizeBytes, ...(replace ? { replace } : {}) };
}

export function isPublishedFileName(value: unknown): value is string {
  return typeof value === "string" && parseCampusFileStart({ name: value, sizeBytes: 1 })?.name === value;
}

export function isPublishedFileNames(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 12 && value.every(isPublishedFileName);
}

export function parseCampusFileEdit(value: unknown) {
  if (!object(value) || !exact(value, ["title", "description", "version"]) || !validVersion(value.version)) return null;
  const title = safeText(value.title, 180);
  const description = safeText(value.description, 500);
  return title && description !== undefined ? { title, description, version: value.version } : null;
}

export function parseCampusFileRemove(value: unknown) {
  if (!object(value) || !validVersion(value.version)) return null;
  const draftOnly = exact(value, ["version", "draftOnly"]) && value.draftOnly === true;
  return exact(value, ["version"]) || draftOnly ? { version: value.version, draftOnly } : null;
}

export function parseCampusFile(value: unknown): CampusFile | null {
  if (!object(value) || !isCampusFileId(value.id) ||
    !parseCampusFileStart({ name: value.name, sizeBytes: value.sizeBytes }) ||
    !parseCampusFileEdit({ title: value.title, description: value.description, version: value.version }) ||
    typeof value.mime !== "string" || !/^[a-z]+\/[a-z0-9.-]+$/u.test(value.mime) ||
    typeof value.updatedAt !== "string" || !Number.isFinite(Date.parse(value.updatedAt))) return null;
  const { id, name, title, description, sizeBytes, mime, version, updatedAt } = value as unknown as CampusFile;
  return { id, name, title, description, sizeBytes, mime, version, updatedAt };
}
