import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { PurchaseReceipt } from "../../shared/shop-contracts";
import { CATALOGUE, CATALOGUE_VERSION, levelForExp } from "../../shared/shop-rules";
import { normalizeRequestId } from "../ticket_requests";
import { applyWallet, readProfile, readWallet } from "./shop_rewards";

function inventoryItem(ctx: MutationCtx, staffId: Id<"staff">, itemId: string) {
  return ctx.db.query("shopInventory").withIndex("by_staff_item", q =>
    q.eq("staffId", staffId).eq("itemId", itemId)).unique();
}

async function putAwayOtherItems(ctx: MutationCtx, staffId: Id<"staff">, itemId: string, spot: string | undefined) {
  if (spot !== "outfit" && spot !== "hat") return;
  const otherItems = new Set(CATALOGUE.filter(item => item.spot === spot && item.itemId !== itemId).map(item => item.itemId));
  const inventory = await ctx.db.query("shopInventory")
    .withIndex("by_staff_item", q => q.eq("staffId", staffId)).collect();
  for (const item of inventory) {
    if (item.out && otherItems.has(item.itemId)) {
      await ctx.db.patch(item._id, { out: false, version: item.version + 1 });
    }
  }
}

export async function purchase(
  ctx: MutationCtx,
  staffId: Id<"staff">,
  args: { requestId: string; itemId: string; expectedCatalogueVersion: number },
): Promise<PurchaseReceipt> {
  const { itemId, expectedCatalogueVersion } = args;
  const requestId = normalizeRequestId(args.requestId);
  const previous = await ctx.db.query("shopPurchases").withIndex("by_staff_request", q =>
    q.eq("staffId", staffId).eq("requestId", requestId)).unique();
  if (previous) {
    if (previous.itemId !== itemId || previous.catalogueVersion !== expectedCatalogueVersion) {
      throw new Error("REQUEST_ID_CONFLICT");
    }
    return { purchaseId: previous._id, itemId, currency: previous.currency, amount: previous.amount };
  }

  if (expectedCatalogueVersion !== CATALOGUE_VERSION) throw new Error("CATALOGUE_CHANGED");
  if ((await readProfile(ctx, staffId))?.openedAt === undefined) throw new Error("SHOP_CLOSED");
  const item = CATALOGUE.find(item => item.itemId === itemId);
  if (!item?.listed) throw new Error("ITEM_UNAVAILABLE");
  const wallet = await readWallet(ctx, staffId);
  if (levelForExp(wallet.exp) < item.minLevel) throw new Error("ITEM_LOCKED");
  if (await inventoryItem(ctx, staffId, itemId)) throw new Error("ITEM_OWNED");
  const { currency, amount } = item.price;
  if (wallet[currency] < amount) {
    throw new Error(currency === "bolts" ? "NOT_ENOUGH_BOLTS" : "NOT_ENOUGH_TOKENS");
  }

  await applyWallet(ctx, staffId, { [currency]: -amount });
  const purchaseId = await ctx.db.insert("shopPurchases", {
    staffId, requestId, itemId, currency, amount, catalogueVersion: CATALOGUE_VERSION, createdAt: Date.now(),
  });
  await ctx.db.insert("shopInventory", { staffId, itemId, purchaseId, out: true, version: 0 });
  await putAwayOtherItems(ctx, staffId, itemId, item.spot);
  return { purchaseId, itemId, currency, amount };
}

export async function setOut(
  ctx: MutationCtx,
  staffId: Id<"staff">,
  { itemId, out, expectedVersion }: { itemId: string; out: boolean; expectedVersion: number },
): Promise<{ version: number }> {
  const item = await inventoryItem(ctx, staffId, itemId);
  if (!item) throw new Error("ITEM_NOT_OWNED");
  if (item.version !== expectedVersion) throw new Error("VERSION_CONFLICT");
  if (item.out === out) return { version: item.version };

  if (out) await putAwayOtherItems(ctx, staffId, itemId, CATALOGUE.find(entry => entry.itemId === itemId)?.spot);
  const version = item.version + 1;
  await ctx.db.patch(item._id, { out, version });
  return { version };
}
