/**
 * Local preview of the built site (`pnpm --filter trama-site build && pnpm --filter trama-site serve`): the routes
 * of `.vercel/output/config.json` in short, the fixed files, and the function with the demo data (a shared board
 * at /b/demoDemoDemoDemoDemo01) or, with SUPABASE_URL and SUPABASE_ANON_KEY, the real project.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const out = join(import.meta.dirname, "../.vercel/output");
const server = await import(pathToFileURL(join(out, "functions/render.func/index.mjs")).href);
const config = JSON.parse(readFileSync(join(out, "config.json"), "utf8"));
const headers = config.routes[0].headers;
const byPath = Object.fromEntries(Object.entries(config.overrides).map(([file, o]) => [`/${o.path}`, file]));
const source = process.env.SUPABASE_URL ? undefined : server.demoData();
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

const port = Number(process.env.PORT ?? 4174);
createServer(async (req, res) => {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  if (/^\/accedi\/?$/.test(path)) return res.writeHead(302, { Location: "https://tramafootball.app" }).end();
  // The form at /invito: in the preview the requests stay in memory (a fixed pepper when the variable is absent).
  if (req.method === "POST") {
    process.env.SITE_IP_PEPPER ??= "anteprima-locale";
    return server.handle(req, res, source);
  }
  const file = normalize(join(out, "static", path === "/" ? "index.html" : (byPath[path] ?? path)));
  if (file.startsWith(join(out, "static")) && existsSync(file) && statSync(file).isFile()) {
    const type = types[extname(file)] ?? "application/octet-stream";
    // Compressed like Vercel does, so a Lighthouse run on the preview is close to the real site.
    if (/text|javascript|svg/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
      res.writeHead(200, { "Content-Type": type, "Content-Encoding": "gzip" });
      return res.end(gzipSync(readFileSync(file)));
    }
    res.writeHead(200, { "Content-Type": type });
    return res.end(readFileSync(file));
  }
  await server.handle(req, res, source);
}).listen(port, () => console.log(`Sito in anteprima su http://localhost:${port}`));
