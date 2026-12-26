import Skeleton from "../../design-system/Skeleton";

/** The shape of the match list while it loads. */
export default function MatchListSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)]" aria-hidden data-testid="match-list-skeleton">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="flex h-[92px] items-center gap-3 border-b border-[var(--fp-border)] px-3 last:border-b-0">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-6 flex-1" />
          <Skeleton className="h-8 w-8" />
        </div>
      ))}
    </div>
  );
}
