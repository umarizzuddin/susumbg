/******************************************************************
 * TEMPLATE KLIEN – PENJAGA SEMUA CABANG & RELAY NOTIF (Google Apps Script) v3.0
 * Turunan dari penjaga Susu Rakyat v2.3. Bedanya:
 *  - Notif ke owner lewat BOT TELEGRAM (gratis). WA lewat Fonnte tetap bisa (opsional).
 *  - Baca/tulis Firestore pakai akun Google pemilik project (OAuth), BUKAN apiKey,
 *    jadi rules Firestore boleh dikunci rapat.
 *  - Relay cuma mau kirim pesan dari HP yang login pakai akun terdaftar (anti-spam).
 *  - Foto absen > 30 hari dihapus otomatis tiap malam (data absennya tetap ada).
 *
 * Tiap 10 menit ngecek SEMUA cabang (cabang baru otomatis ikut):
 *  - belum absen opening / closing, closing tanpa laporan, laporan closing,
 *    outlet lama tanpa transaksi, lama tanpa order GoFood/GrabFood/ShopeeFood.
 * Tiap pagi jam 07.00 kirim REKAP HARIAN semua cabang.
 *
 * WAJIB: Apps Script ini dibuat pakai Gmail yang SAMA dengan pemilik project Firebase.
 * Rahasia (token bot) disimpan di ⚙️ Project Settings → Script properties, BUKAN di kode:
 *   TELEGRAM_TOKEN   = token dari @BotFather            (wajib kalau pakai Telegram)
 *   TELEGRAM_CHAT_ID = hasil fungsi cariChatTelegram()   (boleh beberapa, pisah koma)
 *   FONNTE_TOKEN     = token Fonnte                      (opsional, kalau klien mau WA)
 ******************************************************************/

// ===================== SETTING =====================
const PROJECT_ID = "ISI_PROJECT_ID";   // sama dengan projectId di index.html
const API_KEY    = "ISI_API_KEY";      // apiKey di index.html (cuma dipakai buat cek login HP)
const NAMA_USAHA = "Nama Usaha";
const HARI_SIMPAN_FOTO = 30;           // foto absen lebih tua dari ini dihapus otomatis
const TZ = "Asia/Jakarta";
const VERSI_APP = "3.2";
// Cabang bawaan: SAMAKAN dengan CABANG_DASAR di index.html (template: cuma c1).
// Cabang yang ditambah owner lewat app (Kelola Cabang) otomatis ikut dipantau, ga perlu diubah di sini.
const CABANG_DASAR = ["c1"];
// ===================================================

const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents";
const ONLINE = ["GoFood", "GrabFood", "ShopeeFood"];
const PROP = PropertiesService.getScriptProperties();
const TELEGRAM_TOKEN = PROP.getProperty("TELEGRAM_TOKEN") || "";
const TELEGRAM_CHAT_ID = PROP.getProperty("TELEGRAM_CHAT_ID") || "";
const FONNTE_TOKEN = PROP.getProperty("FONNTE_TOKEN") || "";
function auth() { return { Authorization: "Bearer " + ScriptApp.getOAuthToken() }; }

/* 1) Jalankan SEKALI setelah paste / update script */
function pasangPenjaga() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("cekSemua").timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger("rekapHarian").timeBased().atHour(7).nearMinute(0).everyDays(1).inTimezone(TZ).create();
  ScriptApp.newTrigger("hapusFotoLama").timeBased().atHour(3).everyDays(1).inTimezone(TZ).create();
  cekSemua();
  Logger.log("Penjaga terpasang: cek tiap 10 menit + rekap harian jam 07.00 + hapus foto absen lama jam 03.00.");
}

/* 2a) TELEGRAM: owner buka bot-nya, tekan START / kirim "halo" (atau masukin bot ke grup owner),
       lalu jalankan fungsi ini. Copy angka chat ID ke Script properties → TELEGRAM_CHAT_ID. */
function cariChatTelegram() {
  if (!TELEGRAM_TOKEN) { Logger.log("Isi dulu TELEGRAM_TOKEN di Script properties."); return; }
  const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + TELEGRAM_TOKEN + "/getUpdates", { muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText());
  if (!d.ok) { Logger.log("Gagal: " + r.getContentText()); return; }
  const ada = {};
  d.result.forEach(u => { const m = u.message || u.channel_post || u.my_chat_member; if (m && m.chat) ada[m.chat.id] = m.chat.title || [m.chat.first_name, m.chat.last_name].filter(Boolean).join(" ") || m.chat.username; });
  if (!Object.keys(ada).length) Logger.log("Belum ada chat. Minta owner kirim pesan ke bot dulu (atau tambahkan bot ke grup), lalu jalankan lagi.");
  Object.keys(ada).forEach(id => Logger.log(ada[id] + "  →  " + id));
}

/* 2b) (Opsional, Fonnte) Cari ID grup WA. Nomor pengirim Fonnte harus sudah jadi anggota grup. */
function lihatGrup() {
  UrlFetchApp.fetch("https://api.fonnte.com/fetch-group", { method: "post", headers: { Authorization: FONNTE_TOKEN }, muteHttpExceptions: true });
  Utilities.sleep(3000);
  const r = UrlFetchApp.fetch("https://api.fonnte.com/get-whatsapp-group", { method: "post", headers: { Authorization: FONNTE_TOKEN }, muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText());
  if (!d.status) { Logger.log("Gagal: " + r.getContentText()); return; }
  d.data.forEach(g => Logger.log(g.name + "  →  " + g.id));
  Logger.log("Copy ID grup manajemen (yang berakhiran @g.us) ke app: Pengaturan Owner → ID grup WA.");
}

/* 3) Tes kirim ke tujuan yang diatur di app */
function tesWA() { kirimWA(bacaConfig().anti || {}, "✅ Tes dari Apps Script berhasil. Penjaga semua cabang aktif."); }

/* Relay: app POST {pesan, token} ke URL web app ini.
   Pesan cuma dikirim kalau token = HP yang login pakai akun terdaftar di /akses. */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d && d.pesan && tokenSah(d.token)) kirimWA(bacaConfig().anti || {}, String(d.pesan).slice(0, 4000));
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput("ok");
}
function doGet() { return ContentService.createTextOutput("Relay notif " + NAMA_USAHA + " aktif v" + VERSI_APP); }

