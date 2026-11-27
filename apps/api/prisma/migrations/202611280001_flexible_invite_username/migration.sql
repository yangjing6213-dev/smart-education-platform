BEGIN;
SET LOCAL lock_timeout TO '5s';
SET LOCAL statement_timeout TO '60s';

-- Account names are compared using application-normalized Unicode. A fixed-width
-- index key also supports names larger than PostgreSQL's B-tree entry limit.
CREATE FUNCTION public.invite_username_digest(text) RETURNS bytea
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  SET search_path = pg_catalog
  AS 'SELECT pg_catalog.sha256(pg_catalog.convert_to($1, ''UTF8''))';

ALTER TABLE public.invite_auth_accounts
  DROP CONSTRAINT invite_auth_accounts_username_check,
  DROP CONSTRAINT invite_auth_accounts_normalized_username_check,
  ALTER COLUMN username TYPE text,
  ALTER COLUMN normalized_username TYPE text,
  ADD CONSTRAINT invite_auth_accounts_username_nonempty CHECK (char_length(username) > 0),
  ADD CONSTRAINT invite_auth_accounts_normalized_nonempty CHECK (char_length(normalized_username) > 0);

CREATE UNIQUE INDEX invite_auth_accounts_username_digest_key
  ON public.invite_auth_accounts (public.invite_username_digest(normalized_username));
DROP INDEX public.invite_auth_accounts_normalized_username_key;
COMMIT;
