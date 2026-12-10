import { readFile } from "node:fs/promises";
import { LicensingError } from "../modules/licensing/types.js";

const imageLimit = 2 * 1024 * 1024;
export function codeImageType(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  return null;
}
function unavailable() {
  return new LicensingError(
    "WECHAT_CODE_UNAVAILABLE",
    503,
    "微信未能生成机构小程序码，可先使用机构入口。",
  );
}
export function wechatCodeProvider(tokenFile: string | undefined, request = fetch) {
  if (!tokenFile) return undefined;
  return async ({ page, scene }: { page: string; scene: string }) => {
    try {
      if (page !== "pages/visitor/home/index" || !/^[a-z0-9-]{2,32}$/.test(scene))
        throw unavailable();
      // The authorized token service may rotate this mounted file without restarting the API.
      const token = (await readFile(tokenFile, "utf8")).trim();
      if (!/^\S{16,2048}$/.test(token)) throw unavailable();
      const url = new URL("https://api.weixin.qq.com/wxa/getwxacodeunlimit");
      url.searchParams.set("access_token", token);
      const response = await request(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(7000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ page, scene, check_path: true, env_version: "release" }),
      });
      if (
        !response.ok ||
        !response.body ||
        Number(response.headers.get("content-length")) > imageLimit
      )
        throw unavailable();
      const reader = response.body.getReader(),
        parts: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > imageLimit) {
          await reader.cancel();
          throw unavailable();
        }
        parts.push(value);
      }
      const bytes = Buffer.concat(parts, size);
      if (!codeImageType(bytes)) throw unavailable();
      return bytes;
    } catch {
      throw unavailable();
    } // URLs carrying the access token and upstream responses must not reach logs.
  };
}
