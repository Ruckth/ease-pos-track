export const LEVEL_VERSION = 1;
export const CATALOGUE_VERSION = 1;
export const REWARD_VERSION = 1;
export const RATE_VERSION = 1;
export const BOLTS_PER_TOKEN = 20;
export type AreaId = "front_desk" | "street" | "arcade" | "workbench" | "parts_room" | "sidewalk"
  | "wall_spots" | "shop_sign" | "window_display" | "ladder" | "rooftop" | "rooftop_rail"
  | "rooftop_arcade" | "rooftop_seating" | "rooftop_display" | "next_door";
export type LevelRow = { level: number; exp: number; opens: readonly AreaId[]; gift: string };

export const LEVELS: readonly LevelRow[] = [
  { level: 1, exp: 0, opens: ["front_desk", "street", "arcade"], gift: "OPEN sign in the door" },
  { level: 2, exp: 10, opens: ["workbench"], gift: "Desk lamp" },
  { level: 3, exp: 30, opens: ["parts_room"], gift: "Stack of storage boxes" },
  { level: 4, exp: 50, opens: ["sidewalk"], gift: "Chalk sign with your name" },
  { level: 5, exp: 80, opens: [], gift: "Awning in four colours" },
  { level: 6, exp: 120, opens: ["wall_spots"], gift: "Wall clock" },
  { level: 7, exp: 160, opens: ["shop_sign"], gift: "Shop sign" },
  { level: 8, exp: 220, opens: ["window_display"], gift: "String lights on the awning" },
  { level: 9, exp: 280, opens: ["ladder"], gift: "Ladder" },
  { level: 10, exp: 360, opens: ["rooftop"], gift: "Roof deck and lights" },
  { level: 11, exp: 500, opens: ["rooftop_rail"], gift: "Rooftop chair" },
  { level: 12, exp: 680, opens: ["rooftop_arcade"], gift: "Water tank paint" },
  { level: 13, exp: 900, opens: ["rooftop_seating"], gift: "Pigeons" },
  { level: 14, exp: 1150, opens: ["rooftop_display"], gift: "Satellite dish" },
  { level: 15, exp: 1440, opens: ["next_door"], gift: "Lit shopfront sign" },
];

export function levelForExp(exp: number): number {
  let level = 1;
  for (const row of LEVELS) {
    if (row.exp <= exp) level = row.level;
  }
  return level;
}

export function nextLevelAt(level: number): number | null {
  return LEVELS[level]?.exp ?? null;
}

export function unlockedAreas(opened: boolean, level: number): AreaId[] {
  if (!opened) return [];
  return LEVELS.filter(row => row.level <= level).flatMap(row => row.opens);
}

export type ItemKind = "furniture" | "decoration" | "outfit" | "helper" | "arcade";
export type CatalogueItem = {
  itemId: string; name: string; kind: ItemKind; tier: 1 | 2 | 3; minLevel: 1 | 5 | 10;
  area: AreaId | "character"; spot: string;
  price: { currency: "bolts" | "tokens"; amount: number }; listed: boolean;
};

