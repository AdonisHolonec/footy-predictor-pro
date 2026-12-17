/**
 * StakePolicyLine — the stake-policy row of the model audit (MatchModal). Stage09 writes
 * modelMeta.stakeBucket (the confidence bucket of applyStakePolicyV2: elite / high /
 * medium / guarded / low) and modelMeta.stakeCap (the dynamic cap, % of bankroll).
 * A bucket the dictionary does not know (legacy rows stored numbers) is shown as-is.
 */
import type { TranslateFn } from "../../i18n";

type StakePolicyLineProps = {
  bucket: string | number | null | undefined;
  cap?: number | null;
  tr: TranslateFn;
};

export default function StakePolicyLine({ bucket, cap, tr }: StakePolicyLineProps) {
  if (bucket == null || bucket === "") return null;
  const raw = String(bucket);
  const key = `match.stakeBucketNames.${raw}`;
  const named = tr(key);
  const bucketLabel = named === key ? raw : named;
  const capLabel = cap != null && Number.isFinite(Number(cap)) ? ` · ${tr("match.stakeCap", { cap: Number(cap) })}` : "";
  return (
    <p className="font-mono tabular-nums">
      {tr("match.stakeBucket", { bucket: bucketLabel })}
      {capLabel}
    </p>
  );
}
