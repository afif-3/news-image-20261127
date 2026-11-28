// THE WORLD IN ONE PAGE — Friday 27 November 2026
// A program that typesets one designed front-page summary image of the
// day's world news and writes it as a PNG into MAKEFUN_OUTPUT_DIR.
// Node standard library only. No network, no files read at run time:
// every headline below was researched on 28 Nov 2026 from the day's
// reporting (Associated Press, Reuters, BBC, The Guardian, Politico,
// Washington Post, UNCTAD and WHO situation reporting) and is carried
// in this file as data.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- PNG
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePng(w, h, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const stride = w * 3 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgb.copy(raw, y * stride + 1, y * w * 3, (y + 1) * w * 3);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------ canvas
const W = 1600;
const H = 2320;
const px = Buffer.alloc(W * H * 3);
function setPx(x, y, r, g, b) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = r; px[i + 1] = g; px[i + 2] = b;
}
function blendPx(x, y, col, a) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (a >= 1) { setPx(x, y, col[0], col[1], col[2]); return; }
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + col[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + col[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + col[2] * a);
}
function fillRect(x, y, w, h, col) {
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++)
    for (let xx = x0; xx < x1; xx++) setPx(xx, yy, col[0], col[1], col[2]);
}
function fillCircle(cx, cy, rad, col) {
  const r2 = rad * rad;
  for (let yy = Math.floor(cy - rad); yy <= cy + rad; yy++)
    for (let xx = Math.floor(cx - rad); xx <= cx + rad; xx++) {
      const dx = xx - cx, dy = yy - cy, d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const edge = rad - Math.sqrt(d2);
        blendPx(xx, yy, col, Math.min(1, edge + 0.5));
      }
    }
}
function strokeLine(x0, y0, x1, y1, thick, col) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const rad = thick / 2;
  for (let s = 0; s <= steps; s++) {
    const x = x0 + ((x1 - x0) * s) / steps;
    const y = y0 + ((y1 - y0) * s) / steps;
    for (let yy = Math.floor(y - rad); yy <= y + rad; yy++)
      for (let xx = Math.floor(x - rad); xx <= x + rad; xx++) {
        const dx = xx - x, dy = yy - y;
        if (dx * dx + dy * dy <= rad * rad + rad * 0.4) setPx(xx, yy, col[0], col[1], col[2]);
      }
  }
}
function hRule(x, y, w, thick, col) { fillRect(x, y, w, thick, col); }

