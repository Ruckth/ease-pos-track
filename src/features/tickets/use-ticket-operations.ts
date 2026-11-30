import { localizeError, useI18n } from "@/lib/i18n";
import { toast, type ExternalToast } from "sonner";
import type { StatusReward } from "../../../shared/shop-contracts";
import type { RewardCopy } from "@/features/shop/reward-copy";
import { rewardLine } from "@/features/shop/reward-line";
import { useTicketAdapter } from "./adapter";
import { ticketOperations, type StatusDetail } from "./operations";

type Translate = ReturnType<typeof useI18n>["t"];

/** Reads the signed-in staff member's own shop reward for one status transition. */
export type RewardNotices = {
  read: (detail: StatusDetail) => Promise<StatusReward | null>;
  copy: RewardCopy;
  openShop: () => void;
};

// One toast per transition, so a late reward never lands on another change's notice.
const statusToastId = (detail: StatusDetail) => `ticket-status-${detail.ticketId}-${detail.version}`;

/** Adds the reward line to the transition's toast. No reward, or a failed read, leaves it as it is. */
function showRewardLine(reward: RewardNotices, detail: StatusDetail, title: string, options: ExternalToast = {}) {
  void reward.read(detail).catch(() => null).then(result => {
    const line = rewardLine(result, reward.copy);
    if (line) toast.success(title, { ...options, id: statusToastId(detail), description: line.text,
      cancel: line.seeShop ? { label: reward.copy.seeShop, onClick: reward.openShop } : undefined });
  });
}

/** Success notices with an Undo bound to the exact change that produced them. */
export function operationNotices(t: Translate, reward?: RewardNotices): Parameters<typeof ticketOperations>[1] {
  return {
    success: (message, reference, undo, detail) => {
      const title = `${reference} · ${t(message)}`;
      const options: ExternalToast = { id: detail && statusToastId(detail), action: undo && {
        label: t("undo"), onClick: () => {
          void undo().then(after => {
            if (detail && reward && after) showRewardLine(reward, { ticketId: detail.ticketId, version: after.version }, `${reference} · ${reward.copy.statusUndone}`);
          }, error => toast.error(`${reference} · ${localizeError(error, t)}`));
        },
      } };
      toast.success(title, options);
      if (detail && reward) showRewardLine(reward, detail, title, options);
    },
  };
}

export function useTicketOperations() {
  const adapter = useTicketAdapter();
  const { t } = useI18n();
  return ticketOperations(adapter, operationNotices(t));
}
