import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ManagedProfile } from "../../../hooks/useAuth";
import AdminHome, { buildTasks } from "./AdminHome";
import AdminTechnical, { TECHNICAL_PANELS } from "./AdminTechnical";
import AdminUsers from "./AdminUsers";
import { alertSentence } from "./adminView";
import { ALERT_RULES } from "../../../../server-utils/observability/alertRules.js";

const presence = vi.hoisted(() => ({ data: null as unknown }));
vi.mock("../../../hooks/useAdminPresence", () => ({ useAdminPresence: () => ({ data: presence.data, failed: false }) }));

const NOW = Date.parse("2026-12-26T09:00:00Z");
const at = (days: number) => new Date(NOW + days * 86_400_000).toISOString();
const person = (o: Partial<ManagedProfile> = {}): ManagedProfile => ({
  userId: "u-1",
  email: "ion@example.com",
  role: "user",
  tier: "ultra",
  subscriptionExpiresAt: at(3),
  favoriteLeagues: [39],
  isBlocked: false,
  createdAt: at(-100),
  ...o
});
const ticket = (o: Record<string, unknown> = {}) =>
  ({ id: "t", betDate: "2026-12-26", variant: 3, publishedAt: at(0), selections: [], ...o }) as never;

afterEach(() => {
  cleanup();
  presence.data = null;
});

describe("what is left to do", () => {
  const quiet = { messages: "none" as const, tickets: [ticket()], health: null };
  const ids = (o: object, people: ManagedProfile[] = []) => buildTasks({ ...quiet, ...o }, people, NOW).map((t) => t.id);

  it("is empty on a quiet day", () => {
    expect(ids({})).toEqual([]);
  });

  it("asks for today's tickets when there are none, and for publishing when there are drafts", () => {
    expect(ids({ tickets: [ticket({ betDate: "2026-12-25" })] })).toEqual(["tickets"]);
    expect(buildTasks({ ...quiet, tickets: [ticket({ publishedAt: null })] }, [], NOW)[0].action).toBe("Publică");
  });

  it("lists plans ending soon and just ended, never the ones from long ago", () => {
    expect(ids({}, [person()])).toEqual(["soon"]);
    expect(ids({}, [person({ subscriptionExpiresAt: at(-3) })])).toEqual(["expired"]);
    expect(ids({}, [person({ subscriptionExpiresAt: at(-60) })])).toEqual([]);
  });

  it("puts a service problem first and skips the ones the rules call low", () => {
    const health = {
      alerts: [
        { id: "benchmark_backlog", level: "low", message: "x" },
        { id: "supabase_down", level: "high", message: "Supabase health check failed" }
      ]
    } as never;
    const tasks = buildTasks({ ...quiet, health, messages: { count: 2, oldest: at(-9), kind: "report" } }, [], NOW);
    expect(tasks.map((t) => t.title)).toEqual(["Baza de date nu răspunde", "2 mesaje fără răspuns"]);
    expect(tasks[1].to).toBe("/admin/mesaje?tip=report");
  });

  it("has a plain sentence for every alert the server can raise", () => {
    for (const rule of ALERT_RULES) expect(alertSentence({ id: rule.id, message: "RAW" }), rule.id).not.toBe("RAW");
  });

  const home = (overview: object, people = [person({ subscriptionExpiresAt: at(90) })]) =>
    render(
      <AdminHome
        overview={{ loading: false, messages: "none", tickets: [ticket()], health: { alerts: [] } as never, refresh: vi.fn(), ...overview }}
        profiles={people}
        profilesFailed={false}
        usageSnapshot={null}
        now={NOW}
        onGo={vi.fn()}
      />
    );

  it("counts people: test accounts are left out, visitors without an account are told apart", () => {
    const people = [person({ subscriptionExpiresAt: at(90) }), person({ userId: "u-2", email: "e2e-bot@footy-predictor.test" })];
    const figure = (label: string) => screen.getByText(label).parentElement!.textContent;
    presence.data = { onlineCount: 1, accessesToday: 5, accountsToday: 3, users: [] };
    home({}, people);
    expect(figure("Conturi")).toBe("Conturi1");
    expect(figure("Abonamente active")).toBe("Abonamente active1");
    expect(figure("Conturi care au intrat azi")).toBe("Conturi care au intrat azi3și 2 vizitatori fără cont");
    cleanup();
    presence.data = { onlineCount: 1, accessesToday: 3, accountsToday: 3, users: [] };
    home({}, people);
    expect(figure("Conturi care au intrat azi")).toBe("Conturi care au intrat azi3");
  });

  it("shows how many places of the sign-up offer are taken, and when it is over", async () => {
    const offer = (left: number) =>
      vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: url.includes("signup-offer"), json: async () => ({ ok: true, offer: { days: 14, places: 50, left, open: left > 0 } }) })));
    offer(47);
    home({});
    expect((await screen.findByText("Conturi noi cu 14 zile Ultra")).parentElement!.textContent).toBe("Conturi noi cu 14 zile Ultra3 din 50");
    cleanup();
    offer(0);
    home({});
    expect((await screen.findByText("Oferta s-a încheiat")).parentElement!.textContent).toContain("50 din 50");
    vi.unstubAllGlobals();
  });

  it("shows what is ready for the three days and generates them one after the other", async () => {
    const posts: string[] = [];
    let skipLast = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST") posts.push(url);
        const body = url.includes("view=predictions")
          ? { ok: true, leagues: 24, lastRunAt: at(0), days: [5, 1, 0].map((matches, i) => ({ date: `2026-12-2${6 + i}`, matches })) }
          : { ok: true, skipped: skipLast && url.endsWith("day=2") };
        return { ok: true, json: async () => body };
      })
    );
    home({});
    expect((await screen.findByText("Azi")).parentElement!.textContent).toBe("Azi5 meciuri");
    expect(screen.getByText("Mâine").parentElement!.textContent).toBe("MâineUn meci");
    expect(screen.getByText("Poimâine").parentElement!.textContent).toBe("PoimâineNiciun meci");
    expect(screen.getByText(/pentru 24 de ligi: cele principale și cele alese de utilizatori/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Generează acum" }));
    expect(await screen.findByText("Gata, predicțiile sunt la zi.")).toBeTruthy();
    expect(posts).toEqual([0, 1, 2].map((day) => `/api/cron/warm-predict?run=morning&day=${day}`));
    skipLast = true;
    fireEvent.click(screen.getByRole("button", { name: "Generează acum" }));
    expect(await screen.findByText("Nu am putut genera pentru poimâine. Consumul API de azi e prea mare.")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("says all is well only when everything was read", () => {
    home({});
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Totul merge bine");
    cleanup();
    home({ health: null });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Nu am putut verifica tot");
    expect(screen.getAllByRole("status")[0].textContent).toContain("starea serviciului");
  });
});

describe("the list of accounts", () => {
  it("hides test accounts until they are looked for, and marks them", () => {
    render(
      <AdminUsers
        profiles={[person(), person({ userId: "u-2", email: "e2e-bot@footy-predictor.test" })]}
        loading={false} failed={false} onReload={vi.fn()} filter="all" onFilter={vi.fn()}
        openId={null} onOpen={vi.fn()} selfId="me" now={NOW} onChange={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "Toți (1)" })).toBeTruthy();
    expect(screen.queryByText("e2e-bot@footy-predictor.test")).toBeNull();
    fireEvent.change(screen.getByLabelText("Caută după email"), { target: { value: "e2e" } });
    expect(screen.getByText("Cont de test")).toBeTruthy();
  });
});

