import { useCallback, useState } from "react";
import { useLocale } from "../context/LocaleContext";
import Button from "../design-system/Button";
import Badge from "../design-system/Badge";
import MatchTeams from "./match/MatchTeams";
import { loadPickLedger, type PickLedger } from "../services/trackRecordService";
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
  const loading = state === "loading";

  return (
    <section aria-labelledby="pick-ledger-title" data-testid="pick-ledger">
      <h2 id="pick-ledger-title" className="font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">
        {t("track.ledgerTitle")}
      </h2>
      <p className="mt-1 text-base text-[var(--fp-text-muted)]">{t("track.ledgerSub")}</p>

      {!ledger && state !== "error" && (
        <Button className="mt-3" variant="secondary" loading={loading} onClick={() => load(1)}>
          {t("track.ledgerShow")}
        </Button>
      )}
      {state === "error" && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-base text-[var(--fp-danger)]">
          {t("track.ledgerError")}
          <Button variant="secondary" onClick={() => load(requestedPage)}>
            {t("track.ledgerRetry")}
          </Button>
        </div>
      )}

      {ledger && ledger.items.length > 0 && (
        <>
          <ol className="mt-3 divide-y divide-[var(--fp-border)] rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] shadow-fp-sm" aria-busy={loading}>
            {ledger.items.map((p) => {
              const pick = formatRecommendedPick(p.pick, p.family, t, p);
              const outcome = OUTCOME[p.outcome];
              return (
                <li key={p.fixtureId} className="space-y-1.5 px-4 py-3">
                  <div className="grid grid-cols-[2rem_minmax(0,1fr)_2rem] items-center gap-2.5">
                    <MatchTeams
                      match={{ teams: { home: p.home, away: p.away }, logos: {} }}
                      chances={null}
                      centre={
                        <span className="shrink-0 font-display text-lg font-extrabold tabular-nums">
                          {p.score ? `${p.score.home}–${p.score.away}` : t("common.vs")}
                        </span>
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 text-base tabular-nums text-[var(--fp-text)]" title={pick.ariaLabel}>
                      <span className="font-semibold">{pick.label}</span>
                      {p.odd != null && `, ${t("match.oddShort", { odd: p.odd.toFixed(2) })}`}
                    </p>
                    <Badge tone={p.excluded ? "neutral" : outcome.tone}>
                      {t(p.excluded ? "track.ledgerExcluded" : `track.outcome.${outcome.key}`)}
                    </Badge>
                  </div>
                  <p className="text-sm text-[var(--fp-text-muted)]">
                    {[
                      p.league,
                      when(p.kickoffAt),
                      p.confidence != null && t("track.ledgerConfidence", { n: Math.round(p.confidence) }),
                      p.savedAt && t("track.ledgerSaved", { when: when(p.savedAt) })
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--fp-text-muted)]">
            <Button variant="secondary" disabled={loading || ledger.page <= 1} onClick={() => load(ledger.page - 1)}>
              {t("track.ledgerPrev")}
            </Button>
            <Button variant="secondary" disabled={loading || ledger.page >= ledger.pages} onClick={() => load(ledger.page + 1)}>
              {t("track.ledgerNext")}
            </Button>
            <span>{t("track.ledgerPage", { page: ledger.page, pages: ledger.pages, total: ledger.total })}</span>
          </div>
        </>
      )}
    </section>
  );
}
