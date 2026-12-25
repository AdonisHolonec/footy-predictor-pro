import type { CSSProperties } from "react";
import { useLocale } from "../context/LocaleContext";
import type { RecommendedRecord } from "../services/trackRecordService";
import { fmtPct, fmtSignedPct, roiTone } from "../utils/trackRecordFormat";

/** Below this a family rate is noise: shown, but never coloured as a result. */
const MIN_FAMILY_SAMPLE = 30;
/** The flat stake, told in money: a unit means nothing to someone who does not bet for a living. */
const EXAMPLE_STAKE = 10;

const TONE_CLASS = {
  neutral: "text-[var(--fp-text-muted)]",
  success: "text-[var(--fp-success)]",
  danger: "text-[var(--fp-danger)]"
} as const;

const BAR = {
  won: "bg-[var(--fp-on-accent)]",
  needed: "bg-[var(--fp-highlight)]",
  estimated: "bg-[color-mix(in_srgb,currentColor_55%,transparent)]"
} as const;

/** One rate as a bar that opens to its share. */
function RateBar({ label, value, look }: { label: string; value: number | null; look: keyof typeof BAR }) {
  if (value == null) return null;
  return (
    <li data-rate={look}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base">{label}</span>
        <span className={`font-display font-extrabold tabular-nums ${look === "won" ? "text-4xl" : "text-xl"}`}>{fmtPct(value)}</span>
      </div>
      <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-[color-mix(in_srgb,currentColor_20%,transparent)]" aria-hidden="true">
        <span className={`fp-zone rounded-full ${BAR[look]}`} style={{ "--share": value } as CSSProperties} />
        <span style={{ flex: `${Math.max(0, 100 - value)} 1 0` }} />
      </div>
    </li>
  );
}

/**
 * The record of the recommended pick: how often it won, how often it had to,
 * and what the same stake on every pick returned. Values arrive computed from the
 * server (publicRecommendedRecord.js); this component only says them plainly.
 */
export default function RecommendedRecordPanel({ record, compact = false }: { record: RecommendedRecord; compact?: boolean }) {
  const { t, locale } = useLocale();
  if (!record.settled) return null;
  const familyLabel = (family: string) => {
    const key = `track.family.${family.replace(/[^A-Za-z0-9]/g, "")}`;
    const label = t(key);
    return label === key ? family : label;
  };
  const tag = locale === "ro" ? "ro-RO" : "en-GB";
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, { day: "numeric", month: "long", timeZone: "UTC" });
  const money = (n: number) => Math.round(n).toLocaleString(tag);
  const excluded = record.excluded.invalidMarket + record.excluded.implausibleOdds;

  return (
    <div data-testid="recommended-record" className="space-y-4">
      <div className="rounded-[var(--fp-radius-lg)] bg-[var(--fp-accent)] p-5 text-[var(--fp-on-accent)] shadow-fp sm:p-6">
        <p className="text-base">{t("track.recWonHint", { won: record.wins, settled: record.settled })}</p>
        <ul className="mt-3 space-y-4">
          <RateBar look="won" label={t("track.recWon")} value={record.hitRate} />
          <RateBar look="needed" label={t("track.recNeeded")} value={record.breakEvenRate} />
          <RateBar look="estimated" label={t("track.promised")} value={record.promisedRate} />
        </ul>
        {record.roi != null && (
          <p className="mt-5 text-lg font-bold leading-snug" data-testid="record-money">
            {t(record.pnlUnits < 0 ? "track.moneyLost" : "track.moneyWon", {
              stake: EXAMPLE_STAKE,
              result: money(Math.abs(record.pnlUnits) * EXAMPLE_STAKE),
              total: money(record.settled * EXAMPLE_STAKE),
              roi: fmtSignedPct(record.roi)
            })}
          </p>
        )}
      </div>

      <div className="space-y-1.5 text-sm leading-relaxed text-[var(--fp-text-muted)]">
        <p>{t("track.recSub")}</p>
        {record.roiCi95 != null && <p>{t("track.recCi", { ci: record.roiCi95.toFixed(1) })}</p>}
        {record.gaps.map((gap) => (
          <p key={gap.from} data-testid="record-gap">
            {t("track.gap", { from: day(gap.from), to: day(gap.to) })}
          </p>
        ))}
        {!compact && excluded > 0 && <p>{t("track.excluded", { n: excluded })}</p>}
      </div>

      {!compact && record.byFamily.length > 0 && (
        <section aria-labelledby="record-families">
          <h2 id="record-families" className="font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">
            {t("track.familyTitle")}
          </h2>
          <ul className="mt-2 divide-y divide-[var(--fp-border)] rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] px-4 shadow-fp-sm">
            {record.byFamily.map((f) => (
              <li key={f.family} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3" data-family={f.family}>
                <div className="min-w-0">
                  <p className="text-base font-bold text-[var(--fp-text)]">{familyLabel(f.family)}</p>
                  <p className="text-sm tabular-nums text-[var(--fp-text-muted)]">
                    {t("track.familyLine", { won: f.wins, settled: f.settled, rate: fmtPct(f.hitRate), needed: fmtPct(f.breakEvenRate) })}
                  </p>
                  {f.settled < MIN_FAMILY_SAMPLE && <p className="text-sm text-[var(--fp-text-muted)]">{t("track.familySmall")}</p>}
                </div>
                <p className="text-right">
                  <span
                    className={`font-display text-xl font-extrabold tabular-nums ${
                      TONE_CLASS[f.settled >= MIN_FAMILY_SAMPLE ? roiTone(f.roi) : "neutral"]
                    }`}
                  >
                    {fmtSignedPct(f.roi)}
                  </span>
                  <span className="block text-sm text-[var(--fp-text-muted)]">{t("track.roi")}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
