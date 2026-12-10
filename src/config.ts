import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const FLOW_URL =
  process.env.FLOW_URL?.trim() || "https://labs.google/fx/tools/flow";

export const PROFILE_DIR = resolve(
  process.env.FLOW_PROFILE_DIR?.trim() ||
    join(homedir(), ".config", "flow-mcp", "profile"),
);

export const DEFAULT_OUTPUT_DIR = resolve(
  process.env.FLOW_OUTPUT_DIR?.trim() || join(process.cwd(), "flow-outputs"),
);

const CHROME_CANDIDATES = [
  process.env.FLOW_CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
].filter((p): p is string => Boolean(p && p.trim().length > 0));

export function findChromeExecutable(): string | undefined {
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}
