import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AccountMenu from "./AccountMenu";
import ConsumerShell from "./ConsumerShell";
import { ACCOUNT_NAV_ITEMS, PRIMARY_NAV_ITEMS, isAccountView, slugToView, workspacePath } from "./appNav";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";

/**
 * 4-tab IA, PR C: Account, Notifications and Settings leave the tab bar and
 * live behind the header avatar, which opens the account sheet.
 */

type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const either = (ns: string, key: string) => new RegExp(`^(${E[ns][key]}|${R[ns][key]})$`);

function renderMenu(overrides: Partial<Parameters<typeof AccountMenu>[0]> = {}) {
  const onNavigate = vi.fn();
  const onLogout = vi.fn(async () => {});
  render(
    <AccountMenu
      activeNav="home"
      onNavigate={onNavigate}
      onLogout={onLogout}
      email="ana.pop@example.com"
      {...overrides}
    />
  );
  return { onNavigate, onLogout };
}

const openSheet = () => fireEvent.click(screen.getByTestId("account-button"));

describe("appNav — account group", () => {
  it("the tab bar holds exactly the four primary tabs", () => {
    expect(PRIMARY_NAV_ITEMS.map((i) => i.id)).toEqual(["home", "matches", "tickets", "history"]);
  });

  it("the account sheet lists Account · Notifications · Settings, in that order", () => {
    expect(ACCOUNT_NAV_ITEMS.map((i) => i.id)).toEqual(["profile", "notifications", "settings"]);
  });

  it("isAccountView is true only for the three account views", () => {
    expect(["profile", "notifications", "settings"].every((v) => isAccountView(v as never))).toBe(true);
    expect(["home", "matches", "tickets", "history", "statistics"].some((v) => isAccountView(v as never))).toBe(false);
  });

  it("old account slugs still resolve, so bookmarks keep working", () => {
    expect(slugToView("account")).toBe("profile");
    expect(slugToView("notifications")).toBe("notifications");
    expect(slugToView("settings")).toBe("settings");
    expect(workspacePath("profile")).toBe("/workspace/account");
  });
});

describe("AccountMenu", () => {
  afterEach(cleanup);

  it("renders a labelled avatar button showing the email's initial, closed by default", () => {
    renderMenu();
    const button = screen.getByRole("button", { name: either("shell", "accountMenu") });
    expect(button.textContent).toContain("A");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a dialog with the three account rows and a logout action", () => {
    renderMenu();
    openSheet();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("ana.pop@example.com")).toBeTruthy();
    for (const key of ["account", "notifications", "settings"]) {
      expect(within(dialog).getByRole("button", { name: either("nav", key) })).toBeTruthy();
    }
    expect(within(dialog).getByRole("button", { name: either("dash", "logout") })).toBeTruthy();
  });

  it("a row navigates to its view and closes the sheet", () => {
    const { onNavigate } = renderMenu();
    openSheet();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: either("nav", "settings") }));
    expect(onNavigate).toHaveBeenCalledWith("settings");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("logout calls onLogout once, stays busy while it runs, then closes the sheet", async () => {
    let finish: () => void = () => {};
    const onLogout = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { onNavigate } = renderMenu({ onLogout });
    openSheet();
    const button = within(screen.getByRole("dialog")).getByRole("button", { name: either("dash", "logout") });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    // Busy: Escape cannot dismiss a sign-out in flight.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => finish());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("a failed logout leaves the sheet open and the button usable again", async () => {
    const onLogout = vi.fn(async () => {
      throw new Error("network");
    });
    renderMenu({ onLogout });
    openSheet();
    const button = within(screen.getByRole("dialog")).getByRole("button", { name: either("dash", "logout") });
    await act(async () => fireEvent.click(button));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("marks the current account view inside the sheet and the avatar as active", () => {
    renderMenu({ activeNav: "notifications" });
    const avatar = screen.getByTestId("account-button");
    expect(avatar.getAttribute("data-active")).toBe("true");
    // No tab is current on an account view, so the avatar's name says where you are.
    expect(avatar.getAttribute("aria-label")).toMatch(new RegExp(`(${E.nav.notifications}|${R.nav.notifications})$`));
    openSheet();
    const current = within(screen.getByRole("dialog")).getByRole("button", { name: either("nav", "notifications") });
    expect(current.getAttribute("aria-current")).toBe("page");
  });

  it("the avatar is not active on a tab view", () => {
    renderMenu({ activeNav: "matches" });
    expect(screen.getByRole("button", { name: either("shell", "accountMenu") }).getAttribute("data-active")).toBe("false");
  });

  it("falls back to a neutral glyph when there is no email", () => {
    renderMenu({ email: "" });
    expect(screen.getByRole("button", { name: either("shell", "accountMenu") }).textContent).toContain("?");
  });
});

describe("ConsumerShell — account slot", () => {
  afterEach(cleanup);

  it("renders the account slot in the bar and no account tab", () => {
    render(
      <ConsumerShell
        activeNav="profile"
        onNavigate={() => {}}
        date="2026-08-21"
        onDateChange={() => {}}
        accountSlot={<button type="button">avatar-slot</button>}
      >
        <div>content</div>
      </ConsumerShell>
    );
    expect(within(screen.getByTestId("context-bar")).getByText("avatar-slot")).toBeTruthy();
    expect(document.querySelectorAll('[data-nav="profile"]')).toHaveLength(0);
    // On an account view no tab claims to be the current page.
    expect(document.querySelectorAll('[data-nav][aria-current="page"]')).toHaveLength(0);
  });

  it("yields the plan card below 360px, where the avatar needs its room (measured: it slid under Predict at 320)", () => {
    render(
      <ConsumerShell
        activeNav="home"
        onNavigate={() => {}}
        date="2026-08-21"
        onDateChange={() => {}}
        statusSlot={<span data-testid="plan">plan</span>}
        accountSlot={<button type="button">avatar-slot</button>}
      >
        <div>content</div>
      </ConsumerShell>
    );
    expect(screen.getByTestId("plan").parentElement?.className).toContain("max-[359px]:hidden");
  });
});

describe("AccountMenu — unread notifications (navigation step 3)", () => {
  afterEach(cleanup);

  it("shows a dot on the avatar and names the count when there are unseen notifications", () => {
    renderMenu({ unseenNotifications: 3 });
    const avatar = screen.getByTestId("account-button");
    expect(avatar.querySelector("[data-testid='account-unread-dot']")).toBeTruthy();
    expect(avatar.getAttribute("aria-label")).toMatch(/3/);
  });

  it("puts the count next to Notificări inside the sheet", () => {
    renderMenu({ unseenNotifications: 3 });
    openSheet();
    const row = within(screen.getByRole("dialog")).getByRole("button", { name: /^(Notificări|Notifications)/ });
    expect(row.querySelector("[data-testid='account-unread-count']")?.textContent).toBe("3");
  });

  it("shows no dot and no count at zero", () => {
    renderMenu({ unseenNotifications: 0 });
    expect(screen.getByTestId("account-button").querySelector("[data-testid='account-unread-dot']")).toBeNull();
    expect(screen.getByTestId("account-button").getAttribute("aria-label")).toMatch(either("shell", "accountMenu"));
    openSheet();
    expect(screen.queryByTestId("account-unread-count")).toBeNull();
  });

  it("caps the visible count at 9+", () => {
    renderMenu({ unseenNotifications: 14 });
    openSheet();
    expect(screen.getByTestId("account-unread-count").textContent).toBe("9+");
  });
});

describe("AccountMenu — plan ring (navigation step 4)", () => {
  afterEach(cleanup);

  it.each([
    ["free", "--fp-tier-free"],
    ["premium", "--fp-tier-premium"],
    ["ultra", "--fp-tier-ultra"]
  ] as const)("rings the avatar in the %s tier colour and names the plan", (tier, token) => {
    renderMenu({ tier });
    const avatar = screen.getByTestId("account-button");
    const face = avatar.querySelector("[data-testid='account-avatar-face']")!;
    // Built by concatenation: Tailwind scans test files too, and a templated
    // arbitrary-value class literal here compiled into invalid CSS and broke the build.
    expect(face.className).toContain("ring-" + "[var(" + token + ")]");
    expect(face.getAttribute("data-tier")).toBe(tier);
    expect(avatar.getAttribute("aria-label")).toMatch(new RegExp(`(Plan ${tier}|${tier} plan)`, "i"));
  });

  it("draws no ring when the plan is unknown", () => {
    renderMenu();
    const face = screen.getByTestId("account-button").querySelector("[data-testid='account-avatar-face']")!;
    expect(face.className).not.toContain("--fp-tier-");
  });
});
