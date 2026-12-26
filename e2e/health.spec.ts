import { expect, test } from "@playwright/test";
import { ADMIN_STATE, gotoWorkspace, hasAdminCreds, hasCreds } from "./helpers";

test.describe("admin panel authorization", () => {
  test.skip(!hasCreds, "E2E_EMAIL / E2E_PASSWORD not configured");

  test("a regular account is sent from the admin panel to the app", async ({ page }) => {
    await gotoWorkspace(page);
    await page.goto("/admin/utilizatori");

    await expect(page).toHaveURL(/\/workspace/, { timeout: 20_000 });
    await expect(page.getByRole("navigation", { name: "Panou admin" })).toHaveCount(0);
  });
});

/** Reads only: nothing here saves, replies, creates or publishes. */
test.describe("admin panel", () => {
  test.use({ storageState: ADMIN_STATE });
  test.skip(!hasAdminCreds, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not configured");

  test("an admin lands on the panel and every daily screen reads its data", async ({ page }) => {
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(error.message));
    await gotoWorkspace(page);
    await expect(page).toHaveURL(/\/admin/);

    // Acasă has settled, and no source failed: a failed read says so in words.
    await expect(page.getByText("Verific ce e nou")).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByText("Nu am putut citi", { exact: false })).toHaveCount(0);

    await page.goto("/admin/utilizatori");
    await expect(page.getByRole("list", { name: "Conturi" }).getByRole("button").first()).toBeVisible({ timeout: 20_000 });
    await page.goto("/admin/mesaje");
    await expect(page.getByRole("heading", { level: 1, name: "Mesaje" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Nu am putut încărca", { exact: false })).toHaveCount(0);
    await page.goto("/admin/bilete");
    await expect(page.getByTestId("today-tickets")).toBeVisible({ timeout: 20_000 });
    expect(crashes).toEqual([]);
  });

  /*
    Every instrument opens on production data. The panels render deep into the
    server's answers, so a missing field blanks the page; the heading staying up
    after the data arrived is the proof it did not.
  */
  test("every technical page opens without crashing", async ({ page }) => {
    test.slow(); // eleven pages, each allowed its slowest query
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(`${page.url()}: ${error.message}`));
    await gotoWorkspace(page);
    await page.goto("/admin/tehnic");
    const entries = page.getByRole("main").getByRole("listitem").getByRole("button");
    await expect(entries.first()).toBeVisible({ timeout: 20_000 });
    const total = await entries.count();
    expect(total).toBeGreaterThan(5);

    for (let i = 0; i < total; i += 1) {
      await entries.nth(i).click();
      await expect(page).toHaveURL(/\/admin\/tehnic\/.+/);
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.getByRole("button", { name: "← Tehnic" }).click();
      await expect(entries.first()).toBeVisible();
    }
    expect(crashes).toEqual([]);
  });
});
