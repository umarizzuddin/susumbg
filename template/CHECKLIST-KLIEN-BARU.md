# Checklist bikin aplikasi klien baru (target ±1 jam)

Prinsip: **1 klien = 1 Gmail = 1 project Firebase gratis (Spark)**. Jangan pernah gabung 2 klien di 1 project.

Mulai kerja **setelah formulir data klien lengkap** (lihat `FORMULIR-DATA-KLIEN.md`). Janji ke klien: jadi 1x24 jam setelah data lengkap.

| # | Langkah | Waktu |
|---|---------|-------|
| 0 | Data klien lengkap (formulir + logo + foto menu) | sebelum mulai |
| 1 | Gmail khusus usaha | 5 mnt |
| 2 | Project Firebase + Firestore + Login | 10 mnt |
| 3 | Isi `index.html` (blok KLIEN + menu) | 15 mnt |
| 4 | Upload ke hosting | 5 mnt |
| 5 | Akun login HP + daftar akses | 5 mnt |
| 6 | Apps Script + bot Telegram | 15 mnt |
| 7 | Tes cepat & serah terima | 5 mnt |

---

## 1. Gmail khusus usaha (5 mnt)
- [ ] Pakai Gmail yang **sudah dibuat/diserahkan klien** untuk usahanya (mis. `kedaixyz.app@gmail.com`). Kalau izzu yang bikin: catat siapa pemiliknya, dan serahkan ke klien pas serah terima.
- [ ] Nomor HP pemulihan = nomor **owner**, bukan nomor izzu (biar klien yang pegang).
- [ ] Password Gmail **jangan** ditulis di dokumen, chat grup, atau repo. Simpan di password manager.

## 2. Project Firebase (10 mnt)
Login ke console.firebase.google.com pakai Gmail usaha tadi.
- [ ] **Add project** → nama `namausaha-app` → matikan Google Analytics → Create. Paket tetap **Spark (gratis)**, jangan upgrade ke Blaze.
- [ ] **Build → Firestore Database → Create database** → lokasi `asia-southeast2 (Jakarta)` → mode production.
- [ ] Tab **Rules** → hapus isinya → paste isi `template/firestore.rules` → **Publish**.
- [ ] **Build → Authentication → Get started → Email/Password → Enable** (yang "Email link" biarkan mati).
- [ ] **Authentication → Settings → User actions → matikan "Enable create (sign-up)"**, biar orang luar ga bisa bikin akun sendiri (data tetap aman karena `/akses`, tapi ini nutup spam).
- [ ] **Project settings (⚙️) → Your apps → Web (`</>`)** → nama bebas → **copy `firebaseConfig`**.

## 3. Isi `index.html` (15 mnt)
Copy `template/index.html` jadi file baru. Ubah **cuma** di 2 tempat:
- [ ] Blok `const KLIEN={...}` paling atas script: `nama`, `warna`, `warna2`, `logo` (opsional), dan `firebase` (paste config dari langkah 2).
- [ ] `PRODUK_AWAL` (menu): isi dari formulir. Atau biarkan 3 menu contoh, nanti owner/izzu input lewat halaman **Produk** di aplikasi (lebih gampang kalau ada foto).
- [ ] Ukuran & topping (`UKURAN_AWAL`, `TOPPING_AWAL`) bawaan susu. Ganti kalau beda, atau atur lewat app.
- [ ] Cabang: template mulai dari **1 cabang** (`c1`). Klien multi-outlet: owner tambah cabang lewat app (⚙️ Pengaturan Owner → Kelola cabang), otomatis ikut dipantau Apps Script. Jangan nambah cabang di kode, nanti owner dapat alert "belum absen" untuk cabang yang ga ada.

## 4. Upload ke hosting (5 mnt)
- [ ] **Netlify Drop** (app.netlify.com/drop): login pakai Gmail usaha → drag folder berisi `index.html` → ganti nama situs jadi `namausaha.netlify.app`.
- [ ] Hindari naruh banyak klien di `umarizzuddin.github.io/...`: semua aplikasi di domain yang sama berbagi memori browser HP, jadi data lokal bisa ketuker kalau 1 HP buka 2 aplikasi.

## 5. Akun login HP + daftar akses (5 mnt)
Di Firebase Console → **Authentication → Users → Add user**:
- [ ] **Akun owner (wajib)**, mis. `owner@namausaha.app` atau email owner sendiri. Cuma akun ini yang bisa simpan pengaturan (PIN, QRIS, tujuan notif, jadwal, cabang), ubah menu/harga, dan hapus absen/pengeluaran.
- [ ] Akun kasir: `kasir@namausaha.app` (1 untuk semua outlet), atau 1 per outlet `c1@namausaha.app`, `c2@...` kalau mau kasir dikunci ke outletnya. Password kuat (min. 10 karakter). Email ini ga perlu beneran ada.
- [ ] Copy **User UID** tiap akun.
- [ ] Firestore → **Start collection** `akses` → Document ID = **UID** tadi → field `peran` (string) = `owner` atau `kasir`. Ulangi per akun.
- [ ] (Opsional) kunci kasir ke outletnya: tambah field `cabang` (array) = `["c2"]`. Tanpa field ini kasir bisa buka semua outlet.
- [ ] **Login pertama kali pakai akun OWNER** (di HP owner atau HP outlet), tekan "Migrasikan sekarang" biar menu awal masuk cloud. Setelah itu baru login akun kasir di HP outlet.
- [ ] Akun yang **ga ada** di `akses` ga bisa buka data walaupun passwordnya benar. Mau cabut akses karyawan: hapus dokumen `akses/{uid}` atau disable user-nya.

