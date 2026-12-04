import { selectedCampus,clearSelectedCampus } from "../campus/current-campus";
import Taro from "@tarojs/taro";
import { InviteSession } from "./invite-session";

const SESSION_STORAGE_KEY = "tongxin.invited-session.v1";
const REMEMBERED_USERNAME_KEY = "tongxin.remembered-invite-account.v1";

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

export const inviteSession = new InviteSession({
  baseUrl: __TARO_API_BASE_URL__,
  allowLocalHttp: __TARO_ALLOW_LOCAL_HTTP__,
  request: async (url, options) => {
    const response = await Taro.request({
      url,
      method: options.method,
      header: { ...options.headers,...(options.headers.Authorization&&selectedCampus()?{"x-campus-selection":selectedCampus()!}:{}) },
      ...(options.data === undefined ? {} : { data: options.data }),
      timeout: 8000,
    });
    return { statusCode: response.statusCode, data: response.data };
  },
  sessionStore: {
    load: () => Taro.getStorageSync(SESSION_STORAGE_KEY),
    save: (session) => { Taro.setStorageSync(SESSION_STORAGE_KEY, session);clearSelectedCampus(); },
    clear: () => { Taro.removeStorageSync(SESSION_STORAGE_KEY);clearSelectedCampus(); },
  },
});
