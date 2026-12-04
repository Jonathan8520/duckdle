// Icônes de l'appli et image de partage, dessinées à partir du logo (src/ui/Logo.svelte).
// Usage : npm run icons  (Chromium de Playwright requis)
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}public/icons/`;

const YELLOW = "#ffc414";
const INK = "#16130e";
const PAPER = "#f4efe4";
const SURFACE = "#fbf8f1";
const BLUE = "#1f4e8c";
const RED = "#b3372b";

// La patte palmée du logo, sur une grille de 24.
const FOOT = "M12 20 L5.2 8.6 Q8.8 11.3 12 8.2 Q15.2 11.3 18.8 8.6 Z";
const TOES = "M5.2 8.6 L4 6.6 M12 8.2 V3.5 M18.8 8.6 L20 6.6";
const foot = (color = INK) =>
  `<g fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${FOOT}" fill="${color}"/><path d="${TOES}"/></g>`;

// Tuile jaune : `inset` = part de la tuile occupée par la patte ; `radius` en part du côté.
function tile({ size = 64, radius = 0.24, inset = 0.7, ring = true } = {}) {
  const s = size;
  const r = radius * s;
  const k = (inset * s) / 24;
  const off = (s - 24 * k) / 2;
  const ringW = s / 32;
  const ringEl = ring ? `<rect x="${ringW / 2}" y="${ringW / 2}" width="${s - ringW}" height="${s - ringW}" rx="${Math.max(0, r - ringW / 2)}" fill="none" stroke="${INK}" stroke-width="${ringW}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${r}" fill="${YELLOW}"/>${ringEl}<g transform="translate(${off} ${off + k * 0.4}) scale(${k})">${foot()}</g></svg>`;
}

// Icône de raccourci : un pictogramme Lucide sur la tuile.
function lucide(name) {
  const src = readFileSync(`${root}node_modules/@lucide/svelte/dist/icons/${name}.svelte`, "utf8");
  const data = JSON.parse(src.match(/__iconData = (\{.*?\});/s)[1]);
  return data.node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
}
function shortcut(name) {
  const s = 96;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}"><rect width="${s}" height="${s}" fill="${YELLOW}"/><g transform="translate(24 24) scale(2)" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lucide(name)}</g></svg>`;
}

const fonts = `
@font-face { font-family: Display; src: url("file://${root}node_modules/@fontsource-variable/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2"); font-weight: 100 900; }
@font-face { font-family: Text; src: url("file://${root}node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2"); font-weight: 200 800; }
@font-face { font-family: Zero; src: url("file://${root}src/styles/fonts/duckdle-zero.woff2"); font-weight: 200 800; unicode-range: U+0030; }
`;

