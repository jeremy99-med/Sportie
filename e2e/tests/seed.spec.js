import { expect, test } from "@playwright/test";
import { signIn } from "./support/auth.js";
import { loadConfig } from "./support/config.js";

// Starting point for the Playwright MCP agents (planner / generator / healer): a signed-in
// browser on the Video Analyzer upload page.
test("seed", async ({ page, baseURL }) => {
  await signIn(page.request, baseURL, loadConfig());
  await page.goto("/");
  await page.getByRole("button", { name: "Analyze a video" }).click();
  await expect(page.getByRole("heading", { name: "Upload a game" })).toBeVisible();
});
