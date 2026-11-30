import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";

/** The signed-in staff member's shop: undefined while loading, null without a named staff record. */
export function useShopProgress() {
  return useQuery(api.shop.myProgress, {});
}

export function useShopActions() {
  return {
    setCharacter: useMutation(api.shop.setCharacter),
    markSeen: useMutation(api.shop.markSeen),
  };
}
