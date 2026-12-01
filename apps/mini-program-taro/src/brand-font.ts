export const OPPO_FONT_URL =
  "https://www.enhe-tongxin.com/_next/static/media/OPPO%20Sans%204.0.076836f0.ttf";
export type BrandFontOptions = {
  family: string;
  source: string;
  global: boolean;
  success: () => void;
  fail: () => void;
};
export async function loadBrandFont(
  load: (options: BrandFontOptions) => void,
  url = OPPO_FONT_URL,
): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== "www.enhe-tongxin.com" ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/_next/static/media/OPPO%20Sans%204.0.076836f0.ttf"
  )
    return false;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 45000),
      finish = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
    try {
      load({
        family: "OPPO Sans 4.0",
        source: 'url("' + parsed.href + '")',
        global: true,
        success: () => finish(true),
        fail: () => finish(false),
      });
    } catch {
      finish(false);
    }
  });
}
