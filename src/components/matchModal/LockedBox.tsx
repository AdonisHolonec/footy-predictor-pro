import Button from "../../design-system/Button";
import { useLocale } from "../../context/LocaleContext";

/** What the plan leaves out here, and the one way to get it. */
export default function LockedBox({ text, onUnlock, slot }: { text: string; onUnlock: () => void; slot?: string }) {
  const { t } = useLocale();
  return (
    <div data-slot={slot} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--fp-radius)] bg-[var(--fp-bg-muted)] p-4">
      <p className="min-w-0 flex-1 basis-48 text-base leading-snug text-[var(--fp-text)]">{text}</p>
      <Button onClick={onUnlock}>{t("card.unlock")}</Button>
    </div>
  );
}
