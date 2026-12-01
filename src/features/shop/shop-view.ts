import { CATALOGUE, LEVELS, rewardFor, type AreaId, type CatalogueItem } from "../../../shared/shop-rules";
import { CHARACTER_ID, type ShopChipProgress, type ShopProgress } from "../../../shared/shop-contracts";

/** Areas drawn on the map, in scene and keyboard order. */
export const MAP_AREAS = ["street", "arcade", "front_desk", "workbench", "parts_room", "sidewalk", "rooftop"] as const satisfies readonly AreaId[];
export type MapArea = typeof MAP_AREAS[number];
export const BAYS = ["front_desk", "workbench", "parts_room"] as const satisfies readonly MapArea[];

export const CHARACTER_PRESETS = ["ponytail", "messy", "bob", "curls"] as const;
export type CharacterPreset = typeof CHARACTER_PRESETS[number];
export const SKIN_TONES = [0, 1, 2] as const;
export type Character = { preset: CharacterPreset; skin: number };

/** The level an area opens at. Level 1 areas also wait for the first Ticket. */
export function opensAt(area: AreaId) {
  return LEVELS.find(row => row.opens.includes(area))?.level ?? LEVELS.length + 1;
}

/** Store tier on the street: the cart, the van from level 5, the truck from level 10. */
export function storeTier(level: number): 1 | 2 | 3 {
  return level >= 10 ? 3 : level >= 5 ? 2 : 1;
}

export type ChipState =
  | { kind: "closed" }
  | { kind: "open"; level: number; exp: number; next: number | null; percent: number; fresh: boolean };

/** The nav chip. It never shows Bolts. */
export function chipState(progress: ShopChipProgress): ChipState {
  if (!progress.opened) return { kind: "closed" };
  return { kind: "open", level: progress.level, exp: progress.exp, next: progress.nextLevelAt, percent: levelPercent(progress), fresh: progress.level > progress.seenLevel };
}

/** Progress through the current level, 0 to 100. Full after the last level. */
export function levelPercent({ exp, levelFloor, nextLevelAt }: Pick<ShopProgress, "exp" | "levelFloor" | "nextLevelAt">) {
  if (nextLevelAt === null) return 100;
  const span = nextLevelAt - levelFloor;
  if (span <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((exp - levelFloor) / span * 100)));
}

export type AreaState = {
  area: MapArea;
  open: boolean;
  /** The level the area opens at; level 1 means the first Ticket. */
  opensAt: number;
  expToGo: number;
  ticketsToGo: number;
  /** Owned things that belong to this area. */
  things: number;
};

const itemById = new Map(CATALOGUE.map(item => [item.itemId, item]));
/** The latest opening of any of these areas (an area can lock and open again). */
const lastOpening = (progress: ShopProgress, areas: readonly string[]) =>
  [...progress.openings].reverse().find(row => areas.includes(row.areaId)) ?? null;

/**
 * Every map area in scene order. `shownLevel` lets the scene hold shutters down
 * while a level-up plays; 0 shows the shop as closed.
 */
export function areaStates(progress: ShopProgress, shownLevel = progress.level): AreaState[] {
  const level = progress.opened ? Math.min(shownLevel, progress.level) : 0;
  const reward = rewardFor().exp;
  return MAP_AREAS.map(area => {
    const at = opensAt(area);
    const open = level >= 1 && level >= at;
    const expToGo = open ? 0 : Math.max(0, (LEVELS[at - 1]?.exp ?? 0) - progress.exp);
    return {
      area, open, opensAt: at, expToGo,
      ticketsToGo: reward > 0 ? Math.ceil(expToGo / reward) : 0,
      things: progress.inventory.filter(entry => itemById.get(entry.itemId)?.area === area).length,
    };
  });
}

export type RoomItem = { item: CatalogueItem; owned: boolean; out: boolean };
export type RoomDetail = AreaState & {
  opening: { at: number; ticketRef: string | null } | null;
  /** The free gift of the level that opened this area, once it is open. */
  gift: string | null;
  items: RoomItem[];
};

/** Room detail: how it opened, its gift, and the things that go in it. */
export function roomDetail(progress: ShopProgress, area: MapArea): RoomDetail {
  const state = areaStates(progress).find(row => row.area === area)!;
  const opening = lastOpening(progress, [area]);
  const row = LEVELS.find(level => level.opens[0] === area);
  const owned = new Map(progress.inventory.map(entry => [entry.itemId, entry]));
  return {
    ...state,
    opening: state.open && opening ? { at: opening.at, ticketRef: opening.ticketRef } : null,
    gift: state.open && row ? row.gift : null,
    items: CATALOGUE.filter(item => item.area === area && (item.listed || owned.has(item.itemId)))
      .map(item => ({ item, owned: owned.has(item.itemId), out: owned.get(item.itemId)?.out ?? false })),
  };
}

export type Moment = { level: number; opens: AreaId[]; gift: string; ticketRef: string | null };

/** Level-ups not yet played, oldest first. Level 1 is the opening of the Front desk. */
export function pendingMoments(progress: ShopProgress, seenLevel = progress.seenLevel): Moment[] {
  if (!progress.opened) return [];
  return LEVELS.filter(row => row.level > seenLevel && row.level <= progress.level).map(row => ({
    level: row.level,
    opens: [...row.opens],
    gift: row.gift,
    ticketRef: lastOpening(progress, row.opens)?.ticketRef ?? null,
  }));
}

/** Level-up banners acknowledged during this visit: the highest level and how many. */
export type BannerRun = { playedTo: number; done: number };
export const NEW_RUN: BannerRun = { playedTo: 0, done: 0 };
export type Banner = { moment: Moment; index: number; total: number; lastLevel: number };

/** The banner to show: the oldest level-up acknowledged neither on the server nor in this visit. */
export function currentBanner(progress: ShopProgress, run: BannerRun): Banner | null {
  const moments = pendingMoments(progress, Math.max(progress.seenLevel, run.playedTo));
  if (!moments.length) return null;
  return { moment: moments[0], index: run.done, total: run.done + moments.length, lastLevel: moments[moments.length - 1].level };
}

/**
 * "Nice" acknowledges this banner and "Skip all" every queued one. `seen` is saved
 * at once, so closing the shop mid-queue never replays an acknowledged banner.
 */
export function acknowledgeBanner(banner: Banner, all: boolean): { run: BannerRun; seen: number; ended: boolean } {
  const seen = all ? banner.lastLevel : banner.moment.level;
  const ended = all || banner.index + 1 >= banner.total;
  return { run: { playedTo: seen, done: ended ? 0 : banner.index + 1 }, seen, ended };
}

export function parseCharacter(id: string | null): Character | null {
  if (!id || !CHARACTER_ID.test(id)) return null;
  const [preset, skin] = id.split(":");
  return { preset: preset as CharacterPreset, skin: Number(skin) };
}

export function characterId({ preset, skin }: Character) {
  return `${preset}:${skin}`;
}
