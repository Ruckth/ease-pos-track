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

export type StaleCode = "CATALOGUE_CHANGED" | "RATE_CHANGED";

/**
 * The server checks prices and the rate against these. When its versions are newer, or it has
 * answered CATALOGUE_CHANGED or RATE_CHANGED, nothing can be bought or swapped until a reload.
 */
export function staleStore(progress: ShopProgress, told: StaleCode | null = null): StaleCode | null {
  if (told === "CATALOGUE_CHANGED" || progress.versions.catalogue !== CATALOGUE_VERSION) return "CATALOGUE_CHANGED";
  return told === "RATE_CHANGED" || progress.versions.rate !== RATE_VERSION ? "RATE_CHANGED" : null;
}

const SHOP_CODES = new Set<string>([
  "NAMED_STAFF_REQUIRED", "SHOP_CLOSED", "CATALOGUE_CHANGED", "RATE_CHANGED", "ITEM_UNAVAILABLE", "ITEM_LOCKED",
  "ITEM_OWNED", "ITEM_NOT_OWNED", "NOT_ENOUGH_BOLTS", "NOT_ENOUGH_TOKENS", "REQUEST_ID_CONFLICT", "VERSION_CONFLICT",
  "INVALID_CHARACTER", "INVALID_AMOUNT",
] satisfies ShopErrorCode[]);

/** The server rejected the request ID itself or refused the operation after checking for a receipt. */
const SETTLED_CODES = new Set([
  "REQUEST_ID_CONFLICT", "REQUIRED_REQUEST_ID", "REQUEST_ID_TOO_LONG", "INVALID_REQUEST_ID", "INVALID_AMOUNT",
  "CATALOGUE_CHANGED", "RATE_CHANGED", "SHOP_CLOSED", "ITEM_UNAVAILABLE", "ITEM_LOCKED", "ITEM_OWNED",
  "NOT_ENOUGH_BOLTS", "NOT_ENOUGH_TOKENS",
]);

/**
 * `null` code: no answer (offline, timeout), so the outcome is unknown and a retry reuses the request ID.
 * `"OTHER"`: the server refused with a code the shop has no words for, such as STAFF_ONLY or INTERNAL_ERROR.
 */
export type StoreFailure = { code: ShopErrorCode | "OTHER" | "STORAGE_UNAVAILABLE" | null; reload: boolean; keepRequest: boolean };

export function storeFailure(error: unknown): StoreFailure {
  const raw = errorCode(error);
  const code = raw === undefined ? null : SHOP_CODES.has(raw) ? raw as ShopErrorCode : "OTHER";
  return { code, reload: code === "CATALOGUE_CHANGED" || code === "RATE_CHANGED", keepRequest: !SETTLED_CODES.has(raw ?? "") };
}

/** The switch's name starts with its visible word, Out or Put away, then names the thing. */
export function switchText(copy: Pick<ShopCopy, "isOut" | "putAway" | "outSwitch">, out: boolean, name: string) {
  const visible = out ? copy.isOut : copy.putAway;
  return { visible, name: copy.outSwitch(visible, name) };
}

/** Plain words for every failure, never a raw code. */
export function failureText(copy: Pick<ShopCopy, "errors" | "unknownError" | "otherError" | "storageUnavailable">, { code }: Pick<StoreFailure, "code">) {
  if (code === "STORAGE_UNAVAILABLE") return copy.storageUnavailable;
  return code === null ? copy.unknownError : code === "OTHER" ? copy.otherError : copy.errors[code];
}

/** A refusal that never reached the server, such as no way to make a request ID. */
const LOCAL_FAILURE: StoreFailure = { code: "OTHER", reload: false, keepRequest: false };

/** `crypto.randomUUID` needs a secure context; plain-HTTP LAN dev still has `getRandomValues`. */
export function newRequestId(source: Pick<Crypto, "getRandomValues"> & { randomUUID?: () => string } = crypto) {
  return source.randomUUID?.() ?? Array.from(source.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

export type RequestStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const REQUEST_KEY = "track-trace:shop-confirmed:";
type ConfirmedRequest = { requestId: string; version: number };
type StaffIntent = { staffId: string; intent: string };
export type Answer<T> = { ok: true; value: T } | { ok: false; failure: StoreFailure };

function storageKey({ staffId, intent }: StaffIntent) {
  return REQUEST_KEY + JSON.stringify([staffId, intent]);
}

function readConfirmed(storage: RequestStorage, key: string): ConfirmedRequest | null {
  const saved = storage.getItem(key);
  if (saved === null) return null;
  const request = JSON.parse(saved) as Partial<ConfirmedRequest> | null;
  if (!request || typeof request.requestId !== "string" || typeof request.version !== "number" || !Number.isInteger(request.version)) {
    throw new Error("Invalid saved shop request");
  }
  return { requestId: request.requestId, version: request.version };
}

/**
 * Remember the original ID and version per staff member and intent. Persist before sending
 * so a lost reply followed by a reload can replay the exact mutation. A refusal checked after
 * the receipt lookup settles the saved request because the server would have replayed a receipt.
 */
export function requestBook(storage: () => RequestStorage, newId: () => string) {
  const inFlight = new Set<string>();
  return {
    has(intent: StaffIntent) {
      try {
        return readConfirmed(storage(), storageKey(intent)) !== null;
      } catch {
        return false;
      }
    },
    async send<T>(intent: StaffIntent, version: number, send: (request: ConfirmedRequest) => Promise<T>): Promise<Answer<T>> {
      const key = storageKey(intent);
      if (inFlight.has(key)) return { ok: false, failure: LOCAL_FAILURE };
      let store: RequestStorage;
      let request: ConfirmedRequest;
      try {
        store = storage();
        request = readConfirmed(store, key) ?? { requestId: newId(), version };
        store.setItem(key, JSON.stringify(request));
      } catch {
        return { ok: false, failure: { code: "STORAGE_UNAVAILABLE", reload: false, keepRequest: true } };
      }

      inFlight.add(key);
      let answer: Answer<T>;
      try {
        answer = { ok: true, value: await send(request) };
      } catch (error) {
        answer = { ok: false, failure: storeFailure(error) };
      }
      try {
        if (answer.ok || !answer.failure.keepRequest) store.removeItem(key);
      } catch {
        // Keep replaying the saved ID if storage cannot discard a settled request.
      } finally {
        inFlight.delete(key);
      }
      return answer;
    },
  };
}

export type OutArt = {
  sprites: string[];
  bays: (typeof BAYS)[number][];
  /** Cabinet things that are out with no sprite yet; the cabinet's tag shows a colour for each. */
  cabinet: string[];
};

/**
 * What the scene draws for things that are out in open areas: the item's sprite when the
 * manifest has one, otherwise the furnished clip of its bay from painting 18, or a colour on the
 * arcade cabinet's tag.
 */
export function outArt(progress: ShopProgress, shownLevel: number, hasSprite: (key: string) => boolean): OutArt {
  const open = new Set(areaStates(progress, shownLevel).filter(row => row.open).map(row => row.area as string));
  const out = progress.inventory.filter(entry => entry.out)
    .map(entry => CATALOGUE.find(item => item.itemId === entry.itemId))
    .filter((item): item is CatalogueItem => item !== undefined && open.has(item.area));
  const sprites = out.map(item => `item:${item.itemId}`).filter(hasSprite);
  const bare = out.filter(item => !hasSprite(`item:${item.itemId}`));
  const bays = BAYS.filter(bay => bare.some(item => item.area === bay));
  return { sprites, bays, cabinet: bare.filter(item => item.area === "arcade").map(item => item.itemId) };
}
