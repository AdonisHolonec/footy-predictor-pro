import { useLocale } from "../../context/LocaleContext";
import { usePresence } from "../../hooks/usePresence";
import { initialOf } from "../../utils/emailInitial";
import OnlineFaces from "./OnlineFaces";

/**
 * The faces of a few people and "25 online", or "👁️ 74 vizite azi" when nobody else is here.
 *
 * ONE COMPONENT, TWO PLACEMENTS. The mobile app bar and the desktop toolbar show
 * the same fact at different sizes, so this takes a `variant` rather than being
 * duplicated — the second copy is where the two would drift apart.
 *
 * NO LAYOUT JUMP. The two states have very different text lengths, and this sits
 * next to the logo on mobile, so the box reserves a minimum width. Without it the
 * header would twitch every time the last person leaves.
 *
 * NOTHING IS SHOWN UNTIL SOMETHING IS KNOWN. `stats === null` renders null, not a
 * zero: "0 online" is a real, meaningful reading and must never be how "we have
 * not loaded yet" or "the request failed" looks.
 */

export type ActivityIndicatorProps = {
  userId: string | null | undefined;
  /** The reader's own address, for the initial on their face. */
  email?: string | null;
  /** `compact` = mobile app bar; `toolbar` = desktop controls row. */
  variant?: "compact" | "toolbar";
  className?: string;
};

export default function ActivityIndicator({
  userId,
  email,
  variant = "compact",
  className = ""
}: ActivityIndicatorProps) {
  const { t } = useLocale();
  const { stats } = usePresence(userId);

  if (!stats) return null;

  const isLive = stats.onlineCount > 0;
  const faces = isLive ? stats.faces : [];
  const value = isLive ? stats.onlineCount : stats.accessesToday;
  /*
    "azi" alone read as a mystery number, so the visible text says what is counted.
    The full wording is the accessible name.
  */
  const text = t(isLive ? "presence.online" : "presence.today");
  const label = `${value} ${t(isLive ? "presence.online" : "presence.todayFull")}`;

  const compact = variant === "compact";

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      title={label}
      data-testid="activity-indicator"
      data-state={isLive ? "online" : "accesses"}
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border tabular-nums",
        "border-[var(--fp-border)] bg-[var(--fp-bg-muted)]",
        isLive ? "text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]",
        /*
          RESERVED WIDTH, NOT CONTENT WIDTH: wide enough for the longer state, so
          swapping between the two moves nothing beside it.
        */
        compact
          ? "min-w-[7rem] justify-center py-0.5 text-sm font-semibold"
          : "min-w-[7rem] justify-center py-1 text-sm font-semibold",
        faces.length ? "pl-1 pr-3" : compact ? "px-2" : "px-2.5",
        className
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {faces.length ? <OnlineFaces faces={faces} initial={initialOf(email)} /> : <span aria-hidden="true">{isLive ? "🟢" : "👁️"}</span>}
      <span>{value}</span>
      <span>{text}</span>
    </span>
  );
}
