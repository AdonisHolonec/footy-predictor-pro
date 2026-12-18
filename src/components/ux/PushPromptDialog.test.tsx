import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LocaleProvider } from "../../context/LocaleContext";
import PushPromptDialog from "./PushPromptDialog";

type Props = Parameters<typeof PushPromptDialog>[0];

const renderDialog = (over: Partial<Props> = {}) => {
  const props: Props = { open: true, status: "off", busy: false, error: null, onEnable: vi.fn(), onLater: vi.fn(), ...over };
  render(
    <LocaleProvider>
      <PushPromptDialog {...props} />
    </LocaleProvider>
  );
  return props;
};

afterEach(cleanup);

describe("PushPromptDialog", () => {
  it("lists the three benefits and turns push on from the primary action", async () => {
    const props = renderDialog();
    expect(await screen.findByText("Activează notificările", { selector: "h2, [role=heading], [id]" })).toBeTruthy();
    expect(screen.getByText(/Bilet nou publicat/)).toBeTruthy();
    expect(screen.getByText(/Bilet câștigător/)).toBeTruthy();
    expect(screen.getByText(/Meciuri cu încredere ridicată/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("push-prompt-enable"));
    expect(props.onEnable).toHaveBeenCalledTimes(1);
  });

  it("'Later' snoozes", async () => {
    const props = renderDialog();
    fireEvent.click(await screen.findByRole("button", { name: "Mai târziu" }));
    expect(props.onLater).toHaveBeenCalledTimes(1);
  });

  it("on an iPhone in Safari it explains Add to Home Screen instead of offering to enable", async () => {
    const props = renderDialog({ status: "ios-install" });
    expect(await screen.findByText(/Adaugă pe ecranul principal/)).toBeTruthy();
    expect(screen.queryByTestId("push-prompt-enable")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Am înțeles" }));
    expect(props.onLater).toHaveBeenCalledTimes(1);
  });

  it("shows why enabling failed", async () => {
    renderDialog({ error: "denied" });
    expect((await screen.findByRole("alert")).textContent).toMatch(/blocate/);
  });

  it("renders nothing when closed", () => {
    renderDialog({ open: false });
    expect(screen.queryByTestId("push-prompt-enable")).toBeNull();
  });
});
