import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "../../design-system/Button";
import Card from "../../design-system/Card";
import Dialog from "../../design-system/Dialog";
import EmptyState from "../../design-system/EmptyState";
import FilterChip from "../../design-system/FilterChip";
import SectionHeader from "../../design-system/SectionHeader";
import Skeleton from "../../design-system/Skeleton";
import Textarea from "../../design-system/Textarea";
import {
  ReferralAdminError,
  fetchReferralPage,
  retryReferralReward,
  reverseReferral,
  type ReferralAdminRow,
  type ReferralFilter
} from "../../services/referralAdminService";
import { counted } from "../admin/app/adminView";
import AdminReferralsTable from "./AdminReferralsTable";

/**
 * Admin referral review. Self-contained, like AdminInboxPanel — it fetches its own
 * data rather than being fed through the admin shell's prop chain.
 *
 * NOTHING IS COMPUTED HERE. The cap, the IP verdict, eligibility and every state
 * transition arrive already decided from the server. This renders them and offers
 * two actions, both of which resolve everything server-side from an attribution id.
 *
 * REVERSAL IS DELIBERATELY AWKWARD. It takes a reward away from two people and
 * cannot be undone from this screen, so it requires an explicit typed reason and a
 * confirmation that spells out all three consequences. A one-click reverse would be
 * a one-click mistake.
 *
 * Strings are Romanian literals, like the rest of the admin panel: it has one
 * reader. The user-facing referral strings live in the i18n catalogues.
 */

/** The 500-character ceiling migration 064 enforces. Mirrored so the UI can count. */
const REASON_MAX = 500;

const FILTERS: { id: ReferralFilter; label: string }[] = [
  { id: "all", label: "Toate" },
  { id: "attributed", label: "Înscriși" },
  { id: "qualified", label: "Au îndeplinit condiția" },
  { id: "unrewarded", label: "Bonus nedat" },
  { id: "rewarded", label: "Bonus dat" },
  { id: "expired", label: "Expirate" },
  { id: "rejected", label: "Respinse" },
  { id: "reversed", label: "Anulate" }
];

/**
 * Stable reason codes to sentences. A server message is never rendered directly:
 * it can carry a Postgres detail, and a reviewer cannot act on one anyway.
 */
function describeError(err: unknown): string {
  if (err instanceof ReferralAdminError) {
    if (err.status === 403) return "Este necesar acces de administrator.";
    if (err.status === 401) return "Sesiunea a expirat. Intră din nou în cont.";
    switch (err.reason) {
      case "not_found":
        return "Invitația nu mai există.";
      case "not_rewarded":
        return "Se poate anula doar o invitație pentru care s-a dat bonusul.";
      case "not_qualified":
        return "Condiția nu este îndeplinită încă, deci nu e niciun bonus de dat.";
      case "reason_required":
        return "Scrie un motiv.";
      case "reason_too_long":
        return `Motivul poate avea cel mult ${REASON_MAX} de caractere.`;
      default:
        return "Nu am putut face asta. Încearcă din nou.";
    }
  }
  return "Nu am putut face asta. Încearcă din nou.";
}

