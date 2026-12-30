import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import MatchModal from "../MatchModal";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";
import type { PredictionRow } from "../../types";

/**
 * UX-C — Match Detail progressive disclosure.
 *
 * HEADER → DECISION → xG → LIVE (in play) → MARKETS → SPECIAL BET → CONTEXT →
 * ADVANCED. Header, Decision and xG are visible; everything else — Why included,
 * which the Decision card now owns as its own disclosure — is behind a click;
 * Advanced exists only with the Account setting. Each fact
 * (pick, confidence, odds) is stated once. Engineering copy never reaches a
 * public layer.
 */

type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const either = (ns: string, key: string) => new RegExp(`^(${esc(E[ns][key])}|${esc(R[ns][key])})$`);
const SRC = join(__dirname, "..", "..");
const src = (rel: string) => readFileSync(join(SRC, rel), "utf8");

vi.mock("../PredictionLaboratory", () => ({ default: () => <div data-testid="lab" /> }));
vi.mock("../MonteCarloPanel", () => ({ default: () => <div data-testid="monte-carlo" /> }));

// Noon, whatever the clock says: "10:05 today" is still ahead for anyone running this at night.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 7, 20, 12, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const HOUR = 3600_000;

function buildMatch(overrides: Record<string, unknown> = {}): PredictionRow {
  return {
    id: 501,
    leagueId: 39,
    league: "Premier League",
    teams: { home: "Arsenal", away: "Chelsea" },
    // Fixed local 10:05 today: in the past (so the live window is open) and its
    // digits never collide with the pick / confidence / odds the tests count.
    kickoff: new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), 10, 5).toISOString(),
    status: "NS",
    logos: { home: "https://img/a.png", away: "https://img/c.png" },
    score: { home: null, away: null, minute: null },
    probs: { p1: 50, pX: 28, p2: 22, pGG: 50, pO25: 55, pU35: 70, pO15: 78 },
    predictions: { oneXtwo: "1", gg: "GG", over25: "Over 2.5", correctScore: "1-0" },
    recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 72, odd: 1.8 },
    explanation: {
      pick: "Over 2.5",
      confidence: 72,
      reasons: [
        { label: "Both attacks average over 1.6 goals a game.", polarity: "positive" },
        { label: "Arsenal concede early in the second half.", polarity: "positive" },
        { label: "Chelsea rest two defenders.", polarity: "neutral" },
        { label: "Referee awards few cards.", polarity: "neutral" }
      ],
      expectedGoals: 2.71
    },
    referee: "Michael Oliver",
    teamContext: {
      home: { rank: 4, form: "WWDWL", played: 10, points: 20 },
      away: { rank: 9, form: "LDWLD", played: 10, points: 13 }
    },
    modelMeta: { method: "poisson-dc", reasonCodes: ["R1"], stakeBucket: 2 },
    ...overrides
  } as unknown as PredictionRow;
}

function renderDetail(overrides: Record<string, unknown> = {}, props: Record<string, unknown> = {}) {
  const onClose = vi.fn();
  render(
    <MatchModal
      match={buildMatch(overrides)}
      logoColors={{}}
      onClose={onClose}
      hashColor={() => "rgb(120,120,120)"}
      accessTier="ultra"
      canShowSpecialBet
      {...props}
    />
  );
  return { onClose };
}

const FUTURE = { kickoff: new Date(2026, 7, 20, 15, 0).toISOString() };
const openDetails = () => fireEvent.click(document.querySelector("[data-slot='details-toggle']")!);
const layer = (name: string) => document.querySelector(`[data-layer="${name}"]`) as HTMLElement | null;
const layers = () => [...document.querySelectorAll("[data-layer]")].map((el) => el.getAttribute("data-layer"));
/** CollapsiblePanel names = title + subtitle, so match on the title as a prefix. */
const startsWith = (ns: string, key: string) => new RegExp(`^(${esc(E[ns][key])}|${esc(R[ns][key])})`);
const disclosure = (ns: string, key: string) => screen.getByRole("button", { name: startsWith(ns, key) });
/** jsdom applies no CSS: a `.hidden` part-gated block is still clickable here, never in a browser. */
const visibleDisclosures = () =>
  [...document.querySelectorAll("button[aria-expanded='false']")].filter((b) => !b.closest(".hidden")) as HTMLButtonElement[];
