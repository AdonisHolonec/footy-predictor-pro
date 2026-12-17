import { useEffect } from "react";
import { useLocale } from "../context/LocaleContext";
import { trackEvent } from "../services/productEvents";
import { PredictionRow } from "../types";

type ValueEngineData = NonNullable<PredictionRow["valueEngine"]>;
type MarketRow = NonNullable<ValueEngineData["markets"]>[number];

type ValueCardProps = {
  engine: ValueEngineData;
  bookmaker?: string;
  /** Compact strip for MatchCard; default is the full MatchModal card. */
  compact?: boolean;
  className?: string;
};

const SIGNAL_STYLES: Record<
  NonNullable<ValueEngineData["signal"]>,
  { border: string; bg: string; text: string; labelKey: string; badge: string }
> = {
  positive: {
    border: "border-fp-success/40",
    bg: "bg-fp-success/10",
    text: "text-[var(--fp-success)]",
    labelKey: "panels.positiveEv",
    badge: "border-fp-success/40 bg-fp-success/15 text-[var(--fp-success)]"
  },
  neutral: {
    border: "border-fp-warning/40",
    bg: "bg-fp-warning/10",
    text: "text-[var(--fp-warning)]",
    labelKey: "panels.neutral",
    badge: "border-fp-warning/40 bg-fp-warning/15 text-[var(--fp-warning)]"
  },
  negative: {
    border: "border-fp-danger/40",
    bg: "bg-fp-danger/10",
    text: "text-[var(--fp-danger)]",
    labelKey: "panels.negativeEv",
    badge: "border-fp-danger/40 bg-fp-danger/15 text-[var(--fp-danger)]"
  }
};

function resolveSignal(engine: ValueEngineData): keyof typeof SIGNAL_STYLES {
  if (engine.signal === "positive" || engine.signal === "neutral" || engine.signal === "negative") {
    return engine.signal;
  }
  if (engine.negativeEV || (engine.expectedValue ?? 0) < 0) return "negative";
  if (engine.positiveEV && (engine.expectedValue ?? 0) >= 1.25) return "positive";
  return "neutral";
}

function formatEv(ev: number | undefined): string {
  const n = Number(ev) || 0;
  if (n > 0) return `+${n.toFixed(2)}%`;
  return `${n.toFixed(2)}%`;
}

/**
 * Tier masking (server-utils/valueEngineTierMask.js) removes kellyPct for FREE and
 * expectedValue + kellyPct for PREMIUM. An absent field is not a measured 0: it is
 * not drawn at all, rather than coerced to "0.00%".
 */
function isPresent(n: number | null | undefined): n is number {
  return n != null && Number.isFinite(Number(n));
}

/**
 * ValueEngine.buildExplanation writes "Kelly <raw>% · …" (pre-policy). Name it as raw
 * Kelly so it is not read as the recommended stake shown above it.
 */
function relabelRawKelly(line: string, rawLabel: string): string {
  return line.startsWith("Kelly ") ? `${rawLabel} ${line.slice("Kelly ".length)}` : line;
}

function marketSignal(m: MarketRow): keyof typeof SIGNAL_STYLES {
  if (m.signal === "positive" || m.signal === "neutral" || m.signal === "negative") return m.signal;
  if (m.negativeEV || (m.expectedValue ?? 0) < 0) return "negative";
  if (m.positiveEV) return "positive";
  return "neutral";
}

/**
 * Value Card — professional Value Betting Engine readout.
 *
 * Green = Positive EV · Yellow = Neutral · Red = Negative EV
 * Negative EV is never presented as a recommended bet.
 * Best market is highlighted across 1X2 / DC / BTTS / O/U / Corners / Cards.
 */
