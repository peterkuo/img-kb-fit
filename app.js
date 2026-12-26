'use strict';

const el = id => document.getElementById(id);
const STORAGE_LANG = 'img-kb-fit.language';
const STORAGE_PREFS = 'img-kb-fit.prefs';
const PUBLIC_URL = 'https://peterkuo.github.io/img-kb-fit/';

const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const fileInput = el('fileInput');
const dropZone = el('dropZone');
const workspace = el('workspace');
const presetGroup = el('presetGroup');
const targetKbInput = el('targetKb');
const fmtJpeg = el('fmtJpeg');
const fmtWebp = el('fmtWebp');
const limitSummary = el('limitSummary');
const pickBtn = el('pickBtn');
const loadSample = el('loadSample');
const addMoreBtn = el('addMoreBtn');
const downloadZip = el('downloadZip');
const clearAll = el('clearAll');
const batchSummary = el('batchSummary');
const previewName = el('previewName');
const zoomToggle = el('zoomToggle');
const compareFrame = el('compareFrame');
const compareBefore = el('compareBefore');
const compareAfter = el('compareAfter');
const compareBeforeWrap = el('compareBeforeWrap');
const compareLine = el('compareLine');
const compareSlider = el('compareSlider');
const badgeBefore = el('badgeBefore');
const badgeAfter = el('badgeAfter');
const mOrig = el('mOrig');
const mOut = el('mOut');
const mDim = el('mDim');
const mQual = el('mQual');
const queueCount = el('queueCount');
const itemList = el('itemList');
const shareTool = el('shareTool');
const unitSelect = el('unitSelect');
const bgSelect = el('bgSelect');

const webpSupported = KbFitCore.detectWebpSupport();

let toastTimer = 0;
let clearArmTimer = 0;
let clearArmed = false;
let recompressTimer = 0;
let batchEpoch = 0;
let isProcessing = false;
let nextItemId = 1;
let selectedId = null;
let zoomActual = false;

const items = [];

// Safe storage helpers (compatible with tools/history.mjs prefix rewriting).
function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}
function removeStorage(key) {
  try { localStorage.removeItem(key); } catch {}
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
if (!choice) choice = matchLanguage(readStorage(STORAGE_LANG));

let prefs = { targetKb: 200, mime: 'image/jpeg', unit: 1000, background: '#ffffff' };
try {
  const saved = readStorage(STORAGE_PREFS);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed === 'object') {
      prefs.targetKb = KbFitCore.sanitizeTargetKb(parsed.targetKb ?? 200);
      prefs.mime = parsed.mime === 'image/webp' && webpSupported ? 'image/webp' : 'image/jpeg';
      prefs.unit = KbFitCore.normalizeUnit(parsed.unit ?? 1000);
      prefs.background = parsed.background === '#141816' ? '#141816' : '#ffffff';
    }
  }
} catch {}

function savePrefs() {
  try {
    writeStorage(STORAGE_PREFS, JSON.stringify(prefs));
  } catch {}
}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function t(key, vars) {
  const lang = currentLang();
  const dict = messages[lang] || messages.en;
  let str = dict[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll('{' + k + '}', String(v));
    }
  }
  return str;
}

function showToast(message, durationMs = 1800) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

function hasActiveWork() {
  return isProcessing || items.length > 0;
}

function revokeUrl(url) {
  if (url) {
    try { URL.revokeObjectURL(url); } catch {}
  }
}

function syncVersionLabel() {
  const verEl = el('version');
  if (verEl) verEl.textContent = typeof RELEASE === 'string' ? RELEASE : 'v001';
}

function updateLimitControls() {
  targetKbInput.value = String(prefs.targetKb);
  for (const btn of presetGroup.querySelectorAll('.chip')) {
    const kb = Number(btn.dataset.kb);
    btn.classList.toggle('active', kb === prefs.targetKb);
    btn.setAttribute('aria-pressed', kb === prefs.targetKb ? 'true' : 'false');
  }
  fmtJpeg.classList.toggle('active', prefs.mime === 'image/jpeg');
  fmtJpeg.setAttribute('aria-pressed', prefs.mime === 'image/jpeg' ? 'true' : 'false');
  fmtWebp.classList.toggle('active', prefs.mime === 'image/webp');
  fmtWebp.setAttribute('aria-pressed', prefs.mime === 'image/webp' ? 'true' : 'false');
  if (!webpSupported) {
    fmtWebp.disabled = true;
    fmtWebp.title = t('toastWebpFallback');
  }
  unitSelect.value = String(prefs.unit);
  bgSelect.value = prefs.background;

  const limitBytes = KbFitCore.targetBytesFor(prefs.targetKb, prefs.unit);
  const label = KbFitCore.formatTargetLabel(prefs.targetKb, prefs.unit);
  limitSummary.textContent = t('limitSummaryTpl', {
    limit: `${label} (${limitBytes.toLocaleString('en-US')} B)`
  });
}

