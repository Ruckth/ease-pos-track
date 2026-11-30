import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { shopStaffId } from "./domain/shop_rewards";
import { purchase as buyItem, setOut as setItemOut } from "./domain/shop_store";
import { exchangeTokens as buyTokens } from "./domain/shop_tokens";
import { staffMutation } from "./functions";

async function requireShopStaffId(ctx: MutationCtx & { session: Doc<"sessionAdmissions"> }) {
  const staffId = await shopStaffId(ctx, ctx.session);
  if (!staffId) throw new Error("NAMED_STAFF_REQUIRED");
  return staffId;
}

export const purchase = staffMutation({
  name: "shop_store:purchase",
  args: { itemId: v.string(), requestId: v.string(), expectedCatalogueVersion: v.number() },
  handler: async (ctx, args) => buyItem(ctx, await requireShopStaffId(ctx), args),
});

export const setOut = staffMutation({
  name: "shop_store:setOut",
  args: { itemId: v.string(), out: v.boolean(), expectedVersion: v.number() },
  handler: async (ctx, args) => setItemOut(ctx, await requireShopStaffId(ctx), args),
});

export const exchangeTokens = staffMutation({
  name: "shop_store:exchangeTokens",
  args: { requestId: v.string(), tokens: v.number(), expectedRateVersion: v.number() },
  handler: async (ctx, args) => buyTokens(ctx, await requireShopStaffId(ctx), args),
});
