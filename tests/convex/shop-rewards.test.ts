import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { applyWallet, recordStatusEdge } from "../../convex/domain/shop_rewards";
import { NOW, routingFixture, setupRoutingTestClock, STAFF, TOKEN } from "./ticket-routing-fixture";

setupRoutingTestClock();

type Fixture = Awaited<ReturnType<typeof routingFixture>>;
type Status = Doc<"tickets">["status"];
const L1 = ["front_desk", "street", "arcade"];
const at = expect.any(Number);

function shop(f: Fixture) {
  const staff = (id: string) => id as Id<"staff">;
  const version = async (ticketId: Id<"tickets">) => (await f.t.run(ctx => ctx.db.get(ticketId)))!.version;
  return {
    assign: async (ticketId: Id<"tickets">, assignee: string, token = TOKEN.owner, held = false) =>
      f.t.mutation(api.ticket_routing.assign, { token, ticketId, assignee, held, expectedVersion: await version(ticketId) }),
    status: async (ticketId: Id<"tickets">, status: Status, token = TOKEN.owner) =>
      f.t.mutation(api.tickets.updateTicketStatus, { token, id: ticketId, status, expectedVersion: await version(ticketId) }),
    undo: async (ticketId: Id<"tickets">, eventId: Id<"ticketEvents">, token = TOKEN.owner) =>
      f.t.mutation(api.tickets.undoTicketStatus, { token, eventId, expectedVersion: await version(ticketId) }),
    archive: async (ticketId: Id<"tickets">) =>
      f.t.mutation(api.tickets.archiveTicket, { token: TOKEN.owner, id: ticketId, expectedVersion: await version(ticketId) }),
    restore: async (ticketId: Id<"tickets">) =>
      f.t.mutation(api.tickets.restoreTicket, { token: TOKEN.owner, id: ticketId, expectedVersion: await version(ticketId) }),
    wallet: (id: string) => f.t.run(async ctx => {
      const row = await ctx.db.query("shopWallets").withIndex("by_staff", q => q.eq("staffId", staff(id))).unique();
      return row && { exp: row.exp, bolts: row.bolts, tokens: row.tokens };
    }),
    profile: (id: string) => f.t.run(ctx => ctx.db.query("shopProfiles").withIndex("by_staff", q => q.eq("staffId", staff(id))).unique()),
    areas: async (id: string) => (await f.t.run(ctx => ctx.db.query("shopProfiles").withIndex("by_staff", q => q.eq("staffId", staff(id))).unique()))
      ?.openings.map(opening => opening.areaId),
    ledger: () => f.t.run(ctx => ctx.db.query("shopRewardLedger").collect()),
    scope: (ticketId: Id<"tickets">) => f.t.run(ctx => ctx.db.query("shopTicketRewards").withIndex("by_ticket", q => q.eq("ticketId", ticketId)).unique()),
    table: (name: "shopProfiles" | "shopWallets") => f.t.run(ctx => ctx.db.query(name).collect()),
    staff,
  };
}

test("the shop opens on a staff-created Ticket and on assignment, never on a customer Ticket or a kept assignee", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const customerTicket = await f.create("Customer Ticket", TOKEN.customer);
  expect(await s.table("shopProfiles")).toEqual([]);

  const staffTicket = await f.create("Staff Ticket", TOKEN.owner);
  expect(await s.profile(STAFF.owner)).toMatchObject({
    openedAt: at, seenLevel: 0, openings: L1.map(areaId => ({ areaId, at, ticketId: staffTicket })),
  });
  const owner = await s.profile(STAFF.owner);
  await f.create("Second staff Ticket", TOKEN.owner);
  expect(await s.profile(STAFF.owner)).toEqual(owner);

  await s.assign(customerTicket, STAFF.primary);
  expect(await s.profile(STAFF.primary)).toMatchObject({ openedAt: at, openings: L1.map(areaId => ({ areaId, ticketId: customerTicket })) });
  await s.assign(customerTicket, STAFF.backup);
  expect(await s.profile(STAFF.backup)).toMatchObject({ openedAt: at, openings: L1.map(areaId => ({ areaId, ticketId: customerTicket })) });

  // Holding without changing the assignee is not an assignment.
  await f.t.run(async ctx => ctx.db.delete((await ctx.db.query("shopProfiles").withIndex("by_staff", q => q.eq("staffId", s.staff(STAFF.backup))).unique())!._id));
  await s.assign(customerTicket, STAFF.backup, TOKEN.owner, true);
  expect(await s.profile(STAFF.backup)).toBeNull();
  // Opening pays nothing.
  expect(await s.table("shopWallets")).toEqual([]);
});