// ------------------------------------------------- vector stroke font
// Glyphs live on a 6-wide, 9-tall grid. Each glyph is a list of strokes;
// each stroke is a flat list of x,y points joined by straight segments.
// Lowercase letters are set as small caps, a deliberate newspaper style.
const GLYPHS = {
  A: [[0, 9, 3, 0, 6, 9], [1.2, 6, 4.8, 6]],
  B: [[0, 0, 0, 9], [0, 0, 3.6, 0, 5, 1.4, 5, 3, 3.6, 4.4, 0, 4.4], [0, 4.4, 4, 4.4, 5.6, 5.8, 5.6, 7.6, 4, 9, 0, 9]],
  C: [[5.6, 2.4, 4.2, 0.6, 2.4, 0, 1, 0.8, 0.2, 2.6, 0.2, 6.4, 1, 8.2, 2.4, 9, 4.2, 8.4, 5.6, 6.6]],
  D: [[0, 0, 0, 9], [0, 0, 3.2, 0, 5.2, 1.8, 5.8, 4.5, 5.2, 7.2, 3.2, 9, 0, 9]],
  E: [[5.6, 0, 0, 0, 0, 9, 5.6, 9], [0, 4.4, 4.4, 4.4]],
  F: [[5.6, 0, 0, 0, 0, 9], [0, 4.4, 4.2, 4.4]],
  G: [[5.6, 2.4, 4.2, 0.6, 2.4, 0, 1, 0.8, 0.2, 2.6, 0.2, 6.4, 1, 8.2, 2.4, 9, 4.4, 8.6, 5.8, 6.8, 5.8, 4.8, 3.6, 4.8]],
  H: [[0, 0, 0, 9], [6, 0, 6, 9], [0, 4.5, 6, 4.5]],
  I: [[3, 0, 3, 9], [1, 0, 5, 0], [1, 9, 5, 9]],
  J: [[5.8, 0, 5.8, 6.8, 4.6, 8.6, 2.8, 9, 1, 8.2, 0.4, 6.4], [1, 0, 5.8, 0]],
  K: [[0, 0, 0, 9], [5.8, 0, 0.4, 4.6], [1.6, 3.4, 6, 9]],
  L: [[0, 0, 0, 9, 5.6, 9]],
  M: [[0, 9, 0, 0, 3, 5.4, 6, 0, 6, 9]],
};
Object.assign(GLYPHS, {
  N: [[0, 9, 0, 0, 6, 9, 6, 0]],
  O: [[2.4, 0, 4, 0.4, 5.4, 2, 5.8, 4.5, 5.4, 7, 4, 8.6, 2.4, 9, 1, 8.4, 0.2, 6.6, 0, 4.5, 0.2, 2.4, 1, 0.6, 2.4, 0]],
  P: [[0, 9, 0, 0, 3.8, 0, 5.4, 1.4, 5.4, 3.2, 3.8, 4.6, 0, 4.6]],
  Q: [[2.4, 0, 4, 0.4, 5.4, 2, 5.8, 4.5, 5.4, 7, 4, 8.6, 2.4, 9, 1, 8.4, 0.2, 6.6, 0, 4.5, 0.2, 2.4, 1, 0.6, 2.4, 0], [3.8, 6.8, 6.2, 9.4]],
  R: [[0, 9, 0, 0, 3.8, 0, 5.4, 1.4, 5.4, 3.2, 3.8, 4.6, 0, 4.6], [3.4, 4.6, 6, 9]],
  S: [[5.6, 1.8, 4.4, 0.4, 2.6, 0, 1.2, 0.8, 0.8, 2.2, 1.6, 3.4, 4.4, 4.6, 5.4, 5.8, 5.2, 7.8, 4, 9, 1.8, 8.8, 0.4, 7.2]],
  T: [[0, 0, 6, 0], [3, 0, 3, 9]],
  U: [[0, 0, 0, 6.4, 1, 8.4, 2.6, 9, 4.4, 8.6, 5.4, 7, 5.8, 5, 5.8, 0]],
  V: [[0, 0, 3, 9, 6, 0]],
  W: [[0, 0, 1.4, 9, 3.2, 3.6, 4.8, 9, 6.2, 0]],
  X: [[0, 0, 6, 9], [6, 0, 0, 9]],
  Y: [[0, 0, 3, 4.4, 6, 0], [3, 4.4, 3, 9]],
  Z: [[0, 0, 6, 0, 0, 9, 6, 9]],
  "0": [[2.6, 0, 4.2, 0.5, 5.2, 2.2, 5.4, 4.5, 5.2, 6.8, 4.2, 8.5, 2.6, 9, 1.2, 8.3, 0.4, 6.4, 0.3, 4.5, 0.4, 2.4, 1.2, 0.7, 2.6, 0], [1.2, 6.6, 4.6, 2.2]],
  "1": [[1.4, 2, 3.4, 0, 3.4, 9], [1.2, 9, 5.4, 9]],
  "2": [[0.6, 2.2, 1.4, 0.6, 3, 0, 4.6, 0.7, 5, 2.4, 4, 4.2, 0.2, 8.6, 0.2, 9, 5.8, 9]],
  "3": [[0.6, 1.6, 2.2, 0.2, 4, 0.4, 4.8, 2, 3.8, 3.8, 2.2, 4.2], [2.2, 4.2, 4, 4.6, 5, 6.4, 4.2, 8.4, 2.4, 9, 0.8, 7.6]],
  "4": [[4.2, 9, 4.2, 0, 0, 6.2, 6, 6.2]],
  "5": [[5.6, 0, 0.6, 0, 0.4, 3.8, 2.8, 3.4, 4.8, 4.2, 5.4, 6.2, 4.6, 8.4, 2.6, 9, 0.6, 7.8]],
  "6": [[4.8, 1.2, 2.8, 0.2, 1.2, 1.4, 0.4, 3.6, 0.3, 6.4, 1.2, 8.4, 2.8, 9, 4.6, 8.2, 5.4, 6.4, 4.8, 4.8, 2.8, 4.4, 0.6, 5.2]],
  "7": [[0.2, 0, 6, 0, 2.6, 9]],
  "8": [[2.8, 4.3, 1.4, 3.6, 0.8, 2, 1.6, 0.5, 3, 0, 4.6, 0.5, 5.2, 2, 3.8, 3.6, 2.8, 4.3, 4.4, 5, 5.4, 6.6, 4.8, 8.5, 3, 9, 1.2, 8.5, 0.4, 6.6, 1.4, 5, 2.8, 4.3]],
  "9": [[1.2, 7.8, 3.2, 8.8, 4.8, 7.6, 5.6, 5.4, 5.7, 2.6, 4.8, 0.6, 3.2, 0, 1.4, 0.8, 0.6, 2.6, 1.2, 4.2, 3.2, 4.6, 5.4, 3.8]],
  ".": [[3, 8.6, 3.05, 8.65]],
  ",": [[3, 7.4, 2.2, 9.4]],
  "'": [[3, 0, 2.6, 2.2]],
  "-": [[1, 4.5, 5, 4.5]],
  ":": [[3, 2, 3.05, 2.05], [3, 7, 3.05, 7.05]],
  "!": [[3, 0, 3, 6.2], [3, 8.6, 3.05, 8.65]],
  "?": [[0.6, 2, 1.6, 0.4, 3.4, 0.1, 5, 1, 5.2, 2.6, 4.2, 4, 3, 4.8, 3, 6.4], [3, 8.6, 3.05, 8.65]],
  "%": [[0.4, 9, 5.8, 0], [1.6, 0, 2.6, 0.5, 2.6, 2, 1.6, 2.5, 0.7, 2, 0.7, 0.5, 1.6, 0], [4.6, 6.5, 5.6, 7, 5.5, 8.5, 4.6, 9, 3.7, 8.5, 3.7, 7, 4.6, 6.5]],
  "/": [[0.6, 9.4, 5.6, -0.4]],
  "(": [[4.6, 0.4, 2.6, 1.8, 1.8, 4.5, 2.6, 7.2, 4.6, 8.6]],
  ")": [[1.6, 0.4, 3.6, 1.8, 4.4, 4.5, 3.6, 7.2, 1.6, 8.6]],
  "+": [[3, 1.8, 3, 7.2], [0.6, 4.5, 5.4, 4.5]],
  "&": [[5.4, 8.6, 2.6, 5.2, 1.2, 3.6, 0.8, 1.8, 1.8, 0.3, 3.4, 0.2, 4.6, 1.2, 3.8, 3, 1.4, 4.6, 0.8, 6.4, 1.6, 8.6, 3.4, 8.8, 5.4, 8.6], [3.4, 5.4, 5.8, 9]],
  "€": [[5.8, 2, 4.4, 0.5, 2.6, 0.1, 1.2, 1.2, 0.5, 3, 0.4, 4.5, 0.5, 6.2, 1.2, 7.9, 2.6, 8.9, 4.4, 8.5, 5.8, 7], [0, 3.6, 4.4, 3.6], [0, 5.4, 4.4, 5.4]],
  "—": [[0, 4.5, 6.4, 4.5]],
  "·": [[3, 4.4, 3.05, 4.45]],
});

