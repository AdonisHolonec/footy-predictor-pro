import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { Button, Card, SectionHeader, Skeleton } from "../../../design-system";
import type { UsageSnapshot } from "../../../types/index";
import { adminPath, technicalPath } from "./adminNav";

/** What a panel may need from the page. Each takes what it uses. */
export type TechnicalPanelProps = {
  accessToken: string | null;
  usageSnapshot: UsageSnapshot | null;
  onLoadUsage: () => void;
};

type Panel = {
  id: string;
  title: string;
  /** What you find out there, in one plain sentence. */
  about: string;
  component: LazyExoticComponent<ComponentType<TechnicalPanelProps>>;
};

const own = (load: () => Promise<{ default: ComponentType }>): Panel["component"] =>
  lazy(load as () => Promise<{ default: ComponentType<TechnicalPanelProps> }>);

const GROUPS: { title: string; panels: Panel[] }[] = [
  {
    title: "Oameni și creștere",
    panels: [
      {
        id: "invitatii",
        title: "Invitații",
        about: "Cine pe cine a invitat și ce zile bonus s-au dat.",
        component: own(() => import("../../panels/AdminReferralsPanel"))
      },
      {
        id: "folosire",
        title: "Ce fac oamenii în aplicație",
        about: "Câți deschid un meci, cer pronosticuri sau se uită la abonamente.",
        component: own(() => import("../AdminProductFunnelPanel"))
      },
      {
        id: "pe-utilizator",
        title: "Rezultate pe utilizator",
        about: "Câte pronosticuri i-au ieșit fiecăruia în ultimele 30 de zile.",
        component: lazy(() => import("./UserResultsPanel"))
      }
    ]
  },
  {
    title: "Starea aplicației",
    panels: [
      {
        id: "stare",
        title: "Cum merge serviciul",
        about: "Viteză, erori, consum de date și avertismente.",
        component: own(() => import("../../monitoring/HealthDashboard"))
      },
      {
        id: "diagnostic",
        title: "Diagnostic",
        about: "De unde vin datele fiecărui pronostic, pentru depanare.",
        component: own(() => import("../../monitoring/DiagnosticsDashboard"))
      }
    ]
  },
  {
    title: "Modelul de pronosticuri",
    panels: [
      {
        id: "rezultate",
        title: "Rezultate pe ligi și piețe",
        about: "Unde nimerește modelul și unde nu.",
        component: lazy(() => import("./ModelResultsPanel"))
      },
      {
        id: "antrenare",
        title: "Antrenare și sincronizare",
        about: "Calibrarea modelului și actualizarea manuală a rezultatelor.",
        component: lazy(() => import("./ModelTrainingPanel"))
      },
      {
        id: "comparare",
        title: "Comparare de variante",
        about: "Versiuni ale modelului puse față în față.",
        component: own(() => import("../../modelLab/ModelLabPanel"))
      },
      {
        id: "istoric",
        title: "Testare pe istoric",
        about: "Cum ar fi mers modelul pe meciurile trecute.",
        component: own(() => import("../../backtest/BacktestAnalyticsPanel"))
      },
      {
        id: "alte-surse",
        title: "Comparație cu alte surse",
        about: "Pronosticurile noastre lângă cele ale altora.",
        component: own(() => import("../BenchmarkPanel"))
      },
      {
        id: "date-invatare",
        title: "Date pentru învățare",
        about: "Cât de complete sunt datele din care învață modelul.",
        component: own(() => import("../MetaDataHealthPanel"))
      }
    ]
  }
];

export const TECHNICAL_PANELS = GROUPS.flatMap((group) => group.panels);

type Props = TechnicalPanelProps & { panelId: string | undefined; onGo: (path: string) => void };

export default function AdminTechnical({ panelId, onGo, ...panelProps }: Props) {
  const panel = TECHNICAL_PANELS.find((p) => p.id === panelId);

  if (panel) {
    const Content = panel.component;
    return (
      <div className="space-y-4">
        <div>
          <Button variant="ghost" className="-ml-4" onClick={() => onGo(adminPath("technical"))}>
            ← Tehnic
          </Button>
          <SectionHeader as="h1" size="page" title={panel.title} description={panel.about} />
        </div>
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Content {...panelProps} />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader as="h1" size="page" title="Tehnic" description="Pentru verificări mai rare. Nimic de aici nu cere atenție zilnică." />
      {GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <SectionHeader title={group.title} />
          <Card className="mt-2 overflow-hidden !p-0">
            <ul>
              {group.panels.map((p) => (
                <li key={p.id} className="border-b border-[var(--fp-border)] last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onGo(technicalPath(p.id))}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{p.title}</span>
                      <span className="block text-sm text-[var(--fp-text-muted)]">{p.about}</span>
                    </span>
                    <svg aria-hidden className="h-4 w-4 shrink-0 text-[var(--fp-text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}
