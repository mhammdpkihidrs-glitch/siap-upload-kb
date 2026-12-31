# Siap-Upload KB

Kompresor gambar massal berbasis browser yang berfokus pada **target ukuran maksimal dalam KB** (`1 KB = 1024 byte`), bukan sekadar slider persentase kualitas. Seluruh proses berjalan 100% lokal di perangkat pengguna tanpa server dan tetap berfungsi offline.

## Fitur Utama

- **Target Ukuran KB Akurat:** Preset cepat (`100 KB`, `200 KB`, `500 KB`, `1 MB`) atau input manual `20`–`5000` KB.
- **Konversi Format:** Pertahankan format asli atau ubah ke **WebP**, **JPG**, atau **PNG**.
- **Pembersihan Metadata EXIF:** Re-encode lewat Canvas otomatis menghapus metadata EXIF; tersedia opsi untuk tetap membersihkan EXIF walau ukuran file sudah di bawah target.
- **Ganti Nama Massal & Unduh ZIP:** Awalan nama otomatis dibersihkan dari karakter terlarang dan diberi nomor urut (`prefix-01.webp`, `02`, dst.), lengkap dengan unduhan ZIP satu klik via `vendor/jszip.min.js` lokal.
- **Local-First & Offline:** Tidak ada file yang dikirim ke internet; berjalan langsung dari protokol `file://` maupun static hosting (misal GitHub Pages).

## Cara Menjalankan

1. Unduh atau clone repositori ini.
2. Buka `index.html` langsung di browser modern (Chrome, Edge, Firefox, dll.).
3. Tarik dan lepas gambar JPG, PNG, atau WebP (atau klik **Pilih Gambar**).
4. Atur target KB, format output, dan awalan nama file (opsional), lalu klik **Proses Semua**.
5. Unduh satu per satu atau klik **Unduh ZIP**.

## Keputusan Teknis & Penanganan Edge Case

- **Binary Search Kualitas (`binarySearchQuality`):** Untuk JPG dan WebP, kualitas dicari antara `0.10`–`0.95` (maksimal 7 iterasi setelah cek awal `0.95`) dengan *early exit* saat ukuran sudah menyentuh minimal `92%` dari target agar hasil tetap tajam tanpa encode berlebih.
- **Fallback Downscale & PNG Lossless:** Browser mengabaikan parameter *quality* pada PNG, dan beberapa foto juga masih melewati target meski di kualitas `0.10`. Saat itu terjadi, dimensi gambar diperkecil bertahap dengan faktor `0.85x` (maksimal 5 tahap, berhenti bila sisi terpanjang di bawah `320 px`) sambil tetap menyimpan `minBlob` terkecil yang pernah tercapai.
- **Latar Putih untuk PNG → JPG:** Konversi gambar transparan ke JPEG mengisi latar `#FFFFFF` agar area transparan tidak berubah hitam.
- **Orientasi Foto HP:** Decode memprioritaskan `createImageBitmap(..., { imageOrientation: 'from-image' })` dengan fallback ke elemen `<img>` agar foto potret tidak miring.
- **Validasi Upload Ganda:** Atribut `accept` pada `<input type="file">` dilewati saat *drag-and-drop*, sehingga tipe file kembali difilter di JavaScript (file non-gambar dan `.heic`/`.heif` ditolak dengan pesan jelas).
- **Sanitasi & Deduplikasi Nama di ZIP:** Awalan nama disanitasi agar aman di sistem file, dan nama yang sama otomatis diberi akhiran `-2`, `-3`, dst. lewat `Set` supaya JSZip tidak saling menimpa file secara diam-diam.
- **Mode `STORE` di JSZip:** File JPG, PNG, dan WebP sudah terkompresi; penggunaan `compression: 'STORE'` membuat pembungkusan ZIP jauh lebih cepat tanpa membuang waktu CPU.
- **Pencegahan Memory Leak & XSS:** `bmp.close()` dipanggil di blok `finally`, `URL.revokeObjectURL()` dijalankan saat re-proses/reset (dan ditunda 1 detik setelah unduh ZIP agar download sempat mulai), serta seluruh daftar kartu dibuat via `createElement` + `textContent`.

## Keterbatasan Saat Ini

- Format `.heic`/`.heif` belum didukung.
- Peringatan performa ditampilkan bila antrean lebih dari 25 file karena seluruh proses berjalan di memori tab browser.
- Jika target terlalu ekstrem untuk gambar yang sudah sangat kecil atau berformat PNG, aplikasi akan menampilkan hasil terkecil yang tercapai secara jujur tanpa memaksa gagal diam-diam.

## Struktur Proyek

```text
.
├── index.html          # Kerangka antarmuka dan pemuatan script lokal
├── style.css           # Tata letak responsif (Flexbox & Grid)
├── script.js           # Filter upload, binary search, Canvas, & ekspor ZIP
├── vendor/
│   └── jszip.min.js    # Library JSZip lokal untuk operasi offline
├── screenshots/        # Folder tangkapan layar aplikasi (opsional)
└── README.md
```

## Lisensi Library Pihak Ketiga

Fitur arsip ZIP menggunakan [JSZip](https://github.com/Stuk/jszip) yang disertakan secara lokal di `vendor/jszip.min.js`.