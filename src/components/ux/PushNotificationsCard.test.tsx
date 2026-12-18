import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LocaleProvider } from "../../context/LocaleContext";

vi.mock("../../services/pushService", async () => {
  const actual = await vi.importActual<typeof import("../../services/pushService")>("../../services/pushService");
  return {
    ...actual,
    getPushStatus: vi.fn(),
    enablePush: vi.fn(),
    disablePush: vi.fn(),
    sendTestPush: vi.fn(),
    syncPushSubscription: vi.fn(async () => true)
  };
});

import * as push from "../../services/pushService";
import PushNotificationsCard from "./PushNotificationsCard";

const renderCard = () =>
  render(
    <LocaleProvider>
      <PushNotificationsCard userId="u1" />
    </LocaleProvider>
  );

beforeEach(() => {
  vi.mocked(push.getPushStatus).mockReset();
  vi.mocked(push.enablePush).mockReset();
  vi.mocked(push.disablePush).mockReset();
  vi.mocked(push.sendTestPush).mockReset();
});
afterEach(cleanup);

describe("PushNotificationsCard", () => {
  it("turns push on from the off state and then offers a test", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("off");
    vi.mocked(push.enablePush).mockResolvedValue("on");
    renderCard();
    const toggle = await screen.findByRole("button", { name: "Activează" });
    fireEvent.click(toggle);
    await screen.findByText("Active pe acest dispozitiv");
    expect(push.enablePush).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Trimite un test" })).toBeTruthy();
  });

  it("turns push off", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("on");
    vi.mocked(push.disablePush).mockResolvedValue(undefined);
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Dezactivează" }));
    await screen.findByText("Oprite pe acest dispozitiv");
  });

  it("re-syncs an existing subscription to the signed-in user", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("on");
    renderCard();
    await waitFor(() => expect(push.syncPushSubscription).toHaveBeenCalled());
  });

  it("explains iOS installation instead of offering a button that cannot work", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("ios-install");
    renderCard();
    await screen.findByText(/Adaugă pe ecranul principal/);
    expect(screen.queryByRole("button", { name: "Activează" })).toBeNull();
  });

  it("says when the browser blocked notifications", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("off");
    vi.mocked(push.enablePush).mockRejectedValue(new push.PushError("denied"));
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Activează" }));
    await screen.findByText(/blocate pentru acest site/);
  });

  it("reports how many devices got the test", async () => {
    vi.mocked(push.getPushStatus).mockResolvedValue("on");
    vi.mocked(push.sendTestPush).mockResolvedValue(2);
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Trimite un test" }));
    await screen.findByText("Test trimis pe 2 dispozitive.");
  });
});
