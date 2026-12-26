import { useState } from "react";
import { Button, Dialog, Input, SegmentedControl } from "../../../design-system";
import type { ManagedProfile } from "../../../hooks/useAuth";
import type { UserTier } from "../../../types";
import { PLAN_LABEL, counted, dayLabel, days, endOfDayIso, extendedExpiry, planSentence, planState } from "./adminView";

export type AccountChange = {
  role?: "user" | "admin";
  isBlocked?: boolean;
  plan?: { tier: UserTier; subscriptionExpiresAt: string | null };
};

type Period = "keep" | "7" | "30" | "90" | "date" | "open";

const PLANS: { value: UserTier; label: string }[] = (["free", "premium", "ultra"] as const).map((value) => ({
  value,
  label: PLAN_LABEL[value]
}));

type Props = {
  profile: ManagedProfile;
  isSelf: boolean;
  now: number;
  onClose: () => void;
  /** Rejects with a sentence to show. Resolves once the server has confirmed. */
  onSave: (change: AccountChange, done: string) => Promise<void>;
};

/**
 * One account, one screen: pick the plan, pick how long, read what will happen,
 * save. The sentence above the button is computed from exactly what is sent, so
 * nothing is granted that was not written out first. In particular an expired
 * plan is never turned into an open-ended one by saving it again.
 */
