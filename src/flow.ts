import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Page } from "playwright-core";
import { assertAuthenticated, getFlowPage } from "./browser.js";
import { DEFAULT_OUTPUT_DIR, FLOW_URL } from "./config.js";

export interface FlowStatusResult {
  authenticated: boolean;
  url: string;
  title: string;
  message: string;
}

export interface FlowProjectSummary {
  title: string;
  href: string;
}

export interface FlowGenerateOptions {
  prompt: string;
  mode: "video" | "image";
  aspectRatio?: string;
  projectUrl?: string;
  outputDir?: string;
  timeoutMs?: number;
}

export interface FlowGenerateResult {
  mode: "video" | "image";
  prompt: string;
  projectUrl: string;
  savedFiles: string[];
  assetUrls: string[];
}

export async function getStatus(): Promise<FlowStatusResult> {
  try {
    const page = await getFlowPage(FLOW_URL);
    return {
      authenticated: true,
      url: page.url(),
      title: await page.title(),
      message: "Authenticated and ready in headless mode.",
    };
  } catch (err) {
    return {
      authenticated: false,
      url: FLOW_URL,
      title: "",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listProjects(): Promise<{
  url: string;
  projects: FlowProjectSummary[];
}> {
  const page = await getFlowPage(FLOW_URL);
  const links = await page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll("a[href]"));
    return anchors
      .map((a) => ({
        title: (a.textContent || "").trim().replace(/\s+/g, " "),
        href: (a as HTMLAnchorElement).href,
      }))
      .filter(
        (item) =>
          item.href.includes("/project") ||
          item.href.includes("/flow") ||
          item.title.length > 0,
      )
      .slice(0, 30);
  });

  return {
    url: page.url(),
    projects: links,
  };
}

export async function createProject(name?: string): Promise<{
  projectUrl: string;
  title: string;
}> {
  const page = await getFlowPage(FLOW_URL);
  const newBtn = page
    .getByRole("button", { name: /new project|create|start/i })
    .first();

  if (await newBtn.isVisible().catch(() => false)) {
    await newBtn.click();
    await page.waitForTimeout(1500);
  }

  if (name) {
    const titleInput = page
      .locator("input[aria-label*='title' i], input[placeholder*='project' i]")
      .first();
    if (await titleInput.isVisible().catch(() => false)) {
      await titleInput.fill(name);
      await titleInput.press("Enter");
    }
  }

  await assertAuthenticated(page);
  return {
    projectUrl: page.url(),
    title: await page.title(),
  };
}

async function selectModeAndAspect(
  page: Page,
  mode: "video" | "image",
  aspectRatio?: string,
): Promise<void> {
  const modePattern =
    mode === "video" ? /video|frames to video|text to video/i : /image|create image/i;
  const modeButton = page.getByRole("button", { name: modePattern }).first();
  if (await modeButton.isVisible().catch(() => false)) {
    await modeButton.click().catch(() => {});
  }

  if (aspectRatio) {
    const ratioButton = page
      .getByRole("button", { name: new RegExp(aspectRatio, "i") })
      .first();
    if (await ratioButton.isVisible().catch(() => false)) {
      await ratioButton.click().catch(() => {});
    }
  }
}

async function collectAssetUrls(
  page: Page,
  mode: "video" | "image",
): Promise<string[]> {
  return page.evaluate((targetMode) => {
    const urls = new Set<string>();
    if (targetMode === "video") {
      for (const el of document.querySelectorAll("video, video source")) {
        const src = (el as HTMLVideoElement | HTMLSourceElement).src;
        if (src && (src.startsWith("http") || src.startsWith("blob:"))) {
          urls.add(src);
        }
      }
    } else {
      for (const el of document.querySelectorAll("img")) {
        const img = el as HTMLImageElement;
        if (
          img.src &&
          img.naturalWidth >= 256 &&
          (img.src.startsWith("http") || img.src.startsWith("blob:"))
        ) {
          urls.add(img.src);
        }
      }
    }
    return Array.from(urls);
  }, mode);
}

