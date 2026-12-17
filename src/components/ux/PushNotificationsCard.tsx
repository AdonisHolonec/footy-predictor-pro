import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import Card from "../../design-system/Card";
import SectionHeader from "../../design-system/SectionHeader";
import { usePushNotifications } from "../../hooks/usePushNotifications";
import type { PushErrorCode } from "../../services/pushService";

/**
 * Push notifications for THIS device (each browser subscribes on its own).
 * States the browser cannot change from here — unsupported, iOS outside the
 * Home Screen app, blocked by the user — are explained instead of offering a
 * button that could only fail.
 */

const ERROR_KEY: Record<PushErrorCode, string> = {
  unsupported: "account.push.unsupported",
  denied: "account.push.denied",
  unconfigured: "account.push.unconfigured",
  rate_limited: "account.push.errorRateLimited",
  server: "account.push.errorServer"
};

const NOTICE_KEY = {
  unsupported: "account.push.unsupported",
  "ios-install": "account.push.iosInstall",
  denied: "account.push.denied",
  unconfigured: "account.push.unconfigured"
} as const;

export default function PushNotificationsCard({ userId }: { userId: string | null }) {
  const { t } = useLocale();
  const { status, busy, error, testResult, enable, disable, test } = usePushNotifications(userId);

  const notice = status in NOTICE_KEY ? NOTICE_KEY[status as keyof typeof NOTICE_KEY] : null;
  const actionable = status === "on" || status === "off";
  // A denied enable already flips the status to "denied"; don't say it twice.
  const errorText = error && !(error === "denied" && status === "denied") ? t(ERROR_KEY[error]) : null;
  const testText =
    testResult === null
      ? null
      : testResult.sent === 0
        ? t("account.push.testNone")
        : testResult.sent === 1
          ? t("account.push.testSentOne")
          : t("account.push.testSent", { n: testResult.sent });

  return (
    <Card className="space-y-3" data-testid="push-notifications">
      <SectionHeader as="h2" size="section" title={t("account.push.title")} />
      <p className="text-sm text-[var(--fp-text-muted)]">{t("account.push.description")}</p>

      {notice && <p className="text-sm text-[var(--fp-text)]">{t(notice)}</p>}

      {actionable && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--fp-text)]">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-full ${status === "on" ? "bg-[var(--fp-accent)]" : "bg-[var(--fp-text-muted)]"}`}
            />
            {status === "on" ? t("account.push.statusOn") : t("account.push.statusOff")}
          </span>
          <div className="flex flex-wrap gap-2">
            {status === "on" && (
              <Button size="sm" variant="secondary" onClick={() => void test()} disabled={busy} className="touch-target">
                {t("account.push.test")}
              </Button>
            )}
            <Button
              size="sm"
              variant={status === "on" ? "secondary" : "primary"}
              onClick={() => void (status === "on" ? disable() : enable())}
              disabled={busy}
              className="touch-target"
            >
              {status === "on" ? t("account.push.disable") : t("account.push.enable")}
            </Button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="text-sm">
        {errorText && <p className="text-[var(--fp-danger)]">{errorText}</p>}
        {testText && <p className="text-[var(--fp-text-muted)]">{testText}</p>}
      </div>
    </Card>
  );
}