function tokenSah(token) {
  if (!token || typeof token !== "string" || token.length > 4000) return false;
  const cache = CacheService.getScriptCache();
  const kunci = "tok-" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  if (cache.get(kunci)) return true;
  const r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + API_KEY,
    { method: "post", contentType: "application/json", payload: JSON.stringify({ idToken: token }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return false;
  const u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || !u.localId) return false;
  const a = UrlFetchApp.fetch(BASE + "/akses/" + encodeURIComponent(u.localId), { headers: auth(), muteHttpExceptions: true });
  if (a.getResponseCode() !== 200) return false;
  cache.put(kunci, "1", 1800);   // token Firebase berlaku 1 jam, cukup dicek tiap 30 menit
  return true;
}

/* ================= PENGECEKAN TIAP 5 MENIT ================= */
function cekSemua() {
  const cfg = bacaConfig();
  const anti = antiDari(cfg);
  // Paket standar cuma pakai Telegram: jangan berhenti hanya karena tujuan WA kosong.
  const adaTelegram = !!(TELEGRAM_TOKEN && TELEGRAM_CHAT_ID), adaWA = !!(FONNTE_TOKEN && (anti.grup || anti.wa));
  if (!adaTelegram && !adaWA) { Logger.log("Belum ada tujuan notif: isi TELEGRAM_TOKEN + TELEGRAM_CHAT_ID di Script properties (atau FONNTE_TOKEN + tujuan WA di app)."); return; }
  const now = new Date();

  daftarCabang(cfg).forEach(([cb, nama]) => {
    const j = jadwalDari(cfg, cb);
    if (!j.pantau) return;
    try {
      const ij = infoJadwal(j);
      const hb = hariBisnis(now, ij);              // "2026-12-16"
      const m = menitBisnis(now, ij);
      const awal = awalHariBisnis(hb, ij), akhir = new Date(awal.getTime() + 86400000);
      const dlmHari = x => { const w = new Date(x.waktu); return w >= awal && w < akhir; };
      const kepala = "🚨 *" + NAMA_USAHA + " · " + nama + "*\n";
      const kirim = (kunci, jenis, teks) => { if (buatAlertSekali(cb, kunci, jenis, teks)) kirimWA(anti, kepala + teks); };
      const jamNow = Utilities.formatDate(now, TZ, "HH:mm");

      const abs = query(cb, "absen", ["tipe", "waktu", "nama", "versi", "shift", "hasil"], awal.toISOString()).filter(dlmHari);
      const op = abs.filter(a => a.tipe === "opening").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));
      const cl = abs.filter(a => a.tipe === "closing").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

      // Absen yang jamnya jauh lebih awal dari jam masuk server (>= 15 menit):
      // bisa karena HP memang offline, atau jam HP dimundurin biar ga ketahuan telat. Owner yang cek.
      abs.forEach(a => {
        const telatMasuk = (new Date(a._dibuat) - new Date(a.waktu)) / 60000;
        if (a._dibuat && telatMasuk >= 15)
          kirim("offline-" + a._id, "jam", "🕒 ABSEN " + String(a.tipe).toUpperCase() + " BARU MASUK " + Math.round(telatMasuk) + " MENIT KEMUDIAN\n" +
            a.nama + " tercatat absen jam " + jam(a.waktu) + ", tapi datanya baru sampai server jam " + jam(a._dibuat) +
            ".\nKalau di outlet ada sinyal, kemungkinan jam HP diubah biar ga ketahuan telat. Cek CCTV / tanya langsung.");
      });

      // Belum opening
      if (!op.length && m > ij.buka + Number(anti.telat) && m < ij.tutup)
        kirim("noopen-" + hb, "absen", "⛔ BELUM ADA ABSEN OPENING\nJadwal buka " + j.buka + ", sekarang " + jamNow + ". Outlet kemungkinan belum buka / karyawan ga absen.");

      // Belum closing
      if (op.length && !cl.length && m > ij.tutup + Number(anti.telatTutup))
        kirim("noclose-" + hb, "absen", "⛔ BELUM ABSEN CLOSING\nJadwal tutup " + j.tutup + ", sekarang " + jamNow + ". Kas, sisa cup & stok belum dilaporkan.");

      // Closing tanpa laporan kas/cup
      if (cl.length && !cl.some(c => c.shift) && (now - new Date(cl[0].waktu)) > 10 * 60000)
        kirim("nolapor-" + hb, "absen", "📋 CLOSING TANPA LAPORAN KAS & SISA CUP\n" + cl.map(c => c.nama + " jam " + jam(c.waktu)).join(", ") + "\nKemungkinan HP-nya masih app versi lama. Minta buka ulang app & lapor sisa cup + uang laci.");

      // Laporan closing (cadangan kalau HP gagal kirim)
      const ch = cl.find(c => c.hasil);
      if (ch) kirim("closing-" + hb, "closing", teksClosing(ch.hasil, ch.nama, ch.waktu));

      // Transaksi
      const buka = op.length && !cl.length && m < ij.tutup;
      if (buka && (Number(anti.sepi) > 0 || Number(anti.onlineSepi) > 0)) {
        const tOpen = new Date(op[0].waktu).getTime();
        if (Number(anti.sepi) > 0) {
          const trx = query(cb, "transaksi", ["waktu", "batal"], awal.toISOString(), 5).filter(dlmHari).filter(t => !t.batal);
          const akhirTrx = Math.max(tOpen, ...trx.map(t => new Date(t.waktu).getTime()));
          const diam = (now - akhirTrx) / 60000;
          if (diam >= Number(anti.sepi))
            kirim("sepi-" + hb + "-" + Math.floor(akhirTrx / (Number(anti.sepi) * 60000)), "sepi",
              "⚠️ " + Math.round(diam) + " MENIT TANPA TRANSAKSI\nTransaksi terakhir " + jam(akhirTrx) + ". Cek CCTV: outlet memang sepi, atau ada penjualan yang ga diinput?");
        }
        const cache = CacheService.getScriptCache(), kOn = "cekOnline-" + cb;
        if (Number(anti.onlineSepi) > 0 && !cache.get(kOn) && biasaAdaOnline(cb)) {
          cache.put(kOn, "1", 3600);   // order online cukup dicek tiap 1 jam
          const t40 = query(cb, "transaksi", ["waktu", "batal", "metode"], awal.toISOString(), 40).filter(dlmHari).filter(t => !t.batal);
          const on = t40.filter(t => ONLINE.includes(t.metode)).map(t => new Date(t.waktu).getTime());
          const akhirOn = on.length ? Math.max(tOpen, ...on) : (t40.length >= 40 ? Math.max(tOpen, Math.min(...t40.map(t => new Date(t.waktu).getTime()))) : tOpen);
          const diamOn = (now - akhirOn) / 60000;
          if (diamOn >= Number(anti.onlineSepi))
            kirim("online-" + hb + "-" + Math.floor(akhirOn / (Number(anti.onlineSepi) * 60000)), "online",
              "🛵 " + Math.round(diamOn / 60 * 10) / 10 + " JAM TANPA ORDER ONLINE\nOrder GoFood/GrabFood/ShopeeFood terakhir " + (akhirOn === tOpen ? "belum ada sejak opening" : "jam " + jam(akhirOn)) + ".\nCek apakah toko di aplikasi ojol masih BUKA (tidak tutup sementara / tablet mati / auto-tutup).");
        }
      }
    } catch (err) { console.error("Cabang " + cb + ": " + err); }
  });
}

/* ================= REKAP HARIAN (jam 07.00, untuk hari kemarin) ================= */
function rekapHarian() {
  const cfg = bacaConfig();
  const anti = antiDari(cfg);
  const kemarin = new Date(Date.now() - 86400000);
  const tglK = Utilities.formatDate(kemarin, TZ, "yyyy-MM-dd");
  const L = ["📊 *REKAP HARIAN " + NAMA_USAHA.toUpperCase() + "*", tglIndo(kemarin, true), ""];
  let totOmzet = 0, totTrx = 0;

  daftarCabang(cfg).forEach(([cb, nama]) => {
    const j = jadwalDari(cfg, cb);
    if (!j.pantau) return;
    try {
      const ij = infoJadwal(j);
      const awal = awalHariBisnis(tglK, ij), akhir = new Date(awal.getTime() + 86400000);
      const dlm = x => { const w = new Date(x.waktu); return w >= awal && w < akhir; };
      const trx = query(cb, "transaksi", ["waktu", "total", "metode", "batal", "gratis", "nilaiGratis", "diskonNom", "diskonPersen"], awal.toISOString()).filter(dlm);
      const sah = trx.filter(t => !t.batal), batal = trx.filter(t => t.batal);
      const omzet = sah.reduce((s, t) => s + (Number(t.total) || 0), 0);
      const per = {}; sah.forEach(t => per[t.metode] = (per[t.metode] || 0) + (Number(t.total) || 0));
      const abs = query(cb, "absen", ["tipe", "waktu", "nama", "flag", "hasil"], awal.toISOString()).filter(dlm);
      const op = abs.filter(a => a.tipe === "opening").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));
      const cl = abs.filter(a => a.tipe === "closing").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));
      const kel = query(cb, "pengeluaran", ["waktu", "total", "detail"], new Date(tglK + "T00:00:00+07:00").toISOString())
        .filter(e => Utilities.formatDate(new Date(e.waktu), TZ, "yyyy-MM-dd") === tglK);
      totOmzet += omzet; totTrx += sah.length;

      L.push("🏪 *" + nama + "*");
      L.push("Omzet " + rp(omzet) + " (" + sah.length + " trx)");
      const online = ONLINE.filter(o => per[o]).map(o => o + " " + rp(per[o]));
      if (online.length) L.push("Online: " + online.join(" · "));
      L.push("Opening: " + (op.length ? op.map(a => a.nama + " " + jam(a.waktu) + bendera(a)).join(", ") : "⛔ TIDAK ADA"));
      L.push("Closing: " + (cl.length ? cl.map(a => a.nama + " " + jam(a.waktu) + bendera(a)).join(", ") : "⛔ TIDAK ADA"));
      const h = (cl.find(c => c.hasil) || {}).hasil;
      if (h) {
        L.push("Kas " + tanda(h.selisihKas, true) + " · Cup " + Object.keys(h.cup || {}).map(u => u + " " + tanda(h.cup[u].selisih)).join(", ") + (h.susu ? " · Susu " + tanda(h.susu.selisih) + " L" : ""));
        if ((h.flags || []).length) L.push("⚠️ " + h.flags.join("; "));
      } else if (cl.length) L.push("📋 Closing tanpa laporan kas & cup");
      const nG = sah.filter(t => t.gratis).length, nD = sah.filter(t => Number(t.diskonNom) || Number(t.diskonPersen)).length;
      if (batal.length || nG || nD) L.push("Batal " + batal.length + "x (" + rp(batal.reduce((s, t) => s + (Number(t.total) || 0), 0)) + ") · Gratis " + nG + "x · Diskon " + nD + "x");
      L.push("Pengeluaran " + rp(kel.reduce((s, e) => s + (Number(e.total) || 0), 0)) + " (" + kel.length + " catatan)" + (kel.length ? "" : " ⚠️"));
      L.push("");
    } catch (err) { L.push("🏪 *" + nama + "*: gagal dibaca (" + err + ")", ""); }
  });
  L.push("*TOTAL SEMUA CABANG: " + rp(totOmzet) + " (" + totTrx + " trx)*");
  kirimWA(anti, L.join("\n"));
}

/* ================= HELPER ================= */
function antiDari(cfg) { return Object.assign({ telat: 5, telatTutup: 30, sepi: 90, onlineSepi: 180 }, cfg.anti || {}); }
function daftarCabang(cfg) {
  const nama = {};
  CABANG_DASAR.forEach(k => nama[k] = k === "c1" ? "Cabang 1 (Pusat)" : "Cabang " + k.slice(1));
  const extra = cfg.cabangExtra || {};
  Object.keys(extra).forEach(k => nama[k] = (extra[k] && extra[k].nama) || k);
  Object.keys(cfg.namaCabang || {}).forEach(k => { if (nama[k]) nama[k] = cfg.namaCabang[k]; });
  return Object.keys(nama).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).map(k => [k, nama[k]]);
}
function jadwalDari(cfg, cb) { const all = cfg.jadwal || {}; return Object.assign({ buka: "08:00", tutup: "22:00", pantau: true }, all._default || {}, all[cb] || {}); }
function menit(hhmm) { const p = String(hhmm || "0:0").split(":"); return Number(p[0]) * 60 + Number(p[1] || 0); }
function infoJadwal(j) { const b = menit(j.buka); let t = menit(j.tutup); if (t <= b) t += 1440; return { buka: b, tutup: t, mulai: b - 180 }; }
function menitJakarta(d) { return menit(Utilities.formatDate(d, TZ, "HH:mm")); }
function hariBisnis(d, ij) { const m = menitJakarta(d); const x = m < ij.mulai ? new Date(d.getTime() - 86400000) : d; return Utilities.formatDate(x, TZ, "yyyy-MM-dd"); }
function menitBisnis(d, ij) { const m = menitJakarta(d); return m < ij.mulai ? m + 1440 : m; }
function awalHariBisnis(tgl, ij) { return new Date(new Date(tgl + "T00:00:00+07:00").getTime() + ij.mulai * 60000); }
function tglIndo(d, pakaiHari) {
  const H = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  const B = ["", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const t = Utilities.formatDate(d, TZ, "dd") + " " + B[Number(Utilities.formatDate(d, TZ, "MM"))] + " " + Utilities.formatDate(d, TZ, "yyyy");
  return pakaiHari ? H[Number(Utilities.formatDate(d, TZ, "u"))] + ", " + t : t;
}
function jam(w) { return Utilities.formatDate(new Date(w), TZ, "HH:mm"); }
function rp(n) { return "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID"); }
function tanda(n, uang) { n = Number(n) || 0; return (n >= 0 ? "+" : "−") + (uang ? rp(Math.abs(n)) : Math.abs(n)); }
function bendera(a) { return (a.flag || []).length ? " (" + a.flag.join(", ") + ")" : ""; }

/* Cabang ini biasanya dapat order online? (dicek 14 hari terakhir, disimpan 6 jam) */
function biasaAdaOnline(cb) {
  const cache = CacheService.getScriptCache(), k = "online-" + cb, c = cache.get(k);
  if (c != null) return c === "1";
  const t = query(cb, "transaksi", ["metode"], new Date(Date.now() - 14 * 86400000).toISOString(), 150);
  const ada = t.some(x => ONLINE.includes(x.metode));
  cache.put(k, ada ? "1" : "0", 21600);
  return ada;
}

function teksClosing(h, nama, waktu) {
  const L = ["📊 *LAPORAN CLOSING* " + tglIndo(new Date(waktu)), "Closing: " + nama + " jam " + jam(waktu), "",
    "💰 Omzet: " + rp(h.omzet) + " (" + h.nTrx + " trx)"];
  Object.keys(h.perMet || {}).forEach(m => L.push("  • " + m + ": " + rp(h.perMet[m])));
  L.push("", "💵 *Kas tunai*", "  Harusnya: " + rp(h.kasHarus) + " | Fisik: " + rp(h.kasFisik), "  Selisih: " + tanda(h.selisihKas, true));
  L.push("", "🥤 *Cup*");
  Object.keys(h.cup || {}).forEach(u => { const c = h.cup[u]; L.push("  " + u + ": harus " + c.harus + " | sisa " + c.sisa + " (" + tanda(c.selisih) + ")"); });
  if (h.susu) L.push("", "🥛 Susu: harus " + h.susu.harus + " L | sisa " + h.susu.sisa + " L (" + tanda(h.susu.selisih) + ")");
  if (h.nKeluar != null) L.push("", "💸 Pengeluaran: " + rp(h.kelTotal) + " (" + h.nKeluar + " catatan)");
  L.push("", (h.flags || []).length ? "⚠️ *PERLU DICEK:*\n" + h.flags.map(f => "• " + f).join("\n") : "✅ Semua cocok, aman.");
  return L.join("\n");
}

function nilai(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if ("mapValue" in v) return objek(v.mapValue.fields);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(nilai);
  return null;
}
function objek(fields) { const o = {}; Object.keys(fields || {}).forEach(k => o[k] = nilai(fields[k])); return o; }