// Text engine: size is the glyph height in pixels. Weight fattens the
// stroke. Tracking adds space between glyphs. Returns drawn width.
function glyphAdvance(size, tracking) { return size * (6 / 9) + tracking; }
function textWidth(str, size, tracking) {
  let w = 0;
  for (const ch of str.toUpperCase()) {
    if (ch === " ") { w += size * 0.42 + tracking; continue; }
    w += glyphAdvance(size, tracking);
  }
  return Math.max(0, w - tracking);
}
function drawText(str, x, y, size, col, weight, tracking) {
  const scale = size / 9;
  const thick = Math.max(1.1, size * 0.085 * (weight || 1));
  let cx = x;
  for (const ch of str.toUpperCase()) {
    if (ch === " ") { cx += size * 0.42 + tracking; continue; }
    const g = GLYPHS[ch];
    if (g) {
      for (const stroke of g) {
        for (let i = 0; i + 3 < stroke.length + 1 && i + 2 < stroke.length; i += 2) {
          strokeLine(cx + stroke[i] * scale, y + stroke[i + 1] * scale,
            cx + stroke[i + 2] * scale, y + stroke[i + 3] * scale, thick, col);
        }
      }
    }
    cx += glyphAdvance(size, tracking);
  }
  return cx - x - tracking;
}
function drawTextCentered(str, cx, y, size, col, weight, tracking) {
  const w = textWidth(str, size, tracking);
  return drawText(str, cx - w / 2, y, size, col, weight, tracking);
}
function drawTextRight(str, rx, y, size, col, weight, tracking) {
  const w = textWidth(str, size, tracking);
  return drawText(str, rx - w, y, size, col, weight, tracking);
}
// Word-wrap into lines that fit maxWidth at the given size.
function wrap(str, size, tracking, maxWidth) {
  const words = str.toUpperCase().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (textWidth(trial, size, tracking) <= maxWidth || !line) line = trial;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}
