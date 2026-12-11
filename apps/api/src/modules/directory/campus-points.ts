import type { Prisma } from "../../generated/prisma/client.js";
import type { CampusPointCommand, CampusPointState, PointOption } from "@student-care/contracts";
import { directoryReject, type DirectoryContext } from "../../nest/campus-directory.module.js";

type Tx = Prisma.TransactionClient;

export async function campusPointState(tx: Tx, c: DirectoryContext): Promise<CampusPointState> {
  const options = await tx.$queryRaw<PointOption[]>`SELECT id,kind,label,points,active,version
    FROM campus_point_options WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND archived_at IS NULL ORDER BY kind,label,id`;
  const ranking = await tx.$queryRaw<{ student_id: string; class_ref: string; score: bigint; balance: bigint }[]>`
    SELECT s.id AS student_id,s.class_ref,
      COALESCE(sum(e.delta) FILTER (WHERE e.kind<>'REDEEM'),0) AS score,COALESCE(sum(e.delta),0) AS balance
    FROM students s LEFT JOIN campus_effective_point_events e ON (e.tenant_id,e.campus_id,e.student_id)=(s.tenant_id,s.campus_id,s.id)
    WHERE s.tenant_id=${c.tenantId}::uuid AND s.campus_id=${c.campusId}::uuid AND s.status='ACTIVE'
    GROUP BY s.id,s.class_ref ORDER BY score DESC,balance DESC,s.id`;
  const history = await tx.$queryRaw<(Omit<CampusPointState["history"][number], "at"> & { created_at: Date })[]>`
    SELECT id,student_id,kind,label,delta,revision,created_at FROM campus_effective_point_events
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid ORDER BY created_at DESC,id LIMIT 200`;
  return { campus_id: c.campusId, options, ranking: ranking.map((row) => ({
    ...row, score: Number(row.score), balance: Number(row.balance),
  })), history: history.map(({ created_at, ...row }) => ({ ...row, at: created_at.toISOString() })) };
}

export async function applyCampusPointCommand(tx: Tx, c: DirectoryContext, actor: string, command: CampusPointCommand) {
  if (command.action === "SAVE_OPTION") {
    if (command.version === 0) {
      await tx.$executeRaw`INSERT INTO campus_point_options(tenant_id,campus_id,id,kind,label,points,active,version,updated_by_membership_id)
        VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${command.id}::uuid,${command.kind},${command.label},${command.points},${command.active},1,${actor}::uuid)`;
    } else {
      const changed = await tx.$executeRaw`UPDATE campus_point_options SET label=${command.label},points=${command.points},
        active=${command.active},version=version+1,updated_at=now(),updated_by_membership_id=${actor}::uuid
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.id}::uuid
          AND kind=${command.kind} AND version=${command.version} AND archived_at IS NULL`;
      if (changed !== 1) directoryReject(409, "POINT_OPTION_CHANGED");
    }
    return;
  }

  if (command.action === "DELETE_OPTION") {
    const changed = await tx.$executeRaw`UPDATE public.campus_point_options
      SET archived_at=now(),active=false,version=version+1,updated_at=now(),updated_by_membership_id=${actor}::uuid
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.option_id}::uuid
        AND version=${command.option_version} AND archived_at IS NULL`;
    if (changed === 1) return;
    const [receipt] = await tx.$queryRaw<{ archived: boolean }[]>`SELECT archived_at IS NOT NULL AS archived
      FROM public.campus_point_options WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid
        AND id=${command.option_id}::uuid AND version=${command.option_version + 1} AND updated_by_membership_id=${actor}::uuid`;
    if (!receipt?.archived) directoryReject(409, "POINT_OPTION_CHANGED");
    return;
  }

  if (command.action === "EDIT_RECORD" || command.action === "DELETE_RECORD") {
    await correctRecord(tx, c, actor, command);
    return;
  }

  const [previous] = await tx.$queryRaw<{ option_id: string; option_version: number; student_id: string; actor_membership_id: string; delta: number }[]>`
    SELECT option_id,option_version,student_id,actor_membership_id,delta FROM campus_point_events
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.id}::uuid`;
  if (previous) {
    if (previous.option_id !== command.option_id || previous.option_version !== command.option_version ||
      previous.student_id !== command.student_id || previous.actor_membership_id !== actor ||
      (command.points !== undefined && Math.abs(previous.delta) !== command.points)) directoryReject(409, "POINT_COMMAND_CONFLICT");
    return;
  }
  const scope = { tenantId: c.tenantId, campusId: c.campusId };
  if (!await tx.student.findFirst({ where: { ...scope, id: command.student_id, status: "ACTIVE" }, select: { id: true } }))
    directoryReject(404, "STUDENT_NOT_FOUND");
  const [option] = await tx.$queryRaw<PointOption[]>`SELECT id,kind,label,points,active,version FROM campus_point_options
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.option_id}::uuid AND archived_at IS NULL`;
  if (!option || !option.active || option.version !== command.option_version) directoryReject(409, "POINT_OPTION_CHANGED");
  const points = command.points ?? option.points;
  const delta = option.kind === "AWARD" ? points : -points;
  if ((await studentBalance(tx, c, command.student_id)) + BigInt(delta) < 0n)
    directoryReject(409, "POINT_BALANCE_LOW");
  await tx.$executeRaw`INSERT INTO campus_point_events
    (tenant_id,campus_id,id,student_id,option_id,option_version,kind,label,delta,actor_membership_id)
    VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${command.id}::uuid,${command.student_id}::uuid,${option.id}::uuid,${option.version},${option.kind},${option.label},${delta},${actor}::uuid)`;
}

