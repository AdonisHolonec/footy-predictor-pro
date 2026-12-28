import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import IconButton from "../../design-system/IconButton";

const seenKey = (userId: string) => `footy:bonus-seen:${userId}`;

/** Storage can be blocked: then the card simply comes back at the next visit. */
function readSeen(userId: string): string | null {
  try {
    return localStorage.getItem(seenKey(userId));
  } catch {
    return null;
  }
}

/**
 * Today, for someone who has just been given free Ultra days: what they have and until when.
 * Shown until closed, and again only if the end moves (more days were given).
 */
export default function BonusWelcome({ userId, until }: { userId: string; until: string }) {
  const { t, locale } = useLocale();
  const [seen, setSeen] = useState(() => readSeen(userId));
  if (seen === until) return null;

  const date = new Date(until).toLocaleDateString(locale === "ro" ? "ro-RO" : "en-GB", { day: "numeric", month: "long" }).replace(" ", "\u00a0");
  const close = () => {
    setSeen(until);
    try {
      localStorage.setItem(seenKey(userId), until);
    } catch {
      /* see readSeen */
    }
  };

  return (
    <section
      data-testid="bonus-welcome"
      className="flex items-start gap-3 rounded-[var(--fp-radius-lg)] bg-[var(--fp-accent-text)] py-3 pl-4 pr-2 text-[var(--fp-on-accent)]"
    >
      <div className="min-w-0 flex-1 py-1">
        <h2 className="font-display text-xl font-extrabold leading-tight">{t("dash.bonusTitle", { date })}</h2>
        <p className="mt-1 text-base leading-snug">{t("dash.bonusBody")}</p>
      </div>
      <IconButton aria-label={t("dash.bonusClose")} variant="ghost" shape="round" onClick={close} className="shrink-0 !text-[var(--fp-on-accent)]">
        <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="m3.5 3.5 9 9m0-9-9 9" />
        </svg>
      </IconButton>
    </section>
  );
}
