const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EXT_MAP = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const items = []; // menyimpan { file, url, result, error }
let isProcessing = false;

const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const targetKbInput = document.getElementById('targetKbInput');
const formatSelect = document.getElementById('formatSelect');
const prefixInput = document.getElementById('prefixInput');
const stripExifCheckbox = document.getElementById('stripExifCheckbox');
const presetBtns = document.querySelectorAll('.preset-btn');
const processBtn = document.getElementById('processBtn');
const downloadZipBtn = document.getElementById('downloadZipBtn');
const resetBtn = document.getElementById('resetBtn');
const statusText = document.getElementById('statusText');
const previewList = document.getElementById('previewList');

const formatKB = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    targetKbInput.value = btn.dataset.kb;
    presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

targetKbInput.addEventListener('input', () => {
  presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.kb === targetKbInput.value));
});

prefixInput.addEventListener('input', () => {
  if (items.some((it) => it.result)) renderList();
});

function addFiles(fileList) {
  if (isProcessing) {
    statusText.textContent = 'Tunggu proses selesai dulu sebelum menambah gambar.';
    return;
  }
  const rejected = [];
  for (const file of fileList) {
    const name = file.name.toLowerCase();
    const isHeic = name.endsWith('.heic') || name.endsWith('.heif') || /heic|heif/i.test(file.type);
    if (isHeic) {
      rejected.push(`${file.name} (HEIC belum didukung)`);
      continue;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      rejected.push(`${file.name} (bukan JPG/PNG/WebP)`);
      continue;
    }
    items.push({ file, url: URL.createObjectURL(file), result: null, error: null });
  }

  const notes = [];
  if (items.length > 0) notes.push(`${items.length} gambar siap diproses.`);
  if (items.length > 25) notes.push('Peringatan: >25 file bisa terasa berat di browser.');
  if (rejected.length > 0) notes.push(`Ditolak: ${rejected.join(', ')}.`);
  statusText.textContent = notes.join(' ');
  renderList();
}

// --- Mesin Kompresi Canvas & Binary Search ---

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Gagal membuat file gambar.'))),
      mimeType,
      quality
    );
  });
}

async function loadImageSource(file) {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch (_) {
      // Fallback ke <img> bila browser gagal decode lewat createImageBitmap
    }
  }
  const tmpUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => URL.revokeObjectURL(tmpUrl),
    });
    img.onerror = () => {
      URL.revokeObjectURL(tmpUrl);
      reject(new Error(`Gagal membaca gambar: ${file.name}`));
    };
    img.src = tmpUrl;
  });
}

