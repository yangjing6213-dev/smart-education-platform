// Creates only generated users in the dedicated disposable acceptance database.
import process from "node:process";
import { log } from "node:console";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { createApiApp } from "../../apps/api/dist/src/nest/api-app.js";
import { createProductionApiOptions } from "../../apps/api/dist/src/nest/production-api-options.js";
import {
  createSyntheticLicensingFixture,
  syntheticDatabase,
} from "../../apps/api/dist/test/organization-licensing-fixture.js";
const url = process.env.LICENSING_TEST_DATABASE_URL;
if (!url) throw Error("Dedicated synthetic database is required");
const db = syntheticDatabase(url);
const directory = process.env.LICENSING_FIXTURE_DIR ?? path.join(tmpdir(), "student-care-licensing-preview");
await mkdir(directory, { recursive: true, mode: 0o700 });
for (const name of ["DIRECTORY_PRIVATE_KEY_FILE", "CAMPUS_CONTENT_PRIVATE_KEY_FILE"]) {
  const file = path.join(directory, name.toLowerCase() + ".synthetic");
  try {
    await writeFile(file, randomBytes(32).toString("base64"), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  process.env[name] = file;
}
const fixture = await createSyntheticLicensingFixture(db);
process.env.LICENSING_LEGACY_PUBLIC_REF = fixture.a.publicRef;
const app = await createApiApp(createProductionApiOptions(db, []));
await app.listen(18769, "127.0.0.1");
await writeFile(path.join(directory, "preview-login.json"), JSON.stringify(fixture), {
  mode: 0o600,
});
log("Local licensing API is ready on 127.0.0.1:18769");
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  await app.close();
  await db.$disconnect();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