function setCompareSplit(pct) {
  const v = Math.min(100, Math.max(0, Number(pct) || 50));
  const isRtl = document.documentElement.dir === 'rtl';
  compareSlider.value = String(v);
  if (isRtl) {
    compareBeforeWrap.style.clipPath = `inset(0 0 0 ${100 - v}%)`;
    compareLine.style.left = `${100 - v}%`;
  } else {
    compareBeforeWrap.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
    compareLine.style.left = `${v}%`;
  }
}

function renderCompare() {
  const item = items.find(it => it.id === selectedId) || items[0] || null;
  if (!item) {
    previewName.textContent = '—';
    compareBefore.removeAttribute('src');
    compareAfter.removeAttribute('src');
    badgeBefore.textContent = '—';
    badgeAfter.textContent = '—';
    mOrig.textContent = '—';
    mOut.textContent = '—';
    mDim.textContent = '—';
    mQual.textContent = '—';
    return;
  }
  selectedId = item.id;
  previewName.textContent = item.outputName || item.name;
  if (compareBefore.getAttribute('src') !== item.origUrl) {
    compareBefore.setAttribute('src', item.origUrl);
  }
  const afterUrl = item.outUrl || item.origUrl;
  if (compareAfter.getAttribute('src') !== afterUrl) {
    compareAfter.setAttribute('src', afterUrl);
  }

  const origSize = KbFitCore.formatBytes(item.origBytes, prefs.unit);
  badgeBefore.textContent = `${t('badgeOrig')} · ${origSize}`;
  mOrig.textContent = origSize;

  if (item.status === 'done' && item.result) {
    const outSize = KbFitCore.formatBytes(item.result.outBytes, prefs.unit);
    const delta = KbFitCore.formatDeltaPercent(item.origBytes, item.result.outBytes);
    const qLabel = item.result.keptOriginal ? t('statusKept') : `Q${Math.round(item.result.quality * 100)}`;
    badgeAfter.textContent = `${t('badgeOut')} · ${outSize}`;
    mOut.textContent = `${outSize} (${delta})`;
    mDim.textContent = `${item.result.width}×${item.result.height}`;
    mQual.textContent = qLabel;
  } else if (item.status === 'error') {
    badgeAfter.textContent = t('statusError');
    mOut.textContent = t('statusError');
    mDim.textContent = '—';
    mQual.textContent = '—';
  } else {
    badgeAfter.textContent = t('statusWorking');
    mOut.textContent = t('statusWorking');
    mDim.textContent = '—';
    mQual.textContent = '—';
  }

  zoomToggle.setAttribute('aria-pressed', zoomActual ? 'true' : 'false');
  zoomToggle.textContent = zoomActual ? t('zoomFit') : t('zoomActual');
  compareFrame.classList.toggle('zoom-actual', zoomActual);
  setCompareSplit(compareSlider.value);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => revokeUrl(url), 4000);
}

function makeIconSvg(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  if (kind === 'download') {
    p.setAttribute('d', 'M12 4v12m0 0l-4-4m4 4l4-4M4 20h16');
  } else {
    p.setAttribute('d', 'M6 6l12 12M18 6L6 18');
  }
  svg.appendChild(p);
  return svg;
}