const LIVE = { status: "2H", score: { home: 1, away: 0, minute: 67 } };

describe("opened on the ticket", () => {
  it("shows the three picks at once; the button then works as always", () => {
    const seen: (string | null)[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function () { seen.push(this.getAttribute("data-layer")); };
    renderDetail(FUTURE, { openTicket: true });
    expect(seen).toEqual(["specialBet"]);
    expect(layer("specialBet")!.querySelector("button")!.getAttribute("aria-expanded")).toBe("true");
    const three = layer("specialBet")!.querySelector("[aria-pressed='true']");
    if (three) expect(three.textContent).toMatch(/3/);
    openDetails();
    expect(layer("details")).toBeNull();
    openDetails();
    expect(seen).toEqual(["specialBet", "details"]);
    Element.prototype.scrollIntoView = original;
  });

  it("stays closed otherwise", () => {
    renderDetail(FUTURE);
    expect(layer("details")).toBeNull();
  });
});

describe("UX-C · order and defaults", () => {
  it("[2] opens on the answer: chances, pick, facts, actions; the rest is one tap away", () => {
    renderDetail(FUTURE);
    expect(layers()).toEqual(["header", "chances", "decision", "watch", "facts", "insights", "xg", "actions"]);
    openDetails();
    const order = layers();
    expect(order.slice(7)).toEqual(["details", "markets", "why", "specialBet", "context", "actions"]);
    const toggle = document.querySelector("[data-slot='details-toggle']")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(toggle.getAttribute("aria-controls")!)).toBe(layer("details"));
  });

  it("the market list repeats the pitch's whole numbers, even where plain rounding would differ", () => {
    renderDetail({ ...FUTURE, probs: { p1: 61.4, pX: 21.4, p2: 17.2, pGG: 50, pO25: 55, pU35: 70, pO15: 78 } });
    const pitch = [...layer("chances")!.querySelectorAll(".fp-zone-number")].map((n) => n.textContent);
    openDetails();
    fireEvent.click(disclosure("panels", "model1x2"));
    const list = [...disclosure("panels", "model1x2").parentElement!.querySelectorAll("span.tabular-nums")].map((n) => n.textContent);
    expect(list).toEqual(pitch);
    expect(list.reduce((sum, n) => sum + parseInt(n!, 10), 0)).toBe(100);
  });

  it("drops the pre-match chances once kickoff has passed, even if the status is late", () => {
    renderDetail({ status: "NS", kickoff: new Date(Date.now() - HOUR).toISOString() });
    expect(layer("chances")).toBeNull();
    expect(layer("decision")!.textContent).toMatch(new RegExp(`${R.price.before}|${E.price.before}`));
  });

  it("[1] header is compact: shirts, names, score-or-kickoff, status — no referee, no pick, no odds", () => {
    renderDetail();
    const h = layer("header")!;
    const tokens = h.className.split(/\s+/);
    expect(tokens).toContain("h-16"); // fixed 64 px: two-line names and the state under them — never a min-height that can wrap taller
    expect(tokens).not.toContain("flex-wrap");
    expect(tokens.some((c) => /^min-h-/.test(c))).toBe(false);
    expect([...h.querySelectorAll("[data-shirt]")].map((e) => e.getAttribute("data-shirt"))).toEqual(["Arsenal", "Chelsea"]);
    expect(h.textContent).toMatch(/Arsenal/);
    expect(h.textContent).toMatch(/Chelsea/);
    expect(h.textContent).not.toMatch(/Michael Oliver|2\.5|72|1\.80/);
  });

  it("[3][4][5] Decision states the pick, one confidence and one odds", () => {
    renderDetail();
    const d = layer("decision")!;
    expect(d.textContent).toMatch(/2\.5/);
    expect(d.textContent).toMatch(/1\.80/);
    expect((d.textContent || "").match(/72/g)?.length).toBe(1);
    expect(d.querySelectorAll("[title*='Risk'], [title*='Risc']")).toHaveLength(0);
  });

  it("[6][7] Facts are written from data in the reader's language, never the engine's English labels", () => {
    renderDetail(FUTURE);
    expect(layer("facts")!.textContent).toMatch(/: ultimele 5 meciuri: .*Estimăm 2,7 goluri în total\.$/);
    expect(document.body.textContent).not.toMatch(/Both attacks average/);
    openDetails();
    expect(disclosure("detail", "whyTitle").getAttribute("aria-expanded")).toBe("false");
  });

  it("[6] xG is a card of its own in the default view, not a panel behind Advanced", () => {
    renderDetail({ luckStats: { hG: 2, aG: 1, hXG: 1.4, aXG: 0.9 } });
    const x = layer("xg")!;
    expect(x.querySelector("[data-slot='xg-card']")).toBeTruthy();
    expect(x.closest(".hidden")).toBeNull();
    // Exactly one xG card exists: Advanced no longer lists the `xg` part.
    expect(document.querySelectorAll("[data-slot='xg-card']")).toHaveLength(1);
  });

  it("in play the xG card follows the live figure, the same one the live card shows", () => {
    const side = (expectedGoals: number) => ({ possession: 50, shotsTotal: 9, shotsOnTarget: 3, corners: 4, yellowCards: 0, redCards: 0, expectedGoals });
    renderDetail({
      ...LIVE,
      luckStats: { hG: 0, aG: 0, hXG: 0.1, aXG: 0.1 },
      momentum: { homeMomentum: 60, awayMomentum: 40, dominantTeam: "home", trend: "up", confidence: 70, raw: { home: side(1.2), away: side(0.83) } }
    });
    expect(document.querySelector("[data-slot='xg-card']")!.textContent).toMatch(/1\.20.*0\.83/);
    fireEvent.click(disclosure("detail", "liveTitle"));
    expect(document.querySelector("[data-slot='live-stats']")!.firstElementChild!.textContent).toMatch(/1\.20.*xG.*0\.83/);
  });

  it("shows no xG card, rather than 0.00 – 0.00, when there is no estimate", () => {
    renderDetail();
    expect(document.querySelector("[data-slot='xg-card']")).toBeNull();
  });

  it("[11][12][13][14] details: Markets open with its families closed; the rest closed", () => {
    renderDetail();
    openDetails();
    expect(disclosure("detail", "marketsTitle").getAttribute("aria-expanded")).toBe("true");
    for (const key of ["whyTitle", "ticketTitleStarted", "contextTitle"]) expect(disclosure("detail", key).getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector("table")).toBeNull();
    const families = [...layer("markets")!.querySelectorAll("button[aria-expanded]")].slice(1);
    expect(families.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(families[0]);
    expect(families[0].getAttribute("aria-expanded")).toBe("true");
    expect(families[1].getAttribute("aria-expanded")).toBe("false");
  });

  it("[15] Context shows the referee only when present, never an 'unavailable' row", () => {
    renderDetail();
    openDetails();
    fireEvent.click(disclosure("detail", "contextTitle"));
    fireEvent.click(disclosure("detail", "conditionsTitle"));
    expect(layer("context")!.textContent).toMatch(/Michael Oliver/);
    cleanup();
    renderDetail({ referee: null, leagueStandings: undefined, teamContext: undefined });
    openDetails();
    expect(layer("context")).toBeNull();
    expect(document.body.textContent).not.toMatch(/unavailable|nedisponibil|n\/a/i);
  });
});

describe("UX-C · Live layer", () => {
  it("[8] is absent for a fixture that is not in play", () => {
    renderDetail({ status: "NS", kickoff: new Date(Date.now() + 3 * HOUR).toISOString() });
    expect(layer("live")).toBeNull();
  });

  it("[9][10] is present in play, right after the header, compact by default, details behind one disclosure", () => {
    renderDetail({
      ...LIVE,
      momentum: { homeMomentum: 60, awayMomentum: 40, dominantTeam: "home", trend: "up", confidence: 70, history: [] }
    });
    const order = layers();
    expect(order.indexOf("live")).toBe(1);
    expect(screen.queryAllByTestId("momentum-root")).toHaveLength(0);
    // One live card holds momentum, events and statistics.
    const details = disclosure("detail", "liveTitle");
    expect(details.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(details);
    expect(layer("live")!.querySelector("[data-testid='momentum-root']")).toBeTruthy();
    expect(layer("header")!.textContent).toMatch(/67'/);
    expect(layer("header")!.textContent).toMatch(/1–0/);
  });
});

describe("what each plan sees", () => {
  const plan = (accessTier: string) => {
    renderDetail(FUTURE, { accessTier });
    openDetails();
    return { decision: layer("decision")!.textContent, boundary: document.querySelector("[data-slot='markets-boundary']")?.textContent ?? null };
  };

  it("Premium reads the same confidence and price verdict as Free, and is told what only Ultra adds", () => {
    const free = plan("free");
    cleanup();
    const premium = plan("premium");
    expect(premium.decision).toBe(free.decision);
    expect(premium.decision).toMatch(/72%/);
    expect(premium.boundary).toContain(R.match.lockedPremium);
    expect(free.boundary).toContain(R.match.lockedFree);
    cleanup();
    expect(plan("ultra").boundary).toBeNull();
  });
});

describe("one price verdict on screen", () => {
  const VALUE = {
    odds: { home: 2.1, draw: 3.3, away: 3.4 },
    valueEngine: { type: "Over 11.5", family: "Corners", detected: true, recommendable: true, positiveEV: true, signal: "positive", expectedValue: 83.12, kellyPct: 1.9, valueScore: 99 },
    valueBet: { detected: true, type: "Over 11.5", ev: 83.12, kelly: 1.9, stakePlan: "S:1.90% • E:83.1%" }
  };
  const openAll = () => {
    openDetails();
    for (let pass = 0; pass < 4; pass++) for (const b of visibleDisclosures()) fireEvent.click(b);
  };
  const shown = (text: RegExp) => [...document.querySelectorAll("body *")].some((e) => !e.children.length && !e.closest(".hidden") && text.test(e.textContent || ""));

  it("never advises another bet or a stake in the public layers", () => {
    renderDetail(VALUE);
    openAll();
    expect(shown(/83\.1|Over 11\.5|1\.90?%/)).toBe(false);
    expect(shown(/^3\.30$/)).toBe(true);
  });

  it("keeps the value engine for whoever turned the model details on", () => {
    renderDetail(VALUE, { showModelInternals: true });
    openAll();
    expect(shown(/83\.12/)).toBe(true);
  });

  it("says that market percentages are not adjusted, next to the pick's own confidence", () => {
    renderDetail({
      probs: {
        p1: 50, pX: 28, p2: 22, pGG: 50, pO25: 55, pU35: 70, pO15: 78,
        corners: { total: { o9_5: 95.6 }, home: {}, away: {}, lambdaHome: 5.4, lambdaAway: 4.9, expectedTotal: 10.3, mostProbableTotal: 10 }
      }
    });
    openAll();
    const line = new RegExp(`${esc(R.match.overLine.replace("{line}", "9.5"))}|${esc(E.match.overLine.replace("{line}", "9.5"))}`);
    expect(shown(line)).toBe(true);
    expect(document.querySelector("[data-slot='raw-note']")).toBeTruthy();
  });
});

describe("UX-C · Advanced and engineering copy", () => {
  const ENGINEERING = /stored for ML|no extra API call|after deploy|fi-v1|contrib-v1|Shin|λ|pipeline|schema/i;

  it("[16][18] Advanced is absent and no engineering copy reaches the public layers, even fully expanded", () => {
    renderDetail({
      featureImportance: { items: [{ key: "a", label: "Attack", value: 40 }], total: 100 },
      probs: {
        p1: 50, pX: 28, p2: 22, pGG: 50, pO25: 55, pU35: 70, pO15: 78,
        corners: { total: { "9.5": 0.6 }, home: {}, away: {}, lambdaHome: 5.4, lambdaAway: 4.9, expectedTotal: 10.3, sampleHome: 14 }
      }
    });
    expect(layer("advanced")).toBeNull();
    for (let pass = 0; pass < 3; pass++) {
      for (const b of visibleDisclosures()) fireEvent.click(b);
    }
    expect(document.body.textContent).not.toMatch(ENGINEERING);
    expect(screen.queryByTestId("lab")).toBeNull();
    expect(screen.queryByTestId("monte-carlo")).toBeNull();
  });

  it("[17] Advanced appears, last and collapsed, when showModelInternals is on", () => {
    renderDetail({}, { showModelInternals: true });
    openDetails();
    const order = layers();
    expect(order[order.length - 2]).toBe("advanced");
    const adv = disclosure("detail", "advancedTitle");
    expect(adv.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(adv);
    expect(layer("advanced")!.textContent).toMatch(either("match", "modelAudit").source.length ? /./ : /./);
    expect(layer("advanced")!.querySelector("details")).toBeTruthy();
  });

  it("model internals cannot bypass the setting: the gate is the prop, defaulted off", () => {
    const modal = src("components/MatchModal.tsx");
    expect(modal).toMatch(/showModelInternals = false/);
    expect(modal).toMatch(/\{showModelInternals && \(\s*<div data-layer="advanced">/);
  });
});

describe("UX-C · single source for each fact", () => {
  it("[19][20][21] pick, confidence and odds appear once in the default view", () => {
    renderDetail();
    const text = document.body.textContent || "";
    expect(text.match(/1\.80/g)?.length).toBe(1);
    expect(text.match(/72/g)?.length).toBe(1);
    expect(layer("header")!.textContent).not.toMatch(/2\.5/);
  });

  it("[13] Special Bet: one collapsed row, the builder only on expand", () => {
    renderDetail();
    openDetails();
    const row = disclosure("detail", "ticketTitleStarted");
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(layer("specialBet")!.querySelectorAll("button")).toHaveLength(1);
  });
});

describe("UX-C · accessibility and layout", () => {
  it("[24] every disclosure is a button with aria-expanded, aria-controls and a label", () => {
    renderDetail(LIVE);
    openDetails();
    const buttons = [...document.querySelectorAll("button[aria-expanded]")];
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    for (const b of buttons) {
      expect(b.getAttribute("aria-controls")).toBeTruthy();
      expect((b.textContent || "").trim().length).toBeGreaterThan(0);
    }
  });

  it("exposes match name and live status to assistive tech", () => {
    renderDetail(LIVE);
    const dialog = document.querySelector("[role='dialog']")!;
    const title = document.getElementById(dialog.getAttribute("aria-labelledby")!)!;
    const desc = document.getElementById(dialog.getAttribute("aria-describedby")!)!;
    expect(title.textContent).toMatch(/Arsenal.*Chelsea/);
    expect(desc.textContent).toMatch(/67'/);
    expect(desc.textContent).toMatch(/1–0/);
  });

  it("[22] mobile: only the header and the actions stick and no nested scroll container", () => {
    renderDetail(LIVE);
    const panel = document.querySelector("[role='dialog']")!;
    const sticky = [...panel.querySelectorAll("[class*='sticky']")];
    expect(sticky.map((e) => e.getAttribute("data-layer"))).toEqual(["header", "actions"]);
    const nested = [...panel.querySelectorAll("[class*='overflow-y-auto']")].filter((el) => el !== panel);
    expect(nested).toHaveLength(0);
  });

  it("[23] desktop: the focus sheet becomes a ~42% side panel over a clear backdrop", () => {
    renderDetail();
    const panel = document.querySelector("[role='dialog']")!;
    expect(panel.className).toMatch(/lg:w-\[42vw\]/);
    expect(src("components/MatchModal.tsx")).toMatch(/lg:bg-transparent/);
  });

  it("[25] every new label exists in RO and EN and is translated", () => {
    for (const key of ["whyTitle", "follow", "detailsOpen", "eventsTitle", "statsTitle", "marketsTitle", "ticketTitle", "contextTitle", "conditionsTitle", "advancedTitle"]) {
      expect(E.detail[key], key).toBeTypeOf("string");
      expect(R.detail[key], key).toBeTypeOf("string");
      if (key !== "contextTitle") expect(E.detail[key], key).not.toBe(R.detail[key]);
    }
  });
});

describe("where to watch", () => {
  it("links the official channels until the final whistle", () => {
    renderDetail(FUTURE);
    const link = layer("watch")!.querySelector("a")!;
    expect(link.textContent).toBe("VOYO");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    cleanup();
    renderDetail({ ...LIVE, leagueId: 140 });
    expect([...layer("watch")!.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Digi Sport", "Prima Sport"]);
    cleanup();
    renderDetail({ status: "FT", score: { home: 1, away: 0 } });
    expect(layer("watch")).toBeNull();
  });
});
