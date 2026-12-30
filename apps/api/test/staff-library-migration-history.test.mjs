import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';

const deployedMigrationHashes = {
  '202610160001_org_scope_foundation': 'dacf925e926847c61376c85363b2184b43c507c1bdcccd85412f0139c017f48d',
  '202610160005_meal_plan_scope': 'c5c80a10f9c69208817597a6ee383f3b5d56c21b0671e725a6232b3e9c77f587',
  '202610170004_guardian_consent_scope': '13a085455249096dcb980396ad381deb4c1a2b2da05271fe0fdb1ad91760aacf',
  '202610170007_staff_daily_report_scope': 'd96486e36ac64021019ddd2c5beb00e4cdc041145450507a770aaba645c840ca',
};

for (const [migrationName, expectedSha256] of Object.entries(deployedMigrationHashes)) {
  test(`${migrationName} keeps the SQL already applied to the trial database`, () => {
    const sql = readFileSync(new URL(`../prisma/migrations/${migrationName}/migration.sql`, import.meta.url));
    const actualSha256 = createHash('sha256').update(sql).digest('hex');
    assert.equal(actualSha256, expectedSha256);
  });
}
