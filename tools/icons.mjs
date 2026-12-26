// Original geometric frame + inward compression arrows artwork for img-kb-fit.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function coverage(d, aa) {
  return clamp(0.5 - d / aa, 0, 1);
}

mkdirSync('icons', { recursive: true });

const BG = [0x34, 0x57, 0x47];      // Deep forest ink (#345747)
const FG = [0xf5, 0xf3, 0xec];      // Warm paper (#f5f3ec)
const ACC = [0x9f, 0xc0, 0xad];     // Soft sage accent (#9fc0ad)

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1.25 / n;

  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    data[rowOff] = 0;
    const py = (y + 0.5) / n;

    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;

      // Outer rounded square frame (quiet border)
      const outer = sdRoundedBox(px, py, 0.5, 0.5, 0.30, 0.25, 0.055);
      const stroke = Math.abs(outer) - 0.032;
      let aFg = coverage(stroke, aa);

      // Inner photo horizon mountain + sun circle (clean geometric mark)
      const innerClip = sdRoundedBox(px, py, 0.5, 0.5, 0.24, 0.19, 0.025);
      const m1 = distToSegment(px, py, 0.29, 0.61, 0.43, 0.47) - 0.026;
      const m2 = distToSegment(px, py, 0.43, 0.47, 0.53, 0.57) - 0.026;
      const m3 = distToSegment(px, py, 0.50, 0.55, 0.60, 0.45) - 0.026;
      const m4 = distToSegment(px, py, 0.60, 0.45, 0.72, 0.59) - 0.026;
      const mtn = Math.max(Math.min(m1, m2, m3, m4), innerClip);
      let aAcc = coverage(mtn, aa);

      const sun = Math.hypot(px - 0.39, py - 0.41) - 0.038;
      aFg = Math.max(aFg, coverage(sun, aa));

      // Four minimal inward corner chevrons indicating precise target-size fit
      const w = 0.026;
      const corners = [
        // Top-left pointing inward
        [0.14, 0.17, 0.23, 0.26], [0.23, 0.26, 0.17, 0.26], [0.23, 0.26, 0.23, 0.20],
        // Top-right pointing inward
        [0.86, 0.17, 0.77, 0.26], [0.77, 0.26, 0.83, 0.26], [0.77, 0.26, 0.77, 0.20],
        // Bottom-left pointing inward
        [0.14, 0.83, 0.23, 0.74], [0.23, 0.74, 0.17, 0.74], [0.23, 0.74, 0.23, 0.80],
        // Bottom-right pointing inward
        [0.86, 0.83, 0.77, 0.74], [0.77, 0.74, 0.83, 0.74], [0.77, 0.74, 0.77, 0.80]
      ];
      let dCorner = Infinity;
      for (const [x1, y1, x2, y2] of corners) {
        dCorner = Math.min(dCorner, distToSegment(px, py, x1, y1, x2, y2) - w);
      }
      aFg = Math.max(aFg, coverage(dCorner, aa));

      let r = BG[0], g = BG[1], b = BG[2];
      if (aAcc > 0) {
        r = r * (1 - aAcc) + ACC[0] * aAcc;
        g = g * (1 - aAcc) + ACC[1] * aAcc;
        b = b * (1 - aAcc) + ACC[2] * aAcc;
      }
      if (aFg > 0) {
        r = r * (1 - aFg) + FG[0] * aFg;
        g = g * (1 - aFg) + FG[1] * aFg;
        b = b * (1 - aFg) + FG[2] * aFg;
      }

      const off = rowOff + 1 + x * 3;
      data[off] = Math.round(r);
      data[off + 1] = Math.round(g);
      data[off + 2] = Math.round(b);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
