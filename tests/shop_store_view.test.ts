import assert from "node:assert/strict";
import test from "node:test";
import { CATALOGUE, CATALOGUE_VERSION, levelForExp, LEVELS, nextLevelAt, RATE_VERSION, unlockedAreas } from "../shared/shop-rules";
import type { ShopProgress } from "../shared/shop-contracts";
import {
  cardState, failureText, newRequestId, outArt, requestBook, sendConfirmed, staleStore, storeFailure, storeSections, storeTabFor,
  switchText, tokenCards, wardrobe,
} from "../src/features/shop/store-view";
import { CABINET_ACCENTS } from "../src/features/shop/scene";
import { shopCopy } from "../src/features/shop/shop-copy";

function progress(exp: number, change: Partial<ShopProgress> = {}): ShopProgress {
  const opened = change.opened ?? true;
  const level = levelForExp(exp);
  return {
    opened, openedAt: opened ? 1 : null, characterId: "bob:1",
    exp, level, levelFloor: LEVELS[level - 1].exp, nextLevelAt: nextLevelAt(level),
    bolts: 0, tokens: 0, unlocked: unlockedAreas(opened, level), openings: [], seenLevel: level,
    inventory: [], versions: { level: 1, catalogue: CATALOGUE_VERSION, rate: RATE_VERSION },
    ...change,
  };
}
const item = (itemId: string) => CATALOGUE.find(entry => entry.itemId === itemId)!;
const owned = (...ids: string[]) => ids.map(itemId => ({ itemId, out: true, version: 0 }));

test("a card offers to buy when the balance covers the price", () => {
  assert.deepEqual(cardState(item("potted-fern"), progress(0, { bolts: 10 })),
    { kind: "buy", home: { kind: "area", area: "front_desk", open: true, opensAt: 1 } });
  assert.deepEqual(cardState(item("work-apron"), progress(0, { bolts: 25 })), { kind: "buy", home: { kind: "character" } });
});

test("a short card counts the missing Bolts, including a debt", () => {
  assert.deepEqual(cardState(item("shop-cat"), progress(0, { bolts: 40 })),
    { kind: "short", need: 20, home: { kind: "area", area: "front_desk", open: true, opensAt: 1 } });
  const debt = cardState(item("potted-fern"), progress(0, { bolts: -10 }));
  assert.equal(debt.kind === "short" && debt.need, 20);
});

test("token-priced things are checked against tokens, not Bolts", () => {
  const paint = item("cabinet-paint-sunset");
  assert.deepEqual(cardState(paint, progress(0, { bolts: 999, tokens: 1 })),
    { kind: "short", need: 2, home: { kind: "area", area: "arcade", open: true, opensAt: 1 } });
  assert.equal(cardState(paint, progress(0, { tokens: 3 })).kind, "buy");
});

test("later tiers are silhouettes until their level, and unlisted ones stay silhouettes after it", () => {
  assert.deepEqual(cardState(item("red-hoodie"), progress(50, { bolts: 999 })), { kind: "tier_locked", tier: 2, level: 5, soon: false });
  assert.equal(cardState(item("red-hoodie"), progress(80, { bolts: 999 })).kind, "buy");
  assert.deepEqual(cardState(item("telescope"), progress(280, { bolts: 999 })), { kind: "tier_locked", tier: 3, level: 10, soon: false });
  // The truck's things are not listed until their art ships.
  assert.deepEqual(cardState(item("telescope"), progress(360, { bolts: 999 })), { kind: "tier_locked", tier: 3, level: 10, soon: true });
});

test("a thing for a locked room can be bought and waits there", () => {
  assert.deepEqual(cardState(item("parts-bins"), progress(0, { bolts: 30 })),
    { kind: "buy", home: { kind: "area", area: "parts_room", open: false, opensAt: 3 } });
  assert.deepEqual(cardState(item("pegboard-tool-set"), progress(0, { bolts: 0 })),
    { kind: "short", need: 30, home: { kind: "area", area: "workbench", open: false, opensAt: 2 } });
  assert.deepEqual(cardState(item("pegboard-tool-set"), progress(10, { bolts: 30 })),
    { kind: "buy", home: { kind: "area", area: "workbench", open: true, opensAt: 2 } });
});

