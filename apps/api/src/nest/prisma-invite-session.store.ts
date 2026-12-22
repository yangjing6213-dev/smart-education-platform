import type { PrismaClient } from "../generated/prisma/client.js";
import type { InviteSession, InviteSessionStore } from "./invite-session-store.js";

export class PrismaInviteSessionStore implements InviteSessionStore {
  public constructor(private readonly prisma: Pick<PrismaClient, "inviteAuthSession" | "$executeRaw">) {}

  public async create(session: InviteSession): Promise<boolean> {
    // Prisma fills @default(now()) on the app clock. Use the database default
    // so session creation and membership changes are ordered on the same clock.
    const count = await this.prisma.$executeRaw`
      INSERT INTO invite_auth_sessions (token_hash, user_id, expires_at)
      VALUES (${session.tokenHash}, ${session.actorId}::uuid, ${session.expiresAt})`;
    return count === 1;
  }

  public async find(tokenHash: string): Promise<InviteSession | undefined> {
    const session = await this.prisma.inviteAuthSession.findUnique({
      where: { tokenHash, user: { status: "ACTIVE" } },
    });
    return session === null
      ? undefined
      : {
          tokenHash: session.tokenHash,
          actorId: session.userId,
          expiresAt: session.expiresAt,
        };
  }

  public async delete(tokenHash: string): Promise<void> {
    await this.prisma.inviteAuthSession.deleteMany({ where: { tokenHash } });
  }

  public async deleteByActor(actorId: string): Promise<void> {
    await this.prisma.inviteAuthSession.deleteMany({ where: { userId: actorId } });
  }

  public async deleteExpired(expiresAtOrBefore: Date): Promise<void> {
    await this.prisma.inviteAuthSession.deleteMany({
      where: { expiresAt: { lte: expiresAtOrBefore } },
    });
  }
}
