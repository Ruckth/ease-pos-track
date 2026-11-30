import shopOpen from "./art/shop-open.webp";
import shopFull from "./art/shop-full.webp";

/**
 * Placeholder art: painting 16 is the base scene and painting 18 supplies
 * furnished bays (clipped with `clip` from scene.ts) until item sprites cover a bay.
 * Both are 1080x720 (3:2). Replace the files and keep the size.
 */
export const SCENE_ART = { base: shopOpen, furnished: shopFull, width: 1080, height: 720 } as const;
