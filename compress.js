'use strict';

// Core target-KB image compression engine, binary search optimizer, formatting helpers,
// and offline realistic sample generator. Zero external dependencies.

const KbFitCore = (() => {
  const MIN_TARGET_KB = 5;
  const MAX_TARGET_KB = 20480;
  const PRESET_KBS = [50, 100, 200, 500, 1024, 2048];
  const PREFERRED_MIN_Q = 0.42;
  const HARD_MIN_Q = 0.14;
  const MAX_Q = 0.96;
  const MIN_LONG_EDGE = 48;

  function clamp(value, lo, hi) {
    const n = Number(value);
    if (!Number.isFinite(n)) return lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function sanitizeTargetKb(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 200;
    return Math.round(clamp(n, MIN_TARGET_KB, MAX_TARGET_KB));
  }

  function normalizeUnit(unit) {
    return Number(unit) === 1024 ? 1024 : 1000;
  }

  function targetBytesFor(targetKb, unit = 1000) {
    return Math.round(sanitizeTargetKb(targetKb) * normalizeUnit(unit));
  }

  function formatBytes(bytes, unit = 1000) {
    const n = Math.max(0, Number(bytes) || 0);
    const u = normalizeUnit(unit);
    if (n < u) return Math.round(n) + ' B';
    const kb = n / u;
    if (kb < u) {
      return (kb < 10 ? kb.toFixed(2) : kb.toFixed(1)) + ' KB';
    }
    const mb = kb / u;
    return mb.toFixed(2) + ' MB';
  }

  function formatTargetLabel(targetKb, unit = 1000) {
    const kb = sanitizeTargetKb(targetKb);
    if (kb >= 1024 && kb % 1024 === 0) return (kb / 1024) + ' MB';
    if (normalizeUnit(unit) === 1000 && kb >= 1000 && kb % 1000 === 0) return (kb / 1000) + ' MB';
    return kb + ' KB';
  }

  function formatDeltaPercent(origBytes, outBytes) {
    const orig = Number(origBytes) || 0;
    const out = Number(outBytes) || 0;
    if (orig <= 0) return '0%';
    const pct = ((out - orig) / orig) * 100;
    if (Math.abs(pct) < 0.05) return '0%';
    const sign = pct > 0 ? '+' : '';
    return sign + pct.toFixed(Math.abs(pct) >= 10 ? 0 : 1) + '%';
  }

  function extensionForMime(mime) {
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/png') return 'png';
    return 'jpg';
  }

  function sanitizeBaseName(name) {
    const raw = String(name || 'image').trim();
    const dot = raw.lastIndexOf('.');
    const stem = dot > 0 ? raw.slice(0, dot) : raw;
    const cleaned = stem
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-_.]+|[-_.]+$/g, '')
      .slice(0, 64);
    return cleaned || 'image';
  }

  function buildOutputName(originalName, targetKb, mime, unit = 1000) {
    const base = sanitizeBaseName(originalName);
    const kb = sanitizeTargetKb(targetKb);
    const suffix = (kb >= 1024 && kb % 1024 === 0)
      ? (kb / 1024) + 'mb'
      : (normalizeUnit(unit) === 1000 && kb >= 1000 && kb % 1000 === 0)
        ? (kb / 1000) + 'mb'
        : kb + 'kb';
    return `${base}-${suffix}.${extensionForMime(mime)}`;
  }

  function dedupeFileName(name, usedSet) {
    const seen = usedSet || new Set();
    if (!seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      return name;
    }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let i = 2;
    while (seen.has(`${stem}-${i}${ext}`.toLowerCase())) i++;
    const unique = `${stem}-${i}${ext}`;
    seen.add(unique.toLowerCase());
    return unique;
  }

  // Binary search the highest quality in [qLo, qHi] whose encoded byte size is <= maxBytes.
  // `encode(quality)` must return an object with `{ size }` (e.g. Blob or Uint8Array).
  async function searchQuality(encode, maxBytes, qLo, qHi, steps = 8) {
    const hiRes = await encode(qHi);
    if (hiRes.size <= maxBytes) {
      return { best: hiRes, quality: qHi, fits: true, minSample: hiRes, hiSample: hiRes };
    }
    const loRes = await encode(qLo);
    if (loRes.size > maxBytes) {
      return { best: loRes, quality: qLo, fits: false, minSample: loRes, hiSample: hiRes };
    }

    let lo = qLo;
    let hi = qHi;
    let best = loRes;
    let bestQ = qLo;

    for (let i = 0; i < steps; i++) {
      const mid = (lo + hi) / 2;
      const res = await encode(mid);
      if (res.size <= maxBytes) {
        best = res;
        bestQ = mid;
        lo = mid;
      } else {
        hi = mid;
      }
      if (hi - lo < 0.004) break;
    }

    return {
      best,
      quality: Number(bestQ.toFixed(3)),
      fits: true,
      minSample: loRes,
      hiSample: hiRes
    };
  }

  // Adaptive quality + resolution search:
  // 1) Try full resolution at [PREFERRED_MIN_Q, MAX_Q].
  // 2) If still too large, estimate a smaller scale using sqrt(maxBytes / currentSize) and search quality.
  // 3) Repeat scaling down until fitting or hitting minimal resolution.
  // 4) Last resort: push quality down to HARD_MIN_Q at the smallest scale.
  async function fitToTargetBytes({ width, height, maxBytes, encodeAt, originalBytes = 0, originalFitsSameFormat = false }) {
    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    const limit = Math.max(1024, Math.round(maxBytes));

    if (originalFitsSameFormat && originalBytes > 0 && originalBytes <= limit) {
      return {
        keptOriginal: true,
        fits: true,
        overTarget: false,
        width: safeW,
        height: safeH,
        scale: 1,
        quality: 1,
        size: originalBytes,
        result: null,
        attempts: 0
      };
    }

    let attempts = 0;
    const tryScale = async (scale, qLo, qHi, steps) => {
      const s = clamp(scale, 0.02, 1);
      const w = Math.max(1, Math.round(safeW * s));
      const h = Math.max(1, Math.round(safeH * s));
      const encoder = async q => {
        attempts++;
        return encodeAt(w, h, q);
      };
      const out = await searchQuality(encoder, limit, qLo, qHi, steps);
      return { ...out, width: w, height: h, scale: s };
    };

    const maxEdge = Math.max(safeW, safeH);
    const minScale = Math.min(1, MIN_LONG_EDGE / maxEdge);

    // Step 1: full resolution with high perceptual quality floor
    let probe = await tryScale(1, PREFERRED_MIN_Q, MAX_Q, 9);
    if (probe.fits) {
      return {
        keptOriginal: false,
        fits: true,
        overTarget: false,
        width: probe.width,
        height: probe.height,
        scale: 1,
        quality: probe.quality,
        size: probe.best.size,
        result: probe.best,
        attempts
      };
    }

    // Track smallest result seen in case extreme low target cannot be met
    let smallest = probe;

    // Step 2: adaptive resolution downscale while preserving PREFERRED_MIN_Q
    let scale = 1;
    let lastSize = probe.minSample.size;
    for (let round = 0; round < 7 && scale > minScale; round++) {
      const ratio = Math.sqrt(limit / Math.max(1, lastSize));
      const factor = clamp(ratio * 0.96, 0.25, 0.9);
      const nextScale = Math.max(minScale, scale * factor);
      if (nextScale >= scale - 0.01) break;
      scale = nextScale;

      probe = await tryScale(scale, PREFERRED_MIN_Q, MAX_Q, 8);
      if (probe.best.size < smallest.best.size) smallest = probe;
      if (probe.fits) {
        return {
          keptOriginal: false,
          fits: true,
          overTarget: false,
          width: probe.width,
          height: probe.height,
          scale: probe.scale,
          quality: probe.quality,
          size: probe.best.size,
          result: probe.best,
          attempts
        };
      }
      lastSize = probe.minSample.size;
    }

    // Step 3: last resort — keep trying lower quality down to HARD_MIN_Q
    const hardProbe = await tryScale(scale, HARD_MIN_Q, PREFERRED_MIN_Q, 7);
    if (hardProbe.best.size < smallest.best.size) smallest = hardProbe;
    if (hardProbe.fits) {
      return {
        keptOriginal: false,
        fits: true,
        overTarget: false,
        width: hardProbe.width,
        height: hardProbe.height,
        scale: hardProbe.scale,
        quality: hardProbe.quality,
        size: hardProbe.best.size,
        result: hardProbe.best,
        attempts
      };
    }

    // Step 4: ultra-tiny fallback (shrink to 32px edge at Q=0.12 if still over limit)
    if (maxEdge > 32) {
      const tinyScale = 32 / maxEdge;
      const tinyProbe = await tryScale(tinyScale, 0.10, 0.30, 5);
      if (tinyProbe.best.size < smallest.best.size) smallest = tinyProbe;
      if (tinyProbe.fits) {
        return {
          keptOriginal: false,
          fits: true,
          overTarget: false,
          width: tinyProbe.width,
          height: tinyProbe.height,
          scale: tinyProbe.scale,
          quality: tinyProbe.quality,
          size: tinyProbe.best.size,
          result: tinyProbe.best,
          attempts
        };
      }
    }

    return {
      keptOriginal: false,
      fits: false,
      overTarget: true,
      width: smallest.width,
      height: smallest.height,
      scale: smallest.scale,
      quality: smallest.quality,
      size: smallest.best.size,
      result: smallest.best,
      attempts
    };
  }

  // Browser canvas helper: test whether canvas.toBlob honors image/webp
  function detectWebpSupport() {
    if (typeof document === 'undefined') return false;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 4;
      const dataUrl = canvas.toDataURL('image/webp');
      return typeof dataUrl === 'string' && dataUrl.startsWith('data:image/webp');
    } catch {
      return false;
    }
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      if (typeof canvas.toBlob !== 'function') {
        reject(new Error('canvas.toBlob unavailable'));
        return;
      }
      canvas.toBlob(blob => {
        if (!blob) reject(new Error('Encoding failed'));
        else resolve(blob);
      }, mime, quality);
    });
  }

  async function decodeImage(blob) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          dispose() {
            try { bitmap.close(); } catch {}
          }
        };
      } catch {
        // Fallback to HTMLImageElement below
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image'));
        el.setAttribute('src', url);
      });
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        dispose() {
          URL.revokeObjectURL(url);
        }
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  async function compressImageBlob(fileBlob, options = {}) {
    const targetKb = sanitizeTargetKb(options.targetKb ?? 200);
    const unit = normalizeUnit(options.unit ?? 1000);
    const maxBytes = targetBytesFor(targetKb, unit);
    const requestedMime = options.mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const webpOk = requestedMime === 'image/webp' ? (options.webpSupported ?? detectWebpSupport()) : false;
    const outputMime = requestedMime === 'image/webp' && !webpOk ? 'image/jpeg' : requestedMime;
    const bgHex = /^#[0-9a-fA-F]{6}$/.test(options.background || '') ? options.background : '#ffffff';
    const isCanceled = typeof options.isCanceled === 'function' ? options.isCanceled : () => false;

    const decoded = await decodeImage(fileBlob);
    const origW = decoded.width;
    const origH = decoded.height;
    const origMime = String(fileBlob.type || '').toLowerCase();
    const sameFormat = origMime === outputMime || (outputMime === 'image/jpeg' && origMime === 'image/jpg');

    const canvasCache = new Map();
    const drawAt = (w, h) => {
      const key = `${w}x${h}`;
      if (canvasCache.has(key)) return canvasCache.get(key);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { alpha: outputMime === 'image/webp' });
      if (!ctx) throw new Error('Canvas 2D unavailable');
      if (outputMime === 'image/jpeg') {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, w, h);
      canvasCache.set(key, canvas);
      return canvas;
    };

    try {
      const outcome = await fitToTargetBytes({
        width: origW,
        height: origH,
        maxBytes,
        originalBytes: fileBlob.size,
        originalFitsSameFormat: sameFormat && fileBlob.size <= maxBytes,
        encodeAt: async (w, h, q) => {
          if (isCanceled()) throw new Error('CANCELED');
          const canvas = drawAt(w, h);
          const blob = await canvasToBlob(canvas, outputMime, q);
          return { size: blob.size, blob };
        }
      });

      const finalBlob = outcome.keptOriginal ? fileBlob : outcome.result.blob;
      return {
        blob: finalBlob,
        mime: outputMime,
        fellBackFromWebp: requestedMime === 'image/webp' && outputMime !== 'image/webp',
        keptOriginal: outcome.keptOriginal,
        fits: outcome.fits,
        overTarget: outcome.overTarget,
        origWidth: origW,
        origHeight: origH,
        width: outcome.width,
        height: outcome.height,
        quality: outcome.quality,
        origBytes: fileBlob.size,
        outBytes: finalBlob.size,
        maxBytes,
        attempts: outcome.attempts
      };
    } finally {
      decoded.dispose();
      canvasCache.clear();
    }
  }

  // Deterministic pseudo-random helper for rich textured local sample image (zero network).
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Create a realistic, high-detail 1600x1066 sample photo/card canvas completely offline
  // (~900 KB - 1.4 MB PNG so users immediately see compression to <= 200 KB in action).
  async function generateSampleFile() {
    const w = 1600;
    const h = 1066;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Warm coastal mountain dusk sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
    sky.addColorStop(0, '#1f3642');
    sky.addColorStop(0.38, '#3f6372');
    sky.addColorStop(0.72, '#9ab2b3');
    sky.addColorStop(1, '#ecd9bd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft sun halo
    const sunGrad = ctx.createRadialGradient(w * 0.72, h * 0.44, 18, w * 0.72, h * 0.44, 290);
    sunGrad.addColorStop(0, '#fff9eb');
    sunGrad.addColorStop(0.22, 'rgba(255, 240, 204, 0.78)');
    sunGrad.addColorStop(0.6, 'rgba(244, 205, 160, 0.2)');
    sunGrad.addColorStop(1, 'rgba(244, 205, 160, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Layered ridges
    const rand = mulberry32(20261226);
    const ridges = [
      { base: 0.56, amp: 110, color: '#536e73', freq: 2.3 },
      { base: 0.65, amp: 88, color: '#395553', freq: 3.1 },
      { base: 0.75, amp: 58, color: '#263d37', freq: 4.0 }
    ];
    for (const r of ridges) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      const p1 = rand() * Math.PI * 2;
      const p2 = rand() * Math.PI * 2;
      for (let x = 0; x <= w; x += 8) {
        const nx = x / w;
        const ridgeY = h * r.base
          - Math.sin(nx * Math.PI * r.freq + p1) * r.amp * 0.65
          - Math.cos(nx * Math.PI * (r.freq * 2.1) + p2) * r.amp * 0.28
          - Math.sin(nx * Math.PI * 11 + p1) * 11;
        ctx.lineTo(x, ridgeY);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = r.color;
      ctx.fill();
    }

    // Water reflection band
    const sea = ctx.createLinearGradient(0, h * 0.77, 0, h);
    sea.addColorStop(0, '#3a555a');
    sea.addColorStop(0.5, '#25393e');
    sea.addColorStop(1, '#162427');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.77, w, h * 0.23);

    // Fine water highlights & foliage grain to test real texture compression
    for (let i = 0; i < 420; i++) {
      const rx = rand() * w;
      const ry = h * 0.78 + rand() * (h * 0.21);
      const rw = 14 + rand() * 85;
      ctx.fillStyle = `rgba(255, 240, 210, ${(0.04 + rand() * 0.14).toFixed(3)})`;
      ctx.fillRect(rx, ry, rw, 1.5 + rand() * 2);
    }

    // Crisp calibration card overlay (tests text & hairline sharpness under compression)
    const cw = 430;
    const ch = 152;
    const cx = 68;
    const cy = 68;
    ctx.fillStyle = 'rgba(245, 243, 236, 0.92)';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = '#345747';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
    ctx.fillStyle = '#24332a';
    ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillText('SAMPLE PHOTO 01', cx + 26, cy + 52);
    ctx.font = '400 18px ui-monospace, monospace';
    ctx.fillStyle = '#3b4e43';
    ctx.fillText('1600 x 1066 px  ·  LOCAL TEST', cx + 26, cy + 88);
    ctx.fillText('Fine text & tonal gradient check', cx + 26, cy + 118);

    // Subtle film micro-grain so lossless PNG starts realistically large (~800KB-1.5MB)
    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const grain = Math.round((rand() - 0.5) * 14);
      px[i] = clamp(px[i] + grain, 0, 255);
      px[i + 1] = clamp(px[i + 1] + grain, 0, 255);
      px[i + 2] = clamp(px[i + 2] + grain, 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);

    const blob = await canvasToBlob(canvas, 'image/png', 1);
    return {
      blob,
      name: 'sample-coastal-card.png',
      width: w,
      height: h
    };
  }

  return {
    MIN_TARGET_KB,
    MAX_TARGET_KB,
    PRESET_KBS,
    PREFERRED_MIN_Q,
    HARD_MIN_Q,
    MAX_Q,
    sanitizeTargetKb,
    normalizeUnit,
    targetBytesFor,
    formatBytes,
    formatTargetLabel,
    formatDeltaPercent,
    extensionForMime,
    sanitizeBaseName,
    buildOutputName,
    dedupeFileName,
    searchQuality,
    fitToTargetBytes,
    detectWebpSupport,
    compressImageBlob,
    generateSampleFile
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KbFitCore;
}
