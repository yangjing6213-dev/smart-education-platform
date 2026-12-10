\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
\pset footer off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path=pg_catalog,public;
SELECT set_config('licensing.check_tenant',(:'tenant_id')::uuid::text,true) AS tenant \gset
DO $check$
BEGIN
  IF NOT EXISTS(SELECT FROM tenants WHERE id=current_setting('licensing.check_tenant')::uuid) THEN
    RAISE EXCEPTION 'Expected tenant not found; inventory would be ambiguous'; END IF;
END;
$check$;
-- Deterministic digest of every tenant-scoped existing row, including IDs, relationships and private file references.
-- Hash on the server, return table counts and aggregate hashes only. Run against an isolated backup or maintenance snapshot.
WITH sources AS (
  SELECT c.table_name AS table_name,'t.tenant_id=current_setting(''licensing.check_tenant'')::uuid' AS predicate
  FROM information_schema.columns c JOIN information_schema.tables t USING(table_schema,table_name)
  WHERE c.table_schema='public' AND c.column_name='tenant_id' AND t.table_type='BASE TABLE'
    AND c.table_name NOT IN ('organization_licenses','organization_license_codes','organization_admin_invitations','organization_authorization_events')
  UNION ALL SELECT 'tenants','t.id=current_setting(''licensing.check_tenant'')::uuid'
  UNION ALL SELECT 'users','EXISTS(SELECT FROM public.memberships m WHERE m.user_id=t.id AND m.tenant_id=current_setting(''licensing.check_tenant'')::uuid)'
  UNION ALL SELECT 'invite_auth_accounts','EXISTS(SELECT FROM public.memberships m WHERE m.user_id=t.user_id AND m.tenant_id=current_setting(''licensing.check_tenant'')::uuid)'
  UNION ALL SELECT 'invite_auth_sessions','EXISTS(SELECT FROM public.memberships m WHERE m.user_id=t.user_id AND m.tenant_id=current_setting(''licensing.check_tenant'')::uuid)'
)
SELECT format($sql$
 SELECT %L,count(*),encode(sha256(convert_to(COALESCE(string_agg(row_hash,'' ORDER BY row_hash),''),'UTF8')),'hex') FROM (
  SELECT encode(sha256(convert_to((to_jsonb(t)-'selected_tenant_id')::text,'UTF8')),'hex') AS row_hash FROM public.%I t WHERE %s) h
$sql$,table_name,table_name,predicate) FROM sources ORDER BY table_name
\gexec
SELECT 'fee_document_amount_minor',currency,coalesce(sum(amount_minor),0) FROM fee_documents WHERE tenant_id=current_setting('licensing.check_tenant')::uuid GROUP BY currency ORDER BY currency;
SELECT 'fee_ledger_amount_minor',currency,entry_type,coalesce(sum(amount_minor),0) FROM fee_ledger_entries WHERE tenant_id=current_setting('licensing.check_tenant')::uuid GROUP BY currency,entry_type ORDER BY currency,entry_type;
COMMIT;
