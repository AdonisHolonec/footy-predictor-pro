import { useLocale } from "../context/LocaleContext";
import { StatTile } from "../design-system";
import type { RecommendedRecord } from "../services/trackRecordService";
import { fmtPct, fmtSignedPct, roiTone } from "../utils/trackRecordFormat";

/** Below this a family rate is noise: shown, but never coloured as a result. */
const MIN_FAMILY_SAMPLE = 30;

const TONE_CLASS = {
  neutral: "text-[var(--fp-text-muted)]",
  success: "text-[var(--fp-success)]",
  danger: "text-[var(--fp-danger)]"
} as const;

/**
 * The record of the recommended pick: how often it won, how often it had to,
 * and what a flat unit returned. Values arrive computed from the server
 * (publicRecommendedRecord.js); this component only labels them.
 */
export default function RecommendedRecordPanel({ record, compact = false }: { record: RecommendedRecord; compact?: boolean }) {
  const { t, locale } = useLocale();
  if (!record.settled) return null;
  const familyLabel = (family: string) => {
    const key = `track.family.${family.replace(/[^A-Za-z0-9]/g, "")}`;
    const label = t(key);
    return label === key ? family : label;
  };
  const day = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale === "ro" ? "ro-RO" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const excluded = record.excluded.invalidMarket + record.excluded.implausibleOdds;

  return (
    <div data-testid="recommended-record">
      <p className="font-display text-sm font-semibold text-[var(--fp-text)]">{t("track.recTitle")}</p>
      <p className="mt-0.5 max-w-2xl text-xs font-medium text-[var(--fp-text-muted)]">{t("track.recSub")}</p>
      <div className={`mt-3 grid grid-cols-2 gap-2 ${compact ? "" : "lg:grid-cols-4"}`}>
        <StatTile label={t("track.recSettled")} value={String(record.settled)} />
        <StatTile label={t("track.recWon")} value={fmtPct(record.hitRate)} hint={t("track.recWonHint", { won: record.wins, settled: record.settled })} />
        <StatTile label={t("track.recNeeded")} value={fmtPct(record.breakEvenRate)} hint={t("track.recNeededHint")} />
        <StatTile
          label={t("track.recRoi")}
          value={fmtSignedPct(record.roi)}
          tone={roiTone(record.roi)}
          hint={record.roiCi95 != null ? t("track.recCi", { ci: record.roiCi95.toFixed(1) }) : undefined}
        />
      </div>

      {record.gaps.map((gap) => (
        <p key={gap.from} className="mt-3 text-xs font-medium text-[var(--fp-text-muted)]" data-testid="record-gap">
          {t("track.gap", { from: day(gap.from), to: day(gap.to) })}
        </p>
      ))}

      {!compact && record.byFamily.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="pb-2 text-left text-xs font-medium text-[var(--fp-text-muted)]">{t("track.familyCaption")}</caption>
            <thead className="text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
              <tr>
                {["market", "recSettled", "promised", "recWon", "recNeeded"].map((key) => (
                  <th key={key} scope="col" className={`py-2 pr-4 ${key === "recNeeded" ? "hidden sm:table-cell" : ""}`}>{t(`track.${key}`)}</th>
                ))}
                <th scope="col" className="py-2">ROI</th>
              </tr>
            </thead>
            <tbody className="font-medium tabular-nums text-[var(--fp-text)]">
              {record.byFamily.map((f) => (
                <tr key={f.family} className="border-t border-[var(--fp-border)]">
                  <th scope="row" className="py-2 pr-4 font-semibold">{familyLabel(f.family)}</th>
                  <td className="py-2 pr-4">{f.settled}</td>
                  <td className="py-2 pr-4">{fmtPct(f.promisedRate)}</td>
                  <td className="py-2 pr-4">{fmtPct(f.hitRate)}</td>
                  <td className="hidden py-2 pr-4 sm:table-cell">{fmtPct(f.breakEvenRate)}</td>
                  <td className={`py-2 ${TONE_CLASS[f.settled >= MIN_FAMILY_SAMPLE ? roiTone(f.roi) : "neutral"]}`}>{fmtSignedPct(f.roi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!compact && excluded > 0 && (
        <p className="mt-3 text-xs font-medium text-[var(--fp-text-muted)]">{t("track.excluded", { n: excluded })}</p>
      )}
    </div>
  );
}
