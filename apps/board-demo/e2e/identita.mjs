/**
 * Checks of the identity board (plan 3.0, I1), with Playwright's Chromium:
 *   pnpm --filter board-demo build && pnpm --filter board-demo identita
 * For both atmospheres (graphite and paper): every text of the alternatives ≥ 4.5:1 on what is behind it
 * (3:1 for large text), the controls of the navigation and phone frames ≥ 44 px, at most one amber action per
 * drawn page, no page errors. The schematic references of other products are skipped. SHOTS=dir saves the board.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4178;
const SHOTS = process.env.SHOTS;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
  detached: true,
});
await new Promise((r) => setTimeout(r, 2500));

let failed = false;
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed = true;
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`http://localhost:${PORT}/identita.html`);
  await page.waitForSelector("#scelta-k");
  await page.evaluate(() => document.fonts.ready);

  for (const atm of ["Grafite", "Carta"]) {
    await page.getByRole("radio", { name: atm, exact: true }).check({ force: true });
    await page.waitForTimeout(300);
    const report = await page.evaluate(() => {
      const rgb = (s) => {
        const n = (s.match(/[\d.]+/g) ?? []).map(Number);
        if (!s.startsWith("color(")) return n;
        return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1];
      };
      const lum = ([r, g, b]) => {
        const ch = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
      };
      const ratio = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      };
      const behind = (el) => {
        for (let e = el; e; e = e.parentElement) {
          const c = rgb(getComputedStyle(e).backgroundColor);
          if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c;
        }
        return [255, 255, 255];
      };
      const low = [];
      let checked = 0;
      const skip = ".id-ref-cut, .id-ref-ita, .id-ref-social, .id-shot, .id-crop, svg, .id-pitch";
      for (const el of document.querySelectorAll(".id-alt *")) {
        if (el.closest(skip)) continue;
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!text || !el.getClientRects().length) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || Number(cs.opacity) === 0) continue;
        // Disabled placeholder controls are exempt in WCAG; the board has none.
        const size = parseFloat(cs.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
        const r = ratio(rgb(cs.color), behind(el));
        checked++;
        if (r < (large ? 3 : 4.5))
          low.push(`${el.closest("[data-alt]")?.dataset.alt}: «${el.textContent.trim().slice(0, 30)}» ${r.toFixed(2)}`);
      }
      const small = [];
      for (const el of document.querySelectorAll(
        ".id-phone a, .id-phone button, .id-phonebar a, .id-col a, .id-col button, .id-top a, .id-top button",
      )) {
        const b = el.getBoundingClientRect();
        if (b.width && b.height < 44)
          small.push(`${el.closest("[data-alt]")?.dataset.alt}: «${el.textContent.trim()}» ${Math.round(b.height)} px`);
      }
      const amber = [];
      const probe = document.createElement("span");
      for (const pageEl of document.querySelectorAll(".id-desk, .id-phone")) {
        pageEl.append(probe);
        probe.style.background = "var(--trama-accent)";
        const accent = getComputedStyle(probe).backgroundColor;
        probe.remove();
        const n = [...pageEl.querySelectorAll("button, a")].filter(
          (b) => getComputedStyle(b).backgroundColor === accent,
        ).length;
        if (n > 1) amber.push(`${pageEl.closest("[data-alt]")?.dataset.alt}: ${n}`);
      }
      return { low: [...new Set(low)], small: [...new Set(small)], amber, checked };
    });
    check(report.checked > 300, `${atm}: contrasto misurato su ${report.checked} testi`);
    check(report.low.length === 0, `${atm}: testi ≥ 4,5:1 (3:1 i grandi) ${report.low.slice(0, 12).join(" | ")}`);
    check(
      report.small.length === 0,
      `${atm}: bersagli della navigazione e del telefono ≥ 44 px ${report.small.slice(0, 12).join(" | ")}`,
    );
    check(
      report.amber.length === 0,
      `${atm}: al massimo un'azione ambra per pagina disegnata ${report.amber.join(" | ")}`,
    );
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/identita-${atm.toLowerCase()}.png`, fullPage: true });
    }
  }
  check(errors.length === 0, `nessun errore nella pagina ${errors.join(" | ")}`);
} finally {
  await browser.close();
  process.kill(-server.pid);
}
process.exit(failed ? 1 : 0);
