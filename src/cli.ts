#!/usr/bin/env node
import { closeBrowser, runInteractiveLogin } from "./browser.js";
import { getStatus } from "./flow.js";
import { runStdioServer } from "./server.js";

const command = process.argv[2] ?? "serve";

async function main(): Promise<void> {
  switch (command) {
    case "login": {
      await runInteractiveLogin();
      break;
    }
    case "status": {
      const status = await getStatus();
      console.log(JSON.stringify(status, null, 2));
      await closeBrowser();
      if (!status.authenticated) {
        process.exitCode = 1;
      }
      break;
    }
    case "serve":
    default: {
      await runStdioServer();
      break;
    }
  }
}

main().catch(async (err) => {
  console.error(err instanceof Error ? err.message : String(err));
  await closeBrowser();
  process.exit(1);
});
