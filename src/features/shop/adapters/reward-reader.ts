import { useConvex } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

/** One-shot read of the signed-in staff member's own reward for one status transition (null when none). */
export function useShopRewardReader() {
  const client = useConvex();
  return (transition: { ticketId: Id<"tickets">; version: number }) => client.query(api.shop.transitionReward, transition);
}