async function studentBalance(tx: Tx, c: DirectoryContext, student: string) {
  const [balance] = await tx.$queryRaw<{ total: bigint }[]>`SELECT COALESCE(sum(delta),0) AS total
    FROM campus_effective_point_events WHERE tenant_id=${c.tenantId}::uuid
      AND campus_id=${c.campusId}::uuid AND student_id=${student}::uuid`;
  return balance!.total;
}

async function correctRecord(
  tx: Tx,
  c: DirectoryContext,
  actor: string,
  command: Extract<CampusPointCommand, { action: "EDIT_RECORD" | "DELETE_RECORD" }>,
) {
  const points = command.action === "EDIT_RECORD" ? command.points : null;
  const [receipt] = await tx.$queryRaw<{ event_id: string; revision: number; points: number | null; actor_membership_id: string }[]>`
    SELECT event_id,revision,points,actor_membership_id FROM campus_point_event_corrections
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.id}::uuid`;
  if (receipt) {
    if (receipt.event_id !== command.record_id || receipt.revision !== command.revision + 1 ||
      receipt.points !== points || receipt.actor_membership_id !== actor)
      directoryReject(409, "POINT_COMMAND_CONFLICT");
    return;
  }

  const [entry] = await tx.$queryRaw<{ student_id: string; kind: PointOption["kind"]; delta: number; revision: number }[]>`
    SELECT student_id,kind,delta,revision FROM campus_effective_point_events
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${command.record_id}::uuid`;
  if (!entry || entry.revision !== command.revision) directoryReject(409, "POINT_RECORD_CHANGED");

  const revised = points === null ? 0 : entry.kind === "AWARD" ? points : -points;
  if ((await studentBalance(tx, c, entry.student_id)) + BigInt(revised - entry.delta) < 0n)
    directoryReject(409, "POINT_BALANCE_LOW");

  await tx.$executeRaw`INSERT INTO campus_point_event_corrections
    (tenant_id,campus_id,id,event_id,revision,points,actor_membership_id)
    VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${command.id}::uuid,${command.record_id}::uuid,
      ${entry.revision + 1},${points}::integer,${actor}::uuid)`;
}
