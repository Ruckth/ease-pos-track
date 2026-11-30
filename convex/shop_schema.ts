import { defineTable } from "convex/server";
import { v } from "convex/values";

const staffId = v.id("staff");

/**
 * The shop game. Every row is keyed by the durable staff ID, across Projects.
 * Shop code writes only these tables and never changes a Ticket.
 */
export const shopTables = {
  shopProfiles: defineTable({
    staffId, characterId: v.optional(v.string()), openedAt: v.optional(v.number()),
    // `ticketId` points nowhere after a purge; readers then show only the date.
    openings: v.array(v.object({ areaId: v.string(), at: v.number(), ticketId: v.optional(v.id("tickets")) })),
    seenLevel: v.number(),
  }).index("by_staff", ["staffId"]),
  shopWallets: defineTable({ staffId, exp: v.number(), bolts: v.number(), tokens: v.number() }).index("by_staff", ["staffId"]),
  // One row per Ticket: its live reward, if any. `ticketId` is cleared on purge.
  shopTicketRewards: defineTable({
    ticketId: v.optional(v.id("tickets")), lastTransitionVersion: v.number(),
    terms: v.optional(v.object({ exp: v.number(), bolts: v.number(), rewardVersion: v.number() })),
    activeAwardId: v.optional(v.id("shopRewardLedger")),
  }).index("by_ticket", ["ticketId"]),
  // Append-only awards and reversals with signed amounts.
  shopRewardLedger: defineTable({
    scopeId: v.id("shopTicketRewards"), staffId,
    kind: v.union(v.literal("award"), v.literal("reversal")), transitionVersion: v.number(),
    exp: v.number(), bolts: v.number(), rewardVersion: v.number(), expAfter: v.number(),
    reversesId: v.optional(v.id("shopRewardLedger")), createdAt: v.number(),
  }).index("by_scope_transition", ["scopeId", "transitionVersion"]).index("by_staff", ["staffId"]),
  shopPurchases: defineTable({
    staffId, requestId: v.string(), itemId: v.string(),
    currency: v.union(v.literal("bolts"), v.literal("tokens")), amount: v.number(), catalogueVersion: v.number(),
    createdAt: v.number(),
  }).index("by_staff_request", ["staffId", "requestId"]),
  shopInventory: defineTable({
    staffId, itemId: v.string(), purchaseId: v.id("shopPurchases"), out: v.boolean(), version: v.number(),
  }).index("by_staff_item", ["staffId", "itemId"]),
  shopTokenExchanges: defineTable({
    staffId, requestId: v.string(), tokens: v.number(), bolts: v.number(), rateVersion: v.number(), createdAt: v.number(),
  }).index("by_staff_request", ["staffId", "requestId"]),
};
