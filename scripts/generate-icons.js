"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ICONS_DIR = path.join(__dirname, "..", "extension", "icons");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0))
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), py - (ay + b * vy));
}

function blendPixel(rgba, width, x, y, r, g, b, a) {
  const idx = (y * width + x) * 4;
  const srcA = a / 255;
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.2;
  const margin = size * 0.04;
  const inner = size - margin * 2;
  const strokeW = Math.max(1.3, size * 0.085);

  // Downtrend price chart polyline normalized coordinates
  const pts = [
    [0.22, 0.34],
    [0.44, 0.34],
    [0.54, 0.56],
    [0.76, 0.68]
  ].map(([nx, ny]) => [nx * size, ny * size]);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Rounded rect SDF
      const dx = Math.max(margin + radius - px, 0, px - (margin + inner - radius));
      const dy = Math.max(margin + radius - py, 0, py - (margin + inner - radius));
      const sdf = Math.hypot(dx, dy) - radius;

      if (sdf < 0.75) {
        const bgAlpha = sdf <= -0.5 ? 255 : Math.max(0, Math.min(255, Math.round((0.75 - sdf) * 200)));
        const t = py / size;
        // Steam dark gradient (#1b2838 -> #0f1620)
        const bgR = Math.round(27 * (1 - t) + 15 * t);
        const bgG = Math.round(40 * (1 - t) + 22 * t);
        const bgB = Math.round(56 * (1 - t) + 32 * t);
        blendPixel(rgba, size, x, y, bgR, bgG, bgB, bgAlpha);

        // Subtle Steam blue border (#66c0f4)
        if (sdf > -Math.max(1.2, size * 0.05) && sdf < 0.5) {
          blendPixel(rgba, size, x, y, 102, 192, 244, Math.round(bgAlpha * 0.55));
        }
      }

      // Draw Steam discount green chart line (#a4d007)
      let minSegDist = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < minSegDist) minSegDist = d;
      }
      if (minSegDist < strokeW * 0.65) {
        const lineA = minSegDist <= strokeW * 0.35
          ? 255
          : Math.round(255 * (1 - (minSegDist - strokeW * 0.35) / (strokeW * 0.3)));
        blendPixel(rgba, size, x, y, 164, 208, 7, Math.max(0, Math.min(255, lineA)));
      }

      // Draw Steam blue highlight dot at historical low point (last vertex)
      const [hx, hy] = pts[pts.length - 1];
      const dotR = Math.max(1.6, size * 0.11);
      const dDot = Math.hypot(px - hx, py - hy);
      if (dDot < dotR + 0.7) {
        const dotA = dDot <= dotR - 0.3
          ? 255
          : Math.round(255 * (1 - (dDot - (dotR - 0.3)) / 1.0));
        blendPixel(rgba, size, x, y, 102, 192, 244, Math.max(0, Math.min(255, dotA)));
      }
    }
  }

  return encodePng(size, size, rgba);
}

function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  for (const size of [16, 48, 128]) {
    const outPath = path.join(ICONS_DIR, `icon${size}.png`);
    fs.writeFileSync(outPath, renderIcon(size));
    console.log(`Generated ${outPath}`);
  }
}

main();
