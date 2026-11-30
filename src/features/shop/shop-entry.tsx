import { lazy, Suspense } from "react";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { useShopActions, useShopProgress, useShopStoreActions } from "./adapters/convex";
import { LevelChip } from "./level-chip";
import { useShopCopy } from "./shop-copy";

// The scene, its CSS and the paintings load with the first visit, not with the workspace.
const ShopPage = lazy(() => import("./shop-page").then(module => ({ default: module.ShopPage })));

/** The nav chip. Nothing while loading or for a session without a named staff record. */
export function ShopChip({ onOpen }: { onOpen: () => void }) {
  const progress = useShopProgress();
  return progress ? <LevelChip progress={progress} onOpen={onOpen} /> : null;
}

/** The /staff/shop route: a full-screen dialog over the mounted workspace. Without `onCreateTicket` only "Go to Tickets" shows. */
export function ShopDialog({ onClose, onCreateTicket }: { onClose: () => void; onCreateTicket?: () => void }) {
  const progress = useShopProgress();
  const actions = useShopActions();
  const store = useShopStoreActions();
  const { copy } = useShopCopy();
  const { t } = useI18n();
  const loading = <p role="status" className="text-sm text-muted-foreground">{t("syncing")}</p>;
  return <Dialog open placement="fullscreen" onOpenChange={onClose} title={copy.title}>
    {progress === undefined ? loading : progress === null ? <p>{copy.unavailable}</p> : <Suspense fallback={loading}>
      <ShopPage progress={progress} onCreateTicket={onCreateTicket} onGoToTickets={onClose}
        onSetCharacter={characterId => actions.setCharacter({ characterId })} onMarkSeen={level => actions.markSeen({ level })} store={store} />
    </Suspense>}
  </Dialog>;
}
