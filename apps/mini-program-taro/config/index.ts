/// <reference types="node" />
import { resolve } from "node:path";
const environment =
  (
    globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env ?? {};

const outputRoot = environment.TARO_APP_OUTPUT_ROOT ?? "dist";

const apiBase = environment.TARO_APP_API_BASE_URL ?? "";
// Tongxin serves public /assets/ on the website, outside the API gateway.
const defaultAssetOrigin = /^https:\/\/api\.enhe-tongxin\.com(?::443)?\/?$/i.test(apiBase)
  ? "https://www.enhe-tongxin.com"
  : apiBase;

const config = {
  projectName: "student-care-mini-taro",
  date: "2026-10-20",
  designWidth: 750,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    828: 1.81 / 2,
  },
  sourceRoot: "src",
  outputRoot,
  copy: {
    patterns: [{
      from: resolve(__dirname, "../../user-web/public/assets/school-day"),
      ignore: ["**/*.webp"],
      to: resolve(__dirname, "..", outputRoot, "assets/school-day"),
    }, {
      // WeChat omitted the local WebP illustrations from the iPhone package.
      from: resolve(__dirname, "../src/assets/school-day"),
      to: resolve(__dirname, "..", outputRoot, "assets/school-day"),
    }, {
      from: resolve(__dirname, "../../../docs/user-guides/screenshots/mini-program"),
      to: resolve(__dirname, "..", outputRoot, "pages/usage-guide/assets"),
    }],
  },
  framework: "react",
  compiler: "webpack5",
  defineConstants: {
    __TARO_API_BASE_URL__: JSON.stringify(apiBase),
    __TARO_PUBLIC_ASSET_ORIGIN__: JSON.stringify(environment.TARO_APP_PUBLIC_ASSET_ORIGIN ?? defaultAssetOrigin),
    __TARO_PUBLIC_REFERENCE__: JSON.stringify(environment.TARO_APP_PUBLIC_REFERENCE ?? ""),
    __TARO_ALLOW_LOCAL_HTTP__: JSON.stringify(environment.TARO_APP_ALLOW_LOCAL_HTTP === "true"),
  },
  cache: {
    enable: false,
  },
  mini: {
    // Keep Chinese text in UTF-8 instead of six-byte escape sequences.
    terser: { config: { output: { ascii_only: false } } },
    compile: { include: [resolve(__dirname,"../../../packages/contracts/src"),resolve(__dirname,"../../../packages/brand-assets/campus-dynamics.ts"),resolve(__dirname,"../../../packages/brand-assets/school-day.ts")] },
    postcss: {
      autoprefixer: {
        enable: true,
      },
      pxtransform: {
        enable: true,
      },
    },
  },
  h5: {},
};

export default config;
