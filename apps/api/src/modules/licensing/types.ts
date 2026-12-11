import type { LicensingStore } from "./store.js";

export type LicenseFeature = "core" | "fees" | "attendance";
export type EffectiveState = "UNACTIVATED" | "ACTIVE" | "EXPIRED" | "SUSPENDED" | "REVOKED";
export type OrganizationBrand = Partial<
  Record<"name" | "logo" | "color" | "phone" | "address" | "hero" | "shareText", string>
>;
export interface LicenseStatus {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  publicRef: string | null;
  status: EffectiveState;
  plan: string;
  features: LicenseFeature[];
  startsAt: string | null;
  endsAt: string | null;
  remainingDays: number;
  contact: string;
  brand: OrganizationBrand;
  version: number;
  generation: number;
}
export interface MemberStatus {
  organizationId: string;
  name: string;
  status: "ACTIVE" | "UNAVAILABLE";
  brand: OrganizationBrand;
  attendanceEnabled?: boolean;
}
export class LicensingError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export type LicensingOperations = Pick<
  LicensingStore,
  | "isOwner"
  | "listMemberships"
  | "getSelection"
  | "select"
  | "effect"
  | "publicLogo"
  | "publicBySlug"
  | "publicByRef"
  | "status"
  | "history"
  | "brand"
  | "redeem"
  | "acceptInvite"
  | "ownerList"
  | "ownerDetail"
  | "createOrganization"
  | "issueInvite"
  | "listInvites"
  | "voidInvite"
  | "issueCode"
  | "listCodes"
  | "voidCode"
  | "manage"
  | "ownerHistory"
>;
