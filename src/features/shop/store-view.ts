import { CATALOGUE, catalogueFor, CATALOGUE_VERSION, RATE_VERSION, type CatalogueItem } from "../../../shared/shop-rules";
import type { ExchangeReceipt, PurchaseReceipt, ShopErrorCode, ShopProgress } from "../../../shared/shop-contracts";
import { errorCode } from "../../../shared/errors";
import type { ShopCopy } from "./shop-copy";
import { areaStates, BAYS, MAP_AREAS, opensAt, type MapArea, type RoomItem } from "./shop-view";

/** The three store mutations (shop_store:purchase, setOut, exchangeTokens), supplied by the adapter. */
export type StoreActions = {
  purchase: (args: { itemId: string; requestId: string; expectedCatalogueVersion: number }) => Promise<PurchaseReceipt>;
  setOut: (args: { itemId: string; out: boolean; expectedVersion: number }) => Promise<{ version: number }>;
  exchangeTokens: (args: { requestId: string; tokens: number; expectedRateVersion: number }) => Promise<ExchangeReceipt>;
};

export type StoreTab = "sale" | "tokens";
export type Tier = 1 | 2 | 3;

/** Where a bought thing lives: a map area, or worn by the character. */
export type ItemHome = { kind: "character" } | { kind: "area"; area: MapArea; open: boolean; opensAt: number };

export type CardState =
  | { kind: "owned" }
  /** A silhouette: the tier hasn't arrived, or (soon) it has but its things aren't on sale yet. */
  | { kind: "tier_locked"; tier: Tier; level: number; soon: boolean }
  | { kind: "buy"; home: ItemHome }
  | { kind: "short"; need: number; home: ItemHome };

const isMapArea = (area: string): area is MapArea => (MAP_AREAS as readonly string[]).includes(area);

export function itemHome(item: CatalogueItem, progress: ShopProgress): ItemHome {
  if (!isMapArea(item.area)) return { kind: "character" };
  const area = item.area;
  const open = areaStates(progress).some(row => row.area === area && row.open);
  return { kind: "area", area, open, opensAt: opensAt(area) };
}

/** One store card. Bolts can be negative after an undo, so "short" counts the debt too. */
export function cardState(item: CatalogueItem, progress: ShopProgress): CardState {
  if (progress.inventory.some(entry => entry.itemId === item.itemId)) return { kind: "owned" };
  if (!catalogueFor(progress.level).some(entry => entry.itemId === item.itemId)) {
    return { kind: "tier_locked", tier: item.tier, level: item.minLevel, soon: item.minLevel <= progress.level };
  }
  const home = itemHome(item, progress);
  const need = item.price.amount - progress[item.price.currency];
  return need > 0 ? { kind: "short", need, home } : { kind: "buy", home };
}

export type StoreCard = { item: CatalogueItem; state: CardState };
const TIERS = [1, 2, 3] as const;

/** For sale: the cart, the van and the truck, each with every catalogue item. */
export function storeSections(progress: ShopProgress): { tier: Tier; level: number; cards: StoreCard[] }[] {
  return TIERS.map(tier => {
    const items = CATALOGUE.filter(item => item.tier === tier);
    return { tier, level: items[0]?.minLevel ?? 1, cards: items.map(item => ({ item, state: cardState(item, progress) })) };
  });
}

/** The cabinet things priced in tokens, shown under the swap. */
export function tokenCards(progress: ShopProgress): StoreCard[] {
  return CATALOGUE.filter(item => item.price.currency === "tokens").map(item => ({ item, state: cardState(item, progress) }));
}

/** Owned outfits and hats, switched on and off with the character. */
export function wardrobe(progress: ShopProgress): RoomItem[] {
  const owned = new Map(progress.inventory.map(entry => [entry.itemId, entry]));
  return CATALOGUE.filter(item => item.area === "character" && owned.has(item.itemId))
    .map(item => ({ item, owned: true, out: owned.get(item.itemId)!.out }));
}

/** The supply vehicle opens the store; the arcade cabinet opens the token tab. */
export function storeTabFor(area: MapArea): StoreTab | null {
  return area === "street" ? "sale" : area === "arcade" ? "tokens" : null;
}

/** The server checks prices and the rate against these; a newer server needs a reload. */
export function staleStore(progress: ShopProgress) {
  return { catalogue: progress.versions.catalogue !== CATALOGUE_VERSION, rate: progress.versions.rate !== RATE_VERSION };
}

/**
 * One request ID per intent: made when Confirm is first pressed, reused for every retry of the
 * same intent so a lost response can't buy or swap twice, and dropped after success.
 */
export type Attempt = { key: string; requestId: string };
export function attemptFor(previous: Attempt | null, key: string, newId: () => string): Attempt {
  return previous?.key === key ? previous : { key, requestId: newId() };
}

const SHOP_CODES = new Set<string>([
  "NAMED_STAFF_REQUIRED", "SHOP_CLOSED", "CATALOGUE_CHANGED", "RATE_CHANGED", "ITEM_UNAVAILABLE", "ITEM_LOCKED",
  "ITEM_OWNED", "ITEM_NOT_OWNED", "NOT_ENOUGH_BOLTS", "NOT_ENOUGH_TOKENS", "REQUEST_ID_CONFLICT", "VERSION_CONFLICT",
  "INVALID_CHARACTER", "INVALID_AMOUNT",
] satisfies ShopErrorCode[]);

/** Codes that say the request ID itself was refused, so a retry needs a new one. */
const FRESH_ID_CODES = new Set(["REQUEST_ID_CONFLICT", "REQUIRED_REQUEST_ID", "REQUEST_ID_TOO_LONG", "INVALID_REQUEST_ID"]);

/**
 * `null` code: no answer (offline, timeout), so the outcome is unknown and a retry reuses the request ID.
 * `"OTHER"`: the server refused with a code the shop has no words for, such as STAFF_ONLY or INTERNAL_ERROR.
 */
export type StoreFailure = { code: ShopErrorCode | "OTHER" | null; reload: boolean; keepRequest: boolean };

export function storeFailure(error: unknown): StoreFailure {
  const raw = errorCode(error);
  const code = raw === undefined ? null : SHOP_CODES.has(raw) ? raw as ShopErrorCode : "OTHER";
  return { code, reload: code === "CATALOGUE_CHANGED" || code === "RATE_CHANGED", keepRequest: !FRESH_ID_CODES.has(raw ?? "") };
}

/** Plain words for every failure, never a raw code. */
export function failureText(copy: Pick<ShopCopy, "errors" | "unknownError" | "otherError">, { code }: Pick<StoreFailure, "code">) {
  return code === null ? copy.unknownError : code === "OTHER" ? copy.otherError : copy.errors[code];
}

export type OutArt = { sprites: string[]; bays: (typeof BAYS)[number][] };

/**
 * What the scene draws for things that are out in open areas: the item's sprite when the
 * manifest has one, otherwise the furnished clip of its bay from painting 18.
 */
export function outArt(progress: ShopProgress, shownLevel: number, hasSprite: (key: string) => boolean): OutArt {
  const open = new Set(areaStates(progress, shownLevel).filter(row => row.open).map(row => row.area as string));
  const out = progress.inventory.filter(entry => entry.out)
    .map(entry => CATALOGUE.find(item => item.itemId === entry.itemId))
    .filter((item): item is CatalogueItem => item !== undefined && open.has(item.area));
  const sprites = out.map(item => `item:${item.itemId}`).filter(hasSprite);
  const bays = BAYS.filter(bay => out.some(item => item.area === bay && !hasSprite(`item:${item.itemId}`)));
  return { sprites, bays };
}
