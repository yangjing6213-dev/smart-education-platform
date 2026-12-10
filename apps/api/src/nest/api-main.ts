import type { INestApplication } from "@nestjs/common";
import { verifyLegacyLicensingBinding } from "./licensing-cutover.js";
import { createApiApp } from "./api-app.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { resolveApiListenConfig } from "./api-listen-config.js";
import { createProductionApiOptions } from "./production-api-options.js";
import { parseInviteAccountsJson } from "./invite-auth.service.js";
import { parseTrialAccounts, parsePersistedAccountOwner, verifyInvitedTrialDatabase } from "./invited-trial-preflight.js";

const invitedTrial = process.argv.slice(2).includes("--invited-trial");
const trialFailure = "Invited trial API startup checks failed.";

async function bootstrap(): Promise<void> {
  const listenConfig = resolveApiListenConfig(process.env);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for the Nest API.");

  const accountsJson = process.env.STUDENT_CARE_INVITE_ACCOUNTS_JSON;
  const owner = parsePersistedAccountOwner(process.env.STUDENT_CARE_INVITE_ACCOUNT_MODE, process.env.STUDENT_CARE_PERSISTED_OWNER);
  if (owner && !invitedTrial) throw new Error("Persistent account mode requires the invited database preflight.");
  const inviteAccounts = owner ? [] : invitedTrial
    ? parseTrialAccounts(accountsJson)
    : parseInviteAccountsJson(accountsJson);
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      options: "-c timezone=UTC",
      ...(invitedTrial ? { connectionTimeoutMillis: 4000 } : {}),
    }),
  });
  let app: INestApplication | undefined;
  try {
    await prisma.$connect();
    if (invitedTrial) await verifyInvitedTrialDatabase(prisma, inviteAccounts, owner);
    if (owner) await verifyLegacyLicensingBinding(prisma, owner.tenant_id, process.env.LICENSING_LEGACY_PUBLIC_REF);
    app = await createApiApp(createProductionApiOptions(prisma, inviteAccounts, owner));
    app.enableShutdownHooks();
    await app.listen(listenConfig.port, listenConfig.host);
  } catch (error) {
    try {
      await app?.close();
    } finally {
      await prisma.$disconnect();
    }
    throw error;
  }
}

// A peer that accepts TCP but never answers must not keep a rejected trial process alive.
const deadline = invitedTrial
  ? setTimeout(() => {
      console.error(trialFailure);
      process.exit(1);
    }, 12000)
  : undefined;
void bootstrap()
  .catch((error: unknown) => {
    if (invitedTrial) console.error(trialFailure);
    else console.error("Nest API failed to start.", error);
    process.exitCode = 1;
  })
  .finally(() => clearTimeout(deadline));
