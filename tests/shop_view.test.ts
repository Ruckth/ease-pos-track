import assert from "node:assert/strict";
import test from "node:test";
import { levelForExp, nextLevelAt, LEVELS, unlockedAreas } from "../shared/shop-rules";
import type { ShopProgress } from "../shared/shop-contracts";
import { HIT_MIN, JAR, SCENE, SIDEWALK_SPOTS, TAG_CLEAR, type Box } from "../src/features/shop/scene";
import {
  acknowledgeBanner, areaStates, chipState, characterId, currentBanner, levelPercent, MAP_AREAS, NEW_RUN, opensAt, parseCharacter,
  pendingMoments, roomDetail, storeTier,
} from "../src/features/shop/shop-view";

const DAY = 86_400_000;
function progress(exp: number, change: Partial<ShopProgress> = {}): ShopProgress {
  const opened = change.opened ?? true;
  const level = levelForExp(exp);
  return {
    opened, openedAt: opened ? DAY : null, characterId: "bob:1",
    exp, level, levelFloor: LEVELS[level - 1].exp, nextLevelAt: nextLevelAt(level),
    bolts: exp, tokens: 0, unlocked: unlockedAreas(opened, level),
    openings: opened ? [{ areaId: "front_desk", at: DAY, ticketRef: "POS-0012" }] : [],
    seenLevel: level, inventory: [], versions: { level: 1, catalogue: 1, rate: 1 },
    ...change,
  };
}
const open = (p: ShopProgress, shown?: number) => areaStates(p, shown).filter(row => row.open).map(row => row.area);

test("the chip is a shutter while closed and never carries Bolts", () => {
  assert.deepEqual(chipState(progress(0, { opened: false, seenLevel: 0 })), { kind: "closed" });
  const chip = chipState(progress(40, { bolts: 999 }));
  assert.deepEqual(chip, { kind: "open", level: 3, exp: 40, next: 50, percent: 50, fresh: false });
  assert.ok(!JSON.stringify(chip).includes("999"));
});

test("the chip shows a dot only while an open shop has an unseen level", () => {
  assert.deepEqual(chipState(progress(0, { seenLevel: 0 })), { kind: "open", level: 1, exp: 0, next: 10, percent: 0, fresh: true });
  const seen = chipState(progress(30, { seenLevel: 3 }));
  assert.equal(seen.kind === "open" && seen.fresh, false);
  // An undo can drop the level below what was seen; nothing new is waiting.
  const dropped = chipState(progress(10, { seenLevel: 3 }));
  assert.equal(dropped.kind === "open" && dropped.fresh, false);
});

test("the EXP bar fills within the current level and stays full after level 15", () => {
  assert.equal(levelPercent({ exp: 0, levelFloor: 0, nextLevelAt: 10 }), 0);
  assert.equal(levelPercent({ exp: 40, levelFloor: 30, nextLevelAt: 50 }), 50);
  assert.equal(levelPercent({ exp: 1600, levelFloor: 1440, nextLevelAt: null }), 100);
  // Out-of-range values from a stale read are clamped.
  assert.equal(levelPercent({ exp: 5, levelFloor: 10, nextLevelAt: 30 }), 0);
  assert.equal(levelPercent({ exp: 90, levelFloor: 10, nextLevelAt: 30 }), 100);
});

test("areas follow scene order and open with the first Ticket, then by level", () => {
  assert.deepEqual(MAP_AREAS, ["street", "arcade", "front_desk", "workbench", "parts_room", "sidewalk", "rooftop"]);
  assert.deepEqual([opensAt("front_desk"), opensAt("workbench"), opensAt("parts_room"), opensAt("sidewalk"), opensAt("rooftop")], [1, 2, 3, 4, 10]);
  assert.deepEqual(open(progress(0, { opened: false })), []);
  assert.deepEqual(open(progress(0)), ["street", "arcade", "front_desk"]);
  assert.deepEqual(open(progress(10)), ["street", "arcade", "front_desk", "workbench"]);
  assert.deepEqual(open(progress(30)), ["street", "arcade", "front_desk", "workbench", "parts_room"]);
  assert.deepEqual(open(progress(50)), ["street", "arcade", "front_desk", "workbench", "parts_room", "sidewalk"]);
  assert.deepEqual(open(progress(360)), [...MAP_AREAS]);
});

test("every open map area is also in the server's unlocked list", () => {
  for (const exp of [0, 10, 30, 50, 80, 360, 1440]) {
    const p = progress(exp);
    for (const area of open(p)) assert.ok(p.unlocked.includes(area), `${area} at ${exp} EXP`);
  }
});

