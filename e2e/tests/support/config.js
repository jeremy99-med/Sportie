import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Paths in the config are relative to the repo root. In Docker the repo's e2e/ and
// backend/media/ are mounted at the same relative spots under /sportie, so they resolve there too.
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const DEFAULT_CONFIG = path.join(REPO_ROOT, "e2e/video-analyzer.config.json");

function parseJsonEnv(name) {
  const raw = process.env[name];
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${name} must be JSON, got: ${raw}`);
  }
}

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number" && v >= 0);
}

// Loads e2e/video-analyzer.config.json (or E2E_CONFIG), then applies env overrides:
//   E2E_VIDEO, E2E_CORNERS='[[x,y],[x,y],[x,y],[x,y]]', E2E_PLAYER='[x,y]',
//   E2E_USERNAME, E2E_PASSWORD, E2E_ANALYSIS_TIMEOUT (seconds), E2E_EXPECT_STATS=0 (skip value check).
export function loadConfig() {
  const file = process.env.E2E_CONFIG ? path.resolve(REPO_ROOT, process.env.E2E_CONFIG) : DEFAULT_CONFIG;
  const config = JSON.parse(fs.readFileSync(file, "utf8"));

  config.video = process.env.E2E_VIDEO || config.video;
  config.corners = parseJsonEnv("E2E_CORNERS") ?? config.corners;
  config.player = parseJsonEnv("E2E_PLAYER") ?? config.player;
  config.username = process.env.E2E_USERNAME || config.username || "e2e-runner";
  config.password = process.env.E2E_PASSWORD || config.password || "Sportie-e2e-only-2026!";
  if (process.env.E2E_ANALYSIS_TIMEOUT) config.analysisTimeoutSeconds = Number(process.env.E2E_ANALYSIS_TIMEOUT);
  if (process.env.E2E_EXPECT_STATS === "0") config.expectedStats = null;

  config.videoPath = path.resolve(REPO_ROOT, config.video);
  if (!fs.existsSync(config.videoPath)) {
    throw new Error(`Test video not found: ${config.videoPath}. Set "video" in ${file} or E2E_VIDEO.`);
  }
  if (!(Array.isArray(config.corners) && config.corners.length === 4 && config.corners.every(isPoint))) {
    throw new Error(`"corners" must be 4 [x, y] points in video pixels, got ${JSON.stringify(config.corners)}`);
  }
  if (!isPoint(config.player)) {
    throw new Error(`"player" must be one [x, y] point in video pixels, got ${JSON.stringify(config.player)}`);
  }
  return config;
}