async function saveUrlFromPage(
  page: Page,
  assetUrl: string,
  outputDir: string,
  index: number,
  ext: string,
): Promise<string> {
  mkdirSync(outputDir, { recursive: true });
  const filename = `flow-${Date.now()}-${index + 1}.${ext}`;
  const outPath = resolve(join(outputDir, filename));

  const bytes = await page.evaluate(async (url) => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch asset (${res.status})`);
    }
    const buf = await res.arrayBuffer();
    return Array.from(new Uint8Array(buf));
  }, assetUrl);

  writeFileSync(outPath, Buffer.from(bytes));
  return outPath;
}

export async function generateMedia(
  options: FlowGenerateOptions,
): Promise<FlowGenerateResult> {
  const page = await getFlowPage(options.projectUrl || FLOW_URL);
  const outputDir = resolve(options.outputDir || DEFAULT_OUTPUT_DIR);
  const timeoutMs = options.timeoutMs ?? 180000;

  await selectModeAndAspect(page, options.mode, options.aspectRatio);

  const beforeUrls = new Set(await collectAssetUrls(page, options.mode));

  const promptBox = page
    .locator("textarea, [contenteditable='true'][role='textbox']")
    .first();
  if (!(await promptBox.isVisible().catch(() => false))) {
    throw new Error(
      "Could not locate the Google Flow prompt input on the current page. Run `flow_inspect_page` to inspect visible controls.",
    );
  }

  await promptBox.click();
  await promptBox.fill(options.prompt);

  const submitBtn = page
    .getByRole("button", { name: /generate|create|send|arrow_forward/i })
    .last();
  if (await submitBtn.isVisible().catch(() => false)) {
    await submitBtn.click();
  } else {
    await promptBox.press("Enter");
  }

  const deadline = Date.now() + timeoutMs;
  let newUrls: string[] = [];

  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const current = await collectAssetUrls(page, options.mode);
    newUrls = current.filter((u) => !beforeUrls.has(u));
    if (newUrls.length > 0) {
      break;
    }
  }

  if (newUrls.length === 0) {
    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for ${options.mode} generation in Google Flow.`,
    );
  }

  const ext = options.mode === "video" ? "mp4" : "png";
  const savedFiles: string[] = [];
  for (let i = 0; i < newUrls.length; i += 1) {
    try {
      const saved = await saveUrlFromPage(page, newUrls[i], outputDir, i, ext);
      savedFiles.push(saved);
    } catch {
      // Skip non-fetchable preview URLs; caller still receives assetUrls.
    }
  }

  return {
    mode: options.mode,
    prompt: options.prompt,
    projectUrl: page.url(),
    savedFiles,
    assetUrls: newUrls,
  };
}

export async function downloadAsset(
  assetUrl: string,
  outputDir?: string,
  filename?: string,
): Promise<{ savedPath: string }> {
  const page = await getFlowPage(FLOW_URL);
  const dir = resolve(outputDir || DEFAULT_OUTPUT_DIR);
  mkdirSync(dir, { recursive: true });
  const targetName = filename || `flow-asset-${Date.now()}.bin`;
  const savedPath = resolve(join(dir, targetName));

  const bytes = await page.evaluate(async (url) => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return Array.from(new Uint8Array(await res.arrayBuffer()));
  }, assetUrl);

  writeFileSync(savedPath, Buffer.from(bytes));
  return { savedPath };
}

export async function inspectPage(): Promise<{
  url: string;
  title: string;
  buttons: string[];
  inputs: string[];
}> {
  const page = await getFlowPage(FLOW_URL);
  return page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"))
      .map((b) => (b.textContent || b.getAttribute("aria-label") || "").trim())
      .filter(Boolean)
      .slice(0, 40);
    const inputs = Array.from(
      document.querySelectorAll("textarea, input, [contenteditable='true']"),
    )
      .map((el) =>
        (
          el.getAttribute("placeholder") ||
          el.getAttribute("aria-label") ||
          el.tagName
        ).trim(),
      )
      .filter(Boolean)
      .slice(0, 20);
    return {
      url: window.location.href,
      title: document.title,
      buttons,
      inputs,
    };
  });
}
