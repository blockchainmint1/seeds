import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Admins: how many members have a stored PIN now, how many of those were last set before the
 * cut-off (an exact UTC time; the server move when left out), and each reset so far with who its
 * notice would reach.
 */
export const getPinResetStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ cutoff: z.string().datetime().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as never);
    const { pinResetStatus } = await import("./team-reset.server");
    return pinResetStatus(data.cutoff);
  });

/**
 * Admins: wipe the stored Seeds PINs last set before the cut-off. Needs the cut-off, the typed
 * confirmation words and a reason; every wipe is logged. A PIN set after the cut-off is kept.
 */
export const resetSeedsPinsBefore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.string().max(40), reason: z.string().max(400), cutoff: z.string().max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as never);
    const { resetPinsBefore } = await import("./team-reset.server");
    return resetPinsBefore(context.userId, data);
  });
