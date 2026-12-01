import assert from "node:assert/strict";
import test from "node:test";
import {WebsiteFeedbackError,websiteFeedbackMessage} from "../../../packages/brand-assets/website-feedback.ts";
test("operation feedback shows authored Chinese messages and hides native network or parse diagnostics",()=>{
 assert.equal(websiteFeedbackMessage(new WebsiteFeedbackError("状态已变化，请刷新。")),"状态已变化，请刷新。");
 assert.equal(websiteFeedbackMessage(new TypeError("Failed to fetch")),"网络连接暂不可用，请恢复后刷新重试。");
 assert.equal(websiteFeedbackMessage(new SyntaxError("Unexpected token PRIVATE_DIAGNOSTIC")),"资料暂不可用，请稍后刷新核对。");
});