function renderList() {
  const hasItems = items.length > 0;
  dropZone.hidden = hasItems;
  workspace.hidden = !hasItems;
  queueCount.textContent = String(items.length);

  const doneItems = items.filter(it => it.status === 'done' && it.result);
  downloadZip.disabled = doneItems.length === 0 || isProcessing;

  if (hasItems) {
    const totalOrig = doneItems.reduce((s, it) => s + it.origBytes, 0);
    const totalOut = doneItems.reduce((s, it) => s + it.result.outBytes, 0);
    const saved = totalOrig > 0 ? KbFitCore.formatDeltaPercent(totalOrig, totalOut) : '0%';
    batchSummary.textContent = t('batchSummaryTpl', {
      done: doneItems.length,
      total: items.length,
      saved
    });
  } else {
    batchSummary.textContent = '';
  }

  itemList.textContent = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'item-row' + (item.id === selectedId ? ' selected' : '');
    li.tabIndex = 0;
    li.onclick = () => {
      selectedId = item.id;
      renderList();
      renderCompare();
    };
    li.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectedId = item.id;
        renderList();
        renderCompare();
      }
    };

    const thumb = document.createElement('img');
    thumb.className = 'item-thumb';
    thumb.alt = '';
    thumb.setAttribute('src', item.outUrl || item.origUrl);

    const info = document.createElement('div');
    info.className = 'item-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'item-name';
    nameEl.dir = 'auto';
    nameEl.textContent = item.outputName || item.name;

    const stats = document.createElement('div');
    stats.className = 'item-stats';

    const origTxt = KbFitCore.formatBytes(item.origBytes, prefs.unit);
    if (item.status === 'done' && item.result) {
      const outTxt = KbFitCore.formatBytes(item.result.outBytes, prefs.unit);
      const delta = KbFitCore.formatDeltaPercent(item.origBytes, item.result.outBytes);
      const span = document.createElement('span');
      span.dir = 'ltr';
      span.textContent = `${origTxt} → ${outTxt} (${delta})`;
      stats.appendChild(span);

      const pill = document.createElement('span');
      if (item.result.overTarget) {
        pill.className = 'pill pill-warn';
        pill.textContent = t('statusOver');
      } else if (item.result.keptOriginal) {
        pill.className = 'pill pill-ok';
        pill.textContent = t('statusKept');
      } else {
        pill.className = 'pill pill-ok';
        pill.textContent = t('statusFit');
      }
      stats.appendChild(pill);
    } else if (item.status === 'error') {
      const pill = document.createElement('span');
      pill.className = 'pill pill-warn';
      pill.textContent = t('statusError');
      stats.appendChild(pill);
    } else {
      const pill = document.createElement('span');
      pill.className = 'pill pill-busy';
      pill.textContent = t('statusWorking');
      stats.appendChild(pill);
    }

    info.appendChild(nameEl);
    info.appendChild(stats);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'item-btn item-btn-dl';
    dlBtn.setAttribute('aria-label', `${t('downloadOne')} ${item.outputName || item.name}`);
    dlBtn.disabled = item.status !== 'done' || !item.result;
    dlBtn.appendChild(makeIconSvg('download'));
    dlBtn.onclick = e => {
      e.stopPropagation();
      if (item.result?.blob) triggerDownload(item.result.blob, item.outputName);
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'item-btn item-btn-del';
    delBtn.setAttribute('aria-label', `${t('removeOne')} ${item.name}`);
    delBtn.appendChild(makeIconSvg('remove'));
    delBtn.onclick = e => {
      e.stopPropagation();
      removeItem(item.id);
    };

    actions.appendChild(dlBtn);
    actions.appendChild(delBtn);

    li.appendChild(thumb);
    li.appendChild(info);
    li.appendChild(actions);
    itemList.appendChild(li);
  }
}

function removeItem(id) {
  const idx = items.findIndex(it => it.id === id);
  if (idx === -1) return;
  const [removed] = items.splice(idx, 1);
  revokeUrl(removed.origUrl);
  revokeUrl(removed.outUrl);
  if (selectedId === id) {
    selectedId = items[Math.max(0, idx - 1)]?.id ?? null;
  }
  renderList();
  renderCompare();
}

function resetClearArm() {
  clearArmed = false;
  clearTimeout(clearArmTimer);
  clearAll.textContent = t('clearAll');
}

function clearAllItems() {
  batchEpoch++;
  isProcessing = false;
  for (const it of items) {
    revokeUrl(it.origUrl);
    revokeUrl(it.outUrl);
  }
  items.length = 0;
  selectedId = null;
  zoomActual = false;
  resetClearArm();
  renderList();
  renderCompare();
  showToast(t('toastCleared'));
}