export default function AdminReferralsPanel() {
  const [filter, setFilter] = useState<ReferralFilter>("all");
  const [rows, setRows] = useState<ReferralAdminRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const [detailRow, setDetailRow] = useState<ReferralAdminRow | null>(null);
  const [reverseRow, setReverseRow] = useState<ReferralAdminRow | null>(null);
  const [reason, setReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const load = useCallback(async (next: ReferralFilter) => {
    setLoading(true);
    setError(null);
    try {
      const page = await fetchReferralPage({ filter: next });
      setRows(page.referrals);
      setTotal(page.total);
    } catch (err) {
      setRows([]);
      setTotal(0);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // Loads on mount and on filter change only. No polling: a review screen that
  // re-fetches on a timer fights the reviewer's scroll position for no benefit.
  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  const markBusy = useCallback((id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const handleRetry = useCallback(
    async (row: ReferralAdminRow) => {
      markBusy(row.id, true);
      setNotice(null);
      setError(null);
      try {
        const result = await retryReferralReward(row.id);
        setNotice(
          result.reason === "already_rewarded"
            ? "Bonusul era deja dat. Nu s-a schimbat nimic."
            : "Bonusul a fost dat."
        );
        await load(filter);
      } catch (err) {
        setError(describeError(err));
      } finally {
        markBusy(row.id, false);
      }
    },
    [filter, load, markBusy]
  );

  const handleReverse = useCallback(async () => {
    if (!reverseRow) return;
    const trimmed = reason.trim();
    if (!trimmed) return;
    setReversing(true);
    setNotice(null);
    setError(null);
    try {
      await reverseReferral(reverseRow.id, trimmed);
      setNotice("Invitație anulată. Bonusurile au fost retrase amândurora.");
      setReverseRow(null);
      setReason("");
      await load(filter);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setReversing(false);
    }
  }, [filter, load, reason, reverseRow]);

  const unrewardedCount = useMemo(() => rows.filter((r) => r.unrewarded).length, [rows]);

  return (
    <Card className="space-y-4">
      <SectionHeader
        as="h2"
        size="section"
        title={counted(total, "O invitație", "invitații")}
        description="Aceeași adresă de internet la doi oameni e doar un semn, nu o dovadă: poate fi aceeași casă sau același operator."
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Ce invitații arăt">
        {FILTERS.map((f) => (
          <FilterChip
            key={f.id}
            selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
          >
            {f.label}
          </FilterChip>
        ))}
      </div>

      {/* Both messages are announced: a reviewer who just revoked someone's bonus
          must not have to guess whether it worked. */}
      {error ? (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm opacity-80">
          {notice}
        </p>
      ) : null}

      {unrewardedCount > 0 && filter !== "unrewarded" ? (
        <p role="status" className="text-sm opacity-80">
          {counted(unrewardedCount, "Un bonus câștigat nu a fost dat încă.", "bonusuri câștigate nu au fost date încă.")}
        </p>
      ) : null}

      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Se încarcă invitațiile">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nicio invitație"
          description={
            filter === "all"
              ? "Nimeni nu s-a înscris încă pe baza unei invitații."
              : "Nicio invitație nu este în această situație."
          }
          actionLabel={filter === "all" ? undefined : "Arată toate"}
          onAction={filter === "all" ? undefined : () => setFilter("all")}
        />
      ) : (
        <AdminReferralsTable
          rows={rows}
          busyIds={busyIds}
          onOpenDetail={setDetailRow}
          onRetry={handleRetry}
          onReverse={(row) => {
            setReason("");
            setReverseRow(row);
          }}
        />
      )}

      {/* ------------------------------------------------------------ detail */}
      <Dialog
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title="Detalii invitație"
        description={detailRow ? `Cod: ${detailRow.id}` : ""}
      >
        {detailRow ? (
          <dl className="space-y-2 text-sm">
            {/* Full addresses live here and only here — see the table's header. */}
            <div>
              <dt className="opacity-70">Cine a invitat</dt>
              <dd className="font-mono text-xs">{detailRow.inviterId}</dd>
              <dd>{detailRow.inviterEmail ?? "—"}</dd>
            </div>
            <div>
              <dt className="opacity-70">Cine s-a înscris</dt>
              <dd className="font-mono text-xs">{detailRow.inviteeId}</dd>
              <dd>{detailRow.inviteeEmail ?? "—"}</dd>
            </div>
            <div>
              <dt className="opacity-70">Pe rând</dt>
              <dd>
                înscris {detailRow.attributedAt ?? "—"} · expiră {detailRow.expiresAt ?? "—"} · condiție îndeplinită{" "}
                {detailRow.qualifiedAt ?? "—"} · bonus dat {detailRow.rewardedAt ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="opacity-70">Bonusul celui care a invitat</dt>
              <dd>
                {detailRow.inviterGrant
                  ? `${detailRow.inviterGrant.grantId} · ${detailRow.inviterGrant.days} zile · până la ${
                      detailRow.inviterGrant.effectiveUntil ?? "—"
                    }${detailRow.inviterGrant.revoked ? " · RETRAS" : ""}`
                  : detailRow.inviterCapped
                    ? "Niciunul, a ajuns la numărul maxim de bonusuri"
                    : "Niciunul"}
              </dd>
            </div>
            <div>
              <dt className="opacity-70">Bonusul celui înscris</dt>
              <dd>
                {detailRow.inviteeGrant
                  ? `${detailRow.inviteeGrant.grantId} · ${detailRow.inviteeGrant.days} zile · până la ${
                      detailRow.inviteeGrant.effectiveUntil ?? "—"
                    }${detailRow.inviteeGrant.revoked ? " · RETRAS" : ""}`
                  : "Niciunul"}
              </dd>
            </div>
            <div>
              <dt className="opacity-70">Adresa de internet</dt>
              {/* The hash itself is never sent to this browser. */}
              <dd>
                {detailRow.ipSignal === "match"
                  ? "Aceeași adresă. Se întâmplă des și nu este o dovadă de înșelătorie."
                  : detailRow.ipSignal === "different"
                    ? "Adrese diferite"
                    : "Necunoscută"}
              </dd>
            </div>
            {detailRow.reason ? (
              <div>
                <dt className="opacity-70">Motivul anulării</dt>
                <dd>{detailRow.reason}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </Dialog>

      {/* ---------------------------------------------------------- reversal */}
      <Dialog
        open={Boolean(reverseRow)}
        onClose={() => {
          if (!reversing) setReverseRow(null);
        }}
        title="Anulezi invitația?"
        description={
          reverseRow
            ? reverseRow.inviterCapped
              ? "Se retrage bonusul celui înscris. Cel care a invitat nu primise nimic."
              : "Se retrag bonusurile amândurora, iar cel care a invitat poate câștiga din nou unul în locul acestuia."
            : ""
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={reversing} onClick={() => setReverseRow(null)}>
              Renunță
            </Button>
            <Button
              variant="primary"
              loading={reversing}
              // Empty reason or in-flight: the database refuses a blank reason
              // anyway, but the button should not invite the round trip.
              disabled={reversing || reason.trim().length === 0}
              onClick={() => void handleReverse()}
            >
              Anulează invitația
            </Button>
          </div>
        }
      >
        {/*
          The design-system Textarea owns its own <label> and description wiring, so
          the count goes through `description` rather than a hand-rolled
          aria-describedby — otherwise the field would carry two descriptions and a
          screen reader would read the label twice.
        */}
        <Textarea
          label="Motivul"
          description={`Obligatoriu. Rămâne notat la invitație. ${reason.trim().length}/${REASON_MAX}`}
          required
          value={reason}
          maxLength={REASON_MAX}
          rows={3}
          onChange={(e) => setReason(e.target.value)}
        />
      </Dialog>
    </Card>
  );
}
