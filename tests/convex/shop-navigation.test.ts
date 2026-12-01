import type { RegisteredQuery } from "convex/server";
import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { QueryCtx } from "../../convex/_generated/server";
import { myChipProgress, myProgress } from "../../convex/shop";
import { chipState, currentBanner, NEW_RUN } from "../../src/features/shop/shop-view";
import { NOW, routingFixture, setupRoutingTestClock, STAFF, TOKEN } from "./ticket-routing-fixture";

setupRoutingTestClock();

type Read = { table: string; id: string };

/** Count each app database document returned to the handler, including repeated gets. */
function traceDb(db: QueryCtx["db"], reads: Read[]): QueryCtx["db"] {
  const record = (table: string, doc: { _id: string }) => reads.push({ table, id: doc._id });
  function traceQuery<T extends object>(query: T, table: string): T {
    return new Proxy(query, {
      get(target, key) {
        const member = Reflect.get(target, key);
        if (typeof member !== "function") throw new Error(`Untraced query member: ${String(key)}`);
        if (key === "withIndex") return (...args: unknown[]) => traceQuery(member.apply(target, args), table);
        if (key === "collect" || key === "first" || key === "unique") return async () => {
          const result = await member.call(target);
          for (const doc of Array.isArray(result) ? result : result ? [result] : []) record(table, doc);
          return result;
        };
        throw new Error(`Untraced query method: ${String(key)}`);
      },
    });
  }
  return new Proxy(db, {
    get(target, key) {
      const member = Reflect.get(target, key);
      if (key === "query") return (table: string) => traceQuery(member.call(target, table), table);
      if (key === "get") return async (...args: string[]) => {
        const doc = await member.apply(target, args);
        if (doc) {
          const table = (["staff", "tickets"] as const).find(name => target.normalizeId(name, doc._id));
          if (!table) throw new Error(`Untraced document: ${doc._id}`);
          record(table, doc);
        }
        return doc;
      };
      if (key === "normalizeId") return member.bind(target);
      throw new Error(`Untraced database method: ${String(key)}`);
    },
  });
}

function countReads(reads: Read[]) {
  const counts: Record<string, number> = {};
  for (const { table } of reads) counts[table] = (counts[table] ?? 0) + 1;
  return counts;
}

