import { useEffect, useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import { useAppUpdate } from "../../hooks/useAppUpdate";
import { WHATS_NEW, type WhatsNewEntry } from "../../whatsNew";
import NewsCard from "./NewsCard";

const SEEN_KEY = "footy:whats-new";
/** After this it is not news any more. */
const NEWS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The entry to show, if any: the newest one, while it is news, once per device. An account
 * made that day or later gets none, because for a new person everything is new.
 */
export function entryToShow(accountCreatedAt: string | undefined, now = Date.now(), entries: WhatsNewEntry[] = WHATS_NEW): WhatsNewEntry | null {
  const [entry] = entries;
  if (!entry || !accountCreatedAt || accountCreatedAt.slice(0, 10) >= entry.date) return null;
  if (now - Date.parse(entry.date) > NEWS_DAYS * DAY_MS) return null;
  try {
    return (localStorage.getItem(SEEN_KEY) ?? "") < entry.date ? entry : null;
  } catch {
    return null; // It could not be remembered, so it would come back at every start.
  }
}

function WhatsNew({ entry, onClose }: { entry: WhatsNewEntry; onClose: () => void }) {
  const { t, locale } = useLocale();
  // Seen once it has been on screen, closed or not.
  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, entry.date);
    } catch {
      /* see entryToShow */
    }
  }, [entry]);
  return (
    <NewsCard data-testid="whats-new" title={t("news.whatsNew")} closeLabel={t("news.close")} onClose={onClose} action={<Button onClick={onClose}>{t("news.gotIt")}</Button>}>
      <ul className="m-0 mt-1 list-none space-y-2 p-0">
        {entry.lines[locale].map((line) => (
          <li key={line} className="flex gap-2.5">
            <span aria-hidden className="mt-[0.5em] h-2 w-2 shrink-0 rounded-full bg-[var(--fp-accent)]" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </NewsCard>
  );
}

/** "A new version is ready", with the button that loads it. */
export function UpdateCard() {
  const { t } = useLocale();
  const { ready, update, later } = useAppUpdate();
  const [loading, setLoading] = useState(false);
  if (!ready) return null;
  return (
    <div role="status">
      <NewsCard
        data-testid="app-update"
        title={t("news.updateTitle")}
        closeLabel={t("news.updateLater")}
        onClose={later}
        action={
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              update();
            }}
          >
            {t("news.update")}
          </Button>
        }
      >
        <p className="m-0 mt-1">{t("news.updateBody")}</p>
      </NewsCard>
    </div>
  );
}

/** Above every page of the app: a newer version to load, and after loading it, what changed. */
export default function AppNews({ accountCreatedAt }: { accountCreatedAt?: string }) {
  const [closed, setClosed] = useState(false);
  // Decided once an account is known and kept: marking it seen must not take it off the screen.
  const [entry, setEntry] = useState<WhatsNewEntry | null>(null);
  useEffect(() => {
    setEntry((shown) => shown ?? entryToShow(accountCreatedAt));
  }, [accountCreatedAt]);
  return (
    <>
      <UpdateCard />
      {entry && !closed && <WhatsNew entry={entry} onClose={() => setClosed(true)} />}
    </>
  );
}