export default function AdminUserDialog({ profile, isSelf, now, onClose, onSave }: Props) {
  const state = planState(profile, now);
  const current = state.kind === "active" || state.kind === "soon" || state.kind === "unlimited";
  const [tier, setTier] = useState<UserTier>(state.tier === "free" ? "ultra" : state.tier);
  const [period, setPeriod] = useState<Period>(state.kind === "unlimited" ? "keep" : "30");
  const [date, setDate] = useState("");
  const [asking, setAsking] = useState<"block" | "role" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const who = profile.email ?? "acest cont";
  const expiry =
    period === "keep"
      ? (profile.subscriptionExpiresAt ?? null)
      : period === "open"
        ? null
        : period === "date"
          ? endOfDayIso(date, now)
          : extendedExpiry(state, Number(period), now);
  const waitingForDate = tier !== "free" && period === "date" && !expiry;
  const unchanged = tier === state.tier && (tier === "free" || period === "keep");

  const outcome =
    tier === "free"
      ? state.kind === "free"
        ? "Contul este deja pe planul gratuit."
        : `Trece pe planul gratuit. ${current ? `Accesul ${PLAN_LABEL[state.tier]} se încheie acum.` : ""}`.trim()
      : waitingForDate
        ? "Alege o dată de azi înainte."
        : expiry
          ? `${PLAN_LABEL[tier]} până pe ${dayLabel(Date.parse(expiry), now)}.${
              state.daysLeft && state.daysLeft > 0 && ["7", "30", "90"].includes(period)
                ? ` Se adaugă la ce a rămas (${days(state.daysLeft)}).`
                : ""
            }`
          : `${PLAN_LABEL[tier]} fără dată de expirare, până îl schimbi tu.`;

  const run = async (change: AccountChange, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(change, done);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Nu am putut salva. Încearcă din nou.");
      setBusy(false);
    }
  };

  const periods: { value: Period; label: string }[] = [
    ...(current ? [{ value: "keep" as const, label: "Rămâne la fel" }] : []),
    ...(state.kind === "unlimited"
      ? []
      : [
          { value: "7" as const, label: "+7 zile" },
          { value: "30" as const, label: "+30 de zile" },
          { value: "90" as const, label: "+90 de zile" }
        ]),
    { value: "date", label: "Aleg data" },
    ...(state.kind === "unlimited" ? [] : [{ value: "open" as const, label: "Fără limită" }])
  ];

  const question =
    asking === "block"
      ? profile.isBlocked
        ? { text: `Deblochezi contul? ${who} poate intra din nou imediat.`, yes: "Da, deblochează" }
        : { text: `Blochezi contul? ${who} nu mai poate folosi aplicația.`, yes: "Da, blochează" }
      : profile.role === "admin"
        ? { text: `Îi iei dreptul de administrator? ${who} rămâne utilizator obișnuit.`, yes: "Da, retrage dreptul" }
        : { text: `Îl faci administrator? ${who} va vedea și va putea schimba tot ce poți tu.`, yes: "Da, fă-l administrator" };

  return (
    <Dialog open onClose={onClose} title={profile.email ?? "Cont fără email"} presentation="sheet" busy={busy}>
      <p className="-mt-3 text-base text-[var(--fp-text-muted)]">
        {PLAN_LABEL[state.tier]}. {planSentence(state, now)}.{profile.isBlocked ? " Cont blocat." : ""}
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <p className="mb-1.5 text-base font-semibold">Plan</p>
          <SegmentedControl<UserTier>
            mode="toggle"
            size="touch"
            variant="solid"
            aria-label="Plan"
            options={PLANS}
            value={tier}
            onChange={setTier}
            disabled={busy}
            optionClassName="px-4 text-sm"
          />
        </div>
        {tier !== "free" && (
          <div>
            <p className="mb-1.5 text-base font-semibold">Cât timp</p>
            <SegmentedControl<Period>
              mode="toggle"
              size="touch"
              aria-label="Cât timp"
              options={periods}
              value={period}
              onChange={setPeriod}
              disabled={busy}
              optionClassName="px-3 text-sm"
            />
            {period === "date" && (
              <Input
                type="date"
                label="Ultima zi de abonament"
                className="mt-3 max-w-60"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            )}
          </div>
        )}
        <div className="rounded-[var(--fp-radius-sm)] bg-[var(--fp-accent-muted)] p-3">
          <p data-testid="plan-outcome" aria-live="polite" className="text-base font-semibold">
            {unchanged && tier !== "free" ? "Nu se schimbă nimic." : outcome}
          </p>
          <Button
            className="mt-3 w-full sm:w-auto"
            loading={busy && !asking}
            disabled={busy || unchanged || waitingForDate}
            onClick={() =>
              void run(
                { plan: { tier, subscriptionExpiresAt: tier === "free" ? null : expiry } },
                `${who}: ${outcome}`
              )
            }
          >
            Salvează abonamentul
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-base text-[var(--fp-danger)]">
            {error}
          </p>
        )}
      </div>

      <div className="mt-6 border-t border-[var(--fp-border)] pt-4">
        <p className="text-base font-semibold">Contul</p>
        <ul className="mt-1 space-y-0.5 text-sm text-[var(--fp-text-muted)]">
          {profile.createdAt && <li>Creat pe {dayLabel(Date.parse(profile.createdAt), now)}</li>}
          <li>
            {profile.warmPredictUsage?.predict
              ? `Cereri de pronosticuri azi: ${profile.warmPredictUsage.predict}`
              : "Azi nu a cerut pronosticuri"}
          </li>
          <li>{profile.favoriteLeagues.length ? counted(profile.favoriteLeagues.length, "O ligă aleasă", "ligi alese") : "Nicio ligă aleasă"}</li>
          <li className="break-all">Cod: {profile.userId}</li>
        </ul>
        {isSelf ? (
          <p className="mt-3 text-sm text-[var(--fp-text-muted)]">Acesta este contul tău, nu îl poți bloca.</p>
        ) : asking ? (
          <div className="mt-3 rounded-[var(--fp-radius-sm)] border border-fp-danger/35 bg-fp-danger/10 p-3">
            <p className="break-words text-base">{question.text}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="danger"
                loading={busy}
                onClick={() =>
                  void run(
                    asking === "block"
                      ? { isBlocked: !profile.isBlocked }
                      : { role: profile.role === "admin" ? "user" : "admin" },
                    asking === "block"
                      ? `${who}: cont ${profile.isBlocked ? "deblocat" : "blocat"}.`
                      : `${who}: ${profile.role === "admin" ? "nu mai este administrator" : "este administrator"}.`
                  )
                }
              >
                {question.yes}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)}>
                Renunță
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setAsking("block")}>
              {profile.isBlocked ? "Deblochează contul" : "Blochează contul"}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking("role")}>
              {profile.role === "admin" ? "Retrage dreptul de administrator" : "Fă-l administrator"}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