async function processBatch(targetItems) {
  const epoch = ++batchEpoch;
  isProcessing = true;
  let notifiedFallback = false;
  for (const it of targetItems) {
    it.status = 'working';
    it.outputName = KbFitCore.buildOutputName(it.name, prefs.targetKb, prefs.mime, prefs.unit);
  }
  renderList();
  renderCompare();

  for (const it of targetItems) {
    if (epoch !== batchEpoch) return;
    if (!items.includes(it)) continue;
    try {
      const result = await KbFitCore.compressImageBlob(it.file, {
        targetKb: prefs.targetKb,
        mime: prefs.mime,
        unit: prefs.unit,
        background: prefs.background,
        webpSupported,
        isCanceled: () => epoch !== batchEpoch
      });
      if (epoch !== batchEpoch) return;
      if (!items.includes(it)) continue;
      if (result.fellBackFromWebp && !notifiedFallback) {
        notifiedFallback = true;
        showToast(t('toastWebpFallback'), 2600);
      }
      revokeUrl(it.outUrl);
      it.result = result;
      it.outUrl = URL.createObjectURL(result.blob);
      it.outputName = KbFitCore.buildOutputName(it.name, prefs.targetKb, result.mime, prefs.unit);
      it.status = 'done';
    } catch (err) {
      if (epoch !== batchEpoch || err?.message === 'CANCELED') return;
      it.status = 'error';
      it.result = null;
    }
    renderList();
    renderCompare();
  }

  if (epoch === batchEpoch) {
    isProcessing = false;
    renderList();
    renderCompare();
  }
}

function scheduleRecompress() {
  clearTimeout(recompressTimer);
  if (!items.length) return;
  recompressTimer = setTimeout(() => processBatch([...items]), 180);
}

function addImageFiles(fileList) {
  const added = [];
  for (const f of Array.from(fileList || [])) {
    if (!f || typeof f.size !== 'number') continue;
    const isImage = /^image\//i.test(f.type || '') || /\.(?:jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || '');
    if (!isImage) continue;
    const item = {
      id: nextItemId++,
      name: f.name || `image-${nextItemId}.png`,
      file: f,
      origBytes: f.size,
      origUrl: URL.createObjectURL(f),
      outUrl: '',
      outputName: KbFitCore.buildOutputName(f.name || 'image', prefs.targetKb, prefs.mime, prefs.unit),
      result: null,
      status: 'working'
    };
    items.push(item);
    added.push(item);
  }
  if (!added.length) {
    showToast(t('toastNoImages'));
    return;
  }
  if (!selectedId) selectedId = added[0].id;
  else selectedId = added[added.length - 1].id;
  renderList();
  renderCompare();
  processBatch([...items]);
}

function translate() {
  const code = currentLang();
  const dict = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = dict.appTitle;
  language.options[0].textContent = dict.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', dict[id]);
  }
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (dict[key] !== undefined) node.textContent = dict[key];
  }
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
    const params = new URLSearchParams({ app: 'img-kb-fit', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  if (clearArmed) clearAll.textContent = t('toastConfirmClear');
  updateLimitControls();
  renderList();
  renderCompare();
}

// Language setup
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));
language.onchange = () => {
  choice = matchLanguage(language.value);
  if (choice) writeStorage(STORAGE_LANG, choice);
  else removeStorage(STORAGE_LANG);
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

// Controls wiring
presetGroup.addEventListener('click', e => {
  const btn = e.target.closest('[data-kb]');
  if (!btn) return;
  prefs.targetKb = KbFitCore.sanitizeTargetKb(btn.dataset.kb);
  savePrefs();
  updateLimitControls();
  scheduleRecompress();
});

targetKbInput.addEventListener('change', () => {
  prefs.targetKb = KbFitCore.sanitizeTargetKb(targetKbInput.value);
  savePrefs();
  updateLimitControls();
  scheduleRecompress();
});

targetKbInput.addEventListener('input', () => {
  const val = Number(targetKbInput.value);
  if (Number.isFinite(val) && val >= KbFitCore.MIN_TARGET_KB && val <= KbFitCore.MAX_TARGET_KB) {
    prefs.targetKb = Math.round(val);
    savePrefs();
    for (const btn of presetGroup.querySelectorAll('.chip')) {
      const kb = Number(btn.dataset.kb);
      btn.classList.toggle('active', kb === prefs.targetKb);
      btn.setAttribute('aria-pressed', kb === prefs.targetKb ? 'true' : 'false');
    }
    const limitBytes = KbFitCore.targetBytesFor(prefs.targetKb, prefs.unit);
    limitSummary.textContent = t('limitSummaryTpl', {
      limit: `${KbFitCore.formatTargetLabel(prefs.targetKb, prefs.unit)} (${limitBytes.toLocaleString('en-US')} B)`
    });
    scheduleRecompress();
  }
});

function setFormat(mime) {
  if (mime === 'image/webp' && !webpSupported) {
    showToast(t('toastWebpFallback'), 2600);
    return;
  }
  if (prefs.mime === mime) return;
  prefs.mime = mime;
  savePrefs();
  updateLimitControls();
  scheduleRecompress();
}
fmtJpeg.onclick = () => setFormat('image/jpeg');
fmtWebp.onclick = () => setFormat('image/webp');

unitSelect.onchange = () => {
  prefs.unit = KbFitCore.normalizeUnit(unitSelect.value);
  savePrefs();
  updateLimitControls();
  renderList();
  renderCompare();
  scheduleRecompress();
};

bgSelect.onchange = () => {
  prefs.background = bgSelect.value === '#141816' ? '#141816' : '#ffffff';
  savePrefs();
  if (prefs.mime === 'image/jpeg') scheduleRecompress();
};

// File input, drop zone & paste
pickBtn.onclick = e => {
  e.stopPropagation();
  fileInput.click();
};
addMoreBtn.onclick = () => fileInput.click();
dropZone.onclick = () => fileInput.click();
dropZone.onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
};
fileInput.onchange = () => {
  if (fileInput.files?.length) addImageFiles(fileInput.files);
  fileInput.value = '';
};

