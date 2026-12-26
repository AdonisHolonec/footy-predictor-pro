/**
 * TeamSnapshotCard: a side's place in the table and its recent results.
 */

import { useLocale } from "../../context/LocaleContext";
import { localForm } from "../../i18n/reasonText";
import type { TeamStandingsFormSnapshot } from "../../types";

export default function TeamSnapshotCard({
  title,
  snap
}: {
  title: string;
  snap?: TeamStandingsFormSnapshot | null;
}) {
  const { t } = useLocale();
  if (!snap) {
    return (
      <div className="rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3 text-center shadow-fp-sm">
        <div className="text-base font-bold text-[var(--fp-text)]">{title}</div>
        <p className="mt-1.5 text-sm text-[var(--fp-text-muted)]">{t("match.noStandings")}</p>
      </div>
    );
  }
  return (
    <div className="rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3 shadow-fp-sm">
      <div className="mb-1.5 text-base font-bold text-[var(--fp-text)]">{title}</div>
      <div className="space-y-0.5 text-sm tabular-nums text-[var(--fp-text-muted)]">
        {snap.rank != null && (
          <p>
            <span className="font-bold text-[var(--fp-text)]">{t("match.snapRank", { n: snap.rank })}</span>
            {snap.points != null && `, ${t("match.snapPoints", { n: snap.points })}`}
          </p>
        )}
        {snap.played != null && <p>{t("match.snapPlayed", { n: snap.played })}</p>}
        {snap.goalsFor != null && snap.goalsAgainst != null && (
          <p>{t("match.snapGoals", { f: snap.goalsFor, a: snap.goalsAgainst })}</p>
        )}
      </div>
      {snap.form ? (
        <div className="mt-2">
          <div className="mb-1 text-sm text-[var(--fp-text-muted)]">{t("match.lastMatches")}</div>
          <div className="flex flex-wrap gap-1">
            {snap.form.split("").map((ch, i) => (
              <span
                key={`${ch}-${i}`}
                className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border text-sm font-bold ${
                  ch === "W"
                    ? "border-fp-success/40 bg-fp-success/15 text-[var(--fp-success)]"
                    : ch === "L"
                      ? "border-fp-danger/40 bg-fp-danger/15 text-[var(--fp-danger)]"
                      : "border-[var(--fp-border)] bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]"
                }`}
              >
                {localForm(ch, t)}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

