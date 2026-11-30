import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { ShopProgress } from "../../../shared/shop-contracts";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { CharacterPicker } from "./character-picker";
import { LevelUpBanner } from "./level-up-banner";
import { RoomDetailSheet } from "./room-detail";
import { areaStatus, useShopCopy } from "./shop-copy";
import { ShopScene } from "./shop-scene";
import { areaStates, levelPercent, pendingMoments, roomDetail, storeTier, type MapArea, type RoomItem } from "./shop-view";

export type ShopPageProps = {
  progress: ShopProgress;
  onSetCharacter: (characterId: string) => Promise<unknown>;
  onMarkSeen: (level: number) => Promise<unknown>;
  /** Closes the shop and opens the Ticket composer. Absent when no Project can take a new Ticket. */
  onCreateTicket?: () => void;
  /** Closes the shop. */
  onGoToTickets: () => void;
  /** The Store button, placed in the top bar before Character. */
  store?: ReactNode;
  /** Per-item controls in room detail, such as Out / Put away. */
  itemAction?: (row: RoomItem) => ReactNode;
};

/** The shutter shows down for a moment before a level-up rolls it up. */
const PLAY_DELAY_MS = 400;

function BoltIcon() {
  return <svg viewBox="0 0 12 12" className="size-4" aria-hidden><path fill="#ffb454" d="M3 1h6l3 5-3 5H3L0 6z" /><circle cx="6" cy="6" r="2" fill="#17142e" /></svg>;
}
function TokenIcon() {
  return <svg viewBox="0 0 12 12" className="size-4" aria-hidden><circle cx="6" cy="6" r="5.5" fill="none" stroke="#b3abd6" strokeWidth="1" /><circle cx="6" cy="6" r="2.2" fill="#b3abd6" /></svg>;
}

export function ShopPage({ progress, onSetCharacter, onMarkSeen, onCreateTicket, onGoToTickets, store, itemAction }: ShopPageProps) {
  const { copy } = useShopCopy();
  const [room, setRoom] = useState<{ area: MapArea; open: boolean } | null>(null);
  const [picker, setPicker] = useState(progress.characterId === null);
  const [pickerKey, setPickerKey] = useState(0);
  // Levels played in this visit, ahead of the server's seenLevel.
  const [playedTo, setPlayedTo] = useState(0);
  const seen = Math.max(progress.seenLevel, playedTo);
  const moments = useMemo(() => pendingMoments(progress, seen), [progress, seen]);
  const [step, setStep] = useState(-1);
  const playing = moments.length > 0;

  useEffect(() => {
    if (!playing || picker || step >= 0) return;
    const timer = setTimeout(() => setStep(0), PLAY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [playing, picker, step]);

  // The queue can shrink while it plays, when an undo drops the level.
  const index = Math.min(step, moments.length - 1);
  const moment = playing && step >= 0 ? moments[index] : undefined;
  const shownLevel = !playing ? progress.level : moment ? moment.level : Math.min(seen, progress.level);
  const finish = () => {
    // Keep keyboard focus in the shop when the banner holding it goes away.
    if (document.activeElement?.closest("[data-shop-banner]")) requestAnimationFrame(() => document.querySelector<HTMLElement>('.shop-hit[tabindex="0"]')?.focus());
    setPlayedTo(progress.level);
    setStep(-1);
    // A failed write only replays the banners on the next visit.
    void onMarkSeen(progress.level).catch(() => undefined);
  };

  const rows = areaStates(progress);
  const tier = storeTier(progress.level);
  const owed = progress.bolts < 0;
  const openRoom = (area: MapArea) => setRoom({ area, open: true });
  const openPicker = () => { setPickerKey(key => key + 1); setPicker(true); };

  return <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-3 rounded-xl bg-[#17142e] p-3 text-[#f1ecfc] sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0 rounded bg-[#ffb454] px-2 py-1 font-mono text-sm font-bold text-[#2a1a00]">
          {progress.opened ? copy.levelShort(progress.level) : copy.closed}
        </span>
        <Progress value={progress.opened ? levelPercent(progress) : 0} aria-label={copy.expBar} aria-valuetext={copy.expOf(progress.exp, progress.opened ? progress.nextLevelAt : null)}
          className="h-2.5 min-w-16 flex-1 rounded-sm bg-white/10 [&>div]:bg-[#ffb454]" />
        <span className="shrink-0 font-mono text-sm tabular-nums">{copy.expOf(progress.exp, progress.opened ? progress.nextLevelAt : null)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-sm tabular-nums">
        <span className={cn("inline-flex items-center gap-1.5", owed && "text-[#ff9a8a]")} title={owed ? copy.owed(-progress.bolts) : undefined}>
          <BoltIcon />{copy.bolts(progress.bolts)}{owed && <span className="sr-only">. {copy.owed(-progress.bolts)}</span>}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#b3abd6]"><TokenIcon />{copy.tokens(progress.tokens)}</span>
        <div className="ml-auto flex gap-2 font-sans">
          {store}
          <Button type="button" variant="outline" className="min-h-11 border-white/20 bg-transparent text-[#f1ecfc] hover:bg-white/10 hover:text-[#f1ecfc]" onClick={openPicker}>{copy.character}</Button>
        </div>
      </div>
    </div>

    <div>
      <div aria-live="polite" aria-atomic="true">
        {moment && <div data-shop-banner className="mb-4">
          <LevelUpBanner moment={moment} index={index} total={moments.length}
            onNext={() => index + 1 < moments.length ? setStep(index + 1) : finish()} onSkipAll={finish} />
        </div>}
      </div>
      <ShopScene progress={progress} shownLevel={shownLevel} onOpenArea={openRoom} />
    </div>

    {!progress.opened && <section aria-labelledby="shop-closed" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 id="shop-closed" className="text-lg font-semibold">{copy.closedHeading}</h2>
      <p>{copy.closedBody}</p>
      <div className="flex flex-wrap gap-2">
        {onCreateTicket && <Button type="button" size="touch" onClick={onCreateTicket}>{copy.createTicket}</Button>}
        <Button type="button" size="touch" variant={onCreateTicket ? "outline" : "default"} onClick={onGoToTickets}>{copy.goToTickets}</Button>
      </div>
      <p className="text-sm text-muted-foreground">{copy.private}</p>
    </section>}

    <p className="text-sm text-muted-foreground">{copy.helper}</p>

    <section aria-labelledby="shop-areas" className="flex flex-col gap-2">
      <h2 id="shop-areas" className="text-sm font-semibold">{copy.areasHeading}</h2>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border">
        {rows.map(row => <li key={row.area}>
          <button type="button" className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            onClick={() => openRoom(row.area)}>
            <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
              <span className="block font-medium">{copy.areas[row.area]}</span>
              <span className={cn("block text-sm", row.open ? "text-primary" : "text-muted-foreground")}>{areaStatus(copy, row, tier)}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>)}
      </ul>
    </section>

    {room && <RoomDetailSheet open={room.open} onOpenChange={open => setRoom({ ...room, open })}
      detail={roomDetail(progress, room.area)} tier={tier} itemAction={itemAction} />}
    <CharacterPicker key={pickerKey} open={picker} onOpenChange={setPicker} current={progress.characterId} onSave={onSetCharacter} />
  </div>;
}