test("a locked area says how much EXP and how many Resolved Tickets are left", () => {
  const rows = areaStates(progress(10));
  const parts = rows.find(row => row.area === "parts_room")!;
  assert.deepEqual({ open: parts.open, opensAt: parts.opensAt, expToGo: parts.expToGo, ticketsToGo: parts.ticketsToGo }, { open: false, opensAt: 3, expToGo: 20, ticketsToGo: 2 });
  assert.equal(rows.find(row => row.area === "rooftop")!.expToGo, 350);
  // Closed: Level 1 areas wait for the first Ticket, not for EXP.
  const closed = areaStates(progress(0, { opened: false })).find(row => row.area === "front_desk")!;
  assert.deepEqual([closed.open, closed.opensAt, closed.expToGo], [false, 1, 0]);
});

test("a shown level holds shutters down while a level-up plays", () => {
  const p = progress(30, { seenLevel: 1 });
  assert.deepEqual(open(p, 0), []);
  assert.deepEqual(open(p, 1), ["street", "arcade", "front_desk"]);
  assert.deepEqual(open(p, 2), ["street", "arcade", "front_desk", "workbench"]);
  // The scene never runs ahead of the real level.
  assert.deepEqual(open(p, 9), open(p));
});

test("things count owned items that belong to each area", () => {
  const p = progress(30, { inventory: [
    { itemId: "potted-fern", out: true, version: 1 }, { itemId: "card-terminal", out: false, version: 1 },
    { itemId: "pegboard-tool-set", out: true, version: 1 }, { itemId: "work-apron", out: true, version: 1 },
  ] });
  const things = Object.fromEntries(areaStates(p).map(row => [row.area, row.things]));
  assert.deepEqual(things, { street: 0, arcade: 0, front_desk: 2, workbench: 1, parts_room: 0, sidewalk: 0, rooftop: 0 });
});

test("room detail names the opening Ticket, the gift and the things that go there", () => {
  const p = progress(10, {
    openings: [{ areaId: "front_desk", at: DAY, ticketRef: "POS-0012" }, { areaId: "workbench", at: 3 * DAY, ticketRef: "POS-0042" }],
    inventory: [{ itemId: "pegboard-tool-set", out: true, version: 2 }],
  });
  const bench = roomDetail(p, "workbench");
  assert.deepEqual(bench.opening, { at: 3 * DAY, ticketRef: "POS-0042" });
  assert.equal(bench.gift, "Desk lamp");
  assert.deepEqual(bench.items.map(row => [row.item.itemId, row.owned, row.out]), [
    ["pegboard-tool-set", true, true], ["laptop-with-check", false, false], ["diagnostic-station", false, false],
  ]);
  assert.equal(roomDetail(p, "front_desk").gift, "OPEN sign in the door");
  // A locked room has no opening or gift yet, and still lists what waits there.
  const parts = roomDetail(p, "parts_room");
  assert.deepEqual([parts.open, parts.opening, parts.gift], [false, null, null]);
  assert.deepEqual(parts.items.map(row => row.item.itemId), ["parts-bins", "steel-drawer-cabinets"]);
  // Street and arcade share the level 1 row; only the Front desk takes its gift.
  assert.equal(roomDetail(p, "street").gift, null);
});

test("unlisted tier 3 items show in a room only once owned", () => {
  const p = progress(360);
  assert.ok(!roomDetail(p, "workbench").items.some(row => row.item.itemId === "gaming-pc-tower"));
  const owned = progress(360, { inventory: [{ itemId: "gaming-pc-tower", out: false, version: 1 }] });
  assert.ok(roomDetail(owned, "workbench").items.some(row => row.item.itemId === "gaming-pc-tower" && row.owned));
});

test("level-ups play oldest first from the last seen level", () => {
  assert.deepEqual(pendingMoments(progress(0, { opened: false, seenLevel: 0 })), []);
  const opening = pendingMoments(progress(0, { seenLevel: 0 }));
  assert.deepEqual(opening, [{ level: 1, opens: ["front_desk", "street", "arcade"], gift: "OPEN sign in the door", ticketRef: "POS-0012" }]);
  const p = progress(50, { seenLevel: 1, openings: [
    { areaId: "front_desk", at: DAY, ticketRef: "POS-0012" }, { areaId: "workbench", at: 2 * DAY, ticketRef: "POS-0020" },
    { areaId: "parts_room", at: 3 * DAY, ticketRef: null }, { areaId: "sidewalk", at: 4 * DAY, ticketRef: "POS-0031" },
  ] });
  assert.deepEqual(pendingMoments(p).map(moment => [moment.level, moment.ticketRef]), [[2, "POS-0020"], [3, null], [4, "POS-0031"]]);
  assert.deepEqual(pendingMoments(p, 3).map(moment => moment.level), [4]);
  assert.deepEqual(pendingMoments(progress(80, { seenLevel: 4 }))[0], { level: 5, opens: [], gift: "Awning in four colours", ticketRef: null });
  // Seen beyond the current level (after an undo): nothing replays.
  assert.deepEqual(pendingMoments(progress(10, { seenLevel: 3 })), []);
});

