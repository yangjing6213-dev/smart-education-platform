import { scopedPublicReference } from "../auth/runtime-session";
import Taro from "@tarojs/taro";
import {
  parseCommunityPayload,
  type PublicCommunity,
} from "../../../../packages/contracts/src/website-community";
export async function communityId(): Promise<string> {
  const result = await Taro.getRandomValues({ length: 16 }),
    b = new Uint8Array(result.randomValues);
  if (b.length !== 16) throw new Error("暂时无法建立提交编号，请重试。");
  b[6] = (b[6]! & 15) | 64;
  b[8] = (b[8]! & 63) | 128;
  const hex = Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
export function publicCommunityUrl(path = ""): string {
  const reference = scopedPublicReference();
  const base = new URL(__TARO_API_BASE_URL__);
  if (
    (base.protocol !== "https:" &&
      !(
        __TARO_ALLOW_LOCAL_HTTP__ &&
        base.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(base.hostname)
      )) ||
    base.pathname !== "/" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !/^[A-Za-z0-9._~-]{1,128}$/u.test(reference)
  )
    throw new Error("机构公开资料尚未配置。");
  const url = new URL("/public/community" + path, base);
  url.searchParams.set("public_ref", reference);
  return url.toString();
}
export async function loadPublicCommunity(): Promise<PublicCommunity> {
  const response = await Taro.request({ url: publicCommunityUrl(), method: "GET", timeout: 8000 });
  if (response.statusCode !== 200) throw new Error("公开资料暂时无法读取，请稍后重试。");
  const data = parseCommunityPayload(response.data?.data, "public");
  if (!data) throw new Error("公开资料响应不正确，请稍后重试。");
  return data;
}
