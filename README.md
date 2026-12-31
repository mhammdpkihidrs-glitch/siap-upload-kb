# Siap-Upload KB

Alat kecil buat ngecilin ukuran foto langsung di browser sampai pas di bawah batas KB tertentu (misal 100 KB atau 200 KB). Dibikin gara-gara sering ketemu form upload dokumen yang rewel soal batas ukuran file, tapi males kalau harus upload foto pribadi ke situs kompres online.

Semua prosesnya jalan lokal di browser, jadi file nggak dikirim ke server mana pun dan tetap bisa dipakai offline.

Coba langsung: https://mhammdpkihidrs-glitch.github.io/siap-upload-kb/

## Yang bisa dilakukan

- Set batas maksimal ukuran file (preset 100 KB, 200 KB, 500 KB, 1 MB, atau ketik manual 20-5000 KB; hitungan pakai 1 KB = 1024 byte).
- Tetap pakai format asli atau ubah ke WebP, JPG, atau PNG.
- Hapus metadata EXIF otomatis karena gambar digambar ulang lewat Canvas. Ada opsi centang kalau mau tetap bersihin EXIF walau ukuran file sudah kecil.
- Kasih awalan nama file biar rapi (jadinya `awalan-01.webp`, `02`, dst.). Spasi dan karakter aneh otomatis dirapikan.
- Download satu per satu atau sekaligus jadi satu file ZIP lewat `vendor/jszip.min.js` lokal.

## Cara pakai

1. Buka link di atas, atau download repo ini lalu buka `index.html` langsung di browser.
2. Tarik dan lepas gambar (JPG, PNG, atau WebP), atau klik tombol pilih gambar.
3. Atur target KB, format output, dan awalan nama kalau perlu, lalu klik **Proses Semua**.
4. Kalau sudah selesai, klik **Unduh** per file atau **Unduh ZIP**.

## Catatan teknis

- Untuk JPG dan WebP, pencarian kualitas pakai binary search (rentang `0.10` sampai `0.95`, maksimal 7 iterasi setelah cek awal `0.95`) biar ukuran mendekati target tapi gambar nggak kelewat burik.
- PNG di Canvas nggak ngaruh ke parameter kualitas. Jadi kalau PNG (atau foto lain yang sudah di kualitas paling rendah) masih di atas target, dimensinya dikecilkan bertahap (faktor `0.85x`, berhenti kalau sisi terpanjang di bawah `320 px`).
- Konversi gambar transparan ke JPG otomatis dikasih latar putih (`#FFFFFF`) biar nggak jadi hitam.
- Orientasi foto HP dibaca lewat `createImageBitmap` dengan opsi `from-image` (fallback ke elemen `<img>` biasa kalau gagal).
- Di JSZip pakai mode `STORE` karena JPG, PNG, dan WebP aslinya sudah terkompresi, jadi jauh lebih cepat dibungkus.
- Kalau ada nama file yang sama di dalam ZIP, otomatis dikasih akhiran `-2`, `-3`, dst. biar nggak saling menimpa.

## Kekurangan saat ini

- File `.heic` / `.heif` belum didukung.
- Kalau antrean lebih dari 25 file, browser bisa terasa berat karena semuanya jalan di tab lokal (ada peringatan di layar).
- Kalau target KB terlalu kecil buat gambar tertentu, aplikasi bakal kasih hasil paling kecil yang bisa dicapai dan jujur ngasih tahu kalau targetnya belum tembus.

## Isi folder

- `index.html` - tampilan utama
- `style.css` - layout dan styling
- `script.js` - filter file, kompresi Canvas, rename, dan ekspor ZIP
- `vendor/jszip.min.js` - library [JSZip](https://github.com/Stuk/jszip) lokal buat ekspor ZIP offline