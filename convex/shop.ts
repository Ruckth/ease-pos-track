import { v } from "convex/values";
import type { ShopChipProgress, ShopProgress, StatusReward } from "../shared/shop-contracts";
import { staffMutation, staffQuery } from "./functions";
import { markSeen as markLevelSeen, readChipProgress, readProgress, readTransitionReward, setCharacter as chooseCharacter } from "./domain/shop_progress";
import { shopStaffId } from "./domain/shop_rewards";

// Shops are private: every call reads or writes only the session's own named staff shop.

export const myChipProgress = staffQuery({
  name: "shop:myChipProgress", args: {},
  handler: async (ctx): Promise<ShopChipProgress | null> => {
    const staffId = await shopStaffId(ctx, ctx.session);
    return staffId ? await readChipProgress(ctx, staffId) : null;
  },
});

export const myProgress = staffQuery({
  name: "shop:myProgress", args: {},
  handler: async (ctx): Promise<ShopProgress | null> => {
    const staffId = await shopStaffId(ctx, ctx.session);
    return staffId ? await readProgress(ctx, ctx.actor, staffId) : null;
  },
});

export const transitionReward = staffQuery({
  name: "shop:transitionReward", args: { ticketId: v.id("tickets"), version: v.number() },
  handler: async (ctx, args): Promise<StatusReward | null> => {
    const staffId = await shopStaffId(ctx, ctx.session);
    return staffId ? await readTransitionReward(ctx, ctx.actor, staffId, args.ticketId, args.version) : null;
  },
});

export const setCharacter = staffMutation({
  name: "shop:setCharacter", args: { characterId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const staffId = await shopStaffId(ctx, ctx.session);
    if (!staffId) throw new Error("NAMED_STAFF_REQUIRED");
    await chooseCharacter(ctx, staffId, args.characterId);
    return null;
  },
});

export const markSeen = staffMutation({
  name: "shop:markSeen", args: { level: v.number() },
  handler: async (ctx, args): Promise<null> => {
    const staffId = await shopStaffId(ctx, ctx.session);
    if (!staffId) throw new Error("NAMED_STAFF_REQUIRED");
    await markLevelSeen(ctx, staffId, args.level);
    return null;
  },
});
