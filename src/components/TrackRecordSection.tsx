import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../context/LocaleContext";
import { StatTile } from "../design-system";
import CollapsiblePanel from "../design-system/CollapsiblePanel";
import SegmentedControl from "../design-system/SegmentedControl";
import Skeleton from "../design-system/Skeleton";
import PickLedgerPanel from "./PickLedgerPanel";
import RecommendedRecordPanel from "./RecommendedRecordPanel";
import { fmtPct, fmtSignedPct } from "../utils/trackRecordFormat";
import { loadPublicTrackRecord, type PublicTrackRecord } from "../services/trackRecordService";

const RANGE_OPTIONS = [30, 45, 90] as const;

type Props = {
  days?: 30 | 45 | 90;
  showLinkToFull?: boolean;
  compact?: boolean;
  /** Statistics: the zone around it owns the heading and the population label,
      so the section renders no title of its own. */
  embedded?: boolean;
};

export default function TrackRecordSection({ days = 45, showLinkToFull = true, compact = false, embedded = false }: Props) {
  const { t } = useLocale();
  const [selectedDays, setSelectedDays] = useState<30 | 45 | 90>(days);
  const [data, setData] = useState<PublicTrackRecord | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    void loadPublicTrackRecord(selectedDays)
      .then((json) => {
        if (alive) setData(json);
      })
      .catch(() => {
        if (alive) setError(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedDays]);

  const s = data?.summary;
  /* The API reports hitRate / roi as 0 when nothing settled: "no data", never a result. */
  const hasSettled = (s?.settled ?? 0) > 0;

  const tone = (n: number) => (!hasSettled || n === 0 ? "neutral" : n > 0 ? "success" : "danger");

  return (
    <section
      id="track-record"
      data-testid="track-record-section"
      data-embedded={embedded ? "true" : undefined}
      className={`space-y-5 ${embedded ? "mt-4" : "scroll-mt-28"}`}
    >
      {!embedded && (
        <div>
          <h1 className="text-balance font-display text-[2.25rem] font-extrabold leading-none tracking-tight sm:text-5xl">{t("track.title")}</h1>
          <p className="mt-3 text-lg leading-snug text-[var(--fp-text-muted)]">{t("track.sub")}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          mode="toggle"
          size="touch"
          aria-label={t("track.rangeLabel")}
          optionClassName="px-3.5 text-base"
          options={RANGE_OPTIONS.map((d) => ({ value: String(d), label: t("track.rangeDays", { n: d }) }))}
          value={String(selectedDays)}
          onChange={(d) => setSelectedDays(Number(d) as 30 | 45 | 90)}
        />
        {showLinkToFull && (
          <Link
            to="/track-record"
            className="inline-flex min-h-11 items-center text-base font-semibold text-[var(--fp-accent)] underline underline-offset-4"
          >
            {t("track.openPage")}
          </Link>
        )}
      </div>

      {loading && (
        <div role="status">
          <span className="sr-only">{t("track.loading")}</span>
          <Skeleton className="h-72 w-full" />
        </div>
      )}
      {error && !loading && (
        <p role="alert" className="rounded-[var(--fp-radius)] bg-fp-danger/10 px-4 py-3 text-base text-[var(--fp-danger)]">
          {t("track.error")}
        </p>
      )}

      {!loading && !error && s && (
        <>
          {data?.recommended && data.recommended.settled > 0 ? (
            <>
              <RecommendedRecordPanel record={data.recommended} compact={compact} />
              {!compact && <PickLedgerPanel key={selectedDays} days={selectedDays} />}
            </>
          ) : (
            <p className="text-base text-[var(--fp-text-muted)]">{t("track.emptyWindow")}</p>
          )}

          {/* Another population with another stake: one tap away, and it says so first. */}
          {hasSettled && (
            <CollapsiblePanel title={t("track.valueTitle")} subtitle={t("track.valueSub")}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="value-bets-record">
                <StatTile label={t("track.settled")} value={String(s.settled)} />
                <StatTile label={t("track.valueWon")} value={fmtPct(s.hitRate)} />
                <StatTile label={t("track.roi")} value={fmtSignedPct(s.roi)} tone={tone(s.roi)} hint={t("track.roiHint")} />
                {s.clvAvailable && s.clv != null && (
                  <StatTile label={t("track.clv")} value={fmtSignedPct(s.clv)} tone={tone(s.clv)} hint={t("track.clvHint")} />
                )}
              </div>
              {!compact && data?.byMarket && data.byMarket.length > 0 && (
                <table className="mt-4 w-full text-left text-sm tabular-nums text-[var(--fp-text)]">
                  <tbody>
                    <tr className="text-[var(--fp-text-muted)]">
                      <th scope="col" className="py-2 pr-3">{t("track.market")}</th>
                      <th scope="col" className="py-2 pr-3">{t("track.settled")}</th>
                      <th scope="col" className="py-2 pr-3">{t("track.valueWon")}</th>
                      <th scope="col" className="py-2">{t("track.roi")}</th>
                    </tr>
                    {data.byMarket.map((row) => (
                      <tr key={row.key} className="border-t border-[var(--fp-border)]">
                        <td className="py-2 pr-3">{row.key}</td>
                        <td className="py-2 pr-3">{row.settled}</td>
                        <td className="py-2 pr-3">{row.settled > 0 ? fmtPct(row.hitRate) : "—"}</td>
                        <td className="py-2">{row.settled > 0 ? fmtSignedPct(row.roi) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CollapsiblePanel>
          )}

          <p className="text-sm leading-relaxed text-[var(--fp-text-muted)]">{t("track.disclaimer")}</p>
        </>
      )}
    </section>
  );
}