function drawWrapped(str, x, y, size, col, weight, tracking, maxWidth, lineGap) {
  const lines = wrap(str, size, tracking, maxWidth);
  lines.forEach((ln, i) => drawText(ln, x, y + i * (size + lineGap), size, col, weight, tracking));
  return lines.length * (size + lineGap) - lineGap;
}

// ------------------------------------------------------------- palette
const PAPER = [247, 243, 232];
const INK = [22, 22, 26];
const NAVY = [16, 34, 64];
const NAVY2 = [27, 55, 99];
const RED = [178, 30, 38];
const GOLD = [201, 152, 43];
const TEAL = [14, 107, 99];
const SLATE = [86, 90, 98];
const CREAM = [255, 251, 240];
const SKY = [214, 226, 240];
const YEL = [244, 197, 66];
const PALE = [236, 230, 214];

// --------------------------------------------------------- page frame
fillRect(0, 0, W, H, PAPER);
// faint vertical newsprint columns shading
for (let x = 64; x < W - 64; x += 4) {
  const a = 0.012 + 0.01 * Math.sin(x * 0.11);
  for (let y = 0; y < H; y += 6) blendPx(x, y, [120, 110, 90], a);
}
fillRect(36, 36, W - 72, 3, INK);
fillRect(36, H - 39, W - 72, 3, INK);
fillRect(36, 36, 3, H - 72, INK);
fillRect(W - 39, 36, 3, H - 72, INK);

// ------------------------------------------------------------ masthead
fillRect(60, 62, W - 120, 118, NAVY);
fillRect(60, 172, W - 120, 8, RED);
drawTextCentered("THE WORLD IN ONE PAGE", W / 2, 84, 62, CREAM, 1.5, 6);
drawText("FRIDAY", 84, 196, 25, RED, 1.5, 3);
drawText("27 NOVEMBER 2026", 84 + textWidth("FRIDAY", 25, 3) + 26, 196, 25, INK, 1.1, 3);
drawTextRight("ONE IMAGE · THE WHOLE DAY", W - 84, 196, 25, SLATE, 1, 3);
hRule(60, 240, W - 120, 2, INK);

// Ticker of the day's threads, directly under the masthead.
const ticker = "EU DEADLOCK ON UKRAINE LOAN  ·  TWO ITALIANS KILLED IN KUWAIT  ·  KYIV OFFERS BLACK SEA TRUCE";
drawTextCentered(ticker, W / 2, 258, 17.5, NAVY2, 1.15, 1.2);
hRule(60, 292, W - 120, 5, INK);

// ------------------------------------------------------------ the lead
// Left: the big story. Right: a composed visual panel.
const leadY = 318;
drawText("EUROPE · THE LEAD STORY", 60, leadY, 24, RED, 1.5, 4);
const leadHead = ["EU SUMMIT ENDS", "WITH NO DEAL ON", "€45BN FOR UKRAINE"];
leadHead.forEach((ln, i) => drawText(ln, 58, leadY + 36 + i * 80, 62, INK, 1.45, 1));
const leadBody =
  "EU leaders closed their extraordinary Brussels summit in the early hours with the 2028-34 budget and a new loan for Kyiv both unresolved. Twenty-four of the 27 backed the loan; Czechia, Hungary and Slovakia stayed outside the consensus — and winter is coming.";
drawWrapped(leadBody, 60, leadY + 282, 24, [44, 44, 50], 0.95, 0.6, 880, 11);
// Lead stat strip
const statY = leadY + 282 + 168;
const stats = [["€45BN", "LOAN AT STAKE"], ["24 / 27", "STATES IN FAVOUR"], ["17-18 DEC", "DECISION DUE THEN"]];
stats.forEach((s, i) => {
  const sx = 60 + i * 300;
  fillRect(sx, statY, 276, 96, i === 1 ? NAVY : PALE);
  const col = i === 1 ? CREAM : INK;
  const sub = i === 1 ? SKY : SLATE;
  drawTextCentered(s[0], sx + 138, statY + 14, 34, i === 1 ? YEL : RED, 1.5, 1);
  drawTextCentered(s[1], sx + 138, statY + 60, 16, sub === SKY ? SKY : SLATE, 1.1, 2);
  if (i === 1) { /* keep navy panel readable */ }
  else drawTextCentered(s[1], sx + 138, statY + 60, 16, SLATE, 1.1, 2);
  void col;
});

