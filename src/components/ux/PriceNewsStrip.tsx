import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { formatRecommendedPick } from "../../utils/formatRecommendation";
import type { PriceNews } from "../../utils/todayDeck";

const BOX = "block w-full rounded-[var(--fp-radius-lg)] bg-[var(--fp-highlight)] px-4 py-3 text-left text-[var(--fp-on-highlight)]";

/** The day's price verdict in one place: the pick worth its odds, or a plain "none". */
export default function PriceNewsStrip({ news, onOpen }: { news: PriceNews; onOpen: (row: PredictionRow) => void }) {
  const { t } = useLocale();
  if (news.status === "none") {
    return (
      <div className={BOX} data-testid="price-news" data-status="none">
        <p className="text-lg font-bold leading-tight">{t("dash.priceNoneTitle")}</p>
        <p className="mt-0.5 text-sm leading-snug">{t("dash.priceNoneBody")}</p>
      </div>
    );
  }
  const { row, odd, minOdd } = news;
  const pick = formatRecommendedPick(row.recommended?.pick, row.recommended?.family, t, row.recommended);
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className={`${BOX} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]`}
      data-testid="price-news"
      data-status="found"
    >
      <span className="block text-lg font-bold leading-tight">{t("dash.priceFoundTitle", { pick: pick.label })}</span>
      <span className="mt-0.5 block text-sm leading-snug">
        {row.teams.home} – {row.teams.away}: {t("dash.notifValueBody", { odd: odd.toFixed(2), min: minOdd.toFixed(2) })}
      </span>
    </button>
  );
}
