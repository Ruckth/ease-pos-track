import type { CSSProperties } from "react";
import type { MapArea } from "./shop-view";

// The paintings themselves are in scene-art.ts, so this table loads in unit tests.

/** Percent insets from each edge of the scene. */
export type Box = { top: number; right: number; bottom: number; left: number };
export type Point = { top: number; left?: number; right?: number };

export type ScenePlace = {
  /** The button hit area. Small areas get a 44 px minimum in CSS. */
  hit: Box;
  /** Where the name tag sits once the area is open. */
  tag?: Point;
  /** Bays: the CSS shutter and, from F3, the furnished clip of painting 18. */
  clip?: Box;
};

/** A bay: the shutter and furnished clip cover the painted bay; the button may be narrower. */
const bay = (left: number, right: number, hit: Partial<Pick<Box, "left" | "right">> = {}): ScenePlace => {
  const box = { top: 31, bottom: 19.5, left, right };
  return { hit: { ...box, ...hit }, clip: box, tag: { top: 33.5, left: left + 1.3 } };
};

/**
 * Positions measured on paintings 16 and 18. Hit areas never overlap, and each is at least
 * 44 px on a 390 px phone (a 358 px scene), so the CSS minimum never pushes one into another.
 */
export const SCENE: Record<MapArea, ScenePlace> = {
  street: { hit: { top: 80.5, right: 0, bottom: 0, left: 78 }, tag: { top: 87, right: 2.5 } },
  arcade: { hit: { top: 60, right: 87.4, bottom: 19.5, left: 0 }, tag: { top: 71, left: 1.5 } },
  // The right end of the counter belongs to the token jar (JAR).
  front_desk: bay(10.3, 62.6, { left: 12.6, right: 75 }),
  workbench: bay(37.4, 27.4),
  parts_room: bay(72.6, 6.3),
  sidewalk: { hit: { top: 80.5, right: 22, bottom: 0, left: 0 } },
  rooftop: { hit: { top: 2, right: 2, bottom: 76, left: 2 }, tag: { top: 9.5, left: 40 } },
};

/** The three outdoor spots from level 4, inside the sidewalk's hit area. */
export const SIDEWALK_SPOTS: readonly Box[] = [18, 41, 64].map(left => ({ top: 82.5, bottom: 13, left, right: 100 - left - 7 }));

/**
 * The token jar on the right end of the Front desk counter. It opens the Arcade tokens tab.
 * Its button fills the bay beside the Front desk's, overlapping no other, and its count is drawn
 * inside the button, so neither can spill onto another area.
 */
export const JAR: Pick<ScenePlace, "hit"> = { hit: { top: 50, right: 62.6, bottom: 19.5, left: 25 } };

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

export const boxStyle = ({ top, right, bottom, left }: Box): CSSProperties =>
  ({ top: `${top}%`, right: `${right}%`, bottom: `${bottom}%`, left: `${left}%` });
export const pointStyle = ({ top, left, right }: Point): CSSProperties =>
  ({ top: `${top}%`, left: left === undefined ? undefined : `${left}%`, right: right === undefined ? undefined : `${right}%` });
export const clipStyle = ({ top, right, bottom, left }: Box): CSSProperties =>
  ({ clipPath: `inset(${top}% ${right}% ${bottom}% ${left}%)` });