test("owned wins over every other state, even after a level drop", () => {
  assert.deepEqual(cardState(item("red-hoodie"), progress(0, { inventory: owned("red-hoodie") })), { kind: "owned" });
  assert.deepEqual(cardState(item("telescope"), progress(0, { inventory: owned("telescope") })), { kind: "owned" });
});

test("the store lists all 24 things as the cart, the van and the truck", () => {
  const sections = storeSections(progress(0));
  assert.deepEqual(sections.map(section => [section.tier, section.level, section.cards.length]), [[1, 1, 8], [2, 5, 8], [3, 10, 8]]);
  assert.ok(sections[0].cards.every(card => card.state.kind !== "tier_locked"));
  assert.ok(sections[1].cards.every(card => card.state.kind === "tier_locked"));
});

test("the token tab sells the three cabinet things", () => {
  assert.deepEqual(tokenCards(progress(0)).map(card => card.item.itemId), ["cabinet-paint-sunset", "marquee-light", "high-score-board"]);
});

test("outfits and hats are listed with the character", () => {
  const p = progress(80, { inventory: [
    { itemId: "work-apron", out: false, version: 2 }, { itemId: "overalls", out: true, version: 1 }, { itemId: "potted-fern", out: true, version: 0 },
  ] });
  assert.deepEqual(wardrobe(p).map(row => [row.item.itemId, row.out]), [["work-apron", false], ["overalls", true]]);
});

test("the supply vehicle opens For sale and the cabinet opens Arcade tokens", () => {
  assert.equal(storeTabFor("street"), "sale");
  assert.equal(storeTabFor("arcade"), "tokens");
  assert.equal(storeTabFor("workbench"), null);
});

test("a newer catalogue or rate, or the server saying so, locks the store until a reload", () => {
  const versions = (change: Partial<ShopProgress["versions"]>) =>
    progress(0, { versions: { level: 1, catalogue: CATALOGUE_VERSION, rate: RATE_VERSION, ...change } });
  assert.equal(staleStore(progress(0)), null);
  assert.equal(staleStore(versions({ catalogue: CATALOGUE_VERSION + 1 })), "CATALOGUE_CHANGED");
  assert.equal(staleStore(versions({ rate: RATE_VERSION + 1 })), "RATE_CHANGED");
  // The server's answer can arrive before progress shows the new version.
  assert.equal(staleStore(progress(0), "RATE_CHANGED"), "RATE_CHANGED");
  assert.equal(staleStore(progress(0), "CATALOGUE_CHANGED"), "CATALOGUE_CHANGED");
});

/** sessionStorage for one browser tab: it outlives every book made over it, as across a reload. */
function tabStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}
const lost = () => Promise.reject(new TypeError("Failed to fetch"));
const refused = (code: string) => () => Promise.reject({ data: { code } });
const ok = () => Promise.resolve("receipt");

test("a swap whose answer was lost is retried with its request ID after the tab, the store and the page go away", async () => {
  const storage = tabStorage();
  let n = 0;
  const newId = () => `id-${++n}`;
  const sent: string[] = [];
  const swap = (answer: () => Promise<unknown>) => (requestId: string) => { sent.push(requestId); return answer(); };

  // The page's book: the token tab's hook only borrows it, so unmounting the tab loses nothing.
  const page = requestBook(() => storage, newId);
  assert.deepEqual(await sendConfirmed(page, "tokens:5", swap(lost)), { ok: false, failure: { code: null, reload: false, keepRequest: true } });
  // The tab is reopened, or the store and the shop are closed and opened again: same book, same ID.
  assert.equal((await sendConfirmed(page, "tokens:5", swap(lost))).ok, false);
  // A reload makes a new book; the ID is still in this tab's sessionStorage.
  const reloaded = requestBook(() => storage, newId);
  assert.deepEqual(await sendConfirmed(reloaded, "tokens:5", swap(ok)), { ok: true, value: "receipt" });
  assert.deepEqual(sent, ["id-1", "id-1", "id-1"]);
  // Settled, so the next swap of 5 is a new swap with a new ID.
  assert.equal(storage.items.size, 0);
  await sendConfirmed(reloaded, "tokens:5", swap(ok));
  assert.equal(sent.at(-1), "id-2");
});

