import { FEE_COLLECTION_LIMIT, feePageCount, parseFeeTotals, type FeeHistoryItem, type FeeTotals } from "@student-care/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import type { FeesContext } from "../../nest/api-tokens.js";

export const pageNumber = (requested: number | undefined, total: number) =>
  Math.min(requested ?? 1, feePageCount(total));

export function pageWindow(page: number) {
  return Prisma.sql`LIMIT ${FEE_COLLECTION_LIMIT} OFFSET ${(page - 1) * FEE_COLLECTION_LIMIT}`;
}

export function checkedTotals(chargeMinor: number, paymentMinor: number, refundMinor: number): FeeTotals {
  const result = parseFeeTotals({ chargeMinor, paymentMinor, refundMinor,
    balanceDueMinor: Math.max(0, chargeMinor + refundMinor - paymentMinor), currency: "CNY" });
  if (!result) throw new Error("Unsafe fee totals.");
  return result;
}

// Identical scope for the balance, payment controls, page counts and ledger rows.
export function parentDocuments(context: FeesContext) {
  return Prisma.sql`FROM fee_documents d
    JOIN students s ON (s.tenant_id,s.campus_id,s.id)=(d.tenant_id,d.campus_id,d.student_id)
    WHERE d.tenant_id=${context.tenantId}::uuid AND d.campus_id=${context.campusId}::uuid
    AND EXISTS (
      SELECT FROM guardian_relationships gr JOIN binding_applications ba
        ON (ba.tenant_id,ba.campus_id,ba.id,ba.student_candidate_ref,ba.applicant_user_id)
         =(gr.tenant_id,gr.campus_id,gr.binding_application_id,gr.student_id,gr.guardian_user_id)
      WHERE (gr.tenant_id,gr.campus_id,gr.student_id)=(d.tenant_id,d.campus_id,d.student_id)
        AND gr.guardian_user_id=${context.actorId}::uuid AND gr.status='ACTIVE' AND ba.status='APPROVED'
    )`;
}

export const effectiveEntries = Prisma.sql`FROM fee_ledger_entries l
  WHERE (l.tenant_id,l.campus_id,l.document_id,l.student_id)=(d.tenant_id,d.campus_id,d.id,d.student_id)
  AND NOT EXISTS (SELECT FROM fee_settlement_events e
    WHERE (e.tenant_id,e.campus_id,e.document_id,e.payment_id)=(l.tenant_id,l.campus_id,l.document_id,l.id)
      AND e.action='CORRECTED')`;

export async function parentSummary(tx: Prisma.TransactionClient, scope: Prisma.Sql, today: string) {
  const [row] = await tx.$queryRaw<{
    documents: number; entries: number; charge: string; payment: string; refund: string;
    payable: string; future: string; overdue: string;
  }[]>`WITH items AS (
    SELECT d.tenant_id, d.campus_id, d.id, d.student_id, d.version, d.status, d.document_type,
      d.issuance_id, d.amount_minor, d.valid_from, d.valid_to, s.status AS student_status
    ${scope}
  ), balances AS (
    SELECT d.id, d.valid_from, d.valid_to, d.status, d.amount_minor,
      d.student_status='ACTIVE' AND d.issuance_id IS NOT NULL AND d.document_type IN ('FEE_ITEM','BILL')
        AND NOT EXISTS (SELECT FROM fee_payment_confirmations p
          WHERE (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version)) AS unreported,
      count(*) AS entries,
      coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='CHARGE'),0) AS charge,
      coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='PAYMENT'),0) AS payment,
      coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='REFUND'),0) AS refund
    FROM items d CROSS JOIN LATERAL (SELECT l.entry_type,l.amount_minor ${effectiveEntries}) e
    WHERE d.status IN ('AVAILABLE','PAID','EXPIRED')
    GROUP BY d.tenant_id,d.campus_id,d.id,d.version,d.valid_from,d.valid_to,d.status,d.amount_minor,d.student_status,d.issuance_id,d.document_type
  ), detail AS (SELECT *,greatest(charge+refund-payment,0) AS due FROM balances)
  SELECT (SELECT count(*) FROM items)::int AS documents,coalesce(sum(entries),0)::int AS entries,
    coalesce(sum(charge),0)::text AS charge,coalesce(sum(payment),0)::text AS payment,coalesce(sum(refund),0)::text AS refund,
    coalesce(sum(due) FILTER (WHERE status='AVAILABLE' AND valid_from>${today}::date),0)::text AS future,
    coalesce(sum(due) FILTER (WHERE status='EXPIRED' OR valid_to<${today}::date),0)::text AS overdue,
    coalesce(sum(due) FILTER (WHERE status='AVAILABLE' AND unreported AND amount_minor=due AND
      ${today}::date BETWEEN valid_from AND valid_to),0)::text AS payable FROM detail`;
  if (!row) throw new Error("Missing fee totals.");
  const total = checkedTotals(Number(row.charge), Number(row.payment), Number(row.refund));
  const future = Number(row.future), overdue = Number(row.overdue), payable = Number(row.payable);
  const pending = total.balanceDueMinor - future - overdue - payable;
  // A credit in another period needs manual reconciliation before quoting a new amount.
  const breakdown = pending < 0 ? { future: 0, overdue: 0, payable: 0, pending: total.balanceDueMinor }
    : { future, overdue, payable, pending };
  return { total, documentsTotal: row.documents, ledgerTotal: row.entries, ...breakdown };
}

