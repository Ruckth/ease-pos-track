import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { applyWallet } from "../../convex/domain/shop_rewards";
import { BOLTS_PER_TOKEN, RATE_VERSION } from "../../shared/shop-rules";
import { routingFixture, setupRoutingTestClock, STAFF, TOKEN } from "./ticket-routing-fixture";

setupRoutingTestClock();

async function tokenFixture() {
  const f = await routingFixture();
  return {
    ...f,
    credit: (bolts: number) => f.t.run(ctx => applyWallet(ctx, STAFF.owner as Id<"staff">, { bolts })),
    progress: () => f.t.query(api.shop.myProgress, { token: TOKEN.owner }),
    exchange: (tokens: number, requestId: string, expectedRateVersion = RATE_VERSION) =>
      f.t.mutation(api.shop_store.exchangeTokens, { token: TOKEN.owner, requestId, tokens, expectedRateVersion }),
  };
}

test("exchange validates the amount, rate, opening, and available Bolts in order", async () => {
  const s = await tokenFixture();
  for (const tokens of [-1, 0, 1.5, 101, Number.NaN, Infinity]) {
    await expect(s.exchange(tokens, "exchange", RATE_VERSION + 1)).rejects.toThrow("INVALID_AMOUNT");
  }
  await expect(s.exchange(1, "exchange", RATE_VERSION + 1)).rejects.toThrow("RATE_CHANGED");
  await s.t.mutation(api.shop.setCharacter, { token: TOKEN.owner, characterId: "bob:1" });
  await expect(s.exchange(1, "exchange")).rejects.toThrow("SHOP_CLOSED");
  await s.create();
  await s.credit(BOLTS_PER_TOKEN - 1);
  await expect(s.exchange(1, "exchange")).rejects.toThrow("NOT_ENOUGH_BOLTS");
  expect(await s.progress()).toMatchObject({ bolts: BOLTS_PER_TOKEN - 1, tokens: 0 });
  expect(await s.t.run(ctx => ctx.db.query("shopTokenExchanges").collect())).toEqual([]);
});

test("exchange converts Bolts to Arcade tokens once and returns the original receipt on retry", async () => {
  const s = await tokenFixture();
  await s.create();
  await s.credit(2000);
  const exchanged = await s.exchange(100, "  tokens  ");
  expect(exchanged).toEqual({ exchangeId: expect.any(String), tokens: 100, bolts: 2000 });
  await expect(s.exchange(100, "tokens")).resolves.toEqual(exchanged);
  await expect(s.exchange(99, "tokens")).rejects.toThrow("REQUEST_ID_CONFLICT");
  await expect(s.exchange(100, "tokens", RATE_VERSION + 1)).rejects.toThrow("REQUEST_ID_CONFLICT");
  expect(await s.progress()).toMatchObject({ exp: 0, bolts: 0, tokens: 100 });
  expect(await s.t.run(ctx => ctx.db.query("shopTokenExchanges").collect())).toHaveLength(1);
});

test("Arcade tokens survive a Ticket reversal and Bolts debt blocks another exchange", async () => {
  const s = await tokenFixture();
  const id = await s.create("Reward for the token exchange", TOKEN.customer);
  const { version } = await s.t.mutation(api.ticket_routing.assign, {
    token: TOKEN.owner, ticketId: id, assignee: STAFF.owner, held: false,
    expectedVersion: (await s.t.run(ctx => ctx.db.get(id)))!.version,
  });
  await s.credit(10);
  const resolved = await s.t.mutation(api.tickets.updateTicketStatus, {
    token: TOKEN.owner, id, status: "done", expectedVersion: version,
  });
  assert(resolved.eventId);
  const exchanged = await s.exchange(1, "exchange");
  expect(exchanged).toMatchObject({ tokens: 1, bolts: 20 });
  await s.t.mutation(api.tickets.undoTicketStatus, { token: TOKEN.owner, eventId: resolved.eventId, expectedVersion: resolved.version });

  expect(await s.progress()).toMatchObject({ exp: 0, bolts: -10, tokens: 1 });
  await expect(s.exchange(1, "exchange")).resolves.toEqual(exchanged);
  await expect(s.exchange(1, "another-exchange")).rejects.toThrow("NOT_ENOUGH_BOLTS");
});
