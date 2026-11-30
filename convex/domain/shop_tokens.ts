import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { ExchangeReceipt } from "../../shared/shop-contracts";
import { BOLTS_PER_TOKEN, RATE_VERSION } from "../../shared/shop-rules";
import { normalizeRequestId } from "../ticket_requests";
import { applyWallet, readProfile, readWallet } from "./shop_rewards";

export async function exchangeTokens(
  ctx: MutationCtx,
  staffId: Id<"staff">,
  args: { requestId: string; tokens: number; expectedRateVersion: number },
): Promise<ExchangeReceipt> {
  const { tokens, expectedRateVersion } = args;
  const requestId = normalizeRequestId(args.requestId);
  const previous = await ctx.db.query("shopTokenExchanges").withIndex("by_staff_request", q =>
    q.eq("staffId", staffId).eq("requestId", requestId)).unique();
  if (previous) {
    if (previous.tokens !== tokens || previous.rateVersion !== expectedRateVersion) throw new Error("REQUEST_ID_CONFLICT");
    return { exchangeId: previous._id, tokens, bolts: previous.bolts };
  }

  if (!Number.isInteger(tokens) || tokens < 1 || tokens > 100) throw new Error("INVALID_AMOUNT");
  if (expectedRateVersion !== RATE_VERSION) throw new Error("RATE_CHANGED");
  if ((await readProfile(ctx, staffId))?.openedAt === undefined) throw new Error("SHOP_CLOSED");
  const bolts = tokens * BOLTS_PER_TOKEN;
  if ((await readWallet(ctx, staffId)).bolts < bolts) throw new Error("NOT_ENOUGH_BOLTS");

  await applyWallet(ctx, staffId, { bolts: -bolts, tokens });
  const exchangeId = await ctx.db.insert("shopTokenExchanges", {
    staffId, requestId, tokens, bolts, rateVersion: RATE_VERSION, createdAt: Date.now(),
  });
  return { exchangeId, tokens, bolts };
}
