import { BOLTS_PER_TOKEN } from "../../../shared/shop-rules";

/** The server accepts 1 to 100 tokens per swap. */
export const MAX_SWAP = 100;
export const QUICK_PICKS = [1, 5, 10] as const;

export function clampSwap(tokens: number) {
  return Number.isFinite(tokens) ? Math.min(MAX_SWAP, Math.max(1, Math.round(tokens))) : 1;
}

export type SwapState = {
  tokens: number;
  cost: number;
  /** Bolts still missing for this swap; counts a debt when Bolts are negative. */
  need: number;
  canSwap: boolean;
  /** At least one token is affordable. */
  canAny: boolean;
};

export function swapState(bolts: number, tokens: number): SwapState {
  const count = clampSwap(tokens);
  const cost = count * BOLTS_PER_TOKEN;
  return { tokens: count, cost, need: Math.max(0, cost - bolts), canSwap: bolts >= cost, canAny: bolts >= BOLTS_PER_TOKEN };
}

/** Jar fill: empty, a few, half, full to the brim. */
export function jarStage(tokens: number): 0 | 1 | 2 | 3 {
  return tokens >= 30 ? 3 : tokens >= 10 ? 2 : tokens >= 1 ? 1 : 0;
}

/** How full the stand-in jar is drawn, in percent, until the jar paintings ship. */
export function jarFill(tokens: number) {
  return [0, 30, 60, 90][jarStage(tokens)];
}
