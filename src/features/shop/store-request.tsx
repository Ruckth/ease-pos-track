import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useShopCopy } from "./shop-copy";
import { attemptFor, storeFailure, type Attempt, type StoreFailure } from "./store-view";

/**
 * Runs a confirmed purchase or swap. The request ID is made when Confirm is first pressed and
 * reused while the same intent is retried, so a lost response can never charge twice.
 */
export function useConfirmRequest() {
  const attempt = useRef<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<StoreFailure | null>(null);
  const run = async <T,>(key: string, send: (requestId: string) => Promise<T>): Promise<T | undefined> => {
    const current = attempt.current = attemptFor(attempt.current, key, () => crypto.randomUUID());
    setBusy(true);
    setFailure(null);
    try {
      const result = await send(current.requestId);
      attempt.current = null;
      return result;
    } catch (error) {
      const next = storeFailure(error);
      if (!next.keepRequest) attempt.current = null;
      setFailure(next);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, failure, run, clear: () => setFailure(null) };
}

/** What went wrong, and a Reload button when the store or the rate changed on the server. */
export function FailureNote({ failure }: { failure: StoreFailure | null }) {
  const { copy } = useShopCopy();
  if (!failure) return null;
  return <div role="alert" className="mt-3 flex flex-col items-start gap-2 text-sm text-destructive">
    <p>{failure.code ? copy.errors[failure.code] : copy.unknownError}</p>
    {failure.reload && <Button type="button" size="touch" variant="outline" onClick={() => window.location.reload()}>{copy.reload}</Button>}
  </div>;
}
