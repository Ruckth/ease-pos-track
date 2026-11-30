import type { CSSProperties } from "react";
import shopOpen from "./art/shop-open.webp";
import shopFull from "./art/shop-full.webp";
import type { MapArea } from "./shop-view";

/**
 * Placeholder art: painting 16 is the base scene and painting 18 supplies
 * furnished bays (clipped with `clip`) until item sprites cover a bay. Both are
 * 1080x720 (3:2). Replace the files and keep the size.
 */
export const SCENE_ART = { base: shopOpen, furnished: shopFull, width: 1080, height: 720 } as const;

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

const bay = (left: number, right: number): ScenePlace => {
  const box = { top: 31, bottom: 19.5, left, right };
  return { hit: box, clip: box, tag: { top: 33.5, left: left + 1.3 } };
};

/** Positions measured on paintings 16 and 18. Sidewalk spots and roof lights are in shop-scene.css. */
export const SCENE: Record<MapArea, ScenePlace> = {
  street: { hit: { top: 80.5, right: 0, bottom: 0, left: 62 }, tag: { top: 87, right: 2.5 } },
  arcade: { hit: { top: 62, right: 89.7, bottom: 19.5, left: 0 }, tag: { top: 71, left: 1.5 } },
  front_desk: bay(10.3, 62.6),
  workbench: bay(37.4, 27.4),
  parts_room: bay(72.6, 6.3),
  sidewalk: { hit: { top: 80.5, right: 38, bottom: 0, left: 0 } },
  rooftop: { hit: { top: 2, right: 2, bottom: 76, left: 2 }, tag: { top: 9.5, left: 40 } },
};

/**
 * Real art drops in here: one entry per sprite, in 1536x1024 painting pixels.
 * Keys: `item:<itemId>`, `shutter:<area>`, `area:<area>`, `character:<preset>:<skin>`.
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