// Visual panel: circle of stars over a two-tone field — Europe & Ukraine.
const vx = 992, vy = leadY + 36, vw = 548, vh = 500;
fillRect(vx, vy, vw, vh, NAVY);
fillRect(vx, vy + vh / 2, vw, vh / 2, [38, 84, 150]);
fillRect(vx, vy + vh / 2, vw, 6, GOLD);
for (let i = 0; i < 12; i++) {
  const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
  const sx = vx + vw / 2 + Math.cos(ang) * 148;
  const sy = vy + 168 + Math.sin(ang) * 118;
  // five-point star drawn as a filled diamond-star polygon via circles+lines
  fillCircle(sx, sy, 13, YEL);
  strokeLine(sx - 16, sy, sx + 16, sy, 5, YEL);
  strokeLine(sx, sy - 16, sx, sy + 16, 5, YEL);
}
fillCircle(vx + vw / 2, vy + 168, 52, NAVY2);
drawTextCentered("EU", vx + vw / 2, vy + 140, 52, CREAM, 1.6, 4);
fillRect(vx, vy + 330, vw, 84, YEL);
drawTextCentered("KYIV OFFERS A BLACK SEA TRUCE", vx + vw / 2, vy + 344, 25, NAVY, 1.45, 1.5);
drawTextCentered("GRAIN SHIPS FREE · MOSCOW WANTS OIL IN", vx + vw / 2, vy + 380, 17, NAVY2, 1.1, 1.2);
drawTextCentered("ZELENSKY TO BBC: CALLING PUTIN A", vx + vw / 2, vy + 436, 18, CREAM, 1.05, 1);
drawTextCentered("'FRIEND' IS STRANGE — PRESS MOSCOW", vx + vw / 2, vy + 464, 18, CREAM, 1.05, 1);
hRule(60, leadY + 610, W - 120, 3, INK);

// ------------------------------------------------------- second front
const rowY = leadY + 646;
// Left: Kuwait — set as a red-flagged dispatch box.
fillRect(60, rowY, 880, 296, [253, 248, 238]);
fillRect(60, rowY, 880, 10, RED);
drawText("MIDDLE EAST · DISPATCH FROM KUWAIT", 84, rowY + 28, 21, RED, 1.5, 3);
drawText("DRONE ATTACK IN KUWAIT", 84, rowY + 62, 40, INK, 1.55, 1);
drawText("KILLS TWO ITALIAN TECHNICIANS", 84, rowY + 112, 40, INK, 1.55, 1);
drawWrapped(
  "The Rheinmetall pair were servicing Kuwait's air-defence kit. Rome and Kuwait City blame Iran; Tehran denies it, calls it a false flag and offers a joint inquiry.",
  84, rowY + 172, 23, [44, 44, 50], 0.95, 0.6, 832, 12);
// Right: two stacked shorts.
const rx = 972;
fillRect(rx, rowY, 568, 140, NAVY);
drawText("CONFLICT · REPORTED", rx + 24, rowY + 18, 18, YEL, 1.4, 3);
drawWrapped("NORTH KOREA SUSPENDS ARMS AID TO RUSSIA, UKRAINIAN INTELLIGENCE SAYS",
  rx + 24, rowY + 48, 22, CREAM, 1.2, 0.8, 520, 10);
fillRect(rx, rowY + 156, 568, 140, PALE);
drawText("BRITAIN · READINESS", rx + 24, rowY + 174, 18, RED, 1.4, 3);
drawWrapped("LONDON CONTACTS 100,000 VETERANS ON RECALL READINESS",
  rx + 24, rowY + 204, 22, INK, 1.2, 0.8, 520, 10);
hRule(60, rowY + 324, W - 120, 3, INK);

