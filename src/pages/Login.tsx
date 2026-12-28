import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLocale } from "../context/LocaleContext";
import AuthLinkNotice from "../components/AuthLinkNotice";
import { useAuth } from "../hooks/useAuth";
import { readCapturedAuthHash } from "../utils/supabaseAuthHash";
import { authErrorMessageKey, isEmailNotConfirmedError, isResendCooldownError } from "../utils/authError";
import { isAuthTimeoutError } from "../utils/authTimeout";
import {
  capturePendingReferral,
  clearPendingReferral,
  normalizeReferralCode,
  readPendingReferral
} from "../utils/referralLink";
import { usePublicRecommendedRecord } from "../hooks/usePublicRecommendedRecord";
import { useSignupOffer } from "../hooks/useSignupOffer";
import { countOf } from "../utils/countWords";
import { fmtPct } from "../utils/trackRecordFormat";

export default function Login() {
  const { t } = useLocale();
  const { user, signup, login, sendPasswordResetEmail, updatePassword, resendConfirmationEmail, lastAuthEvent, error } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  /*
    Set only when Supabase says the password was RIGHT but the address is still
    unconfirmed. Anything else — wrong password, unknown user, rate limit — must
    not offer to send mail, so this stays false and the block renders as before.
  */
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [localError, setLocalError] = useState("");
  const record = usePublicRecommendedRecord();
  const offer = useSignupOffer();
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  /*
    THE OPTIONAL REFERRAL CODE, for a friend who sent the code rather than the
    link. It goes into the SAME pending referral the link goes into
    (referralLink.ts) and is claimed by the SAME post-login invitation — this
    form never talks to the referral endpoint, because attribution needs a
    signed-in user and this one does not exist yet.

    A code already captured from a link is shown here rather than hidden, so
    the user sees what is pending; typing a different one over it is an
    explicit replacement, never a silent one, and the helper text says so.
  */
  const [existingPending] = useState<string | null>(() => readPendingReferral()?.code ?? null);
  const [referralCode, setReferralCode] = useState<string>(existingPending ?? "");
  const [referralError, setReferralError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("mode") === "signup") {
      setMode("signup");
    }
  }, [searchParams]);

  useEffect(() => {
    const hashParams = readCapturedAuthHash();
    if (hashParams.type === "recovery" || lastAuthEvent === "PASSWORD_RECOVERY") {
      setMode("reset");
      setMessage(t("auth.recoveryPrompt"));
    }
    /*
      The signup-confirmed branch that used to live here is gone. It set a
      message on /login, but a confirmation lands on "/" (emailRedirectTo is the
      origin), and this page navigates to /workspace the moment a user appears —
      so it announced success where nobody was looking, and re-announced it on
      every later auth event because the snapshot it read never expires.
      AuthLinkNotice, mounted here AND on the landing page, now owns it through a
      latch that fires once per page load.
    */
  }, [lastAuthEvent, t]);

  /**
   * Explicit, never automatic: a failed login must not send mail on its own.
   * The address is the one already typed, so nothing is re-entered, and the
   * in-flight guard plus the disabled button block a double submit. Success
   * means the email was accepted for delivery — never that the account is
   * confirmed.
   */
  async function onResendConfirmation() {
    if (resending) return;
    const address = email.trim();
    if (!address) {
      setLocalError(t("auth.emailRequiredMsg"));
      return;
    }
    setResending(true);
    setResendNotice(null);
    setLocalError("");
    try {
      await resendConfirmationEmail(address);
      setResendNotice(t("auth.resendSentFromLogin"));
    } catch (resendError: unknown) {
      setResendNotice(null);
      setLocalError(
        isResendCooldownError(resendError)
          ? t("auth.resendCooldownMsg", { seconds: String(resendError.secondsRemaining) })
          : resendError instanceof Error
            ? resendError.message
            : t("auth.resendFailed")
      );
    } finally {
      setResending(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    navigate("/workspace", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redirect is keyed to user.id appearing; whole `user` identity (token refresh) must not re-fire navigation
  }, [user?.id, navigate]);

  /**
   * Store the typed code as the pending referral, or refuse the submit.
   *
   * Empty is fine: signup proceeds exactly as before. A valid code is stored
   * through the link's own capture path, which normalises it and never
   * overwrites an existing pending code — so an explicit replacement clears the
   * old one first. Storage failures are swallowed by those helpers; a referral
   * is never worth breaking account creation over. Nothing is claimed here.
   */
  function rememberReferralCode(): boolean {
    const raw = referralCode.trim();
    if (!raw) return true;
    const code = normalizeReferralCode(raw);
    if (!code) {
      setReferralError(t("auth.referralCodeInvalidMsg"));
      return false;
    }
    if (existingPending && existingPending !== code) clearPendingReferral();
    capturePendingReferral(`?ref=${encodeURIComponent(code)}`);
    return true;
  }

  const typedReferral = normalizeReferralCode(referralCode);
  const referralHintKey = !existingPending
    ? "auth.referralCodeHint"
    : typedReferral && typedReferral !== existingPending
      ? "auth.referralCodeReplaces"
      : "auth.referralCodeFromLink";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError("");
    setMessage("");
    setNeedsConfirmation(false);
    setResendNotice(null);
    if (mode !== "reset" && !email.trim()) {
      setLocalError(t("auth.emailRequiredMsg"));
      return;
    }
    if (mode === "signup" && !privacyAccepted) {
      setLocalError(t("auth.privacyRequiredMsg"));
      return;
    }
    if (mode === "signup" && !rememberReferralCode()) return;
    try {
      setSubmitting(true);
      if (mode === "login") {
        await login(email.trim(), password);
      } else if (mode === "signup") {
        await signup(email.trim(), password);
        setMessage(t("auth.signupSuccessMsg"));
      } else if (mode === "forgot") {
        await sendPasswordResetEmail(email.trim());
        setMessage(t("auth.resetSentMsg"));
      } else {
        if (password.length < 6) {
          setLocalError(t("auth.passwordTooShortMsg"));
          return;
        }
        if (password !== confirmPassword) {
          setLocalError(t("auth.passwordMismatchMsg"));
          return;
        }
        await updatePassword(password);
        setMessage(t("auth.passwordUpdatedMsg"));
        setMode("login");
      }
    } catch (submitError: unknown) {
      /*
        The password was right and only confirmation is missing: offer the fix
        here rather than making the user hunt down the old email and click a
        link that has already expired. Keyed on the classifier, so a wrong
        password or a rate limit never reaches this branch.
      */
      if (mode === "login" && isEmailNotConfirmedError(submitError)) {
        setNeedsConfirmation(true);
      }
      /*
        A stalled auth request is a connection problem, not a credentials
        problem, and must never surface as a raw Supabase dump. Neither must a
        recognised auth failure: `AuthApiError` IS an Error, so without the
        classifier the branch below printed GoTrue's English ("Email not
        confirmed") straight into a Romanian screen. Unrecognised failures still
        keep their own text rather than being flattened into one generic.
      */
      const messageKey = authErrorMessageKey(submitError);
      setLocalError(
        isAuthTimeoutError(submitError)
          ? t("auth.timeoutMsg")
          : messageKey
            ? t(messageKey)
            : submitError instanceof Error
              ? submitError.message
              : t("auth.operationFailedMsg")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="lab-page">
      <div className="lab-bg" aria-hidden />
      <main className="relative z-10 mx-auto max-w-md px-4 py-4 sm:py-10">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex min-h-[var(--fp-touch)] items-center font-display text-lg font-bold text-[var(--fp-text)]">
            Footy Predictor
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-[var(--fp-touch)] items-center text-sm font-semibold text-[var(--fp-text-muted)] hover:text-[var(--fp-text)]"
          >
            {t("auth.backLink")}
          </Link>
        </header>

        <section className="mt-3 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp">
              <div className="p-6 sm:p-7">
                {/*
                  Mounted here as well as on the landing page: origin is the
                  configured redirect, but a user who reaches /login carrying the
                  same failed fragment must get the same explanation rather than a
                  bare form. Renders null when the fragment held no error.
                */}
                <AuthLinkNotice className="mb-4" />
                <h1 className="font-display text-2xl font-bold text-[var(--fp-text)]">
                  {mode === "login" && t("auth.login")}
                  {mode === "signup" && t("auth.signup")}
                  {mode === "forgot" && t("auth.forgot")}
                  {mode === "reset" && t("auth.reset")}
                </h1>
                <p className="mt-1 text-sm text-[var(--fp-text-muted)]">{t("auth.continue")}</p>

                {/* Said here even when it is over: a printed flyer keeps promising it. */}
                {mode === "signup" && offer && (offer.open || offer.left === 0) && (
                  <div data-testid="signup-offer" className="mt-4 rounded-[var(--fp-radius-sm)] bg-[var(--fp-accent-muted)] px-4 py-3 text-base leading-snug text-[var(--fp-text)]">
                    {offer.open ? (
                      <>
                        <p className="font-bold">{t("landing.offerSignup", { days: offer.days })}</p>
                        <p className="mt-0.5">{t("landing.offerSignupBody", { left: countOf(offer.left, "places", t) })}</p>
                      </>
                    ) : (
                      <p>{t("landing.offerFull", { places: offer.places })}</p>
                    )}
                  </div>
                )}

                <form onSubmit={(event) => void onSubmit(event)} className="mt-5 space-y-3">
                  <label className="block text-sm font-semibold text-[var(--fp-text)]">
                    {t("auth.email")}
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      disabled={mode === "reset"}
                      className="glass-input mt-1.5 min-h-[var(--fp-touch)] w-full rounded-[var(--fp-radius-sm)] px-3 py-2.5 text-base font-normal outline-none transition focus:ring-2 focus:ring-fp-accent/35"
                    />
                  </label>
                  {mode !== "forgot" && (
                    <label className="block text-sm font-semibold text-[var(--fp-text)]">
                      {t("auth.password")}
                      <input
                        type="password"
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="glass-input mt-1.5 min-h-[var(--fp-touch)] w-full rounded-[var(--fp-radius-sm)] px-3 py-2.5 text-base font-normal outline-none transition focus:ring-2 focus:ring-fp-accent/35"
                      />
                    </label>
                  )}
                  {mode === "reset" && (
                    <label className="block text-sm font-semibold text-[var(--fp-text)]">
                      {t("auth.confirmPasswordLabel")}
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        className="glass-input mt-1.5 min-h-[var(--fp-touch)] w-full rounded-[var(--fp-radius-sm)] px-3 py-2.5 text-base font-normal outline-none transition focus:ring-2 focus:ring-fp-accent/35"
                      />
                    </label>
                  )}

                  {mode === "signup" && (
                    <div>
                      <label
                        htmlFor="login-referral-code"
                        className="block text-sm font-semibold text-[var(--fp-text)]"
                      >
                        {t("auth.referralCodeLabel")}
                      </label>
                      <input
                        id="login-referral-code"
                        type="text"
                        value={referralCode}
                        onChange={(event) => {
                          setReferralCode(event.target.value);
                          if (referralError) setReferralError(null);
                        }}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={12}
                        placeholder={t("auth.referralCodePlaceholder")}
                        aria-invalid={referralError ? true : undefined}
                        aria-describedby={referralError ? "login-referral-error" : "login-referral-hint"}
                        data-slot="login-referral-code"
                        className="glass-input mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm uppercase tracking-wider outline-none transition focus:ring-2 focus:ring-fp-accent/35"
                      />
                      {referralError ? (
                        <p
                          id="login-referral-error"
                          role="alert"
                          data-slot="login-referral-error"
                          className="mt-1.5 text-sm font-semibold text-[var(--fp-danger)]"
                        >
                          {referralError}
                        </p>
                      ) : (
                        <p id="login-referral-hint" data-slot="login-referral-hint" className="mt-1.5 text-xs text-[var(--fp-text-muted)]">
                          {t(referralHintKey)}
                        </p>
                      )}
                    </div>
                  )}
                  {mode === "signup" && (
                    <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-[var(--fp-text-muted)]">
                      <input
                        type="checkbox"
                        checked={privacyAccepted}
                        onChange={(event) => setPrivacyAccepted(event.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-[var(--fp-border)] bg-[var(--fp-bg-card)] accent-[var(--fp-accent)] focus:ring-fp-accent/40"
                      />
                      <span>
                        {t("auth.privacyPrefix")}
                        <Link
                          to="/privacy"
                          className="font-semibold text-[var(--fp-accent-text)] underline decoration-[var(--fp-border)] underline-offset-2 hover:text-[var(--fp-accent-hover)]"
                        >
                          {t("auth.privacyPolicyLink")}
                        </Link>
                        {t("auth.privacySuffix")}
                      </span>
                    </label>
                  )}

                  {/*
                    `needsConfirmation` keeps this block mounted on its own:
                    clicking Resend clears the error text (to drop a stale
                    cooldown line), and without it the message and the button
                    both vanished the instant the user pressed them.
                  */}
                  {(localError || error || needsConfirmation) && (
                    <div
                      data-slot="login-error"
                      className="rounded-xl border border-fp-danger/35 bg-fp-danger/10 px-3 py-2 text-sm font-semibold text-[var(--fp-danger)]"
                    >
                      <p>{t(localError || error || "auth.emailNotConfirmedTitle")}</p>
                      {/*
                        The resend lives INSIDE the error block, so the fix sits
                        where the problem is stated. Secondary to Log in by
                        design: a text button at the block's own size, full width
                        on mobile so a long Romanian label cannot overflow the
                        card.
                      */}
                      {needsConfirmation && (
                        <>
                          <p className="mt-1 font-medium text-fp-danger/85">
                            {t("auth.emailNotConfirmedBody")}
                          </p>
                          <button
                            type="button"
                            data-slot="login-resend"
                            onClick={() => void onResendConfirmation()}
                            disabled={resending}
                            aria-busy={resending}
                            className="mt-2 inline-flex min-h-[var(--fp-touch)] w-full items-center justify-center rounded-[var(--fp-radius-sm)] border border-fp-danger/45 px-3 text-sm font-bold text-[var(--fp-danger)] transition-colors hover:bg-fp-danger/10 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)] sm:w-auto"
                          >
                            {resending ? t("auth.processing") : t("auth.resendConfirmationFromLogin")}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {resendNotice && (
                    <div
                      data-slot="login-resend-sent"
                      role="status"
                      className="rounded-xl border border-fp-success/35 bg-fp-success/10 px-3 py-2 text-sm font-semibold text-[var(--fp-success)]"
                    >
                      {resendNotice}
                    </div>
                  )}
                  {message && (
                    <div className="rounded-xl border border-fp-success/35 bg-fp-success/10 px-3 py-2 text-sm font-semibold text-[var(--fp-success)]">
                      {message}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[var(--fp-touch)] w-full rounded-[var(--fp-radius-sm)] bg-[var(--fp-accent-text)] px-4 py-2.5 text-base font-semibold text-[var(--fp-on-accent)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting
                      ? t("auth.processing")
                      : mode === "login"
                        ? t("auth.login")
                        : mode === "signup"
                          ? t("auth.signup")
                          : mode === "forgot"
                            ? t("auth.sendReset")
                            : t("auth.updatePassword")}
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--fp-border)] pt-4 text-sm font-semibold">
                  {(mode === "login" || mode === "signup") && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrivacyAccepted(false);
                        setMode(mode === "login" ? "signup" : "login");
                      }}
                      className="min-h-11 text-[var(--fp-accent-text)] transition hover:text-[var(--fp-accent-hover)]"
                    >
                      {mode === "login" ? t("auth.noAccount") : t("auth.hasAccount")}
                    </button>
                  )}
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => setMode("forgot")}
                      className="min-h-11 text-[var(--fp-text-muted)] underline underline-offset-2 transition hover:text-[var(--fp-text)]"
                    >
                      {t("auth.forgotLink")}
                    </button>
                  )}
                  {(mode === "forgot" || mode === "reset") && (
                    <button type="button" onClick={() => setMode("login")} className="min-h-11 text-[var(--fp-accent-text)] transition hover:text-[var(--fp-accent-hover)]">
                      {t("auth.backToLogin")}
                    </button>
                  )}
                </div>
              </div>
        </section>

        {record && record.settled > 0 && (
          <p className="mt-5 text-sm leading-relaxed text-[var(--fp-text-muted)]">
            {t("auth.recordLine", { won: fmtPct(record.hitRate), needed: fmtPct(record.breakEvenRate) })}{" "}
            <Link to="/track-record" className="font-semibold text-[var(--fp-accent-text)] underline underline-offset-2">
              {t("landing.trackRecord")}
            </Link>
          </p>
        )}
        <p className="mt-3 text-sm">
          <Link to="/privacy" className="text-[var(--fp-text-muted)] underline underline-offset-2 hover:text-[var(--fp-text)]">
            {t("auth.privacyFooterLink")}
          </Link>
        </p>
      </main>
    </div>
  );
}
