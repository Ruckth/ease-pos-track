import { useState } from "react";
import { toast } from "sonner";
import type { ShopProgress } from "../../../shared/shop-contracts";
import { useShopCopy } from "./shop-copy";
import type { RoomItem } from "./shop-view";
import { storeFailure, wardrobe } from "./store-view";

export type SetOut = (args: { itemId: string; out: boolean; expectedVersion: number }) => Promise<unknown>;

/** Out / Put away for one owned thing: a native switch, as in LINE settings. */
function OutSwitch({ row, version, onSetOut }: { row: RoomItem; version: number; onSetOut: SetOut }) {
  const { copy } = useShopCopy();
  const [pending, setPending] = useState<boolean | null>(null);
  const out = pending ?? row.out;
  const change = async (next: boolean) => {
    setPending(next);
    try {
      await onSetOut({ itemId: row.item.itemId, out: next, expectedVersion: version });
    } catch (error) {
      const { code } = storeFailure(error);
      toast.error(code ? copy.errors[code] : copy.unknownError);
    } finally {
      setPending(null);
    }
  };
  return <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm">
    <input type="checkbox" role="switch" className="size-5 accent-primary" checked={out} disabled={pending !== null}
      aria-label={copy.outSwitch(copy.itemName(row.item.itemId))} onChange={event => void change(event.target.checked)} />
    <span aria-hidden className={out ? "font-medium text-primary" : "text-muted-foreground"}>{out ? copy.isOut : copy.putAway}</span>
  </label>;
}

const versionOf = (progress: ShopProgress, itemId: string) => progress.inventory.find(entry => entry.itemId === itemId)?.version ?? 0;

/** Room detail: a switch for owned things in an open room; things waiting in a locked room just say Owned. */
export function ItemSwitch({ row, progress, roomOpen, onSetOut }: { row: RoomItem; progress: ShopProgress; roomOpen: boolean; onSetOut: SetOut }) {
  const { copy } = useShopCopy();
  if (!row.owned) return null;
  if (!roomOpen) return <span className="shrink-0 text-xs font-medium text-primary">{copy.owned}</span>;
  return <OutSwitch row={row} version={versionOf(progress, row.item.itemId)} onSetOut={onSetOut} />;
}

/** Outfits and hats, listed with the character. Putting one outfit out puts the others away. */
export function Wardrobe({ progress, onSetOut }: { progress: ShopProgress; onSetOut: SetOut }) {
  const { copy } = useShopCopy();
  const rows = wardrobe(progress);
  if (!rows.length) return null;
  return <section aria-labelledby="shop-wardrobe" className="mt-5 space-y-2 border-t pt-4">
    <h3 id="shop-wardrobe" className="text-sm font-medium">{copy.outfit}</h3>
    <ul className="divide-y divide-border/60 rounded-lg border">
      {rows.map(row => <li key={row.item.itemId} className="flex min-h-11 items-center justify-between gap-3 px-3 py-1">
        <span className="min-w-0 break-words">{copy.itemName(row.item.itemId)}</span>
        <OutSwitch row={row} version={versionOf(progress, row.item.itemId)} onSetOut={onSetOut} />
      </li>)}
    </ul>
  </section>;
}
