#!/usr/bin/env node
import { closeBrowser, runInteractiveLogin } from "./browser.js";
import { generateMedia, getStatus } from "./flow.js";
import { runStdioServer } from "./server.js";

const command = process.argv[2] ?? "serve";

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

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
    case "generate-image":
    case "generate-video": {
      const prompt = readArg("--prompt");
      if (!prompt) {
        throw new Error(`Missing --prompt for ${command}`);
      }
      const res = await generateMedia({
        mode: command === "generate-video" ? "video" : "image",
        prompt,
        aspectRatio: readArg("--aspect"),
        projectUrl: readArg("--project"),
        outputDir: readArg("--out"),
      });
      console.log(JSON.stringify(res, null, 2));
      await closeBrowser();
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
