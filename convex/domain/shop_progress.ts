/** Read models and small writes behind the shop chip, map and reward line. */

import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Actor } from "../authz";
import {
  CATALOGUE_VERSION, LEVEL_VERSION, LEVELS, RATE_VERSION, levelForExp, nextLevelAt, unlockedAreas,
} from "../../shared/shop-rules";
import { CHARACTER_ID, type ShopProgress, type StatusReward } from "../../shared/shop-contracts";
import { formatTicketNumber } from "../../shared/ticket-numbers";
import { readableTicket } from "./operations";
import { readProfile, readWallet } from "./shop_rewards";

type ShopDb = QueryCtx | MutationCtx;
type ShopActor = Actor<Id<"customers">>;

export async function readProgress(ctx: ShopDb, actor: ShopActor, staffId: Id<"staff">): Promise<ShopProgress> {
  const [profile, wallet, inventory] = await Promise.all([
    readProfile(ctx, staffId),
    readWallet(ctx, staffId),
    ctx.db.query("shopInventory").withIndex("by_staff_item", q => q.eq("staffId", staffId)).collect(),
  ]);
  const opened = profile?.openedAt !== undefined;
  const level = levelForExp(wallet.exp);
  const openings = await Promise.all((profile?.openings ?? []).map(async ({ areaId, at, ticketId }) => {
    // Only a Ticket the caller can still read is named; purging or out-of-scope Tickets show no reference.
    const ticket = ticketId && await readableTicket(ctx, actor, ticketId);
    return { areaId, at, ticketRef: ticket ? formatTicketNumber(ticket.ticketNumber, ticket.projectKey) : null };
  }));
  return {
    opened, openedAt: profile?.openedAt ?? null, characterId: profile?.characterId ?? null,
    exp: wallet.exp, level, levelFloor: LEVELS.find(row => row.level === level)?.exp ?? 0, nextLevelAt: nextLevelAt(level),
    bolts: wallet.bolts, tokens: wallet.tokens,
    unlocked: unlockedAreas(opened, level), openings, seenLevel: profile?.seenLevel ?? 0,
    inventory: inventory.map(({ itemId, out, version }) => ({ itemId, out, version })),
    versions: { level: LEVEL_VERSION, catalogue: CATALOGUE_VERSION, rate: RATE_VERSION },
  };
}

/** The caller's own ledger entry for one Ticket transition, keyed by the version the write returned. */
export async function readTransitionReward(ctx: ShopDb, actor: ShopActor, staffId: Id<"staff">, ticketId: Id<"tickets">, version: number): Promise<StatusReward | null> {
  if (!await readableTicket(ctx, actor, ticketId)) return null;
  const scope = await ctx.db.query("shopTicketRewards").withIndex("by_ticket", q => q.eq("ticketId", ticketId)).first();
  const entry = scope && await ctx.db.query("shopRewardLedger")
    .withIndex("by_scope_transition", q => q.eq("scopeId", scope._id).eq("transitionVersion", version)).first();
  if (!entry || entry.staffId !== staffId) return null;
  return {
    kind: entry.kind, exp: entry.exp, bolts: entry.bolts,
    levelBefore: levelForExp(entry.expAfter - entry.exp), levelAfter: levelForExp(entry.expAfter),
  };
}

export async function setCharacter(ctx: MutationCtx, staffId: Id<"staff">, characterId: string) {
  if (!CHARACTER_ID.test(characterId)) throw new Error("INVALID_CHARACTER");
  const profile = await readProfile(ctx, staffId);
  if (profile) await ctx.db.patch(profile._id, { characterId });
  else await ctx.db.insert("shopProfiles", { staffId, characterId, openings: [], seenLevel: 0 });
}

/** Records that the opening or level-up moment for `level` has played. A closed shop has nothing to see. */
export async function markSeen(ctx: MutationCtx, staffId: Id<"staff">, level: number) {
  if (!Number.isInteger(level) || level < 0) throw new Error("INVALID_INPUT");
  const profile = await readProfile(ctx, staffId);
  if (!profile || profile.openedAt === undefined) return;
  const seenLevel = Math.min(level, levelForExp((await readWallet(ctx, staffId)).exp));
  if (profile.seenLevel !== seenLevel) await ctx.db.patch(profile._id, { seenLevel });
}
