import type { CSSProperties } from "react";
import type { MapArea } from "./shop-view";

// The paintings themselves are in scene-art.ts, so this table loads in unit tests.

/**
 * Percent insets from each edge of the scene. `floor` is the height in px of the buttons stacked
 * below the box: on a scene too short for them its bottom rises to make room, and a button's top
 * rises with it, so every 44 px button still fits inside the scene.
 */
export type Box = { top: number; right: number; bottom: number; left: number; floor?: number };
/**
 * `max` is a width in percent: a longer tag wraps so it stays over its own button. `above` is that
 * button's bottom edge (`bottom` percent or `floor` px up from the scene's bottom, whichever is
 * higher): the tag rises with it on short scenes, so a tap on the phone's icon marker hits the button.
 */
export type Point = { top: number; left?: number; right?: number; max?: number; above?: Pick<Box, "bottom"> & { floor: number } };

/** The `.shop-hit` minimum width and height. */
export const HIT_MIN = 44;
/** A tag's height to keep clear above `above`: the 24 px phone marker plus 2 px. */
export const TAG_CLEAR = 26;

export type ScenePlace = {
  /** The button hit area. Small areas get a 44 px minimum in CSS. */
  hit: Box;
  /** Where the name tag sits once the area is open. */
  tag?: Point;
  /** Bays: the CSS shutter and, from F3, the furnished clip of painting 18. */
  clip?: Box;
};

/** A bay: the shutter and furnished clip cover the painted bay; the button may be narrower. */
const bay = (left: number, right: number, hit: Partial<Box> = {}): ScenePlace => {
  const box = { top: 31, bottom: 19.5, left, right };
  return { hit: { ...box, floor: HIT_MIN, ...hit }, clip: box, tag: { top: 33.5, left: left + 1.3 } };
};

/**
 * Positions measured on paintings 16 and 18. Hit areas never overlap, and each is at least
 * 44 px on a 390 px phone. Down to a 320 px phone with a scrollbar (a 273 px scene) the Arcade
 * takes the CSS minimum width, and the jar starts right of it. Below a 338 px scene the 19.5% bottom
 * row is under 44 px, so the street and sidewalk rise to 44 px and the buttons above them rise by
 * their floors (the Front desk stacks over the jar), instead of growing past the scene's edge.
 */
export const SCENE: Record<MapArea, ScenePlace> = {
  street: { hit: { top: 80.5, right: 0, bottom: 0, left: 78, floor: 0 }, tag: { top: 87, right: 2.5, above: { bottom: 0, floor: 0 } } },
  // As wide as the jar allows, so the "Arcade · later" tag sits over the Arcade's own button.
  arcade: { hit: { top: 56, right: 84.4, bottom: 19.5, left: 0, floor: HIT_MIN }, tag: { top: 71, left: 1.5, max: 13.9, above: { bottom: 19.5, floor: HIT_MIN } } },
  // Stack the Front desk and jar targets so both stay 44 px wide on narrow scenes.
  front_desk: bay(10.3, 62.6, { bottom: 44.5, floor: 2 * HIT_MIN }),
  workbench: bay(37.4, 27.4),
  parts_room: bay(72.6, 6.3),
  sidewalk: { hit: { top: 80.5, right: 22, bottom: 0, left: 0, floor: 0 } },
  rooftop: { hit: { top: 2, right: 2, bottom: 76, left: 2 }, tag: { top: 9.5, left: 40 } },
};

/** The three outdoor spots from level 4, inside the sidewalk's hit area. */
export const SIDEWALK_SPOTS: readonly Box[] = [18, 41, 64].map(left => ({ top: 82.5, bottom: 13, left, right: 100 - left - 7 }));

/**
 * The token jar on the Front desk counter. It opens the Arcade tokens tab. Its button sits below
 * the Front desk's and clear of the Arcade's. The jar and its count are drawn in `art`, on the
 * front of the counter left of the customer in painting 18 (right-aligned, clear of the Arcade
 * tag), so they cover no person in either painting and stay inside the button.
 */
export const JAR: { hit: Box; art: Box } = {
  // 16.2% clears the Arcade's 44 px minimum on a 320 px phone with a scrollbar (273 px scene).
  hit: { top: 55.5, right: 62.6, bottom: 19.5, left: 16.2, floor: HIT_MIN },
  art: { top: 68, right: 73.3, bottom: 20.1, left: 16.2, floor: HIT_MIN },
};

/** Stand-in colours for cabinet things that are out, drawn on the cabinet's tag until their sprites ship. */
export const CABINET_ACCENTS: Record<string, string> = {
  "cabinet-paint-sunset": "#ff7a59", "marquee-light": "#ffe2a6", "high-score-board": "#5fd4b0",
};

/**
 * Real art drops in here: one entry per sprite, in 1536x1024 painting pixels.
 * Keys: `item:<itemId>`, `shutter:<area>`, `area:<area>`, `character:<preset>:<skin>`, `jar:<0-3>` (fill stage).
 * The scene draws a sprite when its entry exists, otherwise the CSS stand-in.
 */
export type Sprite = { src: string; x: number; y: number; w: number; h: number };
export const SPRITES: Partial<Record<string, Sprite>> = {};

const PAINTING = { width: 1536, height: 1024 };
export function spriteStyle({ src, x, y, w, h }: Sprite): CSSProperties {
  return {
    position: "absolute", backgroundImage: `url(${src})`, backgroundSize: "100% 100%",
    left: `${x / PAINTING.width * 100}%`, top: `${y / PAINTING.height * 100}%`,
    width: `${w / PAINTING.width * 100}%`, height: `${h / PAINTING.height * 100}%`,
  };
}

/** `min` is the box's own minimum height in px (44 for a button), kept clear of its floor. */
export const boxStyle = ({ top, right, bottom, left, floor }: Box, min = 0): CSSProperties => floor === undefined
  ? { top: `${top}%`, right: `${right}%`, bottom: `${bottom}%`, left: `${left}%` }
  : { top: `min(${top}%, calc(100% - ${floor + min}px))`, right: `${right}%`, bottom: `max(${bottom}%, ${floor}px)`, left: `${left}%` };
export const pointStyle = ({ top, left, right, max, above }: Point): CSSProperties => ({
  top: above ? `min(${top}%, calc(100% - max(${above.bottom}%, ${above.floor}px) - ${TAG_CLEAR}px))` : `${top}%`,
  left: left === undefined ? undefined : `${left}%`, right: right === undefined ? undefined : `${right}%`,
  ...max !== undefined && { maxWidth: `${max}%`, whiteSpace: "normal" },
});
export const clipStyle = ({ top, right, bottom, left }: Box): CSSProperties =>
  ({ clipPath: `inset(${top}% ${right}% ${bottom}% ${left}%)` });