test("each acknowledged banner is saved at once, so closing mid-queue never replays it", () => {
  const p = progress(50, { seenLevel: 1 });
  const first = currentBanner(p, NEW_RUN)!;
  assert.deepEqual([first.moment.level, first.index, first.total], [2, 0, 3]);
  const nice = acknowledgeBanner(first, false);
  assert.deepEqual([nice.seen, nice.ended], [2, false]);
  const second = currentBanner(p, nice.run)!;
  assert.deepEqual([second.moment.level, second.index, second.total], [3, 1, 3]);
  // The server catching up with the saved level changes nothing on screen.
  assert.deepEqual(currentBanner({ ...p, seenLevel: 2 }, nice.run), second);
  // Closed here and opened again: only the banners not yet acknowledged play.
  const reopened = currentBanner({ ...p, seenLevel: 2 }, NEW_RUN)!;
  assert.deepEqual([reopened.moment.level, reopened.index, reopened.total], [3, 0, 2]);
});

test("Skip all saves the newest level, and the last banner ends the run", () => {
  const p = progress(50, { seenLevel: 1 });
  const skip = acknowledgeBanner(currentBanner(p, NEW_RUN)!, true);
  assert.deepEqual([skip.seen, skip.ended], [4, true]);
  assert.equal(currentBanner(p, skip.run), null);
  const last = acknowledgeBanner(currentBanner(progress(10, { seenLevel: 1 }), NEW_RUN)!, false);
  assert.deepEqual(last, { run: { playedTo: 2, done: 0 }, seen: 2, ended: true });
  assert.equal(currentBanner(progress(0, { opened: false, seenLevel: 0 }), NEW_RUN), null);
  assert.equal(currentBanner(progress(30, { seenLevel: 3 }), NEW_RUN), null);
});

const overlaps = (a: Box, b: Box) =>
  a.left < 100 - b.right && b.left < 100 - a.right && a.top < 100 - b.bottom && b.top < 100 - a.bottom;

/**
 * The scene's width in the shop dialog: 16 px padding a side on phones (20 px from 640 px), and
 * at most 896 px with padding on a desktop. The scene is 3:2.
 */
const SCENE_WIDTHS = { "320 with scrollbar": 320 - 32 - 15, 360: 360 - 32, 390: 390 - 32, "390 with scrollbar": 390 - 32 - 15, 621: 621 - 32, 1280: 896 - 40 };

/** A box as positioned by `boxStyle` on a scene this wide: a floor raises its bottom, and its top leaves room for `min` px. */
function placed(box: Box, width: number, min = 0): Box {
  if (box.floor === undefined) return box;
  const pct = (px: number) => px / (width * 720 / 1080) * 100;
  return { ...box, top: Math.min(box.top, 100 - pct(box.floor + min)), bottom: Math.max(box.bottom, pct(box.floor)) };
}

/** A button as drawn: `.shop-hit` has a 44 px minimum, which grows a small button right and down. */
function drawn(box: Box, width: number): Box {
  const height = width * 720 / 1080, at = placed(box, width, HIT_MIN);
  return { ...at, right: Math.min(at.right, 100 - at.left - HIT_MIN / width * 100), bottom: Math.min(at.bottom, 100 - at.top - HIT_MIN / height * 100) };
}

// Buttons that only touch edges do not overlap; rounding in the percent maths must not count.
const EPSILON = 1e-9;
const separate = (a: Box, b: Box) => !overlaps({ ...a, top: a.top + EPSILON, left: a.left + EPSILON }, b);

test("scene buttons are 44 px, inside the scene and apart at every scene width", () => {
  // The token jar on the Front desk counter is a button like the areas.
  const hits = [...Object.entries(SCENE).map(([area, place]) => [area, place.hit] as const), ["jar", JAR.hit] as const];
  const phone = SCENE_WIDTHS[390], phoneHeight = phone * 720 / 1080;
  for (const [area, hit] of hits) {
    assert.ok((100 - hit.left - hit.right) * phone / 100 >= 44, `${area} is narrower than 44 px`);
    assert.ok((100 - hit.top - hit.bottom) * phoneHeight / 100 >= 44, `${area} is shorter than 44 px`);
  }
  for (const [viewport, width] of Object.entries(SCENE_WIDTHS)) {
    const height = width * 720 / 1080;
    for (const [area, hit] of hits) {
      const box = drawn(hit, width);
      // A clipped button keeps less than 44 px to tap.
      for (const edge of ["top", "right", "bottom", "left"] as const) assert.ok(box[edge] >= -EPSILON, `${area} runs past the ${edge} of the scene at ${viewport} px`);
      assert.ok((100 - box.top - box.bottom) * height / 100 >= HIT_MIN - EPSILON, `${area} is shorter than 44 px at ${viewport} px`);
    }
    for (const [index, [a, boxA]] of hits.entries()) {
      for (const [b, boxB] of hits.slice(index + 1)) assert.ok(separate(drawn(boxA, width), drawn(boxB, width)), `${a} overlaps ${b} at ${viewport} px`);
    }
  }
});

