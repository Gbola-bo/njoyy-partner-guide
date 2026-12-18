// Generates assets/brand/halftone-field.svg — the brand book's "Halftone field" (p25):
// a dot gradient that fades from a corner. Dots sit on offset (hex) rows, are largest at the
// bottom-right corner and shrink outward. Seeded, so every run writes the same file.
// Dots are nJoyy Pink; the CSS sets how strong they are per theme with --nj-halftone-opacity.
// (A background image, not a mask: a CSS mask from a file is blocked when the page is opened from disk.)
//
//   node tools/halftone.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 760, H = 640;          // field size, anchored to its bottom-right corner
const PITCH = 18;                // dot spacing along a row
const ROW = PITCH * 0.866;       // hex row height
const R_MAX = 5.4;               // radius at the corner
const R_MIN = 0.6;               // smaller dots are dropped
const CURVE = 1.35;              // >1 keeps the field dense near the corner, airy at the edge

let seed = 7;                    // mulberry32
const rand = () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const dots = [];
for (let row = 0, y = H - 4; y > 0; row++, y -= ROW) {
  const off = row % 2 ? PITCH / 2 : 0;
  for (let x = W - 4 - off; x > 0; x -= PITCH) {
    const t = Math.hypot((W - x) / W, (H - y) / H);   // 0 at the corner, 1 at the field edge
    if (t >= 1) continue;
    const r = R_MAX * Math.pow(1 - t, CURVE) * (0.88 + rand() * 0.24);
    if (r < R_MIN) continue;
    dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`);
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g fill="#EB146E">${dots.join("")}</g></svg>\n`;
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "brand", "halftone-field.svg");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`wrote ${out}: ${dots.length} dots, ${(svg.length / 1024).toFixed(1)} KB`);
