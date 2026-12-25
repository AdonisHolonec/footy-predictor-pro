import { useCallback, useState } from "react";
import { useLocale } from "../context/LocaleContext";
import Button from "../design-system/Button";
import StatusBadge from "../design-system/StatusBadge";
import { loadPickLedger, type LedgerPick, type PickLedger } from "../services/trackRecordService";
import { formatRecommendedPick } from "../utils/formatRecommendation";

const OUTCOME = {
  win: { key: "win", tone: "success" },
  half_win: { key: "halfWin", tone: "success" },
  push: { key: "push", tone: "neutral" },
  half_loss: { key: "halfLoss", tone: "danger" },
  loss: { key: "loss", tone: "danger" }
} as const;

/**
 * The settled picks behind the public totals. Loaded only when asked for: most
 * visitors need the totals, and the request reads the whole window.
 */
export default function PickLedgerPanel({ days }: { days: 30 | 45 | 90 }) {
  const { t, locale } = useLocale();
  const [ledger, setLedger] = useState<PickLedger | null>(null);
  const [requestedPage, setRequestedPage] = useState(1);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  const load = useCallback(
    (page: number) => {
      setRequestedPage(page);
      setState("loading");
      loadPickLedger(days, page)
        .then((next) => {
          setLedger(next);
          setState("idle");
        })
        .catch(() => setState("error"));
    },
    [days]
  );

  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === "ro" ? "ro-RO" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  const profitLabel = (p: LedgerPick) => (p.profit == null ? "—" : `${p.profit > 0 ? "+" : ""}${p.profit.toFixed(2)}u`);
  const loading = state === "loading";

  return (
    <div className="mt-6" data-testid="pick-ledger">
      <p className="font-display text-sm font-semibold text-[var(--fp-text)]">{t("track.ledgerTitle")}</p>
      <p className="mt-0.5 max-w-2xl text-xs font-medium text-[var(--fp-text-muted)]">{t("track.ledgerSub")}</p>

      {!ledger && state !== "error" && (
        <Button className="mt-3" size="sm" variant="secondary" loading={loading} onClick={() => load(1)}>
          {t("track.ledgerShow")}
        </Button>
      )}
      {state === "error" && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--fp-danger)]">
          {t("track.ledgerError")}
          <Button size="sm" variant="secondary" onClick={() => load(requestedPage)}>
            {t("track.ledgerRetry")}
          </Button>
        </div>
      )}

      {ledger && ledger.items.length > 0 && (
        <>
          <table className="mt-3 w-full text-left text-xs" aria-busy={loading}>
            <thead className="text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
              <tr>
                <th scope="col" className="py-2 pr-3">{t("track.ledgerMatch")}</th>
                <th scope="col" className="py-2 pr-3">{t("track.ledgerPick")}</th>
                <th scope="col" className="py-2 pr-3">{t("track.ledgerOdd")}</th>
                <th scope="col" className="py-2 pr-3">{t("track.ledgerResult")}</th>
                <th scope="col" className="hidden py-2 text-right sm:table-cell">{t("track.ledgerProfit")}</th>
              </tr>
            </thead>
            <tbody className="font-medium tabular-nums text-[var(--fp-text)]">
              {ledger.items.map((p) => {
                const pick = formatRecommendedPick(p.pick, p.family, t, p);
                const outcome = OUTCOME[p.outcome];
                return (
                  <tr key={p.fixtureId} className="border-t border-[var(--fp-border)] align-top">
                    <td className="py-2 pr-3">
                      <span className="font-semibold">
                        {p.home} {p.score ? `${p.score.home}–${p.score.away}` : t("common.vs")} {p.away}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--fp-text-muted)]">
                        {[p.league, when(p.kickoffAt), p.savedAt && t("track.ledgerSaved", { when: when(p.savedAt) })]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </td>
                    <td className="py-2 pr-3" title={pick.ariaLabel}>
                      {pick.label}
                      {p.confidence != null && (
                        <span className="mt-0.5 block text-[11px] text-[var(--fp-text-muted)]">{Math.round(p.confidence)}%</span>
                      )}
                    </td>
                    <td className="py-2 pr-3">{p.odd == null ? "—" : p.odd.toFixed(2)}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={p.outcome} tone={p.excluded ? "neutral" : outcome.tone} label={t(`common.status.${outcome.key}`)} />
                      {p.excluded && (
                        <span className="mt-0.5 block text-[11px] text-[var(--fp-text-muted)]">{t("track.ledgerExcluded")}</span>
                      )}
                    </td>
                    <td className="hidden py-2 text-right sm:table-cell">{profitLabel(p)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--fp-text-muted)]">
            <Button size="sm" variant="secondary" disabled={loading || ledger.page <= 1} onClick={() => load(ledger.page - 1)}>
              {t("track.ledgerPrev")}
            </Button>
            <Button size="sm" variant="secondary" disabled={loading || ledger.page >= ledger.pages} onClick={() => load(ledger.page + 1)}>
              {t("track.ledgerNext")}
            </Button>
            <span>{t("track.ledgerPage", { page: ledger.page, pages: ledger.pages, total: ledger.total })}</span>
          </div>
        </>
      )}
    </div>
  );
}