test("Resolved pays the assignee in the same write, undo takes it back and Resolving again pays again", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Printer jam", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);

  const resolved = await s.status(ticketId, "done");
  expect(Object.keys(resolved).sort()).toEqual(["eventId", "version"]);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  expect(await s.wallet(STAFF.owner)).toBeNull();
  const [award] = await s.ledger();
  expect(award).toMatchObject({ staffId: STAFF.primary, kind: "award", transitionVersion: resolved.version, exp: 10, bolts: 10, rewardVersion: 1, expAfter: 10 });
  // Level 2 opens the Workbench, credited to this Ticket.
  expect((await s.profile(STAFF.primary))!.openings).toEqual([
    ...L1.map(areaId => ({ areaId, at, ticketId })), { areaId: "workbench", at, ticketId },
  ]);

  const undone = await s.undo(ticketId, resolved.eventId!);
  expect(Object.keys(undone)).toEqual(["version"]);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 0, bolts: 0, tokens: 0 });
  expect((await s.ledger())[1]).toMatchObject({
    staffId: STAFF.primary, kind: "reversal", transitionVersion: undone.version, exp: -10, bolts: -10, expAfter: 0, reversesId: award._id,
  });
  expect(await s.areas(STAFF.primary)).toEqual(L1);

  const again = await s.status(ticketId, "done");
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  const ledger = await s.ledger();
  expect(ledger.map(entry => entry.kind)).toEqual(["award", "reversal", "award"]);
  expect(await s.scope(ticketId)).toMatchObject({
    lastTransitionVersion: again.version, terms: { exp: 10, bolts: 10, rewardVersion: 1 }, activeAwardId: ledger[2]._id,
  });

  // A replayed or stale edge cannot pay twice.
  await f.t.run(async ctx => {
    const doc = (await ctx.db.get(ticketId))!;
    for (const version of [again.version, again.version - 1]) await recordStatusEdge(ctx, {
      doc, before: { status: "new", lifecycle: "active" }, after: { status: "done", lifecycle: "active", version },
      author: { actorStaffId: s.staff(STAFF.owner) }, now: NOW,
    });
  });
  expect(await s.ledger()).toHaveLength(3);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });

  // A stale exit edge cannot take back the live award or rewind the transition version.
  await f.t.run(async ctx => {
    const doc = (await ctx.db.get(ticketId))!;
    for (const version of [again.version, undone.version]) await recordStatusEdge(ctx, {
      doc, before: { status: "done", lifecycle: "active" }, after: { status: "in_progress", lifecycle: "active", version },
      author: { actorStaffId: s.staff(STAFF.owner) }, now: NOW,
    });
  });
  expect(await s.ledger()).toHaveLength(3);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  expect(await s.scope(ticketId)).toMatchObject({ lastTransitionVersion: again.version, activeAwardId: ledger[2]._id });
});

test("reopening after the Bolts were spent leaves a debt; EXP never drops below zero", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Spent", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);
  await s.status(ticketId, "done");
  await f.t.run(ctx => applyWallet(ctx, s.staff(STAFF.primary), { bolts: -10 }));
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 0, tokens: 0 });

  await s.status(ticketId, "in_progress");
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 0, bolts: -10, tokens: 0 });
  expect(await f.t.run(ctx => applyWallet(ctx, s.staff(STAFF.primary), { exp: -5 }))).toEqual({ exp: 0, bolts: -10, tokens: 0 });
});

test("reassigning after Resolved leaves the reward with the person who had the Ticket at Resolved", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Reassigned", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);
  await s.status(ticketId, "done");
  await s.assign(ticketId, STAFF.backup);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  expect(await s.wallet(STAFF.backup)).toBeNull();

  await s.status(ticketId, "waiting");
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 0, bolts: 0, tokens: 0 });
  expect(await s.wallet(STAFF.backup)).toBeNull();
  // The next Resolved pays whoever holds the Ticket then.
  await s.status(ticketId, "done");
  expect(await s.wallet(STAFF.backup)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 0, bolts: 0, tokens: 0 });
});

test("an unassigned Ticket, an inactive assignee or an unknown staff ID pays nobody and never blocks the status change", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Nobody", TOKEN.owner);
  await s.status(ticketId, "in_progress");
  expect(await s.scope(ticketId)).toBeNull();
  await s.status(ticketId, "done");
  await s.status(ticketId, "in_progress");
  expect(await s.ledger()).toEqual([]);
  expect(await s.scope(ticketId)).not.toHaveProperty("activeAwardId");

  await s.assign(ticketId, STAFF.backup);
  await f.t.run(ctx => ctx.db.patch(s.staff(STAFF.backup), { status: "disabled" }));
  await expect(s.status(ticketId, "done")).resolves.toMatchObject({ version: expect.any(Number) });
  await s.status(ticketId, "in_progress");
  await f.t.run(ctx => ctx.db.patch(ticketId, { assigneeStaffId: "not-a-staff-id" }));
  await s.status(ticketId, "done");
  expect(await s.ledger()).toEqual([]);
  expect(await s.table("shopWallets")).toEqual([]);
});

test("the solo rule: a Ticket one person created, held and resolved opens the shop but pays only an independent resolver's assignee", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Solo", TOKEN.primary);
  await s.assign(ticketId, STAFF.primary, TOKEN.primary);
  const solo = await s.status(ticketId, "done", TOKEN.primary);
  expect(await s.profile(STAFF.primary)).toMatchObject({ openedAt: at });
  expect(await s.ledger()).toEqual([]);
  expect(await s.wallet(STAFF.primary)).toBeNull();

  await s.undo(ticketId, solo.eventId!, TOKEN.primary);
  await s.status(ticketId, "done", TOKEN.backup);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 10, bolts: 10, tokens: 0 });
  expect(await s.wallet(STAFF.backup)).toBeNull();

  // Someone else's Ticket that the assignee resolves pays the assignee.
  const other = await f.create("Owner's Ticket", TOKEN.owner);
  await s.assign(other, STAFF.primary, TOKEN.primary);
  await s.status(other, "done", TOKEN.primary);
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 20, bolts: 20, tokens: 0 });
});

test("archiving and restoring a Resolved Ticket moves nothing", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Archived", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);
  await s.status(ticketId, "done");
  const before = { ledger: await s.ledger(), scope: await s.scope(ticketId), wallet: await s.wallet(STAFF.primary) };

  await s.archive(ticketId);
  await s.restore(ticketId);
  expect({ ledger: await s.ledger(), scope: await s.scope(ticketId), wallet: await s.wallet(STAFF.primary) }).toEqual(before);
  // The live reward survives the round trip, so reopening still takes it back.
  await s.status(ticketId, "acknowledged");
  expect(await s.wallet(STAFF.primary)).toEqual({ exp: 0, bolts: 0, tokens: 0 });
});
