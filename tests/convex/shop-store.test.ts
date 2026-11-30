import assert from "node:assert/strict";
import { expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import * as rewards from "../../convex/domain/shop_rewards";
import { CATALOGUE_VERSION, RATE_VERSION } from "../../shared/shop-rules";
import { routingFixture, setupRoutingTestClock, STAFF, TOKEN } from "./ticket-routing-fixture";

setupRoutingTestClock();

async function storeFixture() {
  const f = await routingFixture();
  return {
    ...f,
    credit: (delta: Partial<rewards.ShopWallet>, staffId = STAFF.owner) =>
      f.t.run(ctx => rewards.applyWallet(ctx, staffId as Id<"staff">, delta)),
    progress: (token = TOKEN.owner) => f.t.query(api.shop.myProgress, { token }),
    purchase: (itemId: string, requestId: string, expectedCatalogueVersion = CATALOGUE_VERSION, token = TOKEN.owner) =>
      f.t.mutation(api.shop_store.purchase, { token, itemId, requestId, expectedCatalogueVersion }),
    setOut: (itemId: string, out: boolean, expectedVersion: number, token = TOKEN.owner) =>
      f.t.mutation(api.shop_store.setOut, { token, itemId, out, expectedVersion }),
  };
}

test("store mutations require a named staff shop", async () => {
  const s = await storeFixture();
  const calls = [
    (token: string) => s.purchase("potted-fern", "guard", CATALOGUE_VERSION, token),
    (token: string) => s.setOut("potted-fern", true, 0, token),
    (token: string) => s.t.mutation(api.shop_store.exchangeTokens, { token, requestId: "guard", tokens: 1, expectedRateVersion: RATE_VERSION }),
  ];
  // Admission normally rejects sessions without a live staff principal before shopStaffId runs.
  const resolveShopStaff = vi.spyOn(rewards, "shopStaffId");
  try {
    for (const call of calls) {
      await expect(call(TOKEN.customer)).rejects.toThrow("STAFF_ONLY");
      resolveShopStaff.mockResolvedValueOnce(null);
      await expect(call(TOKEN.owner)).rejects.toThrow("NAMED_STAFF_REQUIRED");
    }
  } finally {
    resolveShopStaff.mockRestore();
  }
});

test("purchase checks catalogue, opening, availability, level, ownership, and signed balances in order", async () => {
  const s = await storeFixture();
  await s.t.mutation(api.shop.setCharacter, { token: TOKEN.owner, characterId: "bob:1" });
  await expect(s.purchase("missing-item", "purchase", CATALOGUE_VERSION + 1)).rejects.toThrow("CATALOGUE_CHANGED");
  await expect(s.purchase("missing-item", "purchase")).rejects.toThrow("SHOP_CLOSED");

  await s.create();
  await expect(s.purchase("missing-item", "purchase")).rejects.toThrow("ITEM_UNAVAILABLE");
  await expect(s.purchase("baseball-cap", "purchase")).rejects.toThrow("ITEM_UNAVAILABLE");
  await expect(s.purchase("red-hoodie", "purchase")).rejects.toThrow("ITEM_LOCKED");
  await expect(s.purchase("potted-fern", "purchase")).rejects.toThrow("NOT_ENOUGH_BOLTS");
  await s.credit({ bolts: 10, tokens: -1 });
  const purchase = await s.purchase("potted-fern", "purchase");
  expect(purchase).toEqual({ purchaseId: expect.any(String), itemId: "potted-fern", currency: "bolts", amount: 10 });
  await expect(s.purchase("potted-fern", "different-request")).rejects.toThrow("ITEM_OWNED");
  await expect(s.purchase("cabinet-paint-sunset", "paint")).rejects.toThrow("NOT_ENOUGH_TOKENS");
  await s.credit({ tokens: 4 });
  await expect(s.purchase("cabinet-paint-sunset", "paint")).resolves.toMatchObject({ currency: "tokens", amount: 3 });
  expect(await s.progress()).toMatchObject({ bolts: 0, tokens: 0 });
});

test("a Ticket reversal preserves purchases and receipts and blocks spending from debt", async () => {
  const s = await storeFixture();
  const id = await s.create("Reward for the owner", TOKEN.customer);
  const { version } = await s.t.mutation(api.ticket_routing.assign, {
    token: TOKEN.owner, ticketId: id, assignee: STAFF.owner, held: false,
    expectedVersion: (await s.t.run(ctx => ctx.db.get(id)))!.version,
  });
  await s.credit({ exp: 70, bolts: 30 });
  const resolved = await s.t.mutation(api.tickets.updateTicketStatus, {
    token: TOKEN.owner, id, status: "done", expectedVersion: version,
  });
  assert(resolved.eventId);
  expect(await s.progress()).toMatchObject({ level: 5, bolts: 40 });
  const bought = await s.purchase("red-hoodie", "  hoodie  ");
  await s.t.mutation(api.tickets.undoTicketStatus, { token: TOKEN.owner, eventId: resolved.eventId, expectedVersion: resolved.version });

  await expect(s.purchase("red-hoodie", "hoodie")).resolves.toEqual(bought);
  await expect(s.purchase("potted-fern", "hoodie")).rejects.toThrow("REQUEST_ID_CONFLICT");
  await expect(s.purchase("red-hoodie", "hoodie", CATALOGUE_VERSION + 1)).rejects.toThrow("REQUEST_ID_CONFLICT");
  await expect(s.purchase("red-hoodie", "hoodie-again")).rejects.toThrow("ITEM_LOCKED");
  await expect(s.purchase("potted-fern", "fern")).rejects.toThrow("NOT_ENOUGH_BOLTS");
  expect(await s.progress()).toMatchObject({
    level: 4, bolts: -10, inventory: [{ itemId: "red-hoodie", out: true, version: 0 }],
  });
  expect(await s.t.run(ctx => ctx.db.query("shopPurchases").collect())).toHaveLength(1);
});

test("two simultaneous purchases can only spend the available Bolts once", async () => {
  const s = await storeFixture();
  await s.create();
  await s.credit({ bolts: 10 });
  const results = await Promise.allSettled([
    s.purchase("potted-fern", "fern"),
    s.purchase("work-apron", "apron"),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected")).toEqual([
    { status: "rejected", reason: expect.objectContaining({ data: { code: "NOT_ENOUGH_BOLTS" } }) },
  ]);
  expect(await s.progress()).toMatchObject({ bolts: 0, inventory: [expect.objectContaining({ out: true, version: 0 })] });
  expect(await s.t.run(ctx => ctx.db.query("shopPurchases").collect())).toHaveLength(1);
});

test("purchases and placement enforce outfit exclusivity and version every changed item", async () => {
  const s = await storeFixture();
  await s.create();
  await s.credit({ exp: 80, bolts: 60 });
  await expect(s.setOut("work-apron", true, 0)).rejects.toThrow("ITEM_NOT_OWNED");
  const apronReceipt = await s.purchase("work-apron", "apron");
  await s.purchase("potted-fern", "fern");
  await expect(s.setOut("work-apron", true, 0)).resolves.toEqual({ version: 0 });
  await s.purchase("red-hoodie", "hoodie");
  await expect(s.purchase("work-apron", "apron")).resolves.toEqual(apronReceipt);
  expect((await s.progress())?.inventory).toEqual(expect.arrayContaining([
    { itemId: "work-apron", out: false, version: 1 },
    { itemId: "red-hoodie", out: true, version: 0 },
  ]));

  await expect(s.setOut("work-apron", false, 0)).rejects.toThrow("VERSION_CONFLICT");
  await expect(s.setOut("work-apron", true, 1)).resolves.toEqual({ version: 2 });
  expect((await s.progress())?.inventory).toEqual(expect.arrayContaining([
    { itemId: "work-apron", out: true, version: 2 },
    { itemId: "red-hoodie", out: false, version: 1 },
    { itemId: "potted-fern", out: true, version: 0 },
  ]));
  await expect(s.setOut("work-apron", false, 2)).resolves.toEqual({ version: 3 });
  expect((await s.progress())?.inventory.find(item => item.itemId === "red-hoodie")).toEqual({ itemId: "red-hoodie", out: false, version: 1 });

  // A third outfit only puts away what is out: outfits already put away keep their versions.
  await s.credit({ exp: 0, bolts: 90 });
  await s.setOut("work-apron", true, 3);
  await s.purchase("overalls", "overalls");
  expect((await s.progress())?.inventory).toEqual(expect.arrayContaining([
    { itemId: "work-apron", out: false, version: 5 },
    { itemId: "red-hoodie", out: false, version: 1 },
    { itemId: "overalls", out: true, version: 0 },
  ]));
});

test("a staff member can put out their own item in a locked area and reuse another staff member's request ID", async () => {
  const s = await storeFixture();
  await s.create("Owner's shop", TOKEN.owner);
  await s.create("Backup's shop", TOKEN.backup);
  await s.credit({ bolts: 30 });
  await s.credit({ bolts: 10 }, STAFF.backup);
  const parts = await s.purchase("parts-bins", "first-purchase");
  const fern = await s.purchase("potted-fern", "first-purchase", CATALOGUE_VERSION, TOKEN.backup);
  expect(fern.purchaseId).not.toBe(parts.purchaseId);
  expect((await s.progress())?.unlocked).not.toContain("parts_room");
  await expect(s.setOut("parts-bins", false, 0, TOKEN.backup)).rejects.toThrow("ITEM_NOT_OWNED");
  await expect(s.setOut("parts-bins", false, 0)).resolves.toEqual({ version: 1 });
  await expect(s.setOut("parts-bins", true, 1)).resolves.toEqual({ version: 2 });
});

test("purchase rejects invalid request IDs using the shared validator", async () => {
  const s = await storeFixture();
  await expect(s.purchase("potted-fern", " ")).rejects.toThrow("REQUIRED_REQUEST_ID");
  await expect(s.purchase("potted-fern", "a".repeat(201))).rejects.toThrow("REQUEST_ID_TOO_LONG");
  await expect(s.purchase("potted-fern", "a\nb")).rejects.toThrow("INVALID_REQUEST_ID");
});