export const CATALOGUE: readonly CatalogueItem[] = [
  {
    itemId: "potted-fern", name: "Potted fern", kind: "decoration",
    tier: 1, minLevel: 1, area: "front_desk", spot: "front-desk-shelf",
    price: { currency: "bolts", amount: 10 }, listed: true,
  },
  {
    itemId: "card-terminal", name: "Payment terminal", kind: "furniture",
    tier: 1, minLevel: 1, area: "front_desk", spot: "front-desk-counter",
    price: { currency: "bolts", amount: 10 }, listed: true,
  },
  {
    itemId: "work-apron", name: "Work apron", kind: "outfit",
    tier: 1, minLevel: 1, area: "character", spot: "outfit",
    price: { currency: "bolts", amount: 10 }, listed: true,
  },
  {
    itemId: "product-display-board", name: "Product display board", kind: "decoration",
    tier: 1, minLevel: 1, area: "front_desk", spot: "front-desk-wall",
    price: { currency: "bolts", amount: 30 }, listed: true,
  },
  {
    itemId: "parts-bins", name: "Parts bins", kind: "furniture",
    tier: 1, minLevel: 1, area: "parts_room", spot: "parts-room-shelving",
    price: { currency: "bolts", amount: 30 }, listed: true,
  },
  {
    itemId: "pegboard-tool-set", name: "Pegboard tool set", kind: "furniture",
    tier: 1, minLevel: 1, area: "workbench", spot: "workbench-pegboard",
    price: { currency: "bolts", amount: 30 }, listed: true,
  },
  {
    itemId: "shop-cat", name: "Shop cat", kind: "decoration",
    tier: 1, minLevel: 1, area: "front_desk", spot: "end-of-the-counter",
    price: { currency: "bolts", amount: 60 }, listed: true,
  },
  {
    itemId: "cabinet-paint-sunset", name: "Cabinet paint: Sunset", kind: "arcade",
    tier: 1, minLevel: 1, area: "arcade", spot: "arcade-paint",
    price: { currency: "tokens", amount: 3 }, listed: true,
  },
  {
    itemId: "led-counter-strip", name: "LED counter strip", kind: "furniture",
    tier: 2, minLevel: 5, area: "front_desk", spot: "front-of-the-counter",
    price: { currency: "bolts", amount: 40 }, listed: true,
  },
  {
    itemId: "red-hoodie", name: "Red hoodie", kind: "outfit",
    tier: 2, minLevel: 5, area: "character", spot: "outfit",
    price: { currency: "bolts", amount: 40 }, listed: true,
  },
  {
    itemId: "laptop-with-check", name: "Laptop with check", kind: "furniture",
    tier: 2, minLevel: 5, area: "workbench", spot: "workbench-top",
    price: { currency: "bolts", amount: 90 }, listed: true,
  },
  {
    itemId: "overalls", name: "Overalls", kind: "outfit",
    tier: 2, minLevel: 5, area: "character", spot: "outfit",
    price: { currency: "bolts", amount: 90 }, listed: true,
  },
  {
    itemId: "diagnostic-station", name: "Diagnostic station", kind: "furniture",
    tier: 2, minLevel: 5, area: "workbench", spot: "workbench-shelf",
    price: { currency: "bolts", amount: 90 }, listed: true,
  },
  {
    itemId: "steel-drawer-cabinets", name: "Steel drawer cabinets", kind: "furniture",
    tier: 2, minLevel: 5, area: "parts_room", spot: "parts-room-floor",
    price: { currency: "bolts", amount: 180 }, listed: true,
  },
  {
    itemId: "mali-front-desk-clerk", name: "Mali, front desk clerk", kind: "helper",
    tier: 2, minLevel: 5, area: "front_desk", spot: "behind-the-counter",
    price: { currency: "bolts", amount: 180 }, listed: true,
  },
  {
    itemId: "marquee-light", name: "Marquee light", kind: "arcade",
    tier: 2, minLevel: 5, area: "arcade", spot: "arcade-marquee",
    price: { currency: "tokens", amount: 8 }, listed: true,
  },
  {
    itemId: "baseball-cap", name: "Baseball cap", kind: "outfit",
    tier: 3, minLevel: 10, area: "character", spot: "hat",
    price: { currency: "bolts", amount: 80 }, listed: false,
  },
  {
    itemId: "rooftop-planters", name: "Rooftop planters", kind: "furniture",
    tier: 3, minLevel: 10, area: "rooftop", spot: "rooftop-left",
    price: { currency: "bolts", amount: 200 }, listed: false,
  },
  {
    itemId: "gaming-pc-tower", name: "Gaming PC tower", kind: "furniture",
    tier: 3, minLevel: 10, area: "workbench", spot: "workbench-tower",
    price: { currency: "bolts", amount: 200 }, listed: false,
  },
  {
    itemId: "deck-lights-and-bench", name: "Deck lights and bench", kind: "decoration",
    tier: 3, minLevel: 10, area: "rooftop", spot: "rooftop-centre",
    price: { currency: "bolts", amount: 200 }, listed: false,
  },
  {
    itemId: "neon-shop-sign", name: "Neon shop sign", kind: "decoration",
    tier: 3, minLevel: 10, area: "rooftop", spot: "roof-edge",
    price: { currency: "bolts", amount: 450 }, listed: false,
  },
  {
    itemId: "telescope", name: "Telescope", kind: "furniture",
    tier: 3, minLevel: 10, area: "rooftop", spot: "rooftop-right",
    price: { currency: "bolts", amount: 450 }, listed: false,
  },
  {
    itemId: "ton-bench-technician", name: "Ton, bench technician", kind: "helper",
    tier: 3, minLevel: 10, area: "workbench", spot: "workbench-stool",
    price: { currency: "bolts", amount: 450 }, listed: false,
  },
  {
    itemId: "high-score-board", name: "High-score board", kind: "arcade",
    tier: 3, minLevel: 10, area: "arcade", spot: "arcade-scoreboard",
    price: { currency: "tokens", amount: 15 }, listed: false,
  },
];

export function catalogueFor(level: number): CatalogueItem[] {
  return CATALOGUE.filter(item => item.listed && item.minLevel <= level);
}

export type RewardTerms = { exp: number; bolts: number; rewardVersion: number };

export function rewardFor(): RewardTerms {
  return { exp: 10, bolts: 10, rewardVersion: REWARD_VERSION };
}