test("a request ID goes only after success or a definitive refusal, and each intent has its own", async () => {
  let n = 0;
  const book = requestBook(() => tabStorage(), () => `id-${++n}`);
  const sent: string[] = [];
  const buy = (answer: () => Promise<unknown>) => (requestId: string) => { sent.push(requestId); return answer(); };
  for (const code of ["CATALOGUE_CHANGED", "NOT_ENOUGH_BOLTS", "INTERNAL_ERROR"]) await sendConfirmed(book, "item:shop-cat", buy(refused(code)));
  assert.deepEqual(sent, ["id-1", "id-1", "id-1"]);
  // Another thing waits with its own ID while the cat's is still pending.
  await sendConfirmed(book, "item:potted-fern", buy(lost));
  await sendConfirmed(book, "item:shop-cat", buy(lost));
  assert.deepEqual(sent.slice(-2), ["id-2", "id-1"]);
  // A refused ID, or an amount that can never pass, is replaced on the next try.
  await sendConfirmed(book, "item:shop-cat", buy(refused("REQUEST_ID_CONFLICT")));
  await sendConfirmed(book, "item:shop-cat", buy(lost));
  await sendConfirmed(book, "tokens:500", buy(refused("INVALID_AMOUNT")));
  await sendConfirmed(book, "tokens:500", buy(lost));
  assert.deepEqual(sent.slice(-4), ["id-1", "id-3", "id-4", "id-5"]);
});

test("blocked storage still keeps IDs for the page, and making an ID never throws out of Confirm", async () => {
  let n = 0;
  const blocked = requestBook(() => { throw new DOMException("blocked", "SecurityError"); }, () => `id-${++n}`);
  assert.equal(blocked.take("item:shop-cat"), "id-1");
  assert.equal(blocked.take("item:shop-cat"), "id-1");
  // Plain-HTTP LAN dev has no randomUUID; getRandomValues still makes the ID.
  assert.match(newRequestId({ getRandomValues: crypto.getRandomValues.bind(crypto) }), /^[0-9a-f]{32}$/);
  // With no way to make an ID at all, the dialog shows a failure and nothing is sent.
  const broken = requestBook(() => undefined, () => { throw new ReferenceError("crypto is not defined"); });
  let sent = false;
  assert.deepEqual(await sendConfirmed(broken, "item:shop-cat", async () => { sent = true; }),
    { ok: false, failure: { code: "OTHER", reload: false, keepRequest: false } });
  assert.equal(sent, false);
});

test("failures say whether to reload and whether the request ID survives", () => {
  assert.deepEqual(storeFailure({ data: { code: "CATALOGUE_CHANGED" } }), { code: "CATALOGUE_CHANGED", reload: true, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "RATE_CHANGED" } }), { code: "RATE_CHANGED", reload: true, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "REQUEST_ID_CONFLICT" } }), { code: "REQUEST_ID_CONFLICT", reload: false, keepRequest: false });
  assert.deepEqual(storeFailure({ data: { code: "NOT_ENOUGH_BOLTS" } }), { code: "NOT_ENOUGH_BOLTS", reload: false, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "INVALID_AMOUNT" } }), { code: "INVALID_AMOUNT", reload: false, keepRequest: false });
  // Offline or unknown: keep the ID so a retry can't buy twice.
  assert.deepEqual(storeFailure(new TypeError("Failed to fetch")), { code: null, reload: false, keepRequest: true });
  // A code the shop has no words for still reads as a refusal, and a refused request ID is replaced.
  assert.deepEqual(storeFailure({ data: { code: "INTERNAL_ERROR" } }), { code: "OTHER", reload: false, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "STAFF_ONLY" } }), { code: "OTHER", reload: false, keepRequest: true });
  for (const code of ["REQUIRED_REQUEST_ID", "REQUEST_ID_TOO_LONG", "INVALID_REQUEST_ID"]) {
    assert.deepEqual(storeFailure({ data: { code } }), { code: "OTHER", reload: false, keepRequest: false });
  }
});