// ------------------------------------------------------------ the grid
const gridY = rowY + 352;
drawText("THE DAY IN SIX MORE STORIES", 60, gridY, 26, NAVY, 1.5, 4);
drawText("· EDITED IN ONE PROGRAM ·", 60 + textWidth("THE DAY IN SIX MORE STORIES", 26, 4) + 30, gridY + 4, 18, SLATE, 1.1, 2);
hRule(60, gridY + 42, W - 120, 2, SLATE);
const tiles = [
  { tag: "AFRICA · HEALTH", color: TEAL, head: "CONGO EBOLA PASSES 12,000 CASES",
    body: "12,021 cases and 5,904 deaths — the fastest-growing Ebola outbreak on record. Fighting in Ituri blocks aid teams.",
    stat: "8 OF 26 PROVINCES REACHED" },
  { tag: "TRADE · WASHINGTON", color: RED, head: "PARTNERS REJECT NEW US TARIFF CASE",
    body: "China, Japan and the EU dispute fresh Section 301 duties aimed at 14 economies — half of world output.",
    stat: "TRUCE RUNS TO 10 JAN 2027" },
  { tag: "SPAIN · ELECTION", color: GOLD, head: "SPAIN VOTES ON SUNDAY",
    body: "Campaigning closed on housing, migration and scandal — with far-right Vox eyeing a first seat in government.",
    stat: "SNAP POLL · 29 NOVEMBER" },
  { tag: "HUMANITARIAN · UN", color: NAVY2, head: "16 HUNGER HOTSPOTS NAMED",
    body: "The UN warns food crises will deepen across 16 hotspots — while UNCTAD sees seaborne trade flatlining in 2026.",
    stat: "MARITIME TRADE: 0% GROWTH" },
  { tag: "UNITED STATES · WEATHER", color: TEAL, head: "STORMS DARKEN THANKSGIVING",
    body: "Severe storms cut power across the US at the holiday peak. Black Friday opened under a cost squeeze.",
    stat: "NEAR 1M CUSTOMERS OUT" },
  { tag: "EUROPE · MONEY", color: RED, head: "DE COS CHOSEN TO LEAD ECB",
    body: "The ex-Bank of Spain governor will be the ECB's first Spanish president, succeeding Lagarde on 7 February.",
    stat: "INFLATION AT 2X TARGET" },
];
const tileW = 472, tileH = 318, gap = 32;
tiles.forEach((t, i) => {
  const tx = 60 + (i % 3) * (tileW + gap);
  const ty = gridY + 66 + Math.floor(i / 3) * (tileH + gap);
  fillRect(tx, ty, tileW, tileH, [253, 250, 242]);
  fillRect(tx, ty, tileW, 8, t.color);
  fillRect(tx, ty, 3, tileH, [210, 203, 184]);
  fillRect(tx, ty + tileH - 3, tileW, 3, [210, 203, 184]);
  fillRect(tx + tileW - 3, ty, 3, tileH, [210, 203, 184]);
  drawText(t.tag, tx + 22, ty + 24, 17, t.color, 1.45, 2.5);
  const headLines = wrap(t.head, 27, 0.8, tileW - 44);
  headLines.forEach((ln, j) => drawText(ln, tx + 22, ty + 56 + j * 36, 27, INK, 1.4, 0.8));
  const bodyY = ty + 56 + headLines.length * 36 + 10;
  drawWrapped(t.body, tx + 22, bodyY, 19.5, [52, 52, 58], 0.92, 0.5, tileW - 44, 9);
  hRule(tx + 22, ty + tileH - 52, tileW - 44, 2, t.color);
  drawText(t.stat, tx + 22, ty + tileH - 38, 17.5, t.color, 1.35, 1.8);
});

// ------------------------------------------------------------- footer
const footY = gridY + 66 + 2 * tileH + gap + 30;
fillRect(60, footY, W - 120, 104, INK);
drawText("ALSO TODAY", 84, footY + 14, 20, YEL, 1.5, 3);
drawWrapped(
  "New Zealand's coalition falls short — 65 of 130 seats · Hamas weighs its reply to Israeli strikes · Russian sabotage in Europe up 16% in a year · Kenya cult leader guilty over 123 deaths · Hormuz tanker incidents lift oil",
  84, footY + 44, 19, CREAM, 1, 0.6, W - 168, 9);
drawTextCentered(
  "SOURCES: ASSOCIATED PRESS · REUTERS · BBC · THE GUARDIAN · POLITICO · WASHINGTON POST · UN / UNCTAD · WHO — REPORTING OF 27 NOVEMBER 2026",
  W / 2, footY + 124, 15.5, SLATE, 1.05, 1);
drawTextCentered(
  "COMPOSED AND TYPESET BY A PROGRAM · ONE IMAGE · NO PHOTOGRAPHS — EVERY FIGURE AS REPORTED ON THE DAY",
  W / 2, footY + 152, 15.5, SLATE, 1.05, 1);

// ---------------------------------------------------------------- run
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
const png = encodePng(W, H, px);
writeFileSync(join(outDir, "news-2026-11-27.png"), png);
console.log("wrote news-2026-11-27.png", png.length, "bytes");
