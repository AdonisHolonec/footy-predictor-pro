/** Settings: how the app looks, what it shows, your data and help. */

import { Link } from "react-router-dom";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import SectionHeader from "../../design-system/SectionHeader";
import SegmentedControl from "../../design-system/SegmentedControl";
import { UI_THEMES } from "../../design-system/theme";
import Card from "../../design-system/Card";
import SupportEntry from "../../components/support/SupportEntry";
import type { useUiPrefs } from "../../hooks/useUiPrefs";

type UiPrefs = ReturnType<typeof useUiPrefs>;

type SettingsViewProps = {
  prefs: UiPrefs["prefs"];
  updateFilters: UiPrefs["updateFilters"];
  setTheme: UiPrefs["setTheme"];
  /** Opens the favourite-leagues drawer. */
  onOpenLeagues: () => void;
  downloadPersonalDataExport: () => void;
  exportBusy: boolean;
  /** Raised with an i18n key when a support or feedback submission succeeds. */
  onSupportSubmitted?: (messageKey: string) => void;
};

export default function SettingsView({
  prefs,
  updateFilters,
  setTheme,
  onOpenLeagues,
  downloadPersonalDataExport,
  exportBusy,
  onSupportSubmitted
}: SettingsViewProps) {
  const { t, locale, setLocale } = useLocale();
  // Only these two still narrow the match list, and nothing in the app sets them
  // any more: the way out is offered to the accounts that carry one from before.
  const hasOldFilter = prefs.minEv > 0 || prefs.preferredMarkets.length > 0;
  const groupTitle = "text-base font-semibold text-[var(--fp-text)]";

  return (
    <section className="space-y-6">
      <header>
        <SectionHeader as="h1" size="page" title={t("dash.settingsTitle")} />
      </header>

      <Card className="space-y-5" data-testid="account-preferences">
        <div className="space-y-2">
          <h2 className={groupTitle}>{t("dash.appearance")}</h2>
          <SegmentedControl
            mode="toggle"
            size="touch"
            aria-label={t("dash.appearance")}
            optionClassName="px-2.5 text-base"
            options={UI_THEMES.map((theme) => ({ value: theme, label: t(`dash.theme.${theme}`) }))}
            value={prefs.theme}
            onChange={setTheme}
          />
        </div>
        <div className="space-y-2">
          <h2 className={groupTitle}>{t("dash.language")}</h2>
          <SegmentedControl
            mode="toggle"
            size="touch"
            aria-label={t("dash.language")}
            optionClassName="px-4 text-base"
            options={[
              { value: "ro" as const, label: "Română" },
              { value: "en" as const, label: "English" }
            ]}
            value={locale}
            onChange={setLocale}
          />
        </div>
        <div className="space-y-2">
          <h2 className={groupTitle}>{t("dash.yourLeagues")}</h2>
          <Button variant="secondary" onClick={onOpenLeagues}>
            {t("shell.filterLeagues")}
          </Button>
        </div>
        {hasOldFilter && (
          <div className="space-y-2" data-testid="old-filter">
            <h2 className={groupTitle}>{t("dash.savedFilters")}</h2>
            <p className="text-base text-[var(--fp-text-muted)]">{t("dash.savedFiltersSub")}</p>
            <Button variant="secondary" onClick={() => updateFilters({ minEv: 0, preferredMarkets: [] })}>
              {t("dash.resetFilters")}
            </Button>
          </div>
        )}
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span className="min-w-0">
            <span className={`block ${groupTitle}`}>{t("account.modelInternals")}</span>
            <span className="block text-sm text-[var(--fp-text-muted)]">{t("account.modelInternalsSub")}</span>
          </span>
          <input
            type="checkbox"
            data-testid="model-internals-toggle"
            checked={prefs.showModelInternals}
            onChange={(e) => updateFilters({ showModelInternals: e.target.checked })}
            className="h-6 w-6 shrink-0 accent-[var(--fp-accent)]"
          />
        </label>
      </Card>

      {/* One component, mounted by both authenticated trees — see SupportEntry. */}
      <SupportEntry onSubmitted={onSupportSubmitted} />

      <Card className="space-y-3">
        <SectionHeader as="h2" size="section" title={t("dash.gdprTitle")} description={t("dash.gdprSub")} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button variant="secondary" loading={exportBusy} onClick={() => void downloadPersonalDataExport()}>
            {t("dash.downloadExport")}
          </Button>
          <Link to="/privacy" className="inline-flex min-h-11 items-center text-base font-semibold text-[var(--fp-accent)] underline underline-offset-4">
            {t("dash.readPrivacy")}
          </Link>
        </div>
      </Card>
    </section>
  );
}