## 6. Apps Script + bot Telegram (15 mnt)
Bot (gratis):
- [ ] Di Telegram, chat **@BotFather** → `/newbot` → nama `Notif NamaUsaha` → copy **token**.
- [ ] Minta owner buka bot itu dan tekan **START** (atau tambahkan bot ke grup owner/manajemen lalu kirim 1 pesan di grup).

Apps Script (script.google.com, login pakai **Gmail usaha yang sama** dengan Firebase):
- [ ] **New project** → paste isi `template/apps-script/penjaga.gs`.
- [ ] ⚙️ Project Settings → centang "Show appsscript.json" → paste isi `template/apps-script/appsscript.json`.
- [ ] Isi `PROJECT_ID`, `API_KEY`, `NAMA_USAHA` di bagian SETTING.
- [ ] ⚙️ Project Settings → **Script properties** → tambah `TELEGRAM_TOKEN` = token bot. (Fonnte opsional: `FONNTE_TOKEN`.)
- [ ] Jalankan `cariChatTelegram` → izinkan akses → lihat Log → **cocokkan nama di Log dengan nama owner/grup** (kalau orang lain chat bot duluan, ID-nya bisa nyasar) → copy angka chat ID → Script properties `TELEGRAM_CHAT_ID` (beberapa ID boleh, pisah koma).
- [ ] Jalankan `tesWA` → pesan tes harus masuk Telegram owner.
- [ ] Jalankan `pasangPenjaga` (pasang jadwal: cek 10 menit, rekap 07.00, hapus foto absen >30 hari jam 03.00).
- [ ] **Deploy → New deployment → Web app** → Execute as: *Me*, Who has access: *Anyone* → copy URL `.../exec`.
- [ ] Di aplikasi: ⚙️ Pengaturan Owner → **Notif Owner** → tempel URL relay → **Simpan & tes**.

## 7. Tes cepat & serah terima (5 mnt)
- [ ] Buka link di HP kasir → login `kasir@...` → muncul menu.
- [ ] (Kalau klien pakai printer struk) printer thermal Bluetooth 58mm ESC/POS + HP Android: pairing di Bluetooth HP → pasang **RawBT** dari Play Store → pilih printernya di RawBT → tes cetak dari RawBT → baru tekan **Cetak struk** di aplikasi. iPhone ga bisa.
- [ ] 1 transaksi tes → batalkan (wajib alasan) → notif batal masuk Telegram.
- [ ] Absen opening tes (foto + lokasi).
- [ ] Login akun owner → set PIN owner (⚙️ Pengaturan) dan PIN laporan, isi QRIS, jadwal, lokasi outlet. Dari akun kasir semua ini memang ditolak.
- [ ] Hapus transaksi tes? **Ga bisa** (memang dikunci). Bilang ke owner itu transaksi tes, dan batalkan saja.
- [ ] Serahkan ke owner: link aplikasi, email+password kasir (lewat chat pribadi, bukan grup), cara install ke layar HP ("Tambahkan ke layar utama").

---

## Catatan penting
- **Kuota gratis Spark** per hari: 50 rb baca, 20 rb tulis, 1 GiB data. Cukup untuk usaha kecil 1-5 outlet. Foto absen paling makan tempat, makanya dihapus otomatis setelah 30 hari (nama, jam, lokasi, hasil closing tetap ada).
- **Transaksi ga pernah dihapus** (sesuai aturan). Kalau suatu saat mendekati 1 GiB, baru dipikirkan arsip.
- **Peran:** kasir bisa jualan, batal (wajib alasan, ga bisa dibalikin), absen (wajib foto), catat pengeluaran, update stok. Kasir **ga bisa** ganti PIN/QRIS/tujuan notif, ubah harga, hapus absen/pengeluaran, atau hapus transaksi. Owner juga ga bisa hapus transaksi.
- **PIN** disimpan dalam bentuk acak (hash), jadi ga kelihatan angkanya walau dibuka lewat laptop, dan kasir ga bisa ganti. Tapi PIN 4-8 angka tetap bisa ditebak pakai program kalau orangnya niat, jadi PIN = kunci layar. Pengaman data yang asli = login + peran di `akses`.
- **Absen offline:** absen waktu HP ga ada internet dikasih tanda "Absen offline". Kalau datanya baru masuk server ≥15 menit setelah jam yang tercatat, owner dapat notif "absen baru masuk ... menit kemudian" (bisa karena sinyal, bisa karena jam HP dimundurin). Sampaikan ke owner: ini tanda buat dicek, bukan bukti curang.
- **Keluar akun** di HP ikut menghapus data usaha di HP itu (data di cloud aman). Kalau masih ada data yang belum terkirim, aplikasi ngasih peringatan dulu.
- Login di HP kasir cuma **sekali**. Kalau HP ganti / data browser dihapus, login ulang.
