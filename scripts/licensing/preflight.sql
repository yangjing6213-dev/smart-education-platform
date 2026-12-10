\set ON_ERROR_STOP on
BEGIN READ ONLY;
-- Counts only. Resolve ambiguous rows with authorized staff and do not infer ownership.
SELECT count(*) AS tenant_count FROM tenants;
SELECT count(*) AS account_count FROM users;
SELECT count(*) AS duplicate_slug_groups FROM
  (SELECT lower(slug) FROM tenants GROUP BY lower(slug) HAVING count(*)>1) d;
SELECT count(*) AS duplicate_current_membership_groups FROM
  (SELECT tenant_id,user_id FROM memberships WHERE status <> 'REVOKED' GROUP BY tenant_id,user_id HAVING count(*)>1) d;
SELECT count(*) AS active_memberships_without_persisted_role FROM memberships WHERE status='ACTIVE' AND role IS NULL;
SELECT count(*) AS ambiguous_public_campus_references FROM
  (SELECT public_profile_ref FROM campuses WHERE public_profile_ref IS NOT NULL GROUP BY public_profile_ref HAVING count(*)>1) d;
SELECT count(*) AS active_campuses_without_public_reference FROM campuses WHERE status='ACTIVE' AND public_profile_ref IS NULL;
SELECT count(*) AS orphaned_campus_grants FROM membership_campuses mc
  LEFT JOIN memberships m ON m.tenant_id=mc.tenant_id AND m.id=mc.membership_id
  LEFT JOIN campuses c ON c.tenant_id=mc.tenant_id AND c.id=mc.campus_id
  WHERE m.id IS NULL OR c.id IS NULL;
-- Opaque case keys allow an authorized operator to resolve a specific exception without exporting identifiers.
WITH issues(kind,tenant_key,record_key,n) AS (
  SELECT 'DUPLICATE_SLUG',NULL::text,lower(slug),count(*) FROM tenants GROUP BY lower(slug) HAVING count(*)>1
  UNION ALL SELECT 'DUPLICATE_CURRENT_MEMBERSHIP',tenant_id::text,user_id::text,count(*) FROM memberships WHERE status<>'REVOKED' GROUP BY tenant_id,user_id HAVING count(*)>1
  UNION ALL SELECT 'ACTIVE_ROLE_UNMAPPED',tenant_id::text,id::text,1 FROM memberships WHERE status='ACTIVE' AND role IS NULL
  UNION ALL SELECT 'AMBIGUOUS_PUBLIC_REF',NULL::text,public_profile_ref,count(*) FROM campuses WHERE public_profile_ref IS NOT NULL GROUP BY public_profile_ref HAVING count(*)>1
  UNION ALL SELECT 'ACTIVE_PUBLIC_REF_UNMAPPED',tenant_id::text,id::text,1 FROM campuses WHERE status='ACTIVE' AND public_profile_ref IS NULL
)
SELECT kind,left(encode(sha256(convert_to(tenant_key,'UTF8')),'hex'),16) AS tenant_case,
  left(encode(sha256(convert_to(record_key,'UTF8')),'hex'),16) AS record_case,n FROM issues ORDER BY kind,tenant_case,record_case;
COMMIT;
