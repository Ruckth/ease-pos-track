import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { routingFixture, setupRoutingTestClock, STAFF, TOKEN } from "./ticket-routing-fixture";

setupRoutingTestClock();

type Fixture = Awaited<ReturnType<typeof routingFixture>>;
const versions = { level: 1, catalogue: 1, rate: 1 };

function shop(f: Fixture) {
  const version = async (ticketId: Id<"tickets">) => (await f.t.run(ctx => ctx.db.get(ticketId)))!.version;
  return {
    progress: (token: string) => f.t.query(api.shop.myProgress, { token }),
    reward: (token: string, ticketId: Id<"tickets">, version: number) => f.t.query(api.shop.transitionReward, { token, ticketId, version }),
    assign: async (ticketId: Id<"tickets">, assignee: string) =>
      f.t.mutation(api.ticket_routing.assign, { token: TOKEN.owner, ticketId, assignee, held: false, expectedVersion: await version(ticketId) }),
    status: async (ticketId: Id<"tickets">, status: Doc<"tickets">["status"], token = TOKEN.owner) =>
      f.t.mutation(api.tickets.updateTicketStatus, { token, id: ticketId, status, expectedVersion: await version(ticketId) }),
    undo: async (ticketId: Id<"tickets">, eventId: Id<"ticketEvents">, token = TOKEN.owner) =>
      f.t.mutation(api.tickets.undoTicketStatus, { token, eventId, expectedVersion: await version(ticketId) }),
  };
}

test("customers and pending identities reach no shop call", async () => {
  const f = await routingFixture();
  const ticketId = await f.create("Private", TOKEN.owner);
  const calls = [
    (token: string) => f.t.query(api.shop.myProgress, { token }),
    (token: string) => f.t.query(api.shop.transitionReward, { token, ticketId, version: 1 }),
    (token: string) => f.t.mutation(api.shop.setCharacter, { token, characterId: "bob:1" }),
    (token: string) => f.t.mutation(api.shop.markSeen, { token, level: 1 }),
  ];
  for (const call of calls) {
    await expect(call(TOKEN.customer)).rejects.toThrow("STAFF_ONLY");
    await expect(call(TOKEN.pending)).rejects.toThrow("IDENTITY_PENDING");
  }
});

test("progress goes from a closed shop to an open one, then to level 2", async () => {
  const f = await routingFixture();
  const s = shop(f);
  expect(await s.progress(TOKEN.primary)).toEqual({
    opened: false, openedAt: null, characterId: null, exp: 0, level: 1, levelFloor: 0, nextLevelAt: 10,
    bolts: 0, tokens: 0, unlocked: [], openings: [], seenLevel: 0, inventory: [], versions,
  });

  const ticketId = await f.create("Opening Ticket", TOKEN.customer);
  await s.assign(ticketId, STAFF.primary);
  const ticket = (await f.t.run(ctx => ctx.db.get(ticketId)))!;
  const ticketRef = `POS-${String(ticket.ticketNumber).padStart(4, "0")}`;
  const open = await s.progress(TOKEN.primary);
  expect(open).toMatchObject({
    opened: true, openedAt: expect.any(Number), level: 1, unlocked: ["front_desk", "street", "arcade"], seenLevel: 0,
    openings: ["front_desk", "street", "arcade"].map(areaId => ({ areaId, at: open!.openedAt, ticketRef })),
  });

  await s.status(ticketId, "done");
  expect(await s.progress(TOKEN.primary)).toMatchObject({
    exp: 10, bolts: 10, level: 2, levelFloor: 10, nextLevelAt: 30,
    unlocked: ["front_desk", "street", "arcade", "workbench"],
    openings: [{ areaId: "front_desk" }, { areaId: "street" }, { areaId: "arcade" }, { areaId: "workbench", ticketRef }],
  });
  // Nobody else's shop moved.
  expect(await s.progress(TOKEN.backup)).toMatchObject({ opened: false, exp: 0 });

  await f.t.mutation(api.shop.markSeen, { token: TOKEN.primary, level: 9 });
  expect(await s.progress(TOKEN.primary)).toMatchObject({ seenLevel: 2 });
  await f.t.mutation(api.shop.markSeen, { token: TOKEN.primary, level: 1 });
  expect(await s.progress(TOKEN.primary)).toMatchObject({ seenLevel: 1 });
  await expect(f.t.mutation(api.shop.markSeen, { token: TOKEN.primary, level: 1.5 })).rejects.toThrow("INVALID_INPUT");
  // A closed shop has no moment to mark.
  await f.t.mutation(api.shop.markSeen, { token: TOKEN.backup, level: 1 });
  expect(await s.progress(TOKEN.backup)).toMatchObject({ opened: false, seenLevel: 0 });
});

