export type ShopChipProgress = {
  opened: boolean;
  exp: number; level: number; levelFloor: number; nextLevelAt: number | null;
  seenLevel: number;                          // 0 until the opening moment has played
};

export type ShopProgress = ShopChipProgress & {
  openedAt: number | null;
  characterId: string | null;                 // "ponytail:0" … "curls:2"; null shows the picker
  bolts: number;                              // signed; below 0 means owed
  tokens: number;
  unlocked: string[];                         // AreaId values
  openings: { areaId: string; at: number; ticketRef: string | null }[];
  inventory: { itemId: string; out: boolean; version: number }[];
  versions: { level: number; catalogue: number; rate: number };
};
export type StatusReward = { kind: "award" | "reversal"; exp: number; bolts: number; levelBefore: number; levelAfter: number };
export type PurchaseReceipt = { purchaseId: string; itemId: string; currency: "bolts" | "tokens"; amount: number };
export type ExchangeReceipt = { exchangeId: string; tokens: number; bolts: number };
export const CHARACTER_ID = /^(ponytail|messy|bob|curls):[0-2]$/;
export type ShopErrorCode = "NAMED_STAFF_REQUIRED" | "SHOP_CLOSED" | "CATALOGUE_CHANGED" | "RATE_CHANGED"
  | "ITEM_UNAVAILABLE" | "ITEM_LOCKED" | "ITEM_OWNED" | "ITEM_NOT_OWNED" | "NOT_ENOUGH_BOLTS"
  | "NOT_ENOUGH_TOKENS" | "REQUEST_ID_CONFLICT" | "VERSION_CONFLICT" | "INVALID_CHARACTER" | "INVALID_AMOUNT";
