import path from "node:path";
import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import { imageStudioDevProxyPath } from "./src/lib/api/browser-request";

function resolveGithubPagesBase() {
  if (process.env.GITHUB_ACTIONS !== "true") {
    return "/";
  }

  const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1];

  if (!repoName) {
    return "/";
  }

  return `/${repoName}/`;
}

function readRequestBody(request: IncomingMessage) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];

    request.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });
}

function buildUpstreamHeaders(headers: IncomingHttpHeaders) {
  const nextHeaders = new Headers();

  Object.entries(headers).forEach(([key, value]) => {
    if (!value) {
      return;
    }

    const normalizedKey = key.toLowerCase();

    if (
      normalizedKey === "host"
      || normalizedKey === "connection"
      || normalizedKey === "content-length"
      || normalizedKey === "origin"
      || normalizedKey === "referer"
    ) {
      return;
    }

    nextHeaders.set(key, Array.isArray(value) ? value.join(", ") : value);
  });

  return nextHeaders;
}

function imageStudioDevProxy(): Plugin {
  return {
    name: "ai-image-dev-proxy",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (!request.url?.startsWith(`${imageStudioDevProxyPath}/`)) {
          next();
          return;
        }

        const encodedTarget = request.url.slice(imageStudioDevProxyPath.length + 1);

        let targetUrl: URL;

        try {
          targetUrl = new URL(decodeURIComponent(encodedTarget));
        } catch {
          response.statusCode = 400;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify({ error: { message: "代理目标地址无效。" } }));
          return;
        }

        try {
          const body =
            request.method && ["GET", "HEAD"].includes(request.method.toUpperCase())
              ? undefined
              : await readRequestBody(request);

          const upstream = await fetch(targetUrl, {
            method: request.method,
            headers: buildUpstreamHeaders(request.headers),
            body,
            redirect: "manual",
          });

          response.statusCode = upstream.status;

          upstream.headers.forEach((value, key) => {
            const normalizedKey = key.toLowerCase();

            if (
              normalizedKey === "content-length"
              || normalizedKey === "content-encoding"
              || normalizedKey === "transfer-encoding"
            ) {
              return;
            }

            response.setHeader(key, value);
          });

          response.end(Buffer.from(await upstream.arrayBuffer()));
        } catch (error) {
          response.statusCode = 502;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(
            JSON.stringify({
              error: {
                message: error instanceof Error ? error.message : "本地代理请求失败。",
              },
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  base: resolveGithubPagesBase(),
  plugins: [react(), imageStudioDevProxy()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
