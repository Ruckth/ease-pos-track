import { useState } from "react";
import { toast } from "sonner";
import type { ShopProgress } from "../../../shared/shop-contracts";
import { CATALOGUE_VERSION, type CatalogueItem } from "../../../shared/shop-rules";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ItemCard } from "./item-card";
import { useShopCopy, type ShopCopy } from "./shop-copy";
import { storeTier } from "./shop-view";
import { FailureNote, useConfirmRequest } from "./store-request";
import { itemHome, staleStore, storeSections, tokenCards, type StaleCode, type StoreActions, type StoreFailure, type StoreTab } from "./store-view";
import { TokenTab } from "./token-tab";

const TABS = ["sale", "tokens"] as const satisfies readonly StoreTab[];

/** Where the thing goes, before buying. */
function placement(copy: ShopCopy, item: CatalogueItem, progress: ShopProgress) {
  const home = itemHome(item, progress);
  return home.kind === "area" && !home.open ? copy.waitsIn(copy.areas[home.area], home.opensAt) : copy.goesOn(copy.spots[item.spot] ?? item.spot);
}

/** Where the thing went, after buying. */
function bought(copy: ShopCopy, item: CatalogueItem, progress: ShopProgress) {
  const name = copy.itemName(item.itemId);
  const home = itemHome(item, progress);
  if (home.kind === "character") return copy.boughtWorn(name);
  return home.open ? copy.boughtOut(name, home.area) : copy.boughtWaits(name, copy.areas[home.area], home.opensAt);
}

/** Lamp Post Supply: For sale and Arcade tokens. A side panel on wide screens, full screen at 390 px. */
export function StoreDialog({ tab, onTabChange, onClose, progress, actions, onShow }: {
  tab: StoreTab | null;
  onTabChange: (tab: StoreTab) => void;
  onClose: () => void;
  progress: ShopProgress;
  actions: StoreActions;
  /** Closes the store and opens the room, or the character, where the thing lives. */
  onShow: (item: CatalogueItem) => void;
}) {
  const { copy } = useShopCopy();
  const [confirm, setConfirm] = useState<{ item: CatalogueItem; open: boolean } | null>(null);
  // The server said the catalogue or the rate changed; progress may not show it yet.
  const [told, setTold] = useState<StaleCode | null>(null);
  const stale = staleStore(progress, told);
  const noteFailure = ({ code }: StoreFailure) => { if (code === "CATALOGUE_CHANGED" || code === "RATE_CHANGED") setTold(code); };
  const request = useConfirmRequest(noteFailure);
  const startBuy = (item: CatalogueItem) => { request.clear(); setConfirm({ item, open: true }); };
  const buy = async () => {
    if (!confirm) return;
    const { item } = confirm;
    const done = bought(copy, item, progress);
    const receipt = await request.run(`item:${item.itemId}`, requestId => actions.purchase({ itemId: item.itemId, requestId, expectedCatalogueVersion: CATALOGUE_VERSION }));
    if (!receipt) return;
    setConfirm({ item, open: false });
    toast.success(done, { action: { label: copy.showMe, onClick: () => onShow(item) } });
  };
  const price = confirm && copy.price(confirm.item.price.currency, confirm.item.price.amount);

  return <>
    <Dialog open={tab !== null} onOpenChange={open => { if (!open) onClose(); }} placement="side" mobileFullScreen
      title={copy.storeTitle} description={copy.tiers[storeTier(progress.level)]}>
      <div className="flex flex-col gap-4">
        <div className="space-y-1">
          {progress.bolts < 0 && <p className="font-medium text-destructive">{copy.owed(-progress.bolts)}</p>}
          <p className="font-mono text-sm tabular-nums">{copy.balance(progress.bolts, progress.tokens)}</p>
        </div>
        <div role="group" aria-label={copy.storeSections} className="aurora-control inline-flex max-w-full self-start rounded-lg p-0.5">
          {TABS.map(value => <Button key={value} type="button" size="sm" variant="ghost" aria-pressed={value === tab} data-state={value === tab ? "on" : "off"}
            onClick={() => onTabChange(value)}
            className={cn("min-h-11 rounded-md px-3 text-muted-foreground", value === tab && "bg-primary/15 text-primary shadow-sm hover:bg-primary/15")}>
            {value === "sale" ? copy.forSale : copy.arcadeTokens}
          </Button>)}
        </div>
        {/* A newer catalogue or rate locks buying and swapping on both tabs until a reload. */}
        {stale && <FailureNote failure={{ code: stale, reload: true, keepRequest: true }} />}
        {tab === "tokens"
          ? <TokenTab bolts={progress.bolts} cards={tokenCards(progress)} locked={stale !== null} exchange={actions.exchangeTokens} onBuy={startBuy} onShow={onShow} onFailure={noteFailure} />
          : storeSections(progress).map(section => <section key={section.tier} aria-labelledby={`shop-tier-${section.tier}`} className="flex flex-col gap-2">
            <h3 id={`shop-tier-${section.tier}`} className="text-sm font-semibold">{copy.tierSection(section.tier, section.level)}</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {section.cards.map(card => <ItemCard key={card.item.itemId} card={card} locked={stale !== null} onBuy={startBuy} onShow={onShow} />)}
            </ul>
          </section>)}
      </div>
    </Dialog>
    <AlertDialog open={confirm?.open ?? false} onOpenChange={open => { if (!open && confirm) setConfirm({ ...confirm, open: false }); }}
      title={confirm && price ? copy.confirmBuy(copy.itemName(confirm.item.itemId), price) : ""}
      description={confirm ? placement(copy, confirm.item, progress) : ""}
      confirmLabel={request.failure ? copy.tryAgain : copy.buy} onConfirm={() => void buy()} keepOpen busy={request.busy} confirmDisabled={stale !== null} confirmVariant="default"
      // After a purchase the Buy button is gone, so focus the card's own button (Show me, or Buy after Cancel).
      finalFocus={() => confirm && document.querySelector<HTMLElement>(`[data-shop-item="${confirm.item.itemId}"] button:not(:disabled)`)}>
      {confirm?.item.kind === "helper" && <p className="mt-2 text-sm">{copy.helperNote}</p>}
      <FailureNote failure={request.failure} />
    </AlertDialog>
  </>;
}
