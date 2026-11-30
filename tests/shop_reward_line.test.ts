import assert from "node:assert/strict";
import test from "node:test";
import { LEVELS } from "../shared/shop-rules";
import type { StatusReward } from "../shared/shop-contracts";
import { rewardCopy } from "../src/features/shop/reward-copy";
import { rewardLine } from "../src/features/shop/reward-line";

const award = (levelBefore: number, levelAfter: number): StatusReward => ({ kind: "award", exp: 10, bolts: 10, levelBefore, levelAfter });
const { en, th } = rewardCopy;

test("an award inside a level shows only the amounts", () => {
  assert.deepEqual(rewardLine(award(2, 2), en), { text: "+10 EXP · +10 Bolts", seeShop: false });
  assert.deepEqual(rewardLine(award(2, 2), th), { text: "+10 EXP · +10 Bolts", seeShop: false });
});

test("a level-up names what opened and offers the shop", () => {
  assert.deepEqual(rewardLine(award(2, 3), en), { text: "+10 EXP · +10 Bolts · Level 3! The Parts room is open.", seeShop: true });
  assert.deepEqual(rewardLine(award(1, 2), en), { text: "+10 EXP · +10 Bolts · Level 2! The Workbench is open.", seeShop: true });
  assert.deepEqual(rewardLine(award(1, 2), th), { text: "+10 EXP · +10 Bolts · เลเวล 2! โต๊ะช่างเปิดแล้ว", seeShop: true });
});

test("level 5 opens no room, so the line names the new store stock", () => {
  assert.equal(LEVELS[4].opens.length, 0);
  assert.equal(rewardLine(award(4, 5), en)?.text, "+10 EXP · +10 Bolts · Level 5! New things are in the store.");
});

test("a jump over several levels names everything it opened, oldest first", () => {
  assert.equal(rewardLine(award(1, 3), en)?.text, "+10 EXP · +10 Bolts · Level 3! The Workbench is open. The Parts room is open.");
});

test("a reversal takes the amounts back whatever their sign and never offers the shop", () => {
  const reversal = { kind: "reversal", exp: -10, bolts: -10, levelBefore: 3, levelAfter: 2 } as const;
  assert.deepEqual(rewardLine(reversal, en), { text: "−10 EXP · −10 Bolts", seeShop: false });
  assert.deepEqual(rewardLine({ ...reversal, exp: 10, bolts: 10 }, en), { text: "−10 EXP · −10 Bolts", seeShop: false });
  assert.deepEqual(rewardLine(reversal, th), { text: "−10 EXP · −10 Bolts", seeShop: false });
});

test("no reward, or one that moved nothing, shows no line", () => {
  assert.equal(rewardLine(null, en), null);
  assert.equal(rewardLine({ ...award(2, 2), exp: 0, bolts: 0 }, en), null);
});

test("every area a level opens has words in both languages", () => {
  for (const area of LEVELS.flatMap(row => row.opens)) {
    assert.ok(en.opened[area], `en ${area}`);
    assert.ok(th.opened[area], `th ${area}`);
  }
  assert.deepEqual(Object.keys(th.opened).sort(), Object.keys(en.opened).sort());
});
