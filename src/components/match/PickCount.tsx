import { useLocale } from "../../context/LocaleContext";
import type { PickActual } from "../../utils/pickActual";
import ChangeBump from "./ChangeBump";

/** "acum: 7" while the match is on, "final: 12" after it; sits right after the pick. */
export default function PickCount({ actual, className = "bg-[var(--fp-bg-muted)]" }: { actual: PickActual; className?: string }) {
  const { t } = useLocale();
  const words = t(actual.final ? "match.pickCountFinal" : "match.pickCountNow", { n: actual.total });
  return (
    <span
      data-slot="pick-count"
      data-final={actual.final}
      className={`shrink-0 whitespace-nowrap rounded-[var(--fp-radius-sm)] px-1.5 py-0.5 text-sm font-bold tabular-nums ${
        actual.final ? "text-[var(--fp-text)]" : "text-[var(--fp-live)]"
      } ${className}`}
    >
      <ChangeBump value={words}>{words}</ChangeBump>
    </span>
  );
}