test("every failure has plain words in English and Thai, never a raw code", () => {
  const codes = ["NAMED_STAFF_REQUIRED", "STAFF_ONLY", "REQUIRED_REQUEST_ID", "REQUEST_ID_TOO_LONG", "INVALID_REQUEST_ID", "INTERNAL_ERROR", "NOT_ENOUGH_BOLTS", "SOMETHING_NEW"];
  for (const language of ["en", "th"] as const) {
    const copy = shopCopy(language);
    for (const code of codes) {
      const text = failureText(copy, storeFailure({ data: { code } }));
      assert.ok(text.length > 0 && !/[A-Z]{2,}_[A-Z]/.test(text), `${language} ${code}: ${text}`);
    }
    assert.equal(failureText(copy, storeFailure(new TypeError("Failed to fetch"))), copy.unknownError);
    assert.equal(failureText(copy, { code: "OTHER" }), copy.otherError);
  }
});

test("things that are out draw their sprite, otherwise the furnished clip of their bay or a colour on the cabinet", () => {
  const inventory = [
    { itemId: "potted-fern", out: true, version: 0 },
    { itemId: "pegboard-tool-set", out: false, version: 1 },
    { itemId: "parts-bins", out: true, version: 0 },
    { itemId: "work-apron", out: true, version: 0 },
    { itemId: "cabinet-paint-sunset", out: true, version: 0 },
    { itemId: "marquee-light", out: false, version: 1 },
  ];
  const none = () => false;
  // Level 3: the fern draws the Front desk clip; the pegboard and the marquee light are put away.
  assert.deepEqual(outArt(progress(30, { inventory }), 3, none),
    { sprites: [], bays: ["front_desk", "parts_room"], cabinet: ["cabinet-paint-sunset"] });
  // Level 1, or while a level-up still holds the shutter down: the Parts room stays shut.
  assert.deepEqual(outArt(progress(30, { inventory }), 2, none).bays, ["front_desk"]);
  assert.deepEqual(outArt(progress(0, { inventory, opened: false }), 0, none).bays, []);
  // A sprite replaces the clip for its bay.
  const fern = (key: string) => key === "item:potted-fern";
  assert.deepEqual(outArt(progress(30, { inventory }), 3, fern),
    { sprites: ["item:potted-fern"], bays: ["parts_room"], cabinet: ["cabinet-paint-sunset"] });
  assert.deepEqual(outArt(progress(30, { inventory }), 3, key => key === "item:cabinet-paint-sunset").cabinet, []);
  // Every cabinet thing has a stand-in colour.
  for (const card of tokenCards(progress(0))) assert.match(CABINET_ACCENTS[card.item.itemId] ?? "", /^#[0-9a-f]{6}$/, card.item.itemId);
});

test("an Out / Put away switch is named by its visible word first, in English and Thai", () => {
  for (const language of ["en", "th"] as const) {
    const copy = shopCopy(language);
    for (const out of [true, false]) {
      const text = switchText(copy, out, copy.itemName("potted-fern"));
      assert.equal(text.visible, out ? copy.isOut : copy.putAway);
      assert.ok(text.name.startsWith(text.visible) && text.name.includes(copy.itemName("potted-fern")), `${language} ${out}: ${text.name}`);
    }
  }
});
