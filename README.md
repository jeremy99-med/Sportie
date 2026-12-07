# Sportie

Sportie is organized as a React frontend and a Django backend, with each of the
two product features kept separate on both sides of the application.

## Project structure

```text
frontend/
  src/
    features/
      community-game-ranker/  # Daily games, importance scores, community votes
      video-analyzer/         # Uploads, video review, tactical visualizations
    App.jsx
    main.jsx
backend/
  config/                     # Django settings and project URLs
  apps/
    community_game_ranker/    # Game data, scoring, votes, external integrations
    video_analyzer/            # Video pipeline, tracking, tactical analysis
e2e/                          # Playwright end-to-end tests (run in Docker)
```

The React feature folders are intended for feature UI, API calls, and
feature-specific state. Django feature apps own their models, business logic,
API endpoints, and tests. Shared utilities belong in shared modules only when
both features need them.

## Stack

- Frontend: React and JavaScript, Vite, Bootstrap
- Backend: Python and Django (including Django authentication)
- Database: PostgreSQL via psycopg
- Tests: pytest and pytest-django; Playwright for end-to-end tests
- Video analysis: OpenCV and Ultralytics YOLO (optional dependencies)

## Getting started

### Docker

Install Docker Desktop, then activate the `dev` profile to start the frontend,
backend, and PostgreSQL with Django debug mode enabled:

```bash
docker compose --profile dev up --build
```

Open the React app at <http://localhost:5173> and the Django admin at
<http://localhost:8000/admin/>. The database starts with development-only
credentials and keeps its data in a named Docker volume. To stop the services,
press Ctrl+C and run `docker compose --profile dev down`. To also remove the
local database volume, run `docker compose --profile dev down --volumes`. The
`--profile dev` flag is required because every app service belongs to that
profile. The end-to-end test runner is in a separate `e2e` profile (see below).

The default backend image installs the core dependencies. To include OpenCV
and YOLO in the image, set the build argument while starting the dev profile:

```bash
INSTALL_VIDEO_DEPS=true docker compose --profile dev up --build
```

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
python manage.py check
```

Configure the PostgreSQL connection in `backend/.env` before running database
migrations or starting the backend. Install the optional video dependencies
when working on the analyzer:

```bash
python -m pip install -r requirements-video.txt
```

Run backend tests with `pytest` from `backend/`.

### Frontend

Install Node.js (LTS), then run:

```bash
cd frontend
npm install
npm run dev
```

Node.js is required to install the frontend packages and run the Vite
development server.

## End-to-end tests

The Playwright tests in `e2e/` drive the real app in a browser. They run in a
Docker container, so Node.js is not needed on your machine. Start the stack with
the video dependencies, then run the tests from another terminal:

```bash
INSTALL_VIDEO_DEPS=true docker compose --profile dev up --build   # or: just up-video
just e2e                                                        # or: just e2e --grep heatmap
```

Without `just`, run the same command yourself:

```bash
docker compose --profile dev --profile e2e run --rm e2e
```

The Video Analyzer test (`e2e/tests/video-analyzer.spec.js`) uploads a futsal
clip from `backend/media/` and clicks the four court corners and a player. It
waits for the analysis, then checks that the six player stats and the heatmap
are shown. Each upload needs its own clicks, so the clip, the click positions
(in the video's pixels) and the expected stats are set in
`e2e/video-analyzer.config.json`. You can also override them for one run:

```bash
E2E_CORNERS='[[158,234],[245,570],[954,287],[629,184]]' E2E_PLAYER='[401,292]' just e2e
E2E_VIDEO=backend/media/videos/5/other.mov E2E_EXPECT_STATS=0 just e2e
```

`--headed` doesn't work inside the container because it has no screen. To watch
the browser, install Node.js and run the tests on your Mac against the same stack:

```bash
cd e2e && npm install && npx playwright install chromium
E2E_SLOWMO=500 npx playwright test --headed   # or: npx playwright test --ui
```

The HTML report is written to `e2e/playwright-report/index.html`. It includes
the points that were clicked, the stats that were read, and the heatmap. See
[e2e/README.md](e2e/README.md) for every setting and for the Playwright MCP
agents (planner, generator, healer) that Claude Code can use to write and fix
these tests.