// Image de partage : le nom, la question, et une grille de dessinateurs comme en partie.
const ARTISTS = [
  ["Carl", "Barks"],
  ["Don", "Rosa"],
  ["Romano", "Scarpa"],
  ["Giorgio", "Cavazzano"],
  ["Tony", "Strobl"],
  ["Paul", "Murry"],
  ["Daan", "Jippes"],
  ["Marco", "Rota"],
  ["Vicar", ""],
];
const MARKS = ["fast", "ok", "ko", "fast", "time", "ok", "fast", "ok"];
const check = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
const cross = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: ${PAPER}; color: ${INK}; font-family: Zero, Text, sans-serif; overflow: hidden; }
.sheet { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 480px; gap: 56px; padding: 64px 72px; background-image: radial-gradient(rgba(22,19,14,0.07) 1.2px, transparent 1.6px); background-size: 9px 9px; }
.left { display: flex; flex-direction: column; justify-content: space-between; }
.brand { display: flex; align-items: center; gap: 22px; }
.brand svg { width: 96px; height: 96px; }
.word { font-family: Display; font-weight: 800; font-size: 120px; line-height: 0.9; }
.rule { height: 6px; background: ${INK}; margin: 30px 0 26px; }
.ask { font-family: Display; font-weight: 800; font-size: 64px; line-height: 0.98; }
.sub { margin-top: 14px; font-size: 26px; font-weight: 700; color: #4b453b; }
.marks { display: flex; gap: 10px; }
.mark { width: 46px; height: 46px; display: grid; place-items: center; border: 3px solid ${INK}; border-radius: 6px; }
.mark svg { width: 28px; height: 28px; }
.fast { background: ${BLUE}; color: #fff; box-shadow: inset 0 -7px 0 ${YELLOW}; }
.ok { background: ${BLUE}; color: #fff; }
.ko { background: #f4dcd6; color: ${RED}; }
.time { background: ${SURFACE}; color: ${INK}; }
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; align-content: center; }
.tile { height: 132px; padding: 14px 14px 12px; border: 3px solid ${INK}; border-radius: 8px; background: ${SURFACE}; display: flex; flex-direction: column; justify-content: flex-end; box-shadow: inset 0 -5px 0 rgba(22,19,14,0.12); }
.tile small { font-size: 18px; font-weight: 700; color: #4b453b; }
.tile b { font-size: 24px; font-weight: 800; line-height: 1.05; }
.tile.right { background: ${BLUE}; color: #fff; border-color: ${INK}; }
.tile.right small { color: #dde6f2; }
.tile.wrong { background: #f4dcd6; }
.key { width: 30px; height: 30px; margin-bottom: auto; display: grid; place-items: center; border: 2px solid currentColor; border-radius: 5px; font-weight: 800; font-size: 17px; opacity: 0.55; }
</style></head><body><div class="sheet">
<div class="left">
  <div>
    <div class="brand">${tile({ size: 96, inset: 0.7 })}<span class="word">Duckdle</span></div>
    <div class="rule"></div>
    <p class="ask">Qui a dessiné cette case&#8239;?</p>
    <p class="sub">Une case de BD Disney,<br>neuf dessinateurs, quinze secondes</p>
  </div>
  <div class="marks">${MARKS.map((m) => `<span class="mark ${m}">${m === "ko" ? cross : m === "time" ? "" : check}</span>`).join("")}</div>
</div>
<div class="grid">${ARTISTS.map(([first, last], i) => `<div class="tile ${i === 1 ? "right" : i === 4 ? "wrong" : ""}"><span class="key">${i + 1}</span><small>${last ? first : ""}</small><b>${last || first}</b></div>`).join("")}</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`)}</body></html>`);
  await page.screenshot({ path: out + file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

const favicon = tile({ size: 64, radius: 0.24, inset: 0.74 });
writeFileSync(out + "favicon.svg", favicon + "\n");
await png(tile({ size: 32, radius: 0.22, inset: 0.78 }), 32, "favicon-32.png");
await png(tile({ size: 512, radius: 0.24, inset: 0.66 }), 192, "icon-192.png");
await png(tile({ size: 512, radius: 0.24, inset: 0.66 }), 512, "icon-512.png");
// Plein cadre : iOS et les icônes adaptatives d'Android découpent eux-mêmes.
await png(tile({ size: 512, radius: 0, inset: 0.62, ring: false }), 180, "apple-touch-icon.png");
await png(tile({ size: 512, radius: 0, inset: 0.48, ring: false }), 512, "icon-maskable-512.png");
await png(shortcut("calendar-days"), 96, "shortcut-daily.png");
await png(shortcut("brush"), 96, "shortcut-atelier.png");

await page.setViewportSize({ width: 1200, height: 630 });
// Page écrite sur disque : les polices locales (file://) ne se chargent pas depuis about:blank.
const dir = mkdtempSync(join(tmpdir(), "duckdle-og-"));
writeFileSync(join(dir, "og.html"), og);
await page.goto(`file://${join(dir, "og.html")}`, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out + "og.png" });
rmSync(dir, { recursive: true, force: true });
await browser.close();
console.log("icônes écrites dans public/icons");
