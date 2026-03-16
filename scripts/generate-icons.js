#!/usr/bin/env node
/**
 * generate-icons.js
 *
 * Generates valid PNG icon files at 16x16, 48x48, and 128x128 pixels for the
 * "Delete the NFL" browser extension.
 *
 * Design: red circle on a transparent background with a white "X" drawn inside.
 * Uses only Node.js built-ins (zlib + fs) — no external dependencies required.
 *
 * Usage:
 *   node scripts/generate-icons.js
 *
 * Output:
 *   delete-the-nfl/icons/icon16.png
 *   delete-the-nfl/icons/icon48.png
 *   delete-the-nfl/icons/icon128.png
 */

'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------------------------------------------------------------------------
// Minimal PNG encoder (no dependencies)
// ---------------------------------------------------------------------------

/**
 * Build a 4-byte big-endian unsigned integer Buffer.
 * @param {number} n
 * @returns {Buffer}
 */
function uint32BE(n) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(n >>> 0, 0);
  return buf;
}

/**
 * Compute CRC-32 of a Buffer (used by PNG chunk format).
 * @param {Buffer} buf
 * @returns {number}
 */
function crc32(buf) {
  // Build lookup table once
  if (!crc32._table) {
    crc32._table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crc32._table[i] = c;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crc32._table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Encode a single PNG chunk.
 * @param {string} type  4-character ASCII type (e.g. 'IHDR')
 * @param {Buffer} data  chunk data
 * @returns {Buffer}
 */
function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBytes, data]);
  return Buffer.concat([
    uint32BE(data.length),
    typeBytes,
    data,
    uint32BE(crc32(crcInput)),
  ]);
}

/**
 * Build an IHDR chunk for an RGBA image.
 * @param {number} width
 * @param {number} height
 * @returns {Buffer}
 */
function buildIHDR(width, height) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = 8;   // bit depth
  data[9] = 6;   // color type: RGBA
  data[10] = 0;  // compression
  data[11] = 0;  // filter
  data[12] = 0;  // interlace
  return pngChunk('IHDR', data);
}

/**
 * Build an IDAT chunk from raw RGBA pixel data.
 * Each row is prefixed with a filter byte (0 = None).
 * @param {Uint8Array} pixels  flat RGBA array, row-major
 * @param {number} width
 * @param {number} height
 * @returns {Buffer}
 */
function buildIDAT(pixels, width, height) {
  const rowSize = width * 4;
  const raw = Buffer.alloc(height * (rowSize + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (rowSize + 1)] = 0; // filter type: None
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * (rowSize + 1) + 1 + x * 4;
      raw[dstIdx]     = pixels[srcIdx];     // R
      raw[dstIdx + 1] = pixels[srcIdx + 1]; // G
      raw[dstIdx + 2] = pixels[srcIdx + 2]; // B
      raw[dstIdx + 3] = pixels[srcIdx + 3]; // A
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return pngChunk('IDAT', compressed);
}

/**
 * Encode a complete PNG file from RGBA pixel data.
 * @param {Uint8Array} pixels
 * @param {number} width
 * @param {number} height
 * @returns {Buffer}
 */
function encodePNG(pixels, width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    buildIHDR(width, height),
    buildIDAT(pixels, width, height),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Icon renderer
// ---------------------------------------------------------------------------

/**
 * Render an icon as RGBA pixels.
 * Design: red circle with a white "X" drawn with thick lines.
 * @param {number} size  width == height
 * @returns {Uint8Array}  flat RGBA pixel array
 */
function renderIcon(size) {
  const pixels = new Uint8Array(size * size * 4); // all zeros = transparent

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.46;

  // Helper: set a pixel (with simple anti-aliasing via coverage fraction)
  function setPixel(x, y, r, g, b, alpha) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    // Alpha-blend over existing pixel
    const srcA = alpha / 255;
    const dstA = pixels[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA === 0) return;
    pixels[idx]     = Math.round((r * srcA + pixels[idx]     * dstA * (1 - srcA)) / outA);
    pixels[idx + 1] = Math.round((g * srcA + pixels[idx + 1] * dstA * (1 - srcA)) / outA);
    pixels[idx + 2] = Math.round((b * srcA + pixels[idx + 2] * dstA * (1 - srcA)) / outA);
    pixels[idx + 3] = Math.round(outA * 255);
  }

  // Draw filled red circle (with soft edge)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < radius - 0.5) {
        setPixel(x, y, 200, 30, 30, 255);
      } else if (dist < radius + 0.5) {
        const coverage = (radius + 0.5 - dist);
        setPixel(x, y, 200, 30, 30, Math.round(coverage * 255));
      }
    }
  }

  // Draw white "X" — two thick diagonal lines
  const lineHalf = Math.max(1, size * 0.07); // half-width of each arm
  const margin = size * 0.24; // distance from center to arm tip

  // For each pixel, check proximity to either diagonal line segment
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Only draw inside the circle
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      if (Math.sqrt(dx * dx + dy * dy) > radius - 1) continue;

      // Line 1: top-left to bottom-right  (direction: (1,1)/sqrt2)
      // Line 2: top-right to bottom-left  (direction: (-1,1)/sqrt2)
      const px = x - cx + 0.5;
      const py = y - cy + 0.5;

      // Distance from pixel center to line 1 (y = x diagonal through center)
      const dist1 = Math.abs(px - py) / Math.SQRT2;
      // Projection along line 1
      const proj1 = (px + py) / Math.SQRT2;

      // Distance from pixel center to line 2 (y = -x diagonal through center)
      const dist2 = Math.abs(px + py) / Math.SQRT2;
      // Projection along line 2
      const proj2 = (py - px) / Math.SQRT2;

      const halfLen = radius - margin;

      let onX = false;
      if (dist1 < lineHalf && Math.abs(proj1) < halfLen + lineHalf) onX = true;
      if (dist2 < lineHalf && Math.abs(proj2) < halfLen + lineHalf) onX = true;

      if (onX) {
        setPixel(x, y, 255, 255, 255, 230);
      }
    }
  }

  return pixels;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const SIZES = [16, 48, 128];
const OUTPUT_DIR = path.resolve(__dirname, '../delete-the-nfl/icons');

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

for (const size of SIZES) {
  const pixels = renderIcon(size);
  const png = encodePNG(pixels, size, size);
  const outPath = path.join(OUTPUT_DIR, `icon${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Written: ${outPath} (${png.length} bytes)`);
}

console.log('Done.');
