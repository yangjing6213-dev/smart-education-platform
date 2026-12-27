import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { frozenTask01To05Evidence } from "./verify_task_06.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(join(root, file));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex").toUpperCase();

// Task 06 verified its original branch, change set, absence of remotes and V9.
// Keep that verifier immutable. Current checkouts use V42 and the approved A1 packages.
const pins = new Map([
  ...frozenTask01To05Evidence,
  [
    "scripts/verify_task_06.mjs",
    "318381ED32B68D737FDEE601928D24F735DE21FCFD8811460F5DDB4AE55A71F9",
  ],
  [
    "SHA256SUMS_PHASE_1B_TASK_06.txt",
    "92C49EE2DFDC594DD9F347BE4BA698958AF9BE1DCE8CEA4D1EE3BF19539DBBF5",
  ],
  [
    "docs/reviews/PHASE_1B_TASK_06_REVIEW.md",
    "48C3799F74D56B300E03D155A1A9160A9930041598267F5862482573FF0E2A17",
  ],
  [
    "docs/project/PHASE_1B_TASK_06_ACCEPTANCE.md",
    "0B690B77CF4C08653FAE3495ABB9B218C640E8C4F02121CC14DEE0557850F68C",
  ],
  [
    "artifacts/review-package/student-care-platform-phase1b-task-06-review-pack-v1.0.zip",
    "E30E444ACC507DC4CCF0053B3261545F5DED8C84D8C8293678C7F0EBA8208855",
  ],
  [
    "docs/project/PHASE_1B_GOVERNANCE_AND_API_FRAMEWORK_AUTHORITY_V42.md",
    "7BECA819534A223D84C4D95FD117FC68C4B9CD4CDFC2E5345AF09E9547D188AB",
  ],
  ["pnpm-lock.yaml", "A4FF4F91B26ED51C8010249495263A1302054B0E70FE1A0CE97F1EB69D516924"],
]);

export function verifyWorkspace(load = read, archiveRoot) {
  const text = (file) => load(file).toString("utf8");
  for (const [file, expected] of pins) {
    // These two ZIPs were deliberately not committed. Their signed-off paths and
    // digests are in the pinned acceptance records. Also check bytes on archival runs.
    const external = /\/student-care-platform-phase1b-task-(0[45])-review-pack-v1\.0\.zip$/.exec(
      file,
    );
    if (external) {
      const acceptance = text("docs/project/PHASE_1B_TASK_" + external[1] + "_ACCEPTANCE.md").split(
        /\r?\n/,
      );
      assert(acceptance.includes("STAGE_C1_ZIP_PATH=" + file), file);
      assert(acceptance.includes("STAGE_C1_ZIP_SHA256=" + expected), file);
      if (archiveRoot) assert.equal(sha(readFileSync(join(archiveRoot, file))), expected, file);
    } else {
      assert.equal(sha(load(file)), expected, file);
    }
  }
  const admin = JSON.parse(text("apps/admin-web/package.json"));
  assert.deepEqual(admin.dependencies, {
    "lucide-react": "1.80.0",
    next: "16.4.5",
    react: "19.3.0",
    "react-dom": "19.3.0",
  });
  assert.deepEqual(admin.devDependencies, {
    "@types/react": "19.3.0",
    "@types/react-dom": "19.3.0",
    playwright: "1.60.0",
  });
  const teacher = text("apps/api/src/modules/teachers/public-profile.service.ts");
  const card = /export interface PublicTeacherCard \{([\s\S]*?)\n\}/.exec(teacher)?.[1];
  assert(card, "Missing public teacher projection");
  assert.doesNotMatch(card, /\bversion\b/);
  assert.match(
    text("apps/api/src/routes/public-teachers.route.ts"),
    /"\/public\/teachers\/:profileId",\s*\{\s*config:\s*\{\s*authRequired: false,\s*scopeRequired: false\s*\}/,
  );
  assert.match(text("apps/api/src/server.ts"), /\bregisterPublicTeacherRoutes\(/);
  const main = text("apps/admin-web/src/main.ts");
  assert.match(main, /\bPublicTeacherIntroductionsPage\(/);
  assert.match(main, /"\/admin\/public-teachers"/);
  assert.match(
    text("apps/admin-web/src/pages/public-teachers.tsx"),
    /route: "\/admin\/public-teachers"/,
  );
  const { scripts } = JSON.parse(text("package.json"));
  for (const target of ["test", "test:coverage"]) {
    assert(
      scripts[target].includes("apps/api/dist/src/modules/teachers/public-profile.test.js"),
      target,
    );
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  verifyWorkspace(read, process.env.TASK06_EVIDENCE_ROOT);
  process.stdout.write("WORKSPACE_STRUCTURE_VERIFY=PASS\n");
}
