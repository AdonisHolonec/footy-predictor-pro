import { Link } from "react-router-dom";
import { useLocale } from "../context/LocaleContext";
import { useAuth } from "../hooks/useAuth";

export const ON_DARK_LINK =
  "inline-flex min-h-[var(--fp-touch)] items-center text-white underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** The bar of the pages open to everyone: brand, language, the way in. Sits on the navy ground. */
export default function PublicHeader() {
  const { t, locale, setLocale } = useLocale();
  const { user } = useAuth();
  return (
    <header className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-5">
      <Link to="/" className="font-display text-xl font-extrabold tracking-tight">
        {t("landing.brand")}
      </Link>
      <div className="flex items-center gap-5 text-base font-semibold">
        <button
          type="button"
          onClick={() => setLocale(locale === "ro" ? "en" : "ro")}
          aria-label={`${t("shell.switchLang")}: ${t(locale === "ro" ? "shell.langEn" : "shell.langRo")}`}
          className={ON_DARK_LINK}
        >
          {t(locale === "ro" ? "shell.langEn" : "shell.langRo")}
        </button>
        <Link to={user ? "/workspace" : "/login"} className={ON_DARK_LINK}>
          {user ? t("landing.openApp") : t("landing.login")}
        </Link>
      </div>
    </header>
  );
}