test.each([1, 2, 3])("Shop navigation reads and dependencies (run %i)", async () => {
  const f = await routingFixture();
  const staff = f.t.raw.withIdentity({ subject: TOKEN.primary });
  async function trace<R>(query: RegisteredQuery<"public", Record<string, never>, Promise<R>>) {
    // Convex attaches this handler at registration, and convex-test uses it
    // for normal function calls. Inject the tracer before the policy runs.
    const { _handler: handler } = query as typeof query & {
      _handler: (ctx: QueryCtx, args: Record<string, never>) => Promise<R>;
    };
    return staff.query(async ctx => {
      const reads: Read[] = [];
      const result = await handler({ ...ctx, db: traceDb(ctx.db, reads) }, {});
      return { result, reads };
    });
  }

  const authReads = { sessionAdmissions: 1, staff: 2 };
  const closedBaseline = await trace(myProgress);
  const closedChip = await trace(myChipProgress);
  expect(countReads(closedBaseline.reads)).toEqual(authReads);
  expect(countReads(closedChip.reads)).toEqual(authReads);
  expect(chipState(closedBaseline.result!)).toEqual({ kind: "closed" });
  expect(chipState(closedChip.result!)).toEqual({ kind: "closed" });

  const ticketId = await f.create("Opening Ticket", TOKEN.customer);
  const ticket = (await f.t.run(ctx => ctx.db.get(ticketId)))!;
  await f.t.mutation(api.ticket_routing.assign, {
    token: TOKEN.owner, ticketId, assignee: STAFF.primary, held: false, expectedVersion: ticket.version,
  });
  await f.t.mutation(api.shop.markSeen, { token: TOKEN.primary, level: 1 });
  const { walletId, inventoryIds } = await f.t.run(async ({ db }) => {
    const staffId = STAFF.primary as Id<"staff">;
    const walletId = await db.insert("shopWallets", { staffId, exp: 5, bolts: 0, tokens: 0 });
    const inventoryIds = await Promise.all(["potted-fern", "work-apron"].map(async itemId => {
      const purchaseId = await db.insert("shopPurchases", {
        staffId, itemId, requestId: itemId, currency: "bolts", amount: 0, catalogueVersion: 1, createdAt: NOW,
      });
      return db.insert("shopInventory", { staffId, itemId, purchaseId, out: true, version: 0 });
    }));
    return { walletId, inventoryIds };
  });

  // With the dialog closed, the old chip subscribed to the full progress query.
  const baseline = await trace(myProgress);
  const chip = await trace(myChipProgress);
  const chipReads = { ...authReads, shopProfiles: 1, shopWallets: 1 };
  const fullReads = { ...chipReads, shopInventory: 2, tickets: 3 };
  expect(countReads(baseline.reads)).toEqual(fullReads);
  expect(countReads(chip.reads)).toEqual(chipReads);
  expect(chipState(chip.result!)).toEqual(chipState(baseline.result!));
  expect(chipState(chip.result!)).toEqual({ kind: "open", level: 1, exp: 5, next: 10, percent: 50, fresh: false });

  // The real inventory mutation only puts one item away. Match its changed
  // document against the read sets to check which subscriptions depend on it.
  const dependsOn = (reads: Read[], id: string) => reads.some(read => read.id === id);
  expect(dependsOn(baseline.reads, inventoryIds[0])).toBe(true);
  expect(dependsOn(chip.reads, inventoryIds[0])).toBe(false);
  expect(await f.t.mutation(api.shop_store.setOut, {
    token: TOKEN.primary, itemId: "potted-fern", out: false, expectedVersion: 0,
  })).toEqual({ version: 1 });

  // Opening the dialog uses the original full query and sees the edit.
  const dialog = await trace(myProgress);
  expect(countReads(dialog.reads)).toEqual(fullReads);
  expect(dialog.result!.inventory).toEqual([
    { itemId: "potted-fern", out: false, version: 1 },
    { itemId: "work-apron", out: true, version: 0 },
  ]);
  expect(dialog.result!.openings).toEqual(["front_desk", "street", "arcade"].map(areaId => ({
    areaId, at: dialog.result!.openedAt, ticketRef: `POS-${String(ticket.ticketNumber).padStart(4, "0")}`,
  })));
  expect((await trace(myChipProgress)).result).toEqual(chip.result);

  expect(dependsOn(baseline.reads, walletId)).toBe(true);
  expect(dependsOn(chip.reads, walletId)).toBe(true);
  await f.t.run(ctx => ctx.db.patch(walletId, { exp: 10 }));
  const leveledChip = await trace(myChipProgress);
  const leveledFull = await trace(myProgress);
  expect(countReads(leveledChip.reads)).toEqual(chipReads);
  expect(countReads(leveledFull.reads)).toEqual(fullReads);
  expect(chipState(leveledChip.result!)).toEqual(chipState(leveledFull.result!));
  expect(chipState(leveledChip.result!)).toEqual({ kind: "open", level: 2, exp: 10, next: 30, percent: 0, fresh: true });
  expect(currentBanner(leveledFull.result!, NEW_RUN)?.moment.level).toBe(2);

  expect(await f.t.query(api.shop.myChipProgress, { token: TOKEN.backup })).toEqual(closedChip.result);
  for (const query of [api.shop.myProgress, api.shop.myChipProgress]) {
    await expect(f.t.query(query, { token: TOKEN.customer })).rejects.toThrow("STAFF_ONLY");
    await expect(f.t.query(query, { token: TOKEN.pending })).rejects.toThrow("IDENTITY_PENDING");
  }
  await f.t.run(ctx => ctx.db.patch(ticketId, { lifecycle: "purging" }));
  expect((await trace(myProgress)).result!.openings.map(opening => opening.ticketRef)).toEqual([null, null, null]);
  expect(dependsOn(leveledChip.reads, ticketId)).toBe(false);
  expect((await trace(myChipProgress)).result).toEqual(leveledChip.result);
});
