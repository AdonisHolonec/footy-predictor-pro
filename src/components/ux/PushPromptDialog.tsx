import Button from "../../design-system/Button";
import Dialog from "../../design-system/Dialog";
import { useLocale } from "../../context/LocaleContext";
import type { PushErrorCode, PushStatus } from "../../services/pushService";
import { PUSH_ERROR_KEY } from "./pushCopy";

/**
 * Arrival prompt: what push notifications bring, and one tap to turn them on.
 *
 * On an iPhone in Safari push cannot be enabled at all until the app is added
 * to the Home Screen, so that state explains the step instead of offering a
 * button that could only fail. Every close path (X, Escape, backdrop, "Later")
 * is a snooze; while enabling is in flight the Dialog refuses them.
 */
type Props = {
  open: boolean;
  status: PushStatus | "loading";
  busy: boolean;
  error: PushErrorCode | null;
  onEnable: () => void;
  onLater: () => void;
};

const BENEFITS = [
  "account.push.prompt.benefitTickets",
  "account.push.prompt.benefitWins",
  "account.push.prompt.benefitDigest"
] as const;

export default function PushPromptDialog({ open, status, busy, error, onEnable, onLater }: Props) {
  const { t } = useLocale();
  const needsInstall = status === "ios-install";

  return (
    <Dialog open={open} onClose={onLater} title={t("account.push.prompt.title")} size="sm" presentation="sheet" busy={busy}>
      <div className="space-y-4" data-testid="push-prompt">
        <p className="text-[length:var(--fp-body)] leading-relaxed text-[var(--fp-text)]">{t("account.push.prompt.intro")}</p>
        <ul className="space-y-2.5">
          {BENEFITS.map((key) => (
            <li key={key} className="flex items-start gap-2.5 text-base leading-snug text-[var(--fp-text)]">
              <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fp-accent)]" />
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>

        {needsInstall ? (
          <p className="rounded-[var(--fp-radius)] bg-[var(--fp-bg-muted)] p-3 text-base text-[var(--fp-text)]">{t("account.push.iosInstall")}</p>
        ) : (
          <p className="text-sm text-[var(--fp-text-muted)]">{t("account.push.prompt.footnote")}</p>
        )}

        {error ? (
          <p role="alert" className="text-sm font-medium text-[var(--fp-danger)]">
            {t(PUSH_ERROR_KEY[error])}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {needsInstall ? (
            <Button variant="primary" onClick={onLater}>
              {t("account.push.prompt.gotIt")}
            </Button>
          ) : (
            <>
              <Button variant="primary" loading={busy} disabled={busy} onClick={onEnable} data-testid="push-prompt-enable">
                {t("account.push.prompt.enable")}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={onLater}>
                {t("account.push.prompt.later")}
              </Button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
