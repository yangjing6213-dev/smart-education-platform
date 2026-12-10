import {
  brandAssetPath,
  organizationId,
  organizationSlug,
  parseBrand,
  record,
  type Brand,
} from "./access.ts";
export type Entry = { kind: "slug" | "ref"; value: string } | { kind: "legacy" | "invalid" };
export type PublicOrganization = {
  id: string;
  slug: string;
  name: string;
  publicRef: string | null;
  available: boolean;
  brand: Brand;
};
export const validReference = (v: unknown): v is string =>
  typeof v === "string" && /^[a-zA-Z0-9._~-]{1,128}$/u.test(v);
export function entryFromQuery(query: Record<string, unknown>): Entry {
  const choices: Entry[] = [];
  if (Object.prototype.hasOwnProperty.call(query, "scene")) {
    try {
      const raw = typeof query.scene === "string" ? decodeURIComponent(query.scene) : "",
        value = raw.replace(/^s=/u, "");
      if (raw.length > 32 || !organizationSlug(value)) return { kind: "invalid" };
      choices.push({ kind: "slug", value });
    } catch {
      return { kind: "invalid" };
    }
  }
  if (Object.prototype.hasOwnProperty.call(query, "slug")) {
    if (!organizationSlug(query.slug)) return { kind: "invalid" };
    choices.push({ kind: "slug", value: query.slug });
  }
  if (Object.prototype.hasOwnProperty.call(query, "public_ref")) {
    if (!validReference(query.public_ref)) return { kind: "invalid" };
    choices.push({ kind: "ref", value: query.public_ref });
  }
  const first = choices[0];
  if (!first) return { kind: "legacy" };
  return choices.every(
    (choice) =>
      "value" in choice &&
      "value" in first &&
      choice.kind === first.kind &&
      choice.value === first.value,
  )
    ? first
    : { kind: "invalid" };
}
export function sharePath(slug: string) {
  if (!organizationSlug(slug)) throw Error("机构入口无效。");
  return "/pages/visitor/home/index?slug=" + slug;
}
export function officialEntryParameters(slug: string) {
  if (!organizationSlug(slug) || slug.length > 32) throw Error("场景参数无效。");
  return { scene: slug, page: "pages/visitor/home/index" };
}
export class PublicEntry {
  state: { organization: PublicOrganization | null; loading: boolean; error: string } = {
    organization: null,
    loading: false,
    error: "",
  };
  private sequence = 0;
  entry: Entry = { kind: "legacy" };
  private readonly load: (path: string) => Promise<unknown>;
  constructor(load: (path: string) => Promise<unknown>) {
    this.load = load;
  }
  clear() {
    this.sequence++;
    this.entry = { kind: "legacy" };
    this.state = { organization: null, loading: false, error: "" };
  }
  async open(entry: Entry) {
    const sequence = ++this.sequence;
    this.entry = entry;
    this.state = { organization: null, loading: true, error: "" };
    try {
      if (entry.kind === "invalid") throw Error("机构入口无效，请重新打开机构提供的链接。");
      const path =
        entry.kind === "slug"
          ? "/licensing/public/" + entry.value
          : entry.kind === "ref"
            ? "/licensing/public-ref/" + entry.value
            : "/licensing/public-entry";
      const value = await this.load(path);
      if (
        !record(value) ||
        !organizationId(value.id) ||
        !organizationSlug(value.slug) ||
        typeof value.name !== "string" ||
        typeof value.available !== "boolean" ||
        (value.publicRef != null && !validReference(value.publicRef)) ||
        (entry.kind === "slug" && entry.value !== value.slug) ||
        (entry.kind === "ref" && entry.value !== value.publicRef)
      )
        throw Error("机构入口暂时无法确认。");
      if (sequence !== this.sequence) return this.state;
      const brand = parseBrand(value.brand);
      this.state = {
        organization: {
          id: value.id,
          slug: value.slug,
          name: value.name,
          available: value.available,
          publicRef: value.publicRef ?? null,
          brand: value.available ? brand : { phone: brand.phone },
        },
        loading: false,
        error: "",
      };
    } catch {
      if (sequence === this.sequence)
        this.state = {
          organization: null,
          loading: false,
          error:
            entry.kind === "invalid"
              ? "机构入口无效，请重新打开机构提供的链接。"
              : "尚未确认机构入口。请使用机构分享的链接，或登录选择所属机构。",
        };
    }
    return this.state;
  }
}

export function brandAssetUrl(path: string | undefined, origin: string, local: boolean) {
  if (!brandAssetPath(path)) return "";
  try {
    const url = new URL(origin);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return "";
    if (
      url.protocol !== "https:" &&
      !(local && url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port)
    )
      return "";
    return new URL(path, url.origin).toString();
  } catch {
    return "";
  }
}