export default function ValueCard({ engine, bookmaker, compact = false, className = "" }: ValueCardProps) {
  const { t } = useLocale();
  // The full panel only (the compact variant sits in lists and would count scrolls).
  useEffect(() => {
    if (!compact) trackEvent("value_engine_view");
  }, [compact]);
  const signal = resolveSignal(engine);
  const tone = SIGNAL_STYLES[signal];
  const toneLabel = t(tone.labelKey);
  const hasEv = isPresent(engine.expectedValue);
  const hasKelly = isPresent(engine.kellyPct);
  const ev = hasEv ? Number(engine.expectedValue) : 0;
  const kelly = hasKelly ? Number(engine.kellyPct) : 0;
  // Without an EV figure the engine's own positiveEV flag is the evidence.
  const recommendable = Boolean(
    engine.recommendable && engine.detected && !engine.negativeEV && (hasEv ? ev > 0 : engine.positiveEV)
  );
  const score = Math.round(Number(engine.valueScore) || 0);
  // applyValueEngine replaces the top-level kellyPct with the post-policy stake only
  // for a detected value bet; otherwise it is still the display market's raw Kelly.
  const isPolicyStake = Boolean(engine.detected);
  const kellyLabel = isPolicyStake ? t("panels.kelly") : t("panels.colKelly");
  const selection = engine.bestMarket?.type || engine.type || "—";
  const family = engine.bestMarket?.family || engine.family || "";
  const markets = Array.isArray(engine.markets) ? engine.markets : [];
  const showEvColumn = markets.some((m) => isPresent(m.expectedValue));
  const showKellyColumn = markets.some((m) => isPresent(m.kellyPct));
  const ranked = [...markets].sort(
    (a, b) => (Number(b.valueScore) || 0) - (Number(a.valueScore) || 0) || (Number(b.expectedValue) || 0) - (Number(a.expectedValue) || 0)
  );

  if (compact) {
    return (
      <div
        className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${tone.badge} ${className}`}
        title={[
          hasEv ? `EV ${formatEv(ev)}` : null,
          hasKelly ? `${kellyLabel} ${kelly}%` : null,
          `Score ${score}`,
          selection,
          toneLabel
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {hasEv ? (
          <>
            <span className={tone.text}>EV</span>
            <span className="tabular-nums">{formatEv(ev)}</span>
          </>
        ) : (
          <span className={tone.text}>{toneLabel}</span>
        )}
        {recommendable && selection !== "—" ? (
          <span className="truncate opacity-90">· {selection}</span>
        ) : null}
        {!recommendable && signal === "negative" ? <span className="opacity-80">· {t("panels.skip")}</span> : null}
      </div>
    );
  }

  return (
    <section
      className={`rounded-[var(--fp-radius)] border bg-[var(--fp-bg-card)] p-3 shadow-fp-sm ${tone.border} ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fp-border)] pb-2">
        <div>
          <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fp-accent)]">{t("panels.valueEngine")}</h3>
          <p className="mt-0.5 text-xs font-medium text-[var(--fp-text-muted)]">{t("panels.valueEngineSub")}</p>
          {bookmaker ? (
            <p className="mt-0.5 text-xs font-medium text-[var(--fp-text-muted)]">
              {t("panels.operator", { bookmaker })}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tone.badge}`}>
            {toneLabel}
          </div>
          {recommendable ? (
            <div className="rounded-md border border-fp-success/45 bg-fp-success/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--fp-success)]">
              {t("panels.bestMarket")} · {family ? `${family} · ` : ""}
              {selection}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {hasEv ? <Metric label={t("panels.expectedValue")} value={formatEv(ev)} tone={tone.text} /> : null}
        {hasKelly ? (
          <Metric
            label={kellyLabel}
            value={`${kelly.toFixed(2)}%`}
            tone="text-[var(--fp-text)]"
            hint={isPolicyStake ? t("panels.kellyHint") : undefined}
          />
        ) : null}
        <Metric label={t("panels.valueScore")} value={`${score}`} tone="text-[var(--fp-text)]" />
        <Metric label={t("panels.selection")} value={selection} tone="text-[var(--fp-text)]" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <Flag
          active={Boolean(engine.positiveEV)}
          label={t("panels.positiveEv")}
          activeClass="border-fp-success/35 bg-fp-success/15 text-[var(--fp-success)]"
        />
        <Flag
          active={signal === "neutral"}
          label={t("panels.neutral")}
          activeClass="border-fp-warning/35 bg-fp-warning/15 text-[var(--fp-warning)]"
        />
        <Flag
          active={Boolean(engine.negativeEV)}
          label={t("panels.negativeEv")}
          activeClass="border-fp-danger/35 bg-fp-danger/15 text-[var(--fp-danger)]"
        />
        <Flag
          active={recommendable}
          label={recommendable ? t("panels.recommendable") : t("panels.notRecommended")}
          activeClass="border-fp-success/35 bg-fp-success/15 text-[var(--fp-success)]"
          inactiveClass="border-[var(--fp-border)] bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]"
        />
      </div>

      {engine.negativeEV || ev < 0 ? (
        <p className="mt-3 rounded-lg border border-fp-danger/30 bg-fp-danger/10 px-3 py-2 text-xs font-semibold text-[var(--fp-danger)]">
          {t("panels.negativeEvWarn")}
        </p>
      ) : null}

      {!recommendable && !engine.negativeEV && ev >= 0 ? (
        <p className="mt-4 text-xs font-medium text-[var(--fp-text-muted)]">{t("panels.noValueRec")}</p>
      ) : null}

      {recommendable ? (
        <p className="mt-4 text-xs font-semibold text-[var(--fp-success)]">{t("panels.bestMarketGuide")}</p>
      ) : null}

      {ranked.length > 0 ? (
        <div className="mt-4 overflow-x-auto rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-muted)]">
          <table className="w-full min-w-[420px] border-collapse text-left text-[10px]">
            <thead>
              <tr className="border-b border-[var(--fp-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
                <th className="px-2.5 py-2">{t("panels.colMarket")}</th>
                <th className="px-2.5 py-2">{t("panels.colFamily")}</th>
                {showEvColumn ? <th className="px-2.5 py-2 text-right">{t("panels.colEv")}</th> : null}
                {showKellyColumn ? <th className="px-2.5 py-2 text-right">{t("panels.colKelly")}</th> : null}
                <th className="px-2.5 py-2 text-right">{t("panels.colScore")}</th>
                <th className="px-2.5 py-2 text-right">{t("panels.colFlag")}</th>
              </tr>
            </thead>
            <tbody>
              {ranked.slice(0, 12).map((m, idx) => {
                const ms = marketSignal(m);
                const isBest = Boolean(m.bestMarket || (recommendable && m.type === selection && m.family === family));
                return (
                  <tr
                    key={`${m.family}-${m.type}-${idx}`}
                    className={`border-b border-[var(--fp-border)] last:border-0 ${
                      isBest ? "bg-fp-success/10" : "bg-[var(--fp-bg-card)]"
                    }`}
                  >
                    <td className="px-2.5 py-1.5 font-semibold text-[var(--fp-text)]">
                      {isBest ? <span className="mr-1 text-[var(--fp-success)]">★</span> : null}
                      {m.type || "—"}
                    </td>
                    <td className="px-2.5 py-1.5 text-[var(--fp-text-muted)]">{m.family || "—"}</td>
                    {showEvColumn ? (
                      <td className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${SIGNAL_STYLES[ms].text}`}>
                        {isPresent(m.expectedValue) ? formatEv(m.expectedValue) : "—"}
                      </td>
                    ) : null}
                    {showKellyColumn ? (
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-[var(--fp-text)]">
                        {isPresent(m.kellyPct) ? `${Number(m.kellyPct).toFixed(2)}%` : "—"}
                      </td>
                    ) : null}
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-[var(--fp-text)]">
                      {Math.round(Number(m.valueScore) || 0)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right">
                      <span className={`rounded border px-1 py-0.5 text-[10px] font-bold uppercase ${SIGNAL_STYLES[ms].badge}`}>
                        {m.negativeEV ? t("panels.flagNeg") : m.positiveEV ? t("panels.flagPos") : "—"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-[var(--fp-border)] px-2.5 py-1.5 text-[10px] font-medium text-[var(--fp-text-muted)]">
            {t("panels.supportedFamilies", {
              list: (engine.familiesSupported || ["1X2", "Double Chance", "BTTS", "Over/Under", "Corners", "Cards"]).join(
                " · "
              )
            })}
            {engine.positiveEvCount != null ? ` · +EV ${engine.positiveEvCount}` : ""}
            {engine.negativeEvCount != null ? ` · −EV ${engine.negativeEvCount}` : ""}
            {showKellyColumn ? <div className="mt-0.5">{t("panels.kellyRawNote")}</div> : null}
          </div>
        </div>
      ) : null}

      {Array.isArray(engine.explanation) && engine.explanation.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs font-medium text-[var(--fp-text-muted)]">
          {engine.explanation.slice(0, 3).map((line) => (
            <li key={line}>· {relabelRawKelly(line, t("panels.colKelly"))}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Metric({ label, value, tone, hint }: { label: string; value: string; tone: string; hint?: string }) {
  return (
    <div className="rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2.5 text-center">
      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${tone}`}>{value}</div>
      {hint ? <div className="mt-0.5 text-[10px] font-medium text-[var(--fp-text-muted)]">{hint}</div> : null}
    </div>
  );
}

function Flag({
  active,
  label,
  activeClass,
  inactiveClass = "border-[var(--fp-border)] bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]"
}: {
  active: boolean;
  label: string;
  activeClass: string;
  inactiveClass?: string;
}) {
  return (
    <div
      className={`rounded-lg border px-2 py-1.5 text-center font-mono text-[10px] uppercase tracking-wider ${
        active ? activeClass : inactiveClass
      }`}
    >
      {label}
    </div>
  );
}
