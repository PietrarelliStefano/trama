/**
 * Installable app (Train F6: the session of the day on the phone, also without network). At build time it
 * writes the web manifest (colours from @trama/tokens), the icon (the Trama mark) and a service worker that
 * keeps the app's own files: navigation goes to the network first and falls back to the saved page;
 * hashed assets come from the cache; other origins (Supabase) are never touched. Data stay in the app's own
 * stores (IndexedDB of the field mode), never in the service worker.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import type { Plugin, Rollup } from "vite";

const require = createRequire(import.meta.url);

/** What the service worker keeps: code, styles, pictures and the Latin fonts (other alphabets load when needed). */
const precached = (f: string) => !f.endsWith(".map") && !/\.woff$/.test(f) && !/(cyrillic|greek|vietnamese)/.test(f);

/**
 * Heavy libraries loaded only on request (PDF, page capture, video export): their chunks enter the cache the first
 * time they are used, not at install (docs/PIANO_CRITICITA.md, C6). The fonts of the PDFs too.
 */
const ON_REQUEST = [
  /node_modules\/(?:\.pnpm\/)?[^/]*?(jspdf|html2canvas|canvg|dompurify|webm-muxer|mp4-muxer)/,
  /\/(boardPdf|planPdf|pdf|pdfFonts)\.ts$/,
  /board-export\/src\/video\.ts$/,
];
const onRequest = (id: string) => ON_REQUEST.some((r) => r.test(id));
const PDF_FONT = /^assets\/(Inter|BarlowCondensed|Archivo)_[^/]+\.ttf$/;
/** The video export worker (board-export, with its own copy of the muxers): on request too (C6). */
const VIDEO_WORKER = /^assets\/video\.worker-[^/]+\.js$/;

/**
 * The files kept at install: everything the app needs, the heavy chunks loaded on request excepted. A heavy chunk
 * stays in only when a kept chunk imports it statically (it would be needed to open that page without network): the
 * field mode keeps all it needs. Pure, for the test.
 */
export function precacheList(bundle: Rollup.OutputBundle): string[] {
  const chunks = Object.values(bundle).filter((o): o is Rollup.OutputChunk => o.type === "chunk");
  const out = new Set(
    chunks.filter((c) => !c.isEntry && Object.keys(c.modules).some(onRequest)).map((c) => c.fileName),
  );
  for (let changed = true; changed;) {
    changed = false;
    for (const c of chunks) if (!out.has(c.fileName)) for (const i of c.imports) if (out.delete(i)) changed = true;
  }
  return [
    ...new Set(
      ["./", "index.html", "icon.svg", "manifest.webmanifest", ...Object.keys(bundle).filter(precached)].filter(
        (f) => !out.has(f) && !PDF_FONT.test(f) && !VIDEO_WORKER.test(f),
      ),
    ),
  ];
}

/** Name of the cache: from the whole list (two different builds always give two names). */
export const cacheName = (files: readonly string[]) =>
  `trama-${createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 16)}`;

/**
 * Background of the dark theme from the generated tokens.css (the config is loaded by Node, which cannot
 * read the TypeScript sources of @trama/tokens): the first `--trama-bg` is the dark one.
 */
function darkBackground(): string {
  const css = readFileSync(require.resolve("@trama/tokens/tokens.css"), "utf8");
  const m = /--trama-bg:\s*([^;]+);/.exec(css);
  if (!m) throw new Error("tokens.css senza --trama-bg");
  return m[1]!.trim();
}

/**
 * The Trama mark as a PNG of `size` pixels. `square`: on a full square of its background, no transparent corners
 * (iOS rounds them itself); `inset` leaves that share free on each side (the safe zone of a maskable icon).
 */
export function markPng(svg: string, size: number, opts: { square?: boolean; inset?: number } = {}): Buffer {
  const bg = /<rect[^>]*fill="([^"]+)"/.exec(svg)?.[1] ?? darkBackground();
  const inset = opts.inset ?? 0;
  const source = opts.square
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><rect width="128" height="128" fill="${bg}"/><g transform="translate(${128 * inset} ${128 * inset}) scale(${1 - 2 * inset})">${svg.replace(/<svg[^>]*>|<\/svg>/g, "")}</g></svg>`
    : svg;
  return new Resvg(source, { fitTo: { mode: "width", value: size } }).render().asPng();
}

/** The theme colour of the page (the bar of the phone): the dark background of the tokens, never written by hand. */
export function tramaHtml(): Plugin {
  return {
    name: "trama-html",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { name: "theme-color", content: darkBackground() }, injectTo: "head-prepend" },
    ],
  };
}

export function tramaPwa(): Plugin {
  return {
    name: "trama-pwa",
    apply: "build",
    generateBundle(_, bundle) {
      const icon = readFileSync(require.resolve("@trama/tokens/icons/trama-mark.svg"), "utf8");
      this.emitFile({ type: "asset", fileName: "icon.svg", source: icon });
      // iOS wants a PNG for the home screen; Android a maskable one (cut to a circle or a squircle).
      this.emitFile({ type: "asset", fileName: "apple-touch-icon.png", source: markPng(icon, 180, { square: true }) });
      this.emitFile({ type: "asset", fileName: "icon-192.png", source: markPng(icon, 192) });
      this.emitFile({
        type: "asset",
        fileName: "icon-maskable-512.png",
        source: markPng(icon, 512, { square: true, inset: 0.1 }),
      });
      this.emitFile({
        type: "asset",
        fileName: "manifest.webmanifest",
        source: JSON.stringify(
          {
            name: "Trama Football",
            short_name: "Trama",
            lang: "it",
            start_url: "./",
            scope: "./",
            display: "standalone",
            background_color: darkBackground(),
            theme_color: darkBackground(),
            icons: [
              { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
              { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
              { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
            ],
          },
          null,
          2,
        ),
      });
      // No duplicates: `cache.addAll` refuses them (the emitted files are already in the bundle).
      const files = precacheList(bundle);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: `// Generated by apps/web/pwa.ts: the app's own files for working without network.
const CACHE = "${cacheName(files)}";
const FILES = ${JSON.stringify(files)};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
// Reminders of the players' app (docs/PIANO_GIOCATORI.md §4.3): fixed texts, never values; the tap opens the app.
self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data ? e.data.json() : {};
  } catch {
    m = {};
  }
  if (!m.body) return;
  e.waitUntil(self.registration.showNotification(m.title || "Trama", { body: m.body, tag: m.tag, data: { url: m.url }, icon: "icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./#/io";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === location.origin);
      return open ? open.navigate(url).then((c) => c && c.focus()) : self.clients.openWindow(url);
    }),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("index.html", { ignoreVary: true })));
    return;
  }
  // The files of the build (hashed names): from the cache, and those loaded on request (PDF, video) kept the first time.
  // ignoreVary: a "Vary: Origin" answer must not hide the copy kept at install from a module request.
  e.respondWith(
    caches.match(e.request, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok && url.pathname.includes("/assets/")) {
            const copy = res.clone();
            e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
          }
          return res;
        }),
    ),
  );
});
`,
      });
    },
  };
}