test("on a wide scene the floors change nothing", () => {
  const boxes = [...[...Object.values(SCENE).map(place => place.hit), JAR.hit].map(hit => [hit, HIT_MIN] as const), [JAR.art, 0] as const];
  for (const [box, min] of boxes) for (const width of [SCENE_WIDTHS[390], SCENE_WIDTHS[1280]]) assert.deepEqual(placed(box, width, min), box);
});

test("the token jar and its count sit inside the jar's button, inside the Front desk bay", () => {
  const bay = SCENE.front_desk.clip!;
  assert.ok(JAR.hit.left >= bay.left && JAR.hit.right >= bay.right && JAR.hit.top >= bay.top && JAR.hit.bottom >= bay.bottom);
  for (const width of Object.values(SCENE_WIDTHS)) {
    // The art box clips the jar and its count (overflow hidden), so it bounds both.
    const hit = drawn(JAR.hit, width), art = placed(JAR.art, width);
    assert.ok(art.left >= hit.left && art.right >= hit.right && art.top >= hit.top && art.bottom >= hit.bottom - EPSILON, `jar art leaves its button at ${width} px`);
  }
});

test("the token jar covers neither person at the counter", () => {
  // The cashier down to the counter top and the customer, painting 18, in percent. Painting 16 has nobody.
  const people: Box[] = [{ top: 54.6, right: 74.5, bottom: 32.3, left: 19 }, { top: 54.6, right: 64.4, bottom: 18, left: 26.9 }];
  for (const person of people) assert.ok(!overlaps(JAR.art, person));
});

test("every sidewalk spot sits inside the sidewalk button and no other", () => {
  const { hit } = SCENE.sidewalk;
  for (const spot of SIDEWALK_SPOTS) {
    assert.ok(spot.left >= hit.left && spot.right >= hit.right && spot.top >= hit.top && spot.bottom >= hit.bottom);
    for (const [area, place] of Object.entries(SCENE)) if (area !== "sidewalk") assert.ok(!overlaps(spot, place.hit), `spot overlaps ${area}`);
  }
});

test("the street shows the cart, then the van at level 5 and the truck at level 10", () => {
  assert.deepEqual([1, 4, 5, 9, 10, 15].map(storeTier), [1, 1, 2, 2, 3, 3]);
});

test("characters round-trip through the wire ID and reject anything else", () => {
  assert.deepEqual(parseCharacter("curls:2"), { preset: "curls", skin: 2 });
  assert.equal(characterId({ preset: "messy", skin: 0 }), "messy:0");
  for (const bad of [null, "", "curls:3", "cap:0", "bob", "bob:1:2", " bob:1"]) assert.equal(parseCharacter(bad), null, String(bad));
});

test("on a phone, the Lamp Post Supply and Arcade icon markers sit inside their own buttons", () => {
  // Phones hide the name tags and show a 24 px icon marker for these two (shop-scene.css).
  const MARKER = 24;
  for (const [viewport, width] of Object.entries(SCENE_WIDTHS).filter(([, width]) => width < 620 - 32)) {
    const height = width * 720 / 1080, px = (pct: number, of: number) => pct * of / 100;
    for (const area of ["street", "arcade"] as const) {
      const { hit, tag } = SCENE[area], box = drawn(hit, width);
      const top = tag!.above
        ? Math.min(px(tag!.top, height), height - Math.max(px(tag!.above.bottom, height), tag!.above.floor) - TAG_CLEAR)
        : px(tag!.top, height);
      const left = tag!.left !== undefined ? px(tag!.left, width) : width - px(tag!.right!, width) - MARKER;
      assert.ok(top >= px(box.top, height) && top + MARKER <= height - px(box.bottom, height), `${area} marker leaves its button vertically at ${viewport} px`);
      assert.ok(left >= px(box.left, width) && left + MARKER <= width - px(box.right, width), `${area} marker leaves its button horizontally at ${viewport} px`);
    }
  }
});