// A correction preserves the original family feedback. Only a past-due, still
// corrected bill can use it. A current-version report always takes precedence.
export function priorFeedback(today: string) {
  return Prisma.sql`(SELECT max(p.confirmed_at)
    FROM fee_payment_confirmations p
    JOIN fee_settlement_events s ON (s.tenant_id,s.campus_id,s.document_id)=(p.tenant_id,p.campus_id,p.document_id)
      AND s.document_version=p.document_version+1 AND s.action='SETTLED'
    WHERE (p.tenant_id,p.campus_id,p.document_id)=(d.tenant_id,d.campus_id,d.id)
      AND d.status='AVAILABLE' AND d.valid_to < ${today}::date AND s.document_version<d.version
      AND EXISTS (SELECT FROM fee_settlement_events c WHERE c.action='CORRECTED'
        AND (c.tenant_id,c.campus_id,c.document_id,c.document_version)=(d.tenant_id,d.campus_id,d.id,d.version))
      AND NOT EXISTS (SELECT FROM fee_payment_confirmations f WHERE
        (f.tenant_id,f.campus_id,f.document_id,f.document_version)=(d.tenant_id,d.campus_id,d.id,d.version)))`;
}

export async function adminReports(tx: Prisma.TransactionClient, scope: Prisma.Sql, documents: { id: string }[], today: string) {
  const rows = await tx.$queryRaw<{ id: string; confirmedAt: Date | null; priorConfirmedAt: Date | null; history: FeeHistoryItem[] }[]>`
    SELECT d.id::text, (SELECT max(p.confirmed_at) FROM fee_payment_confirmations p
      WHERE (p.tenant_id,p.campus_id,p.document_id)=(d.tenant_id,d.campus_id,d.id)
        AND (p.document_version=d.version OR (d.status='PAID' AND p.document_version=d.version-1))) AS "confirmedAt",
      ${priorFeedback(today)} AS "priorConfirmedAt",
      coalesce((SELECT jsonb_agg(jsonb_build_object('at',e.occurred_at,'actor',
        coalesce(nullif(a.display_name,''),'管理员') || ' · ' || substr(e.actor_membership_id::text,1,8),
        'version',e.document_version,'action',e.action,'reason',e.reason) ORDER BY e.document_version)
        FROM fee_settlement_events e
        JOIN memberships m ON (m.tenant_id,m.id)=(e.tenant_id,e.actor_membership_id)
        LEFT JOIN invite_auth_accounts a ON a.user_id=m.user_id
        WHERE (e.tenant_id,e.campus_id,e.document_id)=(d.tenant_id,d.campus_id,d.id)), '[]'::jsonb) AS history
    ${scope} AND d.id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(documents.map(d => d.id))}::jsonb))
    ORDER BY d.created_at DESC,d.id`;
  return rows.map(({ id, history, confirmedAt, priorConfirmedAt }) => ({
    id, history, confirmedAt: confirmedAt?.toISOString() ?? null,
    ...(priorConfirmedAt ? { priorConfirmedAt: priorConfirmedAt.toISOString() } : {}),
  }));
}
