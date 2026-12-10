import { useState } from "react";
import Taro from "@tarojs/taro";
import { selectedCampus, clearSelectedCampus } from "../campus/current-campus";
import brandLogo from "../assets/brand-logo.png";
import { InviteSession } from "./invite-session";
import { OrganizationAccess } from "../organization/access";
import { loadBrandFont } from "../brand-font";
import {
  brandAssetUrl,
  PublicEntry,
  validReference,
  sharePath,
} from "../organization/public-entry";

const SESSION_STORAGE_KEY = "tongxin.invited-session.v1";
const REMEMBERED_USERNAME_KEY = "tongxin.remembered-invite-account.v1";
export const organizationPage = "/pages/organization/index";
export function rememberedInviteUsername(): string {
  try {
    const value: unknown = Taro.getStorageSync(REMEMBERED_USERNAME_KEY);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}
export function saveRememberedInviteUsername(username: string): void {
  if (username) Taro.setStorageSync(REMEMBERED_USERNAME_KEY, username);
  else Taro.removeStorageSync(REMEMBERED_USERNAME_KEY);
}
function showOrganizationBlock() {
  const pages = Taro.getCurrentPages();
  const route = pages[pages.length - 1]?.route ?? "";
  if (/^pages\/(admin|staff|parent)\//u.test(route) || route === "pages/account/index")
    void Taro.reLaunch({
      url:
        organizationPage +
        (organizationAccess.state.problem === "FEATURE" ? "?reason=feature" : ""),
    });
}
function clearPrivateData() {
  try {
    clearSelectedCampus();
  } catch {
    /* All API access still requires a verified organization. */
  }
  // Only the two filenames previously used by the payment-code viewer belong to this app.
  for (const extension of ["png", "jpg"]) {
    try {
      Taro.getFileSystemManager().unlinkSync(
        Taro.env.USER_DATA_PATH + "/tongxin-fee-collection." + extension,
      );
    } catch {
      /* File absent. */
    }
  }
}
export const organizationAccess = new OrganizationAccess(clearPrivateData, showOrganizationBlock);
export const inviteSession = new InviteSession({
  baseUrl: __TARO_API_BASE_URL__,
  allowLocalHttp: __TARO_ALLOW_LOCAL_HTTP__,
  organizations: organizationAccess,
  request: async (url, options) => {
    const campus = options.headers["x-organization-selection"] ? selectedCampus() : undefined;
    const header = { ...options.headers, ...(campus ? { "x-campus-selection": campus } : {}) };
    if (options.download) {
      const response = await Taro.downloadFile({ url, header });
      return { statusCode: response.statusCode, data: { data: { path: response.tempFilePath } } };
    }
    const response = await Taro.request({
      url,
      method: options.method,
      header,
      ...(options.data === undefined ? {} : { data: options.data }),
      timeout: 8000,
    });
    return { statusCode: response.statusCode, data: response.data };
  },
  sessionStore: {
    load: () => Taro.getStorageSync(SESSION_STORAGE_KEY),
    save: (session) => Taro.setStorageSync(SESSION_STORAGE_KEY, session),
    clear: () => Taro.removeStorageSync(SESSION_STORAGE_KEY),
  },
});
export const publicEntry = new PublicEntry((path) => inviteSession.getPublicOrganization(path));
export function hasOriginalBrand(reference: string | null | undefined) {
  return validReference(__TARO_PUBLIC_REFERENCE__) && reference === __TARO_PUBLIC_REFERENCE__;
}
let fontLoaded = false;
export function applyOriginalFont(reference: string | null | undefined) {
  if (fontLoaded || __TARO_ALLOW_LOCAL_HTTP__ || !hasOriginalBrand(reference)) return;
  fontLoaded = true;
  void loadBrandFont((options) => {
    void Promise.resolve(Taro.loadFontFace(options)).catch(() => options.fail());
  });
}
export const publicBrandImage = (asset: string | undefined) =>
  brandAssetUrl(asset, __TARO_PUBLIC_ASSET_ORIGIN__, __TARO_ALLOW_LOCAL_HTTP__);
export function currentBrand(publicOnly = false) {
  const { selected, license } = organizationAccess.state;
  const current =
    !publicOnly && selected
      ? { name: selected.name, publicRef: selected.publicRef, brand: license?.brand }
      : publicEntry.state.organization;
  const original = hasOriginalBrand(current?.publicRef);
  return {
    name: current?.brand?.name || current?.name || "机构服务",
    logo: publicBrandImage(current?.brand?.logo) || (original ? brandLogo : ""),
    original,
  };
}
export function loginPublicHome() {
  const org = publicEntry.state.organization ?? organizationAccess.state.selected;
  return org ? sharePath(org.slug) : "/pages/visitor/home/index";
}
export function useOrganizationPageSession() {
  const [bound] = useState(() => inviteSession.bindOrganizationPage());
  return {
    ...bound,
    get snapshot() {
      return bound.snapshot;
    },
    get organization() {
      return bound.organization;
    },
    get brand() {
      return currentBrand();
    },
    get publicHome() {
      const org = bound.organization?.selected;
      return org ? sharePath(org.slug) : organizationPage;
    },
    logout: async () => {
      const result = await bound.logout();
      publicEntry.clear();
      await Taro.reLaunch({ url: "/pages/auth/login/index" });
      return result;
    },
  };
}
export function scopedPublicReference() {
  const org = publicEntry.state.organization;
  if (!org?.available || !validReference(org.publicRef)) throw new Error("机构公开资料尚未确认。");
  return org.publicRef;
}
