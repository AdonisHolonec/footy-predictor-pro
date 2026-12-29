import { useCallback, useEffect, useState } from "react";
import { Button, Card, SectionHeader } from "../../../design-system";
import { fetchPredictionsReady, generateDay, type PredictionsReady } from "../../../services/adminPredictionsService";
import { counted, dayLabel } from "./adminView";

const DAY_NAMES = ["Azi", "Mâine", "Poimâine"];

const matchesReady = (n: number) => (n === 0 ? "Niciun meci" : counted(n, "Un meci", "meciuri"));

const lastRun = (iso: string, now: number) =>
  `${dayLabel(Date.parse(iso), now)}, la ${new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}`;

/** What the morning run left ready for the three days, and the same run started by hand. */
export default function PredictionsCard({ now }: { now: number }) {
  const [ready, setReady] = useState<PredictionsReady | null>(null);
  const [failed, setFailed] = useState(false);
  /** Index of the day being generated; null when idle. */
  const [running, setRunning] = useState<number | null>(null);
  const [result, setResult] = useState("");

  const load = useCallback(async () => {
    try {
      setReady(await fetchPredictionsReady());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setResult("");
    const notDone: string[] = [];
    let skipped = false;
    for (const [day, name] of DAY_NAMES.entries()) {
      setRunning(day);
      try {
        const done = await generateDay(day);
        if (done.skipped) {
          skipped = true;
          notDone.push(name.toLowerCase());
        }
      } catch {
        notDone.push(name.toLowerCase());
      }
      await load();
    }
    setRunning(null);
    setResult(
      notDone.length === 0
        ? "Gata, predicțiile sunt la zi."
        : `Nu am putut genera pentru ${notDone.join(", ")}. ${skipped ? "Consumul API de azi e prea mare." : "Încearcă din nou peste câteva minute."}`
    );
  };

  return (
    <Card padding="lg">
      <SectionHeader title="Predicții" />
      <p className="mt-1 text-base text-[var(--fp-text-muted)]">
        Se generează singure în fiecare dimineață{ready ? `, pentru ${counted(ready.leagues, "o ligă", "ligi")}: cele principale și cele alese de utilizatori` : ""}.
      </p>
      {ready && (
        <dl className="mt-3 divide-y divide-[var(--fp-border)]">
          {ready.days.map(({ date, matches }, day) => (
            <div key={date} className="flex min-h-[var(--fp-touch)] items-center justify-between gap-3 text-base">
              <dt className="font-semibold">{DAY_NAMES[day]}</dt>
              <dd className="tabular-nums">{running === day ? "Se generează" : matchesReady(matches)}</dd>
            </div>
          ))}
        </dl>
      )}
      {ready?.lastRunAt && <p className="mt-2 text-sm text-[var(--fp-text-muted)]">Ultima generare: {lastRun(ready.lastRunAt, now)}</p>}
      {failed && (
        <p className="mt-3 text-base">
          Nu am putut citi ce e pregătit.{" "}
          <Button variant="ghost" onClick={() => void load()}>
            Încearcă din nou
          </Button>
        </p>
      )}
      <Button className="mt-4" loading={running !== null} onClick={() => void generate()}>
        Generează acum
      </Button>
      <p role="status" className="mt-2 text-sm text-[var(--fp-text-muted)]">
        {running !== null ? `Ziua ${running + 1} din ${DAY_NAMES.length}. Poate dura câteva minute, lasă pagina deschisă.` : result}
      </p>
    </Card>
  );
}
