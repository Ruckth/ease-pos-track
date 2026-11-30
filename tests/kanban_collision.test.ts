import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { rectIntersection, type ClientRect, type CollisionDetection } from "@dnd-kit/core";
import { pointerFirstCollision } from "../src/components/reui/kanban";

type Args = Parameters<CollisionDetection>[0];
const rect = (left: number, right: number, top = 100, bottom = 700): ClientRect =>
  ({ left, right, top, bottom, width: right - left, height: bottom - top });
// Measured at 1280 px: three lanes, and the drag overlay narrower than the card,
// left of the pointer because the handle sits near the card's right edge.
const lanes: Record<string, ClientRect> = { new: rect(28, 428), acknowledged: rect(440, 840), in_progress: rect(852, 1252) };
const args = (pointer: { x: number; y: number } | null, overlay = rect(700, 990, 200, 320)): Args => ({
  active: { id: "ticket", data: { current: {} }, rect: { current: { initial: null, translated: null } } },
  collisionRect: overlay,
  droppableRects: new Map(Object.entries(lanes)),
  droppableContainers: Object.keys(lanes).map(id => ({ id, key: id, data: { current: {} }, disabled: false, node: { current: null }, rect: { current: lanes[id] } })),
  pointerCoordinates: pointer,
} as unknown as Args);
const first = (detect: CollisionDetection, input: Args) => detect(input)[0]?.id;

test("a mouse drop goes to the lane under the pointer, not the lane the card overlaps most", () => {
  const input = args({ x: 1052, y: 250 });
  assert.equal(first(rectIntersection, input), "acknowledged");
  assert.equal(first(pointerFirstCollision, input), "in_progress");
  assert.equal(first(pointerFirstCollision, args({ x: 640, y: 250 }, rect(290, 580, 200, 320))), "acknowledged");
  assert.equal(first(pointerFirstCollision, args({ x: 228, y: 250 }, rect(28, 318, 200, 320))), "new");
});

test("without a pointer under any lane, the drop falls back to rectangle overlap", () => {
  // Keyboard drags have no pointer coordinates.
  assert.equal(first(pointerFirstCollision, args(null, rect(860, 1150, 200, 320))), "in_progress");
  // A pointer in the gap between lanes still resolves to the overlapped lane.
  assert.equal(first(pointerFirstCollision, args({ x: 846, y: 250 }, rect(700, 990, 200, 320))), "acknowledged");
});

test("the staff board uses pointer-first drops and the shared board passes the choice to dnd-kit", () => {
  const source = (file: string) => readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
  assert.match(source("staff-board.tsx"), /collisionDetection=\{pointerFirstCollision\}/);
  assert.match(source("reui/kanban.tsx"), /<DndContext[^>]*collisionDetection=\{collisionDetection\}/s);
});
