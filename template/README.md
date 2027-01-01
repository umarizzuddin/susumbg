# Template aplikasi klien (versi aman) + demo

Folder ini **tidak mengubah** aplikasi Susu Rakyat yang sedang jalan (`/index.html`, `/apps-script/` di root tetap sama).

| File | Isi |
|------|-----|
| `template/index.html` | Aplikasi untuk klien: wajib login, isian klien di 1 blok `KLIEN`, notif Telegram/WA, tombol keluar akun |
| `demo/index.html` | Demo buat calon klien: data palsu, **tanpa Firebase sama sekali** (ga ada koneksi ke server mana pun), notif ditampilkan di layar |
| `template/firestore.rules` | Rules baru: cuma akun terdaftar di `/akses` yang bisa baca/tulis |
| `template/apps-script/penjaga.gs` | Penjaga + rekap + relay notif: Telegram gratis, Fonnte opsional, akses Firestore pakai OAuth, hapus foto absen >30 hari |
| `template/apps-script/appsscript.json` | Izin Apps Script yang dibutuhkan |
| `template/CHECKLIST-KLIEN-BARU.md` | Langkah bikin aplikasi klien baru (±1 jam) |
| `template/FORMULIR-DATA-KLIEN.md` | Formulir data yang diisi klien sebelum dikerjakan |
| `template/buat-template.py` | Pembuat `template/index.html` & `demo/index.html` dari `/index.html` |
| `template/tes/` | Tes otomatis (rules, login, Apps Script) pakai Firebase Emulator |

## Update template setelah Susu Rakyat di-update
```
python3 template/buat-template.py
```
Script ini menempel perubahan (login, blok KLIEN, Telegram, demo) ke `index.html` terbaru. Kalau ada bagian `index.html` yang berubah sampai tambalan ga nempel, script berhenti dan nyebut tambalan mana.

## Tes
Butuh Node 18+ dan Java 11+.
```
cd template/tes && npm install && npm run tes
```
Yang dites:
- 44 aturan rules: orang tanpa login / akun asing ditolak; 17 serangan kasir dari temuan QA 21 Des ditolak (ganti PIN/QRIS/notif, ubah harga, hapus produk, batal tanpa alasan, un-batal, transaksi minus, hapus absen/pengeluaran, absen tanpa foto, buka cabang lain); owner bisa ngatur semuanya kecuali hapus transaksi
- Login di aplikasi: password salah, akun belum terdaftar, akun terdaftar → data masuk server; kasir simpan PIN ditolak di layar; owner login pertama → menu awal masuk cloud; PIN tersimpan sebagai hash (bukan angka asli); keluar akun menghapus data usaha di HP
- Apps Script: absen yang jamnya mundur ≥15 menit dari jam masuk server (jam HP diubah / offline) → alert ke owner 1x; alert "belum absen" tetap jalan dengan Telegram saja (tanpa WA), 1x untuk 1 cabang (tanpa cabang hantu), ga dobel; relay nolak pesan tanpa token / token palsu / akun asing; hapus foto absen cuma yang >30 hari dan data absennya tetap ada

Yang **belum** dites: jalan di project Firebase + Apps Script asli (Google). Tes pertama itu pas bikin klien #1 atau project uji coba.

## Belum dikerjakan (perlu ACC izzu)
- Mengunci Firebase **Susu Rakyat yang lagi jalan** (`susu-rakyat-pos`). Itu butuh: bikin akun login per HP, isi `/akses`, ganti `index.html` produksi ke versi login, ganti Apps Script, baru publish rules. Urutannya harus pas, kalau rules di-publish duluan semua HP kasir langsung gagal sync.
