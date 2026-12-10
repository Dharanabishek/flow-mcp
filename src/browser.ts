import { mkdirSync } from "node:fs";
import { type BrowserContext, chromium, type Page } from "playwright-core";
import { findChromeExecutable, FLOW_URL, PROFILE_DIR } from "./config.js";

let sharedContext: BrowserContext | null = null;
let sharedPage: Page | null = null;

export class FlowAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlowAuthError";
  }
}

export async function getHeadlessContext(): Promise<BrowserContext> {
  if (sharedContext) {
    return sharedContext;
  }

  mkdirSync(PROFILE_DIR, { recursive: true });
  const executablePath = findChromeExecutable();

  sharedContext = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: true,
    executablePath,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-blink-features=AutomationControlled",
    ],
  });

  sharedContext.on("close", () => {
    sharedContext = null;
    sharedPage = null;
  });

  return sharedContext;
}

export async function getFlowPage(targetUrl = FLOW_URL): Promise<Page> {
  const context = await getHeadlessContext();
  if (!sharedPage || sharedPage.isClosed()) {
    const pages = context.pages();
    sharedPage = pages[0] ?? (await context.newPage());
  }

  const currentUrl = sharedPage.url();
  if (
    !currentUrl ||
    currentUrl === "about:blank" ||
    (targetUrl !== currentUrl && !currentUrl.startsWith(targetUrl))
  ) {
    await sharedPage.goto(targetUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await sharedPage.waitForTimeout(1500);
  }

  await assertAuthenticated(sharedPage);
  return sharedPage;
}

export async function assertAuthenticated(page: Page): Promise<void> {
  const url = page.url();
  if (url.includes("accounts.google.com")) {
    throw new FlowAuthError(
      "Google Flow session is not signed in. Run `flow-mcp login` in your terminal once to sign in and save your session.",
    );
  }

  const signInButton = page
    .getByRole("button", { name: /sign in|get started|log in/i })
    .first();
  if (await signInButton.isVisible().catch(() => false)) {
    const hasPromptInput = await page
      .locator("textarea, [contenteditable='true']")
      .first()
      .isVisible()
      .catch(() => false);
    if (!hasPromptInput) {
      throw new FlowAuthError(
        "Google Flow requires sign-in. Run `flow-mcp login` in your terminal once to authenticate.",
      );
    }
  }
}

export async function runInteractiveLogin(): Promise<void> {
  mkdirSync(PROFILE_DIR, { recursive: true });
  const executablePath = findChromeExecutable();

  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    executablePath,
    acceptDownloads: true,
    viewport: { width: 1280, height: 860 },
    args: ["--disable-blink-features=AutomationControlled"],
  });

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(FLOW_URL, { waitUntil: "domcontentloaded" });

  console.error(
    `\n[flow-mcp] Browser opened at ${FLOW_URL}\n` +
      `[flow-mcp] Sign in to your Google account in the browser window.\n` +
      `[flow-mcp] Close the browser window when done to save the session to:\n` +
      `           ${PROFILE_DIR}\n`,
  );

  await new Promise<void>((resolve) => {
    context.on("close", () => resolve());
  });
}

export async function closeBrowser(): Promise<void> {
  if (sharedContext) {
    await sharedContext.close().catch(() => {});
    sharedContext = null;
    sharedPage = null;
  }
}
