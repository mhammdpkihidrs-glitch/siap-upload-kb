const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const items = []; // menyimpan { file, url }

const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const targetKbInput = document.getElementById('targetKbInput');
const presetBtns = document.querySelectorAll('.preset-btn');
const processBtn = document.getElementById('processBtn');
const resetBtn = document.getElementById('resetBtn');
const statusText = document.getElementById('statusText');
const previewList = document.getElementById('previewList');

const formatKB = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

// Sinkronkan tombol preset dengan input angka target KB
presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    targetKbInput.value = btn.dataset.kb;
    presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

targetKbInput.addEventListener('input', () => {
  presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.kb === targetKbInput.value));
});

// Filter tipe file: wajib karena drag-and-drop melewati atribut accept HTML
function addFiles(fileList) {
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
    items.push({ file, url: URL.createObjectURL(file) });
  }

  const notes = [];
  if (items.length > 0) notes.push(`${items.length} gambar siap diproses.`);
  if (items.length > 25) notes.push('Peringatan: >25 file bisa terasa berat di browser.');
  if (rejected.length > 0) notes.push(`Ditolak: ${rejected.join(', ')}.`);
  statusText.textContent = notes.join(' ');
  renderList();
}

// Pakai createElement + textContent agar nama file aneh tidak dianggap kode HTML
function renderList() {
  previewList.textContent = '';
  for (const it of items) {
    const card = document.createElement('div');
    card.style.cssText = 'display:flex;align-items:center;gap:12px;border:1px solid #e5e7eb;padding:8px 12px;border-radius:8px;';
    const img = document.createElement('img');
    img.src = it.url;
    img.alt = it.file.name;
    img.style.cssText = 'width:48px;height:48px;object-fit:cover;border-radius:6px;';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = it.file.name;
    const size = document.createElement('small');
    size.textContent = ` — ${formatKB(it.file.size)}`;
    info.append(title, size);
    card.append(img, info);
    previewList.append(card);
  }
  processBtn.disabled = items.length === 0;
  resetBtn.disabled = items.length === 0;
}

fileInput.addEventListener('change', (e) => {
  addFiles(e.target.files);
  fileInput.value = ''; // agar file yang sama bisa dipilih ulang setelah reset
});
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  addFiles(e.dataTransfer.files);
});
resetBtn.addEventListener('click', () => {
  items.forEach((it) => URL.revokeObjectURL(it.url)); // bebaskan memori pratinjau
  items.length = 0;
  statusText.textContent = 'Daftar dibersihkan.';
  renderList();
});