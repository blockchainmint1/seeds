-- The team reset wipes only PINs last set before a stated time (Dec 26 2026).
-- A PIN stored before the server move can no longer be checked; one a member set after the move
-- works. 0284 wiped every stored PIN, which would have taken a working PIN from each member who
-- had already set a new one. The reset now takes a cut-off and leaves every later PIN alone.
-- Nothing else about 0284 changes: the batch, the per-member log, the cancelled waiting resets and
-- the numbering of the next PIN are as before.

-- Which PINs a batch was told to reset. Empty for a batch from before this migration.
ALTER TABLE public.approval_pin_reset_batches ADD COLUMN changed_before timestamptz;

DROP FUNCTION public.team_reset_approval_pins(uuid, text);

-- Wipes the stored PINs last set before _changed_before and returns the id of the batch. The time
-- must be in the past. Each member's PIN is checked against the cut-off again under that member's
-- lock, so a PIN set while the reset runs is kept. Nothing is recorded when there is no such PIN.
CREATE FUNCTION public.team_reset_approval_pins(_actor uuid, _reason text, _changed_before timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer := 0; target uuid; old_revision integer; batch uuid;
BEGIN
  IF _actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _actor AND role = 'admin') THEN
    RAISE EXCEPTION 'Only an admin can reset Seeds PINs';
  END IF;
  IF _reason IS NULL OR length(btrim(_reason)) < 10 OR length(_reason) > 200 THEN
    RAISE EXCEPTION 'Give a reason of 10 to 200 characters';
  END IF;
  IF _changed_before IS NULL OR _changed_before > clock_timestamp() THEN
    RAISE EXCEPTION 'Give a time in the past: only PINs last set before it are reset';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('seeds-approval-pin-team-reset', 0));
  INSERT INTO public.approval_pin_reset_batches(actor, reason, changed_before) VALUES (_actor, btrim(_reason), _changed_before) RETURNING id INTO batch;
  FOR target IN SELECT user_id FROM public.approval_pins WHERE changed_at < _changed_before ORDER BY user_id LOOP
    -- Same per-member lock, taken in the same order, as set_approval_pin.
    PERFORM pg_advisory_xact_lock(hashtextextended('seeds-approval-pin|' || target::text, 0));
    old_revision := NULL;
    DELETE FROM public.approval_pins WHERE user_id = target AND changed_at < _changed_before RETURNING revision INTO old_revision;
    IF old_revision IS NOT NULL THEN
      UPDATE public.approval_pin_holds SET status = 'cancelled', closed_at = now() WHERE user_id = target AND status = 'pending';
      INSERT INTO public.approval_pin_reset_members(batch_id, user_id, old_revision) VALUES (batch, target, old_revision);
      INSERT INTO public.approval_pin_events(user_id, action, revision, detail)
      VALUES (target, 'reset_by_team', old_revision, left('batch ' || batch::text || ' admin ' || _actor::text || ': ' || btrim(_reason), 300));
      n := n + 1;
    END IF;
  END LOOP;
  IF n = 0 THEN RAISE EXCEPTION 'No stored PIN to reset'; END IF;
  RETURN batch;
END; $$;
REVOKE ALL ON FUNCTION public.team_reset_approval_pins(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_reset_approval_pins(uuid, text, timestamptz) TO service_role;
