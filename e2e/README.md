# Sportie E2E tests (Playwright)

Runs in Docker against the dev stack, so you don't need Node on your Mac.

```bash
just up-video      # in one terminal: the app, with YOLO + OpenCV
just e2e           # in another: runs every test in e2e/tests
just e2e --grep heatmap
```

## Watching a run

The Docker container has no screen, so `--headed` doesn't work there. To watch the browser,
run Playwright on your Mac against the same Docker stack. This needs Node.js (LTS) on your Mac.

```bash
just up-video                       # in one terminal, as usual
cd e2e
npm install
npx playwright install chromium     # once
E2E_SLOWMO=500 npx playwright test --headed    # every action waits 500 ms
npx playwright test --ui            # step through, rerun, and time-travel in Playwright's UI
```

The config paths are relative to the repo root, so the same video and clicks are used.

To stay in Docker, record a trace instead and replay it afterwards:
`just e2e --trace on`, then open the trace zip from `e2e/test-results/` at
<https://trace.playwright.dev>. The viewer runs in your browser and doesn't upload the file.

The HTML report is written to `e2e/playwright-report/index.html`. It includes a screenshot of the
dots the test clicked, the stats it read, and the heatmap.

## Video Analyzer test

`tests/video-analyzer.spec.js` signs in as `e2e-runner` and registers that user on the first run.
It then uploads the clip, clicks the 4 court corners and the player, and waits for the analysis.
It checks that all 6 stats show sensible values and that the heatmap PNG loads. At the end it
deletes the upload.

Settings live in `video-analyzer.config.json`:

| Key | Meaning |
|-----|---------|
| `video` | Path from the repo root. `backend/media/` is mounted into the test container. |
| `corners`, `player` | Where to click, in the video's own pixels (960x600 for the default clip), in click order. |
| `expectedStats` | Optional values the stats must be close to (within `tolerance`). Set to `null` to skip. |
| `analysisTimeoutSeconds` | How long to wait for the analysis. |

You can override any of these for one run:

```bash
E2E_CORNERS='[[158,234],[245,570],[954,287],[629,184]]' E2E_PLAYER='[401,292]' just e2e
E2E_VIDEO=backend/media/videos/5/other.mov E2E_EXPECT_STATS=0 just e2e
E2E_CONFIG=e2e/my-clip.config.json just e2e
```

To find the pixels for a new clip, open its first frame in any image viewer that shows cursor
coordinates. You can also run the test once and look at the `picked-points` screenshot.

## Playwright MCP agents

`.mcp.json` at the repo root starts the `playwright-test` MCP server in the e2e container. The
agents in `.claude/agents/` use it: `playwright-test-planner` plans tests,
`playwright-test-generator` writes them, and `playwright-test-healer` fixes failing ones. They
start from `tests/seed.spec.js`, which signs in and opens the Video Analyzer. Paths that the MCP
tools report are relative to `e2e/`.