function drawToCanvas(source, width, height, fillWhite) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser gagal menyiapkan Canvas 2D.');
  if (fillWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

async function binarySearchQuality(canvas, mimeType, targetBytes, maxIter = 7) {
  const highBlob = await canvasToBlob(canvas, mimeType, 0.95);
  if (highBlob.size <= targetBytes) {
    return { blob: highBlob, minBlob: highBlob, quality: 0.95, iterations: 1, hitTarget: true };
  }

  let low = 0.10;
  let high = 0.95;
  let bestBlob = null;
  let bestQuality = low;
  let minBlob = highBlob;
  let iterations = 1;

  for (let i = 0; i < maxIter; i++) {
    const mid = (low + high) / 2;
    const blob = await canvasToBlob(canvas, mimeType, mid);
    iterations++;
    if (blob.size < minBlob.size) minBlob = blob;

    if (blob.size <= targetBytes) {
      if (!bestBlob || blob.size > bestBlob.size) {
        bestBlob = blob;
        bestQuality = mid;
      }
      low = mid;
      if (blob.size >= targetBytes * 0.92) break;
    } else {
      high = mid;
    }
  }
  return { blob: bestBlob, minBlob, quality: bestQuality, iterations, hitTarget: Boolean(bestBlob) };
}

async function compressFile(file, targetBytes, outputFormat, stripExif) {
  const targetMime = outputFormat === 'original' ? file.type : outputFormat;
  const sameFormat = targetMime === file.type;

  // Pre-check: pakai file asli jika sudah <= target, format sama, & EXIF tidak wajib dihapus
  if (file.size <= targetBytes && sameFormat && !stripExif) {
    return { blob: file, mimeType: file.type, hitTarget: true, exifStripped: false, note: 'Pakai file asli' };
  }

  const img = await loadImageSource(file);
  try {
    const fillWhite = targetMime === 'image/jpeg';
    let smallest = null;
    let totalIter = 0;

    for (let attempt = 0; attempt <= 5; attempt++) {
      const factor = Math.pow(0.85, attempt);
      const w = Math.max(1, Math.round(img.width * factor));
      const h = Math.max(1, Math.round(img.height * factor));
      if (attempt > 0 && Math.max(w, h) < 320) break;

      const canvas = drawToCanvas(img.source, w, h, fillWhite);

      if (targetMime === 'image/png') {
        const blob = await canvasToBlob(canvas, targetMime);
        totalIter++;
        if (!smallest || blob.size < smallest.size) smallest = blob;
        if (blob.size <= targetBytes) {
          return {
            blob, mimeType: blob.type || targetMime, hitTarget: true, exifStripped: true,
            note: attempt > 0 ? `PNG dikecilkan ke ${w}x${h} px` : 'PNG (lossless)',
          };
        }
      } else {
        const res = await binarySearchQuality(canvas, targetMime, targetBytes, 7);
        totalIter += res.iterations;
        if (!smallest || res.minBlob.size < smallest.size) smallest = res.minBlob;
        if (res.hitTarget) {
          const extra = attempt > 0 ? `, ${w}x${h} px` : '';
          return {
            blob: res.blob, mimeType: res.blob.type || targetMime, hitTarget: true, exifStripped: true,
            note: `q=${Math.round(res.quality * 100)}% (${totalIter}x encode${extra})`,
          };
        }
      }
    }

    return {
      blob: smallest, mimeType: smallest.type || targetMime, hitTarget: false, exifStripped: true,
      note: 'Target terlalu kecil — hasil terkecil tercapai',
    };
  } finally {
    img.close();
  }
}

// --- TAHAP 3: Sanitasi Prefix, Deduplikasi Nama, & Ekspor ZIP ---

function sanitizePrefix(raw) {
  return raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeDownloadName(originalName, mimeType, index, totalCount, prefix) {
  const ext = EXT_MAP[mimeType] || 'jpg';
  if (prefix) {
    const padLen = Math.max(2, String(totalCount).length);
    const num = String(index + 1).padStart(padLen, '0');
    return `${prefix}-${num}.${ext}`;
  }
  const rawBase = originalName.replace(/\.[^.]+$/, '').replace(/[/\\<>:"|?*]/g, '-').trim();
  const base = rawBase || 'gambar';
  return `${base}-kompres.${ext}`;
}

function getUniqueName(name, usedNames) {
  if (!usedNames.has(name)) {
    usedNames.add(name);
    return name;
  }
  const dotIdx = name.lastIndexOf('.');
  const stem = dotIdx > 0 ? name.slice(0, dotIdx) : name;
  const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
  let counter = 2;
  let candidate = `${stem}-${counter}${ext}`;
  while (usedNames.has(candidate)) {
    counter++;
    candidate = `${stem}-${counter}${ext}`;
  }
  usedNames.add(candidate);
  return candidate;
}

function renderList() {
  previewList.textContent = '';
  const prefix = sanitizePrefix(prefixInput.value);
  const totalReady = items.filter((it) => it.result).length;
  let readyIdx = 0;
  const usedNames = new Set();

  for (const it of items) {
    let downloadName = '';
    const card = document.createElement('div');
    card.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #e5e7eb;padding:8px 12px;border-radius:8px;flex-wrap:wrap;';

    const left = document.createElement('div');
    left.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:0;flex:1;';
    const img = document.createElement('img');
    img.src = it.url;
    img.alt = it.file.name;
    img.style.cssText = 'width:48px;height:48px;object-fit:cover;border-radius:6px;flex-shrink:0;';

    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = it.file.name;
    const meta = document.createElement('div');
    meta.style.cssText = 'font-size:0.85rem;color:#4b5563;';
    if (it.error) {
      meta.textContent = `Gagal: ${it.error}`;
      meta.style.color = '#b91c1c';
    } else if (it.result) {
      const rawName = makeDownloadName(it.file.name, it.result.mimeType, readyIdx++, totalReady, prefix);
      downloadName = getUniqueName(rawName, usedNames);
      const pct = it.file.size > 0
        ? (((it.result.blob.size - it.file.size) / it.file.size) * 100).toFixed(1)
        : '0.0';
      const sign = Number(pct) > 0 ? '+' : '';
      const nameInfo = prefix ? ` | ${downloadName}` : '';
      meta.textContent = `${formatKB(it.file.size)} → ${formatKB(it.result.blob.size)} (${sign}${pct}%) | ${it.result.note}${nameInfo}`;
    } else {
      meta.textContent = `Asli: ${formatKB(it.file.size)}`;
    }
    info.append(title, meta);

    if (it.result && it.result.exifStripped) {
      const badge = document.createElement('small');
      badge.textContent = 'EXIF dibersihkan';
      badge.style.cssText = 'display:inline-block;margin-top:2px;background:#dcfce7;color:#166534;padding:1px 6px;border-radius:4px;font-size:0.75rem;';
      info.append(badge);
    }

    left.append(img, info);
    card.append(left);

    if (it.result) {
      const link = document.createElement('a');
      link.href = it.result.url;
      link.download = downloadName;
      link.textContent = 'Unduh';
      link.style.cssText = 'background:#2563eb;color:#fff;padding:6px 12px;border-radius:6px;text-decoration:none;font-size:0.85rem;font-weight:600;';
      card.append(link);
    }
    previewList.append(card);
  }

  processBtn.disabled = isProcessing || items.length === 0;
  downloadZipBtn.disabled = isProcessing || totalReady === 0;
  resetBtn.disabled = isProcessing || items.length === 0;
}

processBtn.addEventListener('click', async () => {
  if (isProcessing || items.length === 0) return;
  const targetKb = Number(targetKbInput.value);
  if (!Number.isFinite(targetKb) || targetKb < 20 || targetKb > 5000) {
    statusText.textContent = 'Target KB harus antara 20 sampai 5000.';
    return;
  }

  const targetBytes = targetKb * 1024;
  isProcessing = true;
  renderList();
  let okCount = 0;
  let missCount = 0;

  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      statusText.textContent = `Memproses ${i + 1} dari ${items.length}: ${it.file.name}...`;
      if (it.result) URL.revokeObjectURL(it.result.url);
      it.result = null;
      it.error = null;
      try {
        const res = await compressFile(it.file, targetBytes, formatSelect.value, stripExifCheckbox.checked);
        it.result = { ...res, url: URL.createObjectURL(res.blob) };
        if (res.hitTarget) okCount++; else missCount++;
      } catch (err) {
        it.error = err.message;
      }
      renderList();
    }
    const extra = missCount > 0 ? ` (${missCount} belum tembus target)` : '';
    statusText.textContent = `Selesai: ${okCount}/${items.length} sesuai target ${targetKb} KB${extra}.`;
  } finally {
    isProcessing = false;
    renderList();
  }
});

downloadZipBtn.addEventListener('click', async () => {
  const readyItems = items.filter((it) => it.result);
  if (isProcessing || readyItems.length === 0) return;
  if (typeof JSZip === 'undefined') {
    statusText.textContent = 'Library JSZip gagal dimuat. Pastikan vendor/jszip.min.js ada.';
    return;
  }

  isProcessing = true;
  renderList();
  statusText.textContent = `Menyusun ZIP berisi ${readyItems.length} file...`;

  try {
    const zip = new JSZip();
    const prefix = sanitizePrefix(prefixInput.value);
    const usedNames = new Set();

    readyItems.forEach((it, i) => {
      const rawName = makeDownloadName(it.file.name, it.result.mimeType, i, readyItems.length, prefix);
      const uniqueName = getUniqueName(rawName, usedNames);
      zip.file(uniqueName, it.result.blob);
    });

    // Pakai STORE agar ZIP instan: JPG/PNG/WebP sudah terkompresi
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const zipUrl = URL.createObjectURL(zipBlob);
    const zipName = prefix ? `${prefix}-siap-upload.zip` : 'siap-upload-kb.zip';

    const a = document.createElement('a');
    a.href = zipUrl;
    a.download = zipName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(zipUrl), 1000);

    statusText.textContent = `ZIP selesai dibuat: ${zipName} (${readyItems.length} file, ${formatKB(zipBlob.size)}).`;
  } catch (err) {
    statusText.textContent = `Gagal membuat ZIP: ${err.message}`;
  } finally {
    isProcessing = false;
    renderList();
  }
});

fileInput.addEventListener('change', (e) => {
  addFiles(e.target.files);
  fileInput.value = '';
});
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  addFiles(e.dataTransfer.files);
});
resetBtn.addEventListener('click', () => {
  if (isProcessing) return;
  items.forEach((it) => {
    URL.revokeObjectURL(it.url);
    if (it.result) URL.revokeObjectURL(it.result.url);
  });
  items.length = 0;
  statusText.textContent = 'Daftar dibersihkan.';
  renderList();
});