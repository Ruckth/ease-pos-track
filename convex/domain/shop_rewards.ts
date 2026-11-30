/**
 * Shop rewards. Ticket writes call these hooks in the same mutation, so a Ticket
 * can never be Resolved without its reward or the other way round. Every hook
 * writes only shop tables and pays nobody, rather than throwing, when a staff
 * member is missing or inactive.
 */

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { levelForExp, rewardFor, unlockedAreas } from "../../shared/shop-rules";
import { routingStaffById } from "./routing_identity";

type ShopDb = QueryCtx | MutationCtx;
export type ShopWallet = { exp: number; bolts: number; tokens: number };

const DONE = "done";

/** The session's active named staff member, or null for everyone else. */
export async function shopStaffId(ctx: ShopDb, session: Pick<Doc<"sessionAdmissions">, "staffId">): Promise<Id<"staff"> | null> {
  return session.staffId && (await routingStaffById(ctx, session.staffId))?.active ? session.staffId : null;
}

/** Stored Ticket staff IDs are strings; only an active named staff member is paid. */
async function activeStaffId(ctx: ShopDb, staffId: string | undefined): Promise<Id<"staff"> | null> {
  const id = staffId === undefined ? null : ctx.db.normalizeId("staff", staffId);
  return id && (await routingStaffById(ctx, id))?.active ? id : null;
}

export async function readProfile(ctx: ShopDb, staffId: Id<"staff">): Promise<Doc<"shopProfiles"> | null> {
  return await ctx.db.query("shopProfiles").withIndex("by_staff", q => q.eq("staffId", staffId)).unique();
}

async function walletRow(ctx: ShopDb, staffId: Id<"staff">) {
  return await ctx.db.query("shopWallets").withIndex("by_staff", q => q.eq("staffId", staffId)).unique();
}

export async function readWallet(ctx: ShopDb, staffId: Id<"staff">): Promise<ShopWallet> {
  const row = await walletRow(ctx, staffId);
  return { exp: row?.exp ?? 0, bolts: row?.bolts ?? 0, tokens: row?.tokens ?? 0 };
}

/** Adds signed amounts. EXP never goes below 0; Bolts may (a debt the next rewards repay). */
export async function applyWallet(ctx: MutationCtx, staffId: Id<"staff">, delta: Partial<ShopWallet>): Promise<ShopWallet> {
  const row = await walletRow(ctx, staffId);
  const next = {
    exp: Math.max(0, (row?.exp ?? 0) + (delta.exp ?? 0)),
    bolts: (row?.bolts ?? 0) + (delta.bolts ?? 0),
    tokens: (row?.tokens ?? 0) + (delta.tokens ?? 0),
  };
  if (row) await ctx.db.patch(row._id, next);
  else await ctx.db.insert("shopWallets", { staffId, ...next });
  return next;
}

/** Opens the Front desk the first time; later calls change nothing. */
export async function openForStaff(ctx: MutationCtx, staffId: Id<"staff">, at: number, ticketId?: Id<"tickets">): Promise<void> {
  const profile = await readProfile(ctx, staffId);
  if (profile?.openedAt !== undefined) return;
  const level = levelForExp((await readWallet(ctx, staffId)).exp);
  const openings = unlockedAreas(true, level).map(areaId => ({ areaId, at, ...(ticketId ? { ticketId } : {}) }));
  if (profile) await ctx.db.patch(profile._id, { openedAt: at, openings });
  else await ctx.db.insert("shopProfiles", { staffId, openedAt: at, openings, seenLevel: 0 });
}

/**
 * Keeps `openings` equal to the areas open at the current level: an area that
 * opens records the Ticket that opened it, and an area that locks again drops out.
 */
async function moveLevel(ctx: MutationCtx, staffId: Id<"staff">, expBefore: number, expAfter: number, at: number, ticketId: Id<"tickets">) {
  const level = levelForExp(expAfter);
  if (levelForExp(expBefore) === level) return;
  const profile = await readProfile(ctx, staffId);
  if (!profile || profile.openedAt === undefined) return;
  const open = new Set<string>(unlockedAreas(true, level));
  const kept = profile.openings.filter(opening => open.has(opening.areaId));
  const recorded = new Set(kept.map(opening => opening.areaId));
  const added = [...open].filter(areaId => !recorded.has(areaId)).map(areaId => ({ areaId, at, ticketId }));
  await ctx.db.patch(profile._id, { openings: [...kept, ...added] });
}

async function createdBy(ctx: MutationCtx, ticketId: Id<"tickets">) {
  const first = await ctx.db.query("ticketEvents").withIndex("by_ticket", q => q.eq("ticketId", ticketId)).first();
  return first?.action === "created" ? first.actorStaffId : undefined;
}

async function rewardScope(ctx: MutationCtx, ticketId: Id<"tickets">) {
  const scope = await ctx.db.query("shopTicketRewards").withIndex("by_ticket", q => q.eq("ticketId", ticketId)).unique();
  if (scope) return scope;
  const id = await ctx.db.insert("shopTicketRewards", { ticketId, lastTransitionVersion: -1 });
  return (await ctx.db.get(id))!;
}

type StatusEdge = {
  doc: Doc<"tickets">;
  before: { status: string; lifecycle: string };
  after: { status: string; lifecycle: string; version: number };
  author: { actorStaffId?: Id<"staff"> };
  now: number;
};

/**
 * Pays the assignee when an active Ticket enters Resolved and takes that payment
 * back when it leaves. A Ticket holds at most one live reward.
 */
export async function recordStatusEdge(ctx: MutationCtx, input: StatusEdge): Promise<void> {
  const { doc, before, after, now } = input;
  if (before.lifecycle !== "active" || after.lifecycle !== "active" || before.status === after.status) return;
  const entering = after.status === DONE;
  if (entering === (before.status === DONE)) return;
  const scope = await rewardScope(ctx, doc._id);
  if (after.version <= scope.lastTransitionVersion) return;
  const changes: Partial<Doc<"shopTicketRewards">> = { lastTransitionVersion: after.version };
  const entry = { scopeId: scope._id, transitionVersion: after.version, createdAt: now };

  if (!entering && scope.activeAwardId) {
    const award = await ctx.db.get(scope.activeAwardId);
    if (award) {
      const wallet = await readWallet(ctx, award.staffId);
      const next = await applyWallet(ctx, award.staffId, { exp: -award.exp, bolts: -award.bolts });
      await ctx.db.insert("shopRewardLedger", {
        ...entry, staffId: award.staffId, kind: "reversal", exp: next.exp - wallet.exp, bolts: -award.bolts,
        rewardVersion: award.rewardVersion, expAfter: next.exp, reversesId: award._id,
      });
      await moveLevel(ctx, award.staffId, wallet.exp, next.exp, now, doc._id);
    }
    changes.activeAwardId = undefined;
  }

  if (entering && !scope.activeAwardId) {
    const recipient = await activeStaffId(ctx, doc.assigneeStaffId);
    // Solo rule: a Ticket the same person created, held and resolved pays nothing.
    const solo = recipient !== null && recipient === input.author.actorStaffId && recipient === await createdBy(ctx, doc._id);
    if (recipient && !solo) {
      const terms = scope.terms ?? rewardFor();
      await openForStaff(ctx, recipient, now, doc._id);
      const wallet = await readWallet(ctx, recipient);
      const next = await applyWallet(ctx, recipient, { exp: terms.exp, bolts: terms.bolts });
      changes.terms = terms;
      changes.activeAwardId = await ctx.db.insert("shopRewardLedger", {
        ...entry, staffId: recipient, kind: "award", exp: terms.exp, bolts: terms.bolts,
        rewardVersion: terms.rewardVersion, expAfter: next.exp,
      });
      await moveLevel(ctx, recipient, wallet.exp, next.exp, now, doc._id);
    }
  }

  await ctx.db.patch(scope._id, changes);
}

/** A purge moves nothing: the reward keeps its amounts and loses its Ticket link. */
export async function settlePurgedTicket(ctx: MutationCtx, ticketId: Id<"tickets">): Promise<void> {
  const scope = await ctx.db.query("shopTicketRewards").withIndex("by_ticket", q => q.eq("ticketId", ticketId)).unique();
  if (scope) await ctx.db.patch(scope._id, { ticketId: undefined });
}