let dragDepth = 0;
window.addEventListener('dragenter', e => {
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('drag-over');
  dropZone.classList.add('drag-over');
});
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('dragleave', e => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    document.body.classList.remove('drag-over');
    dropZone.classList.remove('drag-over');
  }
});
window.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('drag-over');
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer?.files?.length) addImageFiles(e.dataTransfer.files);
});

window.addEventListener('paste', e => {
  const files = [];
  for (const item of Array.from(e.clipboardData?.items || [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  if (files.length) {
    e.preventDefault();
    addImageFiles(files);
  }
});

// Sample image generator (100% offline)
loadSample.onclick = async e => {
  e.stopPropagation();
  if (loadSample.disabled) return;
  loadSample.disabled = true;
  try {
    const sample = await KbFitCore.generateSampleFile();
    const file = typeof File === 'function'
      ? new File([sample.blob], sample.name, { type: 'image/png' })
      : Object.assign(sample.blob, { name: sample.name });
    addImageFiles([file]);
    showToast(t('toastSampleReady'));
  } catch {
    showToast(t('statusError'));
  } finally {
    loadSample.disabled = false;
  }
};

// Comparator slider & zoom
compareSlider.addEventListener('input', () => setCompareSplit(compareSlider.value));
zoomToggle.onclick = () => {
  zoomActual = !zoomActual;
  renderCompare();
};

// Download ZIP
downloadZip.onclick = async () => {
  const ready = items.filter(it => it.status === 'done' && it.result?.blob);
  if (!ready.length) return;
  downloadZip.disabled = true;
  try {
    const used = new Set();
    const entries = ready.map(it => ({
      name: KbFitCore.dedupeFileName(it.outputName, used),
      blob: it.result.blob,
      date: new Date()
    }));
    const zipBlob = await ZipBuilder.buildZipBlob(entries);
    const label = KbFitCore.formatTargetLabel(prefs.targetKb, prefs.unit).replace(/\s+/g, '').toLowerCase();
    triggerDownload(zipBlob, `img-kb-fit-${label}.zip`);
    showToast(t('toastZipDone'));
  } finally {
    downloadZip.disabled = items.filter(it => it.status === 'done' && it.result).length === 0 || isProcessing;
  }
};

// Two-tap safe clear
clearAll.onclick = () => {
  if (!items.length) return;
  if (!clearArmed) {
    clearArmed = true;
    clearAll.textContent = t('toastConfirmClear');
    showToast(t('toastConfirmClear'));
    clearTimeout(clearArmTimer);
    clearArmTimer = setTimeout(resetClearArm, 3200);
    return;
  }
  clearAllItems();
};

// Help & R053 share link (inside Help dialog)
el('help').onclick = () => dialog.showModal();
shareTool.onclick = async () => {
  const shareUrl = PUBLIC_URL;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: t('appTitle'), url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t('toastCopied'));
      return;
    } catch {}
  }
  showToast(t('toastShareFailed'), 2400);
};

// Init
syncVersionLabel();
translate();
setCompareSplit(50);