function bacaConfig() {
  const url = BASE + "/config/app?" +
    "mask.fieldPaths=anti&mask.fieldPaths=jadwal&mask.fieldPaths=cabangExtra&mask.fieldPaths=namaCabang";
  const r = UrlFetchApp.fetch(url, { headers: auth(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Gagal baca config: " + r.getContentText());
  return objek(JSON.parse(r.getContentText()).fields);
}

function query(cb, koleksi, kolom, sejakISO, terbaru) {
  const body = { structuredQuery: {
    from: [{ collectionId: koleksi }],
    select: { fields: kolom.map(f => ({ fieldPath: f })) },
    where: { fieldFilter: { field: { fieldPath: "waktu" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: sejakISO } } }
  } };
  if (terbaru) { body.structuredQuery.orderBy = [{ field: { fieldPath: "waktu" }, direction: "DESCENDING" }]; body.structuredQuery.limit = terbaru; }
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + ":runQuery",
    { method: "post", headers: auth(), contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Query " + koleksi + " gagal: " + r.getContentText());
  // _dibuat = jam SERVER waktu dokumen masuk, _id = id dokumen (dipakai cek absen offline)
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x =>
    Object.assign(objek(x.document.fields), { _dibuat: x.document.createTime, _id: x.document.name.split("/").pop() }));
}

/* Bikin dokumen alert dengan ID tetap. Sudah ada (dikirim app / run sebelumnya) → false, ga kirim dobel. */
function buatAlertSekali(cb, kunci, jenis, teks) {
  const body = { fields: {
    id: { stringValue: kunci }, jenis: { stringValue: jenis }, teks: { stringValue: teks },
    waktu: { stringValue: new Date().toISOString() }, cabang: { stringValue: cb }, oleh: { stringValue: "Apps Script" }
  } };
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + "/alert?documentId=" + encodeURIComponent(kunci),
    { method: "post", headers: auth(), contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  return r.getResponseCode() === 200;
}

/* Kirim notif ke owner: Telegram (gratis) dan/atau WA lewat Fonnte (opsional).
   Nama fungsi tetap kirimWA biar pemanggil lama ga perlu diubah. */
function kirimWA(anti, pesan) {
  let terkirim = false;
  if (TELEGRAM_TOKEN && TELEGRAM_CHAT_ID) {
    const teks = String(pesan).replace(/\*/g, "").slice(0, 4000);   // tanpa format, biar ga gagal parse
    TELEGRAM_CHAT_ID.split(",").map(x => x.trim()).filter(Boolean).forEach(id => {
      const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + TELEGRAM_TOKEN + "/sendMessage", {
        method: "post", contentType: "application/json",
        payload: JSON.stringify({ chat_id: id, text: teks, disable_web_page_preview: true }), muteHttpExceptions: true });
      Logger.log("Telegram " + id + ": " + r.getResponseCode());
    });
    terkirim = true;
  }
  const target = [anti.grup, anti.wa].filter(Boolean).join(",");
  if (FONNTE_TOKEN && target) {
    const r = UrlFetchApp.fetch("https://api.fonnte.com/send", {
      method: "post", headers: { Authorization: FONNTE_TOKEN },
      payload: { target: target, message: pesan }, muteHttpExceptions: true });
    Logger.log("Fonnte: " + r.getContentText());
    terkirim = true;
  }
  if (!terkirim) Logger.log("Belum ada tujuan notif: isi TELEGRAM_TOKEN + TELEGRAM_CHAT_ID (atau FONNTE_TOKEN + tujuan WA di app).");
}

/* ================= HAPUS FOTO ABSEN LAMA (tiap malam jam 03.00) =================
   Yang dihapus CUMA fotonya. Nama, jam, lokasi, hasil closing tetap tersimpan.
   Dicek jendela 7 hari terakhir sebelum batas, jadi hemat kuota baca. */
function hapusFotoLama() { hapusFotoAntara(HARI_SIMPAN_FOTO + 7, HARI_SIMPAN_FOTO); }
/* Jalankan manual SEKALI kalau ada tumpukan foto lama (mis. klien pindahan dari app lama) */
function hapusFotoLamaSemua() { hapusFotoAntara(3650, HARI_SIMPAN_FOTO); }

function hapusFotoAntara(dariHari, sampaiHari) {
  const dari = new Date(Date.now() - dariHari * 86400000).toISOString();
  const sampai = new Date(Date.now() - sampaiHari * 86400000).toISOString();
  let total = 0;
  daftarCabang(bacaConfig()).forEach(([cb]) => {
    try {
      const body = { structuredQuery: {
        from: [{ collectionId: "absen" }],
        select: { fields: [{ fieldPath: "fotoDihapus" }] },
        where: { compositeFilter: { op: "AND", filters: [
          { fieldFilter: { field: { fieldPath: "waktu" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: dari } } },
          { fieldFilter: { field: { fieldPath: "waktu" }, op: "LESS_THAN", value: { stringValue: sampai } } } ] } },
        limit: 2000 } };
      const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + ":runQuery",
        { method: "post", headers: auth(), contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error(r.getContentText());
      const docs = JSON.parse(r.getContentText()).filter(x => x.document && !(x.document.fields && x.document.fields.fotoDihapus));
      for (let i = 0; i < docs.length; i += 400) {
        const writes = docs.slice(i, i + 400).map(x => ({
          update: { name: x.document.name, fields: { fotoDihapus: { booleanValue: true } } },
          updateMask: { fieldPaths: ["foto", "fotoDihapus"] },   // foto ada di mask tapi ga ada di fields = dihapus
          currentDocument: { exists: true } }));
        const c = UrlFetchApp.fetch(BASE.replace(/\/documents$/, "/documents:commit"),
          { method: "post", headers: auth(), contentType: "application/json", payload: JSON.stringify({ writes: writes }), muteHttpExceptions: true });
        if (c.getResponseCode() !== 200) throw new Error(c.getContentText());
        total += writes.length;
      }
    } catch (err) { console.error("Hapus foto cabang " + cb + ": " + err); }
  });
  Logger.log("Foto absen dihapus: " + total);
}
