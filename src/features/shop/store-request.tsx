import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useShopCopy } from "./shop-copy";
import { failureText, newRequestId, requestBook, sendConfirmed, type StoreFailure } from "./store-view";

/** One book for the page, so pending request IDs outlive the tabs and dialogs that made them. */
const pending = requestBook(() => window.sessionStorage, newRequestId);

/**
 * Runs a confirmed purchase or swap. Its request ID comes from the shared book when Confirm is
 * pressed, so every retry of the same intent reuses it and a lost answer can never charge twice.
 */
export function useConfirmRequest(onFailure?: (failure: StoreFailure) => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<StoreFailure | null>(null);
  const run = async <T,>(intent: string, send: (requestId: string) => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setFailure(null);
    const answer = await sendConfirmed(pending, intent, send);
    setBusy(false);
    if (answer.ok) return answer.value;
    setFailure(answer.failure);
    onFailure?.(answer.failure);
    return undefined;
  };
  return { busy, failure, run, clear: () => setFailure(null) };
}

/** What went wrong, and a Reload button when the store or the rate changed on the server. */
export function FailureNote({ failure }: { failure: StoreFailure | null }) {
  const { copy } = useShopCopy();
  if (!failure) return null;
  return <div role="alert" className="mt-3 flex flex-col items-start gap-2 text-sm text-destructive">
    <p>{failureText(copy, failure)}</p>
    {failure.reload && <Button type="button" size="touch" variant="outline" onClick={() => window.location.reload()}>{copy.reload}</Button>}
  </div>;
}
