import { useEffect, useState } from "react";

/** Free Ultra days for the first `places` new accounts; `left` of them are still free. */
export type SignupOffer = { days: number; places: number; left: number; open: boolean };

/** The sign-up offer; null while loading, when there is none, or when it could not be read. */
export function useSignupOffer(): SignupOffer | null {
  const [offer, setOffer] = useState<SignupOffer | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/backtest?view=signup-offer")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (alive && json?.offer?.days > 0) setOffer(json.offer);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return offer;
}
