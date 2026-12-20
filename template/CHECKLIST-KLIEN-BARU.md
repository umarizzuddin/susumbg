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
- [ ] **Project settings (⚙️) → Your apps → Web (`</>`)** → nama bebas → **copy `firebaseConfig`**.

## 3. Isi `index.html` (15 mnt)
Copy `template/index.html` jadi file baru. Ubah **cuma** di 2 tempat:
- [ ] Blok `const KLIEN={...}` paling atas script: `nama`, `warna`, `warna2`, `logo` (opsional), dan `firebase` (paste config dari langkah 2).
- [ ] `PRODUK_AWAL` (menu): isi dari formulir. Atau biarkan 3 menu contoh, nanti owner/izzu input lewat halaman **Produk** di aplikasi (lebih gampang kalau ada foto).
- [ ] Ukuran & topping (`UKURAN_AWAL`, `TOPPING_AWAL`) bawaan susu. Ganti kalau beda, atau atur lewat app.
- [ ] Nama cabang: atur lewat app (⚙️ Pengaturan Owner → cabang), ga perlu di kode.

## 4. Upload ke hosting (5 mnt)
- [ ] **Netlify Drop** (app.netlify.com/drop): login pakai Gmail usaha → drag folder berisi `index.html` → ganti nama situs jadi `namausaha.netlify.app`.
- [ ] Hindari naruh banyak klien di `umarizzuddin.github.io/...`: semua aplikasi di domain yang sama berbagi memori browser HP, jadi data lokal bisa ketuker kalau 1 HP buka 2 aplikasi.

## 5. Akun login HP + daftar akses (5 mnt)
Di Firebase Console → **Authentication → Users → Add user**:
- [ ] `kasir@namausaha.app` + password kuat (min. 10 karakter). Email ini ga perlu beneran ada.
- [ ] (Opsional) akun owner, mis. email owner sendiri.
- [ ] Copy **User UID** tiap akun.
- [ ] Firestore → **Start collection** `akses` → Document ID = **UID** tadi → field `peran` (string) = `kasir` / `owner`. Ulangi per akun.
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
- [ ] Jalankan `cariChatTelegram` → izinkan akses → lihat Log → copy angka chat ID → Script properties `TELEGRAM_CHAT_ID` (beberapa ID boleh, pisah koma).
- [ ] Jalankan `tesWA` → pesan tes harus masuk Telegram owner.
- [ ] Jalankan `pasangPenjaga` (pasang jadwal: cek 10 menit, rekap 07.00, hapus foto absen >30 hari jam 03.00).
- [ ] **Deploy → New deployment → Web app** → Execute as: *Me*, Who has access: *Anyone* → copy URL `.../exec`.
- [ ] Di aplikasi: ⚙️ Pengaturan Owner → **Notif Owner** → tempel URL relay → **Simpan & tes**.

## 7. Tes cepat & serah terima (5 mnt)
- [ ] Buka link di HP kasir → login `kasir@...` → muncul menu.
- [ ] 1 transaksi tes → batalkan (wajib alasan) → notif batal masuk Telegram.
- [ ] Absen opening tes (foto + lokasi).
- [ ] Set PIN owner (⚙️ Pengaturan) dan PIN laporan.
- [ ] Hapus transaksi tes? **Ga bisa** (memang dikunci). Bilang ke owner itu transaksi tes, dan batalkan saja.
- [ ] Serahkan ke owner: link aplikasi, email+password kasir (lewat chat pribadi, bukan grup), cara install ke layar HP ("Tambahkan ke layar utama").

---

## Catatan penting
- **Kuota gratis Spark** per hari: 50 rb baca, 20 rb tulis, 1 GiB data. Cukup untuk usaha kecil 1-5 outlet. Foto absen paling makan tempat, makanya dihapus otomatis setelah 30 hari (nama, jam, lokasi, hasil closing tetap ada).
- **Transaksi ga pernah dihapus** (sesuai aturan). Kalau suatu saat mendekati 1 GiB, baru dipikirkan arsip.
- **PIN owner** masih tersimpan di config dan bisa dibaca HP yang sudah login. Jadi PIN = kunci layar, bukan pengaman data. Pengaman data yang asli = login + daftar `akses`.
- Login di HP kasir cuma **sekali**. Kalau HP ganti / data browser dihapus, login ulang.