test("transitionReward returns only the caller's own entry: the award, then the reversal after undo", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Owner's Ticket", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);

  // The owner resolves someone else's Ticket: the owner's line shows nothing.
  const byOwner = await s.status(ticketId, "done");
  expect(await s.reward(TOKEN.owner, ticketId, byOwner.version)).toBeNull();
  expect(await s.reward(TOKEN.primary, ticketId, byOwner.version)).toEqual({ kind: "award", exp: 10, bolts: 10, levelBefore: 1, levelAfter: 2 });
  const undone = await s.undo(ticketId, byOwner.eventId!);
  expect(await s.reward(TOKEN.primary, ticketId, undone.version)).toEqual({ kind: "reversal", exp: -10, bolts: -10, levelBefore: 2, levelAfter: 1 });
  expect(await s.reward(TOKEN.owner, ticketId, undone.version)).toBeNull();

  // The assignee resolves it: the assignee sees the award for exactly that version.
  const byAssignee = await s.status(ticketId, "done", TOKEN.primary);
  expect(await s.reward(TOKEN.primary, ticketId, byAssignee.version)).toEqual({ kind: "award", exp: 10, bolts: 10, levelBefore: 1, levelAfter: 2 });
  expect(await s.reward(TOKEN.primary, ticketId, byAssignee.version + 1)).toBeNull();
  // A transition that paid nobody has no entry.
  const unassigned = await f.create("Unassigned", TOKEN.owner);
  const nobody = await s.status(unassigned, "done");
  expect(await s.reward(TOKEN.owner, unassigned, nobody.version)).toBeNull();
});

test("a Ticket the caller can no longer read is not named and its reward line is hidden", async () => {
  const f = await routingFixture();
  const s = shop(f);
  const ticketId = await f.create("Soon purged", TOKEN.owner);
  await s.assign(ticketId, STAFF.primary);
  const resolved = await s.status(ticketId, "done");
  expect((await s.progress(TOKEN.primary))!.openings.at(-1)).toMatchObject({ areaId: "workbench", ticketRef: expect.any(String) });

  await f.t.run(ctx => ctx.db.patch(ticketId, { lifecycle: "purging" }));
  expect(await s.reward(TOKEN.primary, ticketId, resolved.version)).toBeNull();
  const progress = (await s.progress(TOKEN.primary))!;
  expect(progress.openings.map(opening => opening.ticketRef)).toEqual([null, null, null, null]);
  expect(progress).toMatchObject({ exp: 10, bolts: 10, level: 2 });
});

test("setCharacter accepts only the known looks and works before the shop opens", async () => {
  const f = await routingFixture();
  const s = shop(f);
  for (const characterId of ["", "bob", "bob:3", "wizard:0", " bob:1", "bob:1 "]) {
    await expect(f.t.mutation(api.shop.setCharacter, { token: TOKEN.backup, characterId })).rejects.toThrow("INVALID_CHARACTER");
  }
  expect(await f.t.mutation(api.shop.setCharacter, { token: TOKEN.backup, characterId: "curls:2" })).toBeNull();
  expect(await s.progress(TOKEN.backup)).toMatchObject({ opened: false, characterId: "curls:2", unlocked: [] });

  const ticketId = await f.create("Opens it", TOKEN.customer);
  await s.assign(ticketId, STAFF.backup);
  await f.t.mutation(api.shop.setCharacter, { token: TOKEN.backup, characterId: "ponytail:0" });
  expect(await s.progress(TOKEN.backup)).toMatchObject({ opened: true, characterId: "ponytail:0", openings: [{ areaId: "front_desk" }, { areaId: "street" }, { areaId: "arcade" }] });
});
