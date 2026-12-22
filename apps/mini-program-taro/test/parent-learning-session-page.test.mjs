import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

async function read(path) {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
}

test("parent app registers the read-only summary and keeps fixed practice out of navigation", async () => {
  const config = await read("../src/app.config.ts");
  const home = await read("../src/pages/parent/home/index.tsx");
  assert.match(config, /"pages\/parent\/learning-summary\/index"/u);
  assert.doesNotMatch(config + home, /pages\/parent\/learning\/index/u);
  assert.doesNotMatch(home, /固定题目练习|学习辅助设置/u);
});

test("learning page gates the URL student through authenticated parent access and explicit consent", async () => {
  const page = await read("../src/pages/parent/learning/index.tsx");
  const client = await read("../src/learning/parent-learning-sessions.ts");
  assert.match(page, /useLoad/u);
  assert.match(page, /const authenticated = await inviteSession\.restore\(\)/u);
  assert.match(page, /hasRoleAccess\(authenticated, "PARENT"\)/u);
  assert.match(page, /resolveParentFixedLearningContext/u);
  assert.match(page, /loadParentBindingApplications/u);
  assert.match(page, /loadParentGuardianRelationships/u);
  assert.match(page, /Checkbox/u);
  assert.match(page, /grantLearningSupportConsent/u);
  assert.match(page, /revokeLearningSupportConsent/u);
  assert.match(page, /startFixedLearningSession/u);
  assert.match(page, /const activeSession = session\?\.status === "ACTIVE" \? session : null/u);
  assert.match(page, /requestNextLearningHint/u);
  assert.match(client, /expectedVersion: session\.version/u);
  assert.doesNotMatch(page, /<Input\b|<Textarea\b|<ImageUploader\b|needsTeacherFollowUp/u);
});

test("WeChat consent listens on the checkbox group and still requires a separate submit", async () => {
  const page = await read("../src/pages/parent/learning/index.tsx");
  const group = page.match(/<CheckboxGroup\b[\s\S]*?<\/CheckboxGroup>/u)?.[0] ?? "";
  assert.match(group, /onChange=\{[\s\S]*?setConsentChecked\(event\.detail\.value\.includes\("learning-support-consent"\)\)[\s\S]*?<Checkbox\b/u);
  assert.match(group, /value="learning-support-consent"[\s\S]*?checked=\{consentChecked\}/u);
  assert.doesNotMatch(group, /grantConsent\(/u);
  assert.match(page, /disabled=\{!consentChecked \|\| pending !== null\}[\s\S]*?onClick=\{\(\) => void grantConsent\(\)\}/u);
});

test("visible hint uses the same zero-based level as the button and the server", async () => {
  const page = await read("../src/pages/parent/learning/index.tsx");
  assert.match(page, /第\s*\{session\.visibleHint\.level\}\s*层提示/u);
  assert.match(page, /查看第\s*\{nextHint\}\s*层提示/u);
});
