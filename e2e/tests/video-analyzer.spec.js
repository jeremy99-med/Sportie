import { expect, test } from "@playwright/test";
import { signIn } from "./support/auth.js";
import { loadConfig } from "./support/config.js";

const config = loadConfig();

// Label shown on each stat tile -> key in upload.summary.stats, and how to read the number back.
const STAT_TILES = [
  { label: "Distance covered", key: "distance_m", pattern: /^([\d.]+) m$/ },
  { label: "Top speed", key: "top_speed_kmh", pattern: /^([\d.]+) km\/h$/ },
  { label: "Average speed", key: "average_speed_kmh", pattern: /^([\d.]+) km\/h$/ },
  { label: "Time in left / right half", key: "left_half_pct", pattern: /^(\d+)% \/ (\d+)%$/ },
  { label: "Average space around them", key: "average_space_m", pattern: /^([\d.]+) m$/ },
  { label: "Time with open space (3 m+)", key: "open_pct", pattern: /^(\d+)%$/ },
];

test.describe("Video Analyzer", () => {
  let uploadId = null;

  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page.request, baseURL, config);
  });

  test.afterEach(async ({ page, baseURL }) => {
    if (!uploadId || !config.deleteUploadAfterTest) return;
    const { cookies } = await page.request.storageState();
    const token = cookies.find((c) => c.name === "csrftoken")?.value;
    await page.request.delete(`/api/video/uploads/${uploadId}/`, {
      headers: { "X-CSRFToken": token, Referer: baseURL },
    });
  });

  test("uploads a futsal clip, follows a player, and shows stats and a heatmap", async ({ page }, testInfo) => {
    test.setTimeout((config.analysisTimeoutSeconds + 120) * 1000);

    await test.step("open the Video Analyzer", async () => {
      await page.goto("/");
      await page.getByRole("button", { name: "Analyze a video" }).click();
      await expect(page.getByRole("heading", { name: "Upload a game" })).toBeVisible();
    });

    await test.step("upload the video", async () => {
      await page.getByLabel("Game video").setInputFiles(config.videoPath);
      await page.getByLabel("Everyone in this video knows it is being recorded and analyzed.").check();
      const uploaded = page.waitForResponse(
        (r) => r.url().endsWith("/api/video/uploads/") && r.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Upload video" }).click();
      const response = await uploaded;
      expect(response.status(), await response.text()).toBe(201);
      uploadId = (await response.json()).id;
    });

    const frame = page.getByRole("img", { name: "First frame of your video" });

    await test.step("click the 4 court corners and the player", async () => {
      await expect(frame).toBeVisible();
      // Wait for the picture to load: the picker ignores clicks until it knows the video size.
      await expect.poll(() => frame.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
      const natural = await frame.evaluate((img) => ({ width: img.naturalWidth, height: img.naturalHeight }));

      const points = [...config.corners, config.player];
      for (const [i, [x, y]] of points.entries()) {
        if (x > natural.width || y > natural.height) {
          throw new Error(`Point ${i + 1} (${x}, ${y}) is outside the ${natural.width}x${natural.height} video.`);
        }
        await expect(page.getByRole("heading", { name: `(${i + 1} of 5)` })).toBeVisible();
        // Re-measure each time: the box is the same, but this keeps it right if the layout shifts.
        const box = await frame.boundingBox();
        await frame.click({ position: { x: (x / natural.width) * box.width, y: (y / natural.height) * box.height } });
      }

      await expect(page.getByRole("heading", { name: "All set" })).toBeVisible();
      await testInfo.attach("picked-points", { body: await frame.locator("..").screenshot(), contentType: "image/png" });
    });

    await test.step("start the analysis", async () => {
      const started = page.waitForResponse((r) => r.url().endsWith(`/api/video/uploads/${uploadId}/analyze/`));
      await page.getByRole("button", { name: "Follow this player" }).click();
      const response = await started;
      expect(response.status(), await response.text()).toBe(202);
      await expect(page.getByText("Following your player.")).toBeVisible();
    });

    const failed = page.getByRole("alert").filter({ hasText: "The analysis failed" });
    const statsCard = page.locator(".card-body").filter({ hasText: "Distance covered" });

    await test.step("wait for the analysis to finish", async () => {
      await expect(statsCard.or(failed)).toBeVisible({ timeout: config.analysisTimeoutSeconds * 1000 });
      if (await failed.isVisible()) throw new Error(await failed.innerText());
    });

    const shown = {};
    await test.step("stats are displayed", async () => {
      for (const { label, key, pattern } of STAT_TILES) {
        const tile = statsCard.locator(".border.rounded").filter({ has: page.getByText(label, { exact: true }) });
        await expect(tile).toBeVisible();
        const value = (await tile.locator(".fs-4").innerText()).trim();
        const match = value.match(pattern);
        expect(match, `"${label}" shows "${value}"`).not.toBeNull();
        shown[key] = Number(match[1]);
        if (key === "left_half_pct") expect(Number(match[1]) + Number(match[2])).toBe(100);
      }
      await testInfo.attach("stats.json", { body: JSON.stringify(shown, null, 2), contentType: "application/json" });

      // A stat tile shows 0 when the backend left it out, so a working run has real movement.
      expect(shown.distance_m, "distance covered").toBeGreaterThan(0);
      expect(shown.top_speed_kmh, "top speed").toBeGreaterThan(0);
      expect(shown.average_speed_kmh, "average speed").toBeGreaterThan(0);
      expect(shown.top_speed_kmh).toBeGreaterThanOrEqual(shown.average_speed_kmh);
      expect(shown.average_space_m, "average space").toBeGreaterThan(0);
      for (const key of ["left_half_pct", "open_pct"]) {
        expect(shown[key]).toBeGreaterThanOrEqual(0);
        expect(shown[key]).toBeLessThanOrEqual(100);
      }
    });

    if (config.expectedStats) {
      await test.step(`stats are within ${config.tolerance * 100}% of the expected values`, async () => {
        for (const [key, expected] of Object.entries(config.expectedStats)) {
          const margin = Math.max(Math.abs(expected) * config.tolerance, 1);
          expect.soft(shown[key], `${key}: got ${shown[key]}, expected about ${expected}`).toBeGreaterThanOrEqual(expected - margin);
          expect.soft(shown[key], `${key}: got ${shown[key]}, expected about ${expected}`).toBeLessThanOrEqual(expected + margin);
        }
      });
    }

    await test.step("a heatmap is produced", async () => {
      const heatmap = page.getByRole("img", { name: "Where the player spent the most time" });
      await expect(heatmap).toBeVisible();
      await expect.poll(() => heatmap.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0);

      const response = await page.request.get(await heatmap.getAttribute("src"));
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
      expect((await response.body()).length).toBeGreaterThan(1000);
      await testInfo.attach("heatmap.png", { body: await response.body(), contentType: "image/png" });
    });

    await test.step("the top-down video is produced", async () => {
      await expect(statsCard.locator("video")).toHaveAttribute("src", /.+/);
    });
  });
});
