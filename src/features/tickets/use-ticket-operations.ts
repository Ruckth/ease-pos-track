import { localizeError, useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { useTicketAdapter } from "./adapter";
import { createOperationNotices, type RewardNotices } from "./operation-notices";
import { ticketOperations } from "./operations";

type Translate = ReturnType<typeof useI18n>["t"];

/** Success notices with an Undo bound to the exact change that produced them. */
export function operationNotices(t: Translate, reward?: RewardNotices) {
  return createOperationNotices(toast, { message: t, undo: t("undo"), failure: error => localizeError(error, t) }, reward);
}

export function useTicketOperations() {
  const adapter = useTicketAdapter();
  const { t } = useI18n();
  return ticketOperations(adapter, operationNotices(t));
}
