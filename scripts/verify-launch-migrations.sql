-- Read-only. Answers one question before the launch version is started: has every migration from
-- 0284 to 0293 been applied to THIS database, in the form this version needs? One row per check.
-- Every row must say ok = t. It changes nothing and can be run as often as needed, for example:
--   psql -At -F ' | ' -f scripts/verify-launch-migrations.sql
-- Run it after the migrations and before the new version starts. A row with ok = f names what is
-- missing; do not start the new version until every row says t. There are 49 rows: fewer means
-- the check itself stopped on an error, which is also a stop.
-- Permissions are asked per role with has_function_privilege, so the answer does not depend on
-- who runs the file. The session is made read-only, so the file cannot change anything.
\set QUIET 1
\set ON_ERROR_STOP 1
SET default_transaction_read_only = on;
WITH fn(migration, signature) AS (VALUES
  ('0284', 'public.set_approval_pin(uuid, integer, text, text, text)'),
  ('0293', 'public.team_reset_approval_pins(uuid, text, timestamp with time zone)'),
  ('0286', 'public.set_launch_path(uuid, text, text, text, boolean)'),
  ('0287', 'public.admin_trade_totals(timestamp with time zone)'),
  ('0288', 'public.prepare_email_campaign(jsonb, jsonb)'),
  ('0289', 'public.claim_email_batch(uuid, integer)'),
  ('0291', 'public.resolve_reviewed_email_sends(uuid, jsonb, text, text)'),
  ('0291', 'public.restore_accepted_email(uuid, text, text, text, text)'),
  ('0291', 'public.email_campaign_stats(uuid[])'),
  ('0292', 'public.mark_email_outcome_unknown(uuid, text)')
), checks AS (
  SELECT f.migration, 'function ' || f.signature || ' exists' AS what, to_regprocedure(f.signature) IS NOT NULL AS ok FROM fn f
  UNION ALL
  SELECT f.migration, 'function ' || f.signature || ' can be run by the server role only',
    coalesce(has_function_privilege('service_role', to_regprocedure(f.signature), 'EXECUTE')
      AND NOT has_function_privilege('authenticated', to_regprocedure(f.signature), 'EXECUTE')
      AND NOT has_function_privilege('anon', to_regprocedure(f.signature), 'EXECUTE'), false) FROM fn f
  UNION ALL
  SELECT t.migration, 'table ' || t.name || ' exists', to_regclass(t.name) IS NOT NULL
  FROM (VALUES ('0284', 'public.approval_pin_reset_batches'), ('0284', 'public.approval_pin_reset_members'), ('0286', 'public.launch_paths'), ('0286', 'public.launch_path_events')) AS t(migration, name)
  UNION ALL
  SELECT c.migration, 'column email_messages.' || c.name || ' exists',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'email_messages' AND column_name = c.name)
  FROM (VALUES ('0289', 'claimed_at'), ('0290', 'notice_key'), ('0292', 'outcome_unknown_at')) AS c(migration, name)
  UNION ALL
  SELECT '0289', 'a line being sent must have a pick-up time (constraint)', EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'email_messages_sending_has_claim_time')
  UNION ALL
  SELECT '0290', 'one live notice line per member (unique index)', EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'email_messages_one_live_notice')
  UNION ALL
  SELECT '0290', 'prepare_email_campaign stamps the notice', coalesce(pg_get_functiondef(to_regprocedure('public.prepare_email_campaign(jsonb, jsonb)')) LIKE '%notice_key%', false)
  UNION ALL
  SELECT '0291', 'the two functions that chose their own lines are gone', NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname IN ('mark_stale_email_sends', 'record_stale_email_sent'))
  UNION ALL
  SELECT '0291', 'email_campaign_stats returns in_progress', coalesce(pg_get_function_result(to_regprocedure('public.email_campaign_stats(uuid[])')) LIKE '%in_progress bigint%', false)
  UNION ALL
  SELECT '0293', 'the reset that wiped every PIN is gone', to_regprocedure('public.team_reset_approval_pins(uuid, text)') IS NULL
  UNION ALL
  SELECT '0293', 'column approval_pin_reset_batches.changed_before exists',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'approval_pin_reset_batches' AND column_name = 'changed_before')
  UNION ALL
  SELECT '0293', 'the reset checks the cut-off again when it deletes a PIN', coalesce(pg_get_functiondef(to_regprocedure('public.team_reset_approval_pins(uuid, text, timestamp with time zone)')) LIKE '%WHERE user_id = target AND changed_at < _changed_before%', false)
  UNION ALL
  SELECT '0285', 'plan periods are counted on the UTC calendar (' || f.name || ')', coalesce((SELECT 'TimeZone=UTC' = ANY (p.proconfig) FROM pg_proc p WHERE p.oid = to_regprocedure(f.name)), false)
  FROM (VALUES ('public.confirm_plan_payment(uuid, text, text, text, timestamp with time zone)'), ('public.claim_miner_pro_month(uuid)')) AS f(name)
  UNION ALL
  SELECT 'ledger', 'the migration record lists ' || t.tag, EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations m WHERE m.version = 'drizzle:' || t.tag)
  FROM (VALUES ('0284_team_pin_reset'), ('0285_plan_periods_utc_calendar'), ('0286_launch_paths'), ('0287_admin_trade_totals'), ('0288_prepare_email_campaign'), ('0289_email_claim_time'), ('0290_email_notice_owner'), ('0291_email_recovery_reviewed'), ('0292_email_outcome_unknown'), ('0293_team_pin_reset_cutoff')) AS t(tag)
  UNION ALL
  SELECT '0292', 'resolve_reviewed_email_sends knows the unknown-outcome mark', coalesce(pg_get_functiondef(to_regprocedure('public.resolve_reviewed_email_sends(uuid, jsonb, text, text)')) LIKE '%outcome_unknown_at%', false)
  UNION ALL
  SELECT '0292', 'email_campaign_stats knows the unknown-outcome mark', coalesce(pg_get_functiondef(to_regprocedure('public.email_campaign_stats(uuid[])')) LIKE '%outcome_unknown_at%', false)
)
SELECT migration, ok, what FROM checks ORDER BY ok, migration, what;
