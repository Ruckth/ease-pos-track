import assert from "node:assert/strict";
import test from "node:test";
import {
  BOLTS_PER_TOKEN, CATALOGUE, LEVELS, REWARD_VERSION,
  catalogueFor, levelForExp, nextLevelAt, rewardFor, unlockedAreas,
} from "../shared/shop-rules";

test("each EXP threshold starts its level and identifies the next threshold", () => {
  const thresholds = [0, 10, 30, 50, 80, 120, 160, 220, 280, 360, 500, 680, 900, 1150, 1440];
  assert.equal(LEVELS.length, thresholds.length);
  for (const [index, exp] of thresholds.entries()) {
    const level = index + 1;
    assert.equal(LEVELS[index].level, level);
    assert.equal(LEVELS[index].exp, exp);
    assert.ok(LEVELS[index].gift);
    assert.equal(levelForExp(exp - 1), Math.max(1, level - 1));
    assert.equal(levelForExp(exp), level);
    assert.equal(nextLevelAt(level), thresholds[index + 1] ?? null);
  }
  assert.equal(levelForExp(1500), 15);
});

test("the first Ticket opens the shop and earned levels unlock areas cumulatively", () => {
  assert.deepEqual(unlockedAreas(false, 9), []);
  const openings = [
    ["front_desk", "street", "arcade"], ["workbench"], ["parts_room"], ["sidewalk"], [],
    ["wall_spots"], ["shop_sign"], ["window_display"], ["ladder"], ["rooftop"],
    ["rooftop_rail"], ["rooftop_arcade"], ["rooftop_seating"], ["rooftop_display"], ["next_door"],
  ];
  for (const [index] of openings.entries()) {
    assert.deepEqual(unlockedAreas(true, index + 1), openings.slice(0, index + 1).flat());
  }
});

test("a Resolved Ticket pays 10 EXP and 10 Bolts, and one token costs 20 Bolts", () => {
  assert.deepEqual(rewardFor(), { exp: 10, bolts: 10, rewardVersion: REWARD_VERSION });
  assert.equal(BOLTS_PER_TOKEN, 20);
});

test("the cart, van and truck each carry eight items at their published prices", () => {
  const tiers = [
    { bolts: { "potted-fern": 10, "card-terminal": 10, "work-apron": 10, "product-display-board": 30,
      "parts-bins": 30, "pegboard-tool-set": 30, "shop-cat": 60 }, tokens: { "cabinet-paint-sunset": 3 } },
    { bolts: { "led-counter-strip": 40, "red-hoodie": 40, "laptop-with-check": 90, overalls: 90,
      "diagnostic-station": 90, "steel-drawer-cabinets": 180, "mali-front-desk-clerk": 180 }, tokens: { "marquee-light": 8 } },
    { bolts: { "baseball-cap": 80, "rooftop-planters": 200, "gaming-pc-tower": 200, "deck-lights-and-bench": 200,
      "neon-shop-sign": 450, telescope: 450, "ton-bench-technician": 450 }, tokens: { "high-score-board": 15 } },
  ];
  assert.equal(CATALOGUE.length, 24);
  for (const [index, prices] of tiers.entries()) {
    const items = CATALOGUE.filter(item => item.tier === index + 1);
    assert.equal(items.length, 8);
    for (const currency of ["bolts", "tokens"] as const) {
      const amounts = items.filter(item => item.price.currency === currency)
        .map(item => [item.itemId, item.price.amount]);
      assert.deepEqual(Object.fromEntries(amounts), prices[currency]);
    }
  }
});

test("item IDs and fixed spots are unique except for the character's outfit and hat spots", () => {
  assert.equal(new Set(CATALOGUE.map(item => item.itemId)).size, CATALOGUE.length);
  const fixedSpots: string[] = [];
  for (const item of CATALOGUE) {
    if (item.kind === "outfit") {
      assert.equal(item.area, "character");
      assert.equal(item.spot, item.itemId === "baseball-cap" ? "hat" : "outfit");
    } else {
      assert.ok(item.spot !== "outfit" && item.spot !== "hat", item.itemId);
      fixedSpots.push(item.spot);
    }
  }
  assert.equal(new Set(fixedSpots).size, fixedSpots.length);
});

test("the catalogue lists tier one at level 1, adds tier two at 5, and keeps tier three unlisted", () => {
  for (const item of CATALOGUE) {
    assert.equal(item.minLevel, [1, 5, 10][item.tier - 1]);
    assert.equal(item.listed, item.tier < 3);
  }
  assert.deepEqual(catalogueFor(0), []);
  for (const level of [1, 4]) {
    assert.deepEqual(catalogueFor(level), CATALOGUE.filter(item => item.tier === 1));
  }
  for (const level of [5, 9, 10, 15]) {
    assert.deepEqual(catalogueFor(level), CATALOGUE.filter(item => item.tier <= 2));
  }
});
