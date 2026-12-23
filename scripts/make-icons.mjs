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

// Image de partage : le nom, et les quatre jeux aux quatre encres, avec leurs dessins
// (src/home/GameArt.svelte).
const art = readFileSync(`${root}src/home/GameArt.svelte`, "utf8");
const block = (from, to) =>
  art
    .slice(art.indexOf(from) + from.length, art.indexOf(to))
    .replace(/\{#each \[8, 46, 122\] as x \(x\)\}([\s\S]*?)\{\/each\}/, (_, body) => [8, 46, 122].map((x) => body.replaceAll("{x + 15}", x + 15).replaceAll("{x}", `"${x}"`).replaceAll(/M"(\d+)"/g, "M$1")).join(""))
    .replace(/\{#each \[\[14, 34\][\s\S]*?\(x\)\}([\s\S]*?)\{\/each\}/, (_, body) =>
      [[14, 34], [54, 26], [110, 14]].map(([x, y]) => body.replaceAll("{x + 13}", x + 13).replaceAll("{y + 14}", y + 14).replaceAll("{x} {y}", `x="${x}" y="${y}"`).replaceAll("{x}", x)).join(""))
    .replace(/\{#each \[14, 40, 66\][\s\S]*?\(y\)\}([\s\S]*?)\{\/each\}/, (_, body) =>
      [14, 40, 66].map((y, i) => body.replace("{y}", `y="${y}"`).replace(/fill=\{[^}]*\}/, `fill="${i === 1 ? YELLOW : "none"}"`)).join(""))
    // Raccourci de Svelte ({x} pour x={x}) sur les cases de L'intrus.
    .replace(/<rect "(\d+)" y="24"/g, '<rect x="$1" y="24"')
    .replace(/cx=(\d+)/g, 'cx="$1"');
const picture = (body) => `<svg viewBox="0 0 160 96" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const GAMES = [
  ["L'intrus", YELLOW, block('{#if id === "odd"}', '{:else if id === "line"}')],
  ["Avant, après", "#55c3e4", block('{:else if id === "line"}', '{:else if id === "title"}')],
  ["Le bon titre", "#f48cb8", block('{:else if id === "title"}', "{:else}")],
  ["Le grand défi", INK, block("{:else}", "{/if}\n</svg>")],
];
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: ${PAPER}; color: ${INK}; font-family: Zero, Text, sans-serif; overflow: hidden; }
.sheet { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 620px; gap: 48px; padding: 56px 60px; }
.left { display: flex; flex-direction: column; justify-content: center; }
.brand { display: flex; align-items: center; gap: 20px; }
.brand svg { width: 88px; height: 88px; }
.word { font-family: Display; font-weight: 800; font-size: 108px; line-height: 0.9; }
.rule { height: 6px; background: ${INK}; margin: 28px 0 26px; }
.ask { font-family: Display; font-weight: 800; font-size: 60px; line-height: 1; }
.sub { margin-top: 16px; font-size: 27px; font-weight: 700; color: #4b453b; line-height: 1.35; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.game { display: flex; flex-direction: column; justify-content: space-between; padding: 20px 22px; border: 4px solid ${INK}; border-radius: 6px; font-family: Display; font-weight: 800; font-size: 46px; line-height: 0.95; }
.game svg { width: 82%; align-self: flex-end; }
</style></head><body><div class="sheet">
<div class="left">
  <div class="brand">${tile({ size: 96, inset: 0.7 })}<span class="word">Duckdle</span></div>
  <div class="rule"></div>
  <p class="ask">Quatre petits jeux de BD Disney par jour</p>
  <p class="sub">Chaque jeu imprime une encre.<br>Les quatre, et la planche est en couleurs.</p>
</div>
<div class="grid">${GAMES.map(([name, color, body]) => `<div class="game" style="background:${color}${color === INK ? `;color:${SURFACE}` : ""}">${name}${picture(body)}</div>`).join("")}</div>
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
