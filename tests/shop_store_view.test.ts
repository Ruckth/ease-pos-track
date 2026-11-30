import assert from "node:assert/strict";
import test from "node:test";
import { CATALOGUE, CATALOGUE_VERSION, levelForExp, LEVELS, nextLevelAt, RATE_VERSION, unlockedAreas } from "../shared/shop-rules";
import type { ShopProgress } from "../shared/shop-contracts";
import {
  attemptFor, cardState, failureText, outArt, staleStore, storeFailure, storeSections, storeTabFor, tokenCards, wardrobe,
} from "../src/features/shop/store-view";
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

test("a newer catalogue or rate on the server asks for a reload", () => {
  assert.deepEqual(staleStore(progress(0)), { catalogue: false, rate: false });
  assert.deepEqual(staleStore(progress(0, { versions: { level: 1, catalogue: CATALOGUE_VERSION + 1, rate: RATE_VERSION } })), { catalogue: true, rate: false });
});

test("a request ID is reused for retries of the same intent and replaced for a new one", () => {
  let n = 0;
  const make = () => `id-${++n}`;
  const first = attemptFor(null, "potted-fern", make);
  assert.equal(attemptFor(first, "potted-fern", make), first);
  assert.deepEqual(attemptFor(first, "shop-cat", make), { key: "shop-cat", requestId: "id-2" });
});

test("failures say whether to reload and whether the request ID survives", () => {
  assert.deepEqual(storeFailure({ data: { code: "CATALOGUE_CHANGED" } }), { code: "CATALOGUE_CHANGED", reload: true, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "RATE_CHANGED" } }), { code: "RATE_CHANGED", reload: true, keepRequest: true });
  assert.deepEqual(storeFailure({ data: { code: "REQUEST_ID_CONFLICT" } }), { code: "REQUEST_ID_CONFLICT", reload: false, keepRequest: false });
  assert.deepEqual(storeFailure({ data: { code: "NOT_ENOUGH_BOLTS" } }), { code: "NOT_ENOUGH_BOLTS", reload: false, keepRequest: true });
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

test("things that are out draw their sprite, otherwise the furnished clip of their bay", () => {
  const inventory = [
    { itemId: "potted-fern", out: true, version: 0 },
    { itemId: "pegboard-tool-set", out: false, version: 1 },
    { itemId: "parts-bins", out: true, version: 0 },
    { itemId: "work-apron", out: true, version: 0 },
  ];
  const none = () => false;
  // Level 3: the fern draws the Front desk clip; the pegboard is put away.
  assert.deepEqual(outArt(progress(30, { inventory }), 3, none), { sprites: [], bays: ["front_desk", "parts_room"] });
  // Level 1, or while a level-up still holds the shutter down: the Parts room stays shut.
  assert.deepEqual(outArt(progress(30, { inventory }), 2, none).bays, ["front_desk"]);
  assert.deepEqual(outArt(progress(0, { inventory, opened: false }), 0, none).bays, []);
  // A sprite replaces the clip for its bay.
  const fern = (key: string) => key === "item:potted-fern";
  assert.deepEqual(outArt(progress(30, { inventory }), 3, fern), { sprites: ["item:potted-fern"], bays: ["parts_room"] });
});
