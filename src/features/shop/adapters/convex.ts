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

/** Lamp Post Supply: buy, put out or away, and swap Bolts for Arcade tokens. */
export function useShopStoreActions() {
  return {
    purchase: useMutation(api.shop_store.purchase),
    setOut: useMutation(api.shop_store.setOut),
    exchangeTokens: useMutation(api.shop_store.exchangeTokens),
  };
}
