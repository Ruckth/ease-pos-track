import { CATALOGUE, LEVELS } from "../../../shared/shop-rules";
import type { StatusReward } from "../../../shared/shop-contracts";
import type { RewardCopy } from "./reward-copy";

export type RewardLine = { text: string; seeShop: boolean };

/**
 * The extra line under "Status updated": what the change paid or took back,
 * and what a new level opened. Null when nothing moved for this staff member.
 */
export function rewardLine(reward: StatusReward | null, copy: RewardCopy): RewardLine | null {
  if (!reward || (reward.exp === 0 && reward.bolts === 0)) return null;
  const exp = Math.abs(reward.exp), bolts = Math.abs(reward.bolts);
  if (reward.kind === "reversal") return { text: copy.reversal(exp, bolts), seeShop: false };
  const award = copy.award(exp, bolts);
  if (reward.levelAfter <= reward.levelBefore) return { text: award, seeShop: false };
  const reached = (level: number) => level > reward.levelBefore && level <= reward.levelAfter;
  const news = LEVELS.filter(row => reached(row.level)).flatMap(row => row.opens.map(area => copy.opened[area]));
  if (CATALOGUE.some(item => item.listed && reached(item.minLevel))) news.push(copy.newStock);
  return { text: [award, [copy.levelUp(reward.levelAfter), ...news].join(" ")].join(" · "), seeShop: true };
}
