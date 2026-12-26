-- An email the mail service may have taken, with no clear answer, is not a failure (audit SEEDS-020,
-- round 7). A timeout was stored as "failed"; a failed line makes its member eligible for a new
-- email, and the first one may have gone out.

-- 1. When the sender got no clear answer for a line. The line stays "sending", so it keeps its
--    member (migration 0290) and is offered in no new email. The mark belongs to one pick-up: it
--    counts only while it is not older than claimed_at, so a line picked up again starts clean.
ALTER TABLE public.email_messages ADD COLUMN outcome_unknown_at timestamptz;

-- Marks one line that is still being sent. Database clock, so it can be compared with claimed_at.
CREATE FUNCTION public.mark_email_outcome_unknown(_line uuid, _note text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _n integer;
BEGIN
  UPDATE public.email_messages SET outcome_unknown_at = clock_timestamp(), note = _note
  WHERE id = _line AND status = 'sending';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_email_outcome_unknown(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_email_outcome_unknown(uuid, text) TO service_role;

-- 2. Such a line can be settled by an admin straight away: the attempt is over, so there is nothing
--    still going out to wait 15 minutes for. Everything else in the function is as in migration 0291:
--    exactly the reviewed lines, each with the pick-up time the admin saw, all of them or none.
CREATE OR REPLACE FUNCTION public.resolve_reviewed_email_sends(_campaign uuid, _lines jsonb, _outcome text, _note text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _want integer;
  _got integer;
BEGIN
  IF _outcome NOT IN ('sent', 'failed') THEN
    RAISE EXCEPTION 'A cut-off email can be recorded as sent or as failed only';
  END IF;
  IF _lines IS NULL OR jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN
    RAISE EXCEPTION 'No emails were chosen';
  END IF;
  SELECT count(DISTINCT r.id) INTO _want FROM jsonb_to_recordset(_lines) AS r(id uuid, claimed_at timestamptz);

  UPDATE public.email_messages m
  SET status = _outcome, note = _note, sent_at = CASE WHEN _outcome = 'sent' THEN m.claimed_at END
  FROM (SELECT DISTINCT r.id, r.claimed_at FROM jsonb_to_recordset(_lines) AS r(id uuid, claimed_at timestamptz)) AS reviewed
  WHERE m.id = reviewed.id AND m.campaign_id = _campaign AND m.status = 'sending'
    AND m.claimed_at = reviewed.claimed_at
    AND (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE);
  GET DIAGNOSTICS _got = ROW_COUNT;

  IF _got <> _want THEN
    RAISE EXCEPTION 'Reviewed emails changed: % of % are still cut off as reviewed', _got, _want;
  END IF;
  RETURN _got;
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_reviewed_email_sends(uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_reviewed_email_sends(uuid, jsonb, text, text) TO service_role;

-- 3. The summary counts such a line as "interrupted" (outcome not known) at once, never as being
--    sent now and never as a failure. Same columns as migration 0291.
CREATE OR REPLACE FUNCTION public.email_campaign_stats(_ids uuid[])
RETURNS TABLE (campaign_id uuid, total bigint, sent bigint, failed bigint, waiting bigint, interrupted bigint, skipped bigint, clicks bigint, clickers bigint, in_progress bigint)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT m.campaign_id, count(*),
    count(*) FILTER (WHERE m.status = 'sent'), count(*) FILTER (WHERE m.status = 'failed'),
    count(*) FILTER (WHERE m.status = 'queued'),
    count(*) FILTER (WHERE m.status = 'sending' AND (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE)),
    count(*) FILTER (WHERE m.status = 'skipped'),
    coalesce(sum(m.click_count), 0)::bigint, count(*) FILTER (WHERE m.click_count > 0),
    count(*) FILTER (WHERE m.status = 'sending' AND NOT (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE))
  FROM public.email_messages m WHERE m.campaign_id = ANY(_ids) GROUP BY m.campaign_id;
$$;
REVOKE ALL ON FUNCTION public.email_campaign_stats(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_campaign_stats(uuid[]) TO service_role;
