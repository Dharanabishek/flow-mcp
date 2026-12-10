import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { closeBrowser } from "./browser.js";
import {
  createProject,
  downloadAsset,
  generateMedia,
  getStatus,
  inspectPage,
  listProjects,
} from "./flow.js";

function jsonContent(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errorContent(err: unknown) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: err instanceof Error ? err.message : String(err),
      },
    ],
  };
}

export function createFlowMcpServer(): McpServer {
  const server = new McpServer({
    name: "flow-mcp",
    version: "0.1.0",
  });

  server.tool(
    "flow_status",
    "Check whether the saved headless Google Flow session is signed in and ready.",
    {},
    async () => {
      try {
        return jsonContent(await getStatus());
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_list_projects",
    "List visible Google Flow projects and links from the dashboard in headless mode.",
    {},
    async () => {
      try {
        return jsonContent(await listProjects());
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_create_project",
    "Create a new Google Flow project in headless mode.",
    {
      name: z.string().optional().describe("Optional project title"),
    },
    async ({ name }) => {
      try {
        return jsonContent(await createProject(name));
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_generate_video",
    "Generate a video in Google Flow (Veo) headlessly from a text prompt and save the MP4 locally.",
    {
      prompt: z.string().min(1).describe("Video generation prompt"),
      aspectRatio: z
        .string()
        .optional()
        .describe("Optional aspect ratio label (e.g. 16:9, 9:16)"),
      projectUrl: z
        .string()
        .url()
        .optional()
        .describe("Optional existing Flow project URL"),
      outputDir: z
        .string()
        .optional()
        .describe("Directory to save downloaded video files"),
      timeoutMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Generation wait timeout in milliseconds (default 180000)"),
    },
    async ({ prompt, aspectRatio, projectUrl, outputDir, timeoutMs }) => {
      try {
        return jsonContent(
          await generateMedia({
            prompt,
            mode: "video",
            aspectRatio,
            projectUrl,
            outputDir,
            timeoutMs,
          }),
        );
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_generate_image",
    "Generate an image in Google Flow headlessly from a text prompt and save PNG files locally.",
    {
      prompt: z.string().min(1).describe("Image generation prompt"),
      aspectRatio: z
        .string()
        .optional()
        .describe("Optional aspect ratio label (e.g. 16:9, 1:1, 9:16)"),
      projectUrl: z
        .string()
        .url()
        .optional()
        .describe("Optional existing Flow project URL"),
      outputDir: z
        .string()
        .optional()
        .describe("Directory to save downloaded image files"),
      timeoutMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Generation wait timeout in milliseconds (default 180000)"),
    },
    async ({ prompt, aspectRatio, projectUrl, outputDir, timeoutMs }) => {
      try {
        return jsonContent(
          await generateMedia({
            prompt,
            mode: "image",
            aspectRatio,
            projectUrl,
            outputDir,
            timeoutMs,
          }),
        );
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_download_asset",
    "Download a Google Flow media/blob URL to a local file using the authenticated session.",
    {
      assetUrl: z.string().min(1).describe("Media or blob URL from Flow"),
      outputDir: z.string().optional().describe("Destination directory"),
      filename: z.string().optional().describe("Output filename"),
    },
    async ({ assetUrl, outputDir, filename }) => {
      try {
        return jsonContent(await downloadAsset(assetUrl, outputDir, filename));
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  server.tool(
    "flow_inspect_page",
    "Inspect visible buttons and inputs on the current headless Google Flow page.",
    {},
    async () => {
      try {
        return jsonContent(await inspectPage());
      } catch (err) {
        return errorContent(err);
      }
    },
  );

  return server;
}

export async function runStdioServer(): Promise<void> {
  const server = createFlowMcpServer();
  const transport = new StdioServerTransport();

  const shutdown = async () => {
    await closeBrowser();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await server.connect(transport);
}