describe("one account", () => {
  const onChange = vi.fn();
  beforeEach(() => {
    onChange.mockReset().mockResolvedValue(undefined);
  });

  const open = (o: Partial<ManagedProfile> = {}, selfId = "me") =>
    render(
      <AdminUsers
        profiles={[person(o)]}
        loading={false}
        failed={false}
        onReload={vi.fn()}
        filter="all"
        onFilter={vi.fn()}
        openId="u-1"
        onOpen={vi.fn()}
        selfId={selfId}
        now={NOW}
        onChange={onChange}
      />
    );
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Salvează abonamentul" }));
  const pick = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("extends in two presses and adds to what is left", async () => {
    open();
    expect(screen.getByTestId("plan-outcome").textContent).toBe("Ultra până pe 28 ianuarie 2027. Se adaugă la ce a rămas (3 zile).");
    save();
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith("u-1", { plan: { tier: "ultra", subscriptionExpiresAt: at(33) } })
    );
  });

  it("renews an expired plan with an end date, never open-ended by accident", async () => {
    open({ subscriptionExpiresAt: at(-20) });
    expect(screen.queryByRole("button", { name: "Rămâne la fel" })).toBeNull();
    save();
    await waitFor(() => expect(onChange.mock.calls[0][1].plan.subscriptionExpiresAt).toBe(at(30)));
  });

  it("grants without an end only when asked in so many words", async () => {
    open();
    pick("Fără limită");
    expect(screen.getByTestId("plan-outcome").textContent).toContain("fără dată de expirare");
    save();
    await waitFor(() => expect(onChange.mock.calls[0][1].plan.subscriptionExpiresAt).toBeNull());
  });

  it("cannot save a date that was not chosen", () => {
    open();
    pick("Aleg data");
    expect((screen.getByRole("button", { name: "Salvează abonamentul" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks before blocking, and shows the server's refusal", async () => {
    onChange.mockRejectedValue(new Error("Trebuie sa existe cel putin un admin activ."));
    open();
    pick("Blochează contul");
    expect(onChange).not.toHaveBeenCalled();
    pick("Da, blochează");
    expect((await screen.findByRole("alert")).textContent).toContain("cel putin un admin");
    expect(onChange).toHaveBeenCalledWith("u-1", { isBlocked: true });
  });

  it("offers no way to block yourself", () => {
    open({}, "u-1");
    expect(screen.queryByRole("button", { name: "Blochează contul" })).toBeNull();
  });
});

describe("Tehnic", () => {
  it("lists every instrument once, each with what it is for", () => {
    const onGo = vi.fn();
    render(
      <MemoryRouter>
        <AdminTechnical panelId={undefined} onGo={onGo} accessToken={null} usageSnapshot={null} onLoadUsage={vi.fn()} />
      </MemoryRouter>
    );
    expect(new Set(TECHNICAL_PANELS.map((p) => p.id)).size).toBe(11);
    for (const panel of TECHNICAL_PANELS) {
      const button = screen.getByRole("button", { name: new RegExp(`^${panel.title}`) });
      expect(within(button).getByText(panel.about)).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: /^Invitații/ }));
    expect(onGo).toHaveBeenCalledWith("/admin/tehnic/invitatii");
  });
});
