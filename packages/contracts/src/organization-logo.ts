export const ORGANIZATION_LOGO_MAX_BYTES = 512 * 1024;
export const ORGANIZATION_LOGO_ASSET_PATH = "/assets/organization-logo/";
export const ORGANIZATION_LOGO_MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
} as const;
export type OrganizationLogoMime = (typeof ORGANIZATION_LOGO_MIME)[keyof typeof ORGANIZATION_LOGO_MIME];

export function isOrganizationLogoMime(value: unknown): value is OrganizationLogoMime {
  return Object.values(ORGANIZATION_LOGO_MIME).some((mime) => value === mime);
}

export function organizationLogoFileMime(file: string): OrganizationLogoMime | undefined {
  const ext = /^[a-f0-9]{64}\.(png|jpg|webp)$/u.exec(file)?.[1] as keyof typeof ORGANIZATION_LOGO_MIME | undefined;
  return ext ? ORGANIZATION_LOGO_MIME[ext] : undefined;
}
