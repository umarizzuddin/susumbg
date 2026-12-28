/******************************************************************
 * SUSU RAKYAT – PENJAGA SEMUA CABANG & RELAY WA (Google Apps Script) v2.3 (hemat kuota)
 *
 * Tiap 5 menit ngecek SEMUA cabang (cabang baru otomatis ikut):
 *  - belum absen opening lewat jam buka + toleransi
 *  - belum absen closing lewat jam tutup + toleransi
 *  - closing tanpa laporan kas & sisa cup
 *  - laporan closing (cadangan kalau HP karyawan gagal kirim)
 *  - outlet buka tapi lama tanpa transaksi
 *  - lama tanpa orderan GoFood/GrabFood/ShopeeFood (tanda toko online tutup/mati)
 * Tiap pagi jam 07.00 kirim REKAP HARIAN semua cabang.
 * Tiap tanggal 1 jam 03.00 BACKUP data bulan lalu semua cabang ke Google Drive.
 *
 * Tujuan kirim (grup & nomor), jadwal & toleransi diambil dari app
 * (⚙️ Pengaturan Owner → Alert WA Owner). Di sini cuma isi SETTING.
 ******************************************************************/

// ===================== SETTING =====================
const PROJECT_ID   = "susu-rakyat-pos";
const API_KEY      = "AIzaSyBfmC_tOIcLryvV4buBVNbTg2oGb6ZwWtA";
const FONNTE_TOKEN = "ISI_TOKEN_FONNTE";
const TZ = "Asia/Jakarta";
const VERSI_APP = "2.3";   // penanda absen, jangan diubah
// ===================================================

const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents";
const ONLINE = ["GoFood", "GrabFood", "ShopeeFood"];

/* 1) Jalankan SEKALI setelah paste / update script */
function pasangPenjaga() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("cekSemua").timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger("rekapHarian").timeBased().atHour(7).nearMinute(0).everyDays(1).inTimezone(TZ).create();
  ScriptApp.newTrigger("backupBulanan").timeBased().onMonthDay(1).atHour(3).inTimezone(TZ).create();
  tokenFonnte();
  cekSemua();
  Logger.log("Penjaga terpasang: cek tiap 10 menit + rekap harian jam 07.00 + backup tiap tanggal 1 jam 03.00.");
}

/* 2) Cari ID grup WA. Nomor pengirim Fonnte harus sudah jadi anggota grup. */
function lihatGrup() {
  UrlFetchApp.fetch("https://api.fonnte.com/fetch-group", { method: "post", headers: { Authorization: tokenFonnte() }, muteHttpExceptions: true });
  Utilities.sleep(3000);
  const r = UrlFetchApp.fetch("https://api.fonnte.com/get-whatsapp-group", { method: "post", headers: { Authorization: tokenFonnte() }, muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText());
  if (!d.status) { Logger.log("Gagal: " + r.getContentText()); return; }
  d.data.forEach(g => Logger.log(g.name + "  →  " + g.id));
  Logger.log("Copy ID grup manajemen (yang berakhiran @g.us) ke app: Pengaturan Owner → ID grup WA.");
}

/* 3) Tes kirim ke tujuan yang diatur di app */
function tesWA() { kirimWA(bacaConfig().anti || {}, "✅ Tes dari Apps Script berhasil. Penjaga semua cabang aktif."); }

/* Relay: app POST {pesan} ke URL web app ini */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d && d.pesan) kirimWA(bacaConfig().anti || {}, String(d.pesan).slice(0, 4000));
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput("ok");
}
function doGet() { return ContentService.createTextOutput("Relay WA Susu Rakyat aktif v" + VERSI_APP); }

/* ================= PENGECEKAN TIAP 5 MENIT ================= */
function cekSemua() {
  const cfg = bacaConfig();
  const anti = antiDari(cfg);
  if (!anti.grup && !anti.wa) { Logger.log("Tujuan WA (grup / nomor) belum diisi di app."); return; }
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
      const kepala = "🚨 *Susu Rakyat · " + nama + "*\n";
      const kirim = (kunci, jenis, teks) => { if (buatAlertSekali(cb, kunci, jenis, teks)) kirimWA(anti, kepala + teks); };
      const jamNow = Utilities.formatDate(now, TZ, "HH:mm");

      const abs = query(cb, "absen", ["tipe", "waktu", "nama", "versi", "shift", "hasil"], awal.toISOString()).filter(dlmHari);
      const op = abs.filter(a => a.tipe === "opening").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));
      const cl = abs.filter(a => a.tipe === "closing").sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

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
  const L = ["📊 *REKAP HARIAN SUSU RAKYAT*", tglIndo(kemarin, true), ""];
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
        L.push("Uang laci " + tanda(h.selisihKas, true) + " · Cup " + Object.keys(h.cup || {}).map(u => u + " " + tanda(h.cup[u].selisih)).join(", ") + (h.susu ? " · Susu " + tanda(h.susu.selisih) + " L" : ""));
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
  const nama = { c1: "Cabang 1 (Pusat)", c2: "Cabang 2", c3: "Cabang 3" };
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
  L.push("", "💵 *Uang laci (di luar kembalian)*", "  Harusnya: " + rp(h.kasHarus) + " | Dilaporkan: " + rp(h.kasFisik), "  Selisih: " + tanda(h.selisihKas, true));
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
  const url = BASE + "/config/app?key=" + API_KEY +
    "&mask.fieldPaths=anti&mask.fieldPaths=jadwal&mask.fieldPaths=cabangExtra&mask.fieldPaths=namaCabang";
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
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
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + ":runQuery?key=" + API_KEY,
    { method: "post", contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Query " + koleksi + " gagal: " + r.getContentText());
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x => objek(x.document.fields));
}

/* Bikin dokumen alert dengan ID tetap. Sudah ada (dikirim app / run sebelumnya) → false, ga kirim dobel. */
function buatAlertSekali(cb, kunci, jenis, teks) {
  const body = { fields: {
    id: { stringValue: kunci }, jenis: { stringValue: jenis }, teks: { stringValue: teks },
    waktu: { stringValue: new Date().toISOString() }, cabang: { stringValue: cb }, oleh: { stringValue: "Apps Script" }
  } };
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + "/alert?documentId=" + encodeURIComponent(kunci) + "&key=" + API_KEY,
    { method: "post", contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  return r.getResponseCode() === 200;
}

/* Kirim ke grup + nomor owner (yang diisi di app) lewat Fonnte */
function kirimWA(anti, pesan) {
  const target = [anti.grup, anti.wa].filter(Boolean).join(",");
  if (!target) { Logger.log("Tujuan WA belum diisi di app."); return; }
  const r = UrlFetchApp.fetch("https://api.fonnte.com/send", {
    method: "post", headers: { Authorization: tokenFonnte() },
    payload: { target: target, message: pesan }, muteHttpExceptions: true });
  Logger.log("Fonnte: " + r.getContentText());
}

/* ================= TOKEN FONNTE TERSIMPAN PERMANEN =================
   Sekali diisi di atas lalu script dijalankan, token disimpan di pengaturan script.
   Kalau nanti paste ulang script versi baru, baris FONNTE_TOKEN boleh dibiarkan "ISI_TOKEN_FONNTE". */
function tokenFonnte() {
  const p = PropertiesService.getScriptProperties();
  if (FONNTE_TOKEN && FONNTE_TOKEN !== "ISI_TOKEN_FONNTE") {
    if (p.getProperty("FONNTE_TOKEN") !== FONNTE_TOKEN) p.setProperty("FONNTE_TOKEN", FONNTE_TOKEN);
    return FONNTE_TOKEN;
  }
  return p.getProperty("FONNTE_TOKEN") || "";
}

/* ================= BACKUP BULANAN KE GOOGLE DRIVE =================
   Folder "Backup Susu Rakyat" di Drive pemilik script. Tiap bulan:
   - 1 Google Sheet (tab Transaksi, Pengeluaran, Absen) semua cabang, gampang dibuka
   - 1 file JSON lengkap (tanpa foto) untuk cadangan teknis */
function backupBulanan() {
  const ym = Utilities.formatDate(new Date(), TZ, "yyyy-MM").split("-").map(Number);
  const awalIni = new Date(ym[0] + "-" + String(ym[1]).padStart(2, "0") + "-01T00:00:00+07:00");
  const yl = ym[1] === 1 ? ym[0] - 1 : ym[0], ml = ym[1] === 1 ? 12 : ym[1] - 1;
  const awalLalu = new Date(yl + "-" + String(ml).padStart(2, "0") + "-01T00:00:00+07:00");
  return backupRentang(awalLalu, awalIni, yl + "-" + String(ml).padStart(2, "0"));
}
/* Jalankan manual sekali: backup bulan lalu + bulan ini sampai hari ini */
function backupSekarang() {
  backupBulanan();
  const ym = Utilities.formatDate(new Date(), TZ, "yyyy-MM");
  backupRentang(new Date(ym + "-01T00:00:00+07:00"), new Date(), ym + " (sampai " + Utilities.formatDate(new Date(), TZ, "dd") + ")");
}
function folderBackup() {
  const it = DriveApp.getFoldersByName("Backup Susu Rakyat");
  return it.hasNext() ? it.next() : DriveApp.createFolder("Backup Susu Rakyat");
}
function queryRentang(induk, koleksi, kolom, dari, sampai) {
  const body = { structuredQuery: {
    from: [{ collectionId: koleksi }],
    where: { compositeFilter: { op: "AND", filters: [
      { fieldFilter: { field: { fieldPath: "waktu" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: dari } } },
      { fieldFilter: { field: { fieldPath: "waktu" }, op: "LESS_THAN", value: { stringValue: sampai } } } ] } }
  } };
  if (kolom) body.structuredQuery.select = { fields: kolom.map(f => ({ fieldPath: f })) };
  const r = UrlFetchApp.fetch(BASE + induk + ":runQuery?key=" + API_KEY,
    { method: "post", contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Backup " + koleksi + " gagal: " + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x => objek(x.document.fields));
}
function backupRentang(mulai, akhir, label) {
  const cfg = bacaConfig(), dari = mulai.toISOString(), sampai = akhir.toISOString();
  const kolomAbsen = ["id", "tipe", "waktu", "nama", "cabang", "namaCabang", "flag", "shift", "hasil", "lokasi", "jarak", "hariKerja"];
  const data = { label: label, dari: dari, sampai: sampai, dibuat: new Date().toISOString(), cabang: {} };
  const rowsT = [["Cabang", "ID", "Waktu", "Metode", "Total", "Laba", "Batal", "Alasan batal", "Gratis", "Diskon Rp", "Diskon %", "Kasir", "Item", "Catatan"]];
  const rowsK = [["Cabang", "Tanggal", "Detail", "Jumlah", "Harga", "Total", "Metode"]];
  const rowsA = [["Cabang", "Waktu", "Tipe", "Nama", "Catatan (flag)", "Kas awal / fisik", "Selisih kas", "Temuan closing"]];
  let nT = 0, nK = 0, nA = 0;
  daftarCabang(cfg).forEach(([cb, nama]) => {
    const induk = "/toko/" + cb;
    const trx = queryRentang(induk, "transaksi", null, dari, sampai);
    const kel = queryRentang(induk, "pengeluaran", null, dari, sampai);
    const abs = queryRentang(induk, "absen", kolomAbsen, dari, sampai);
    data.cabang[cb] = { nama: nama, transaksi: trx, pengeluaran: kel, absen: abs };
    nT += trx.length; nK += kel.length; nA += abs.length;
    trx.sort((a, b) => a.waktu < b.waktu ? -1 : 1).forEach(t => rowsT.push([nama, t.id, jamLengkap(t.waktu), t.metode, Number(t.total) || 0, Number(t.laba) || 0,
      t.batal ? "YA" : "", t.alasanBatal || "", t.gratis ? "YA" : "", Number(t.diskonNom) || 0, Number(t.diskonPersen) || 0, t.kasir || "",
      (t.items || []).map(x => x.qty + "x " + x.nama + " " + (x.ukuran || "") + ((x.toppings || []).length ? " + " + x.toppings.join(", ") : "")).join("; "), t.catatan || ""]));
    kel.sort((a, b) => a.waktu < b.waktu ? -1 : 1).forEach(e => rowsK.push([nama, Utilities.formatDate(new Date(e.waktu), TZ, "yyyy-MM-dd"), e.detail || "",
      Number(e.jumlah) || 0, Number(e.harga) || 0, Number(e.total) || 0, e.metode || ""]));
    abs.sort((a, b) => a.waktu < b.waktu ? -1 : 1).forEach(a => rowsA.push([nama, jamLengkap(a.waktu), a.tipe, a.nama || "", (a.flag || []).join(", "),
      a.shift ? (a.shift.kasAwal != null ? a.shift.kasAwal : a.shift.kasFisik) : "", a.hasil ? a.hasil.selisihKas : "", a.hasil ? (a.hasil.flags || []).join("; ") : ""]));
  });
  const folder = folderBackup();
  const nama = "Backup Susu Rakyat " + label;
  folder.createFile(nama + ".json", JSON.stringify(data), "application/json");
  const ss = SpreadsheetApp.create(nama);
  const isi = (sh, rows) => { sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows); sh.setFrozenRows(1); sh.getRange(1, 1, 1, rows[0].length).setFontWeight("bold"); };
  const t1 = ss.getSheets()[0]; t1.setName("Transaksi"); isi(t1, rowsT);
  isi(ss.insertSheet("Pengeluaran"), rowsK);
  isi(ss.insertSheet("Absen"), rowsA);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  const pesan = "💾 *BACKUP DATA " + label + "*\nTersimpan di Google Drive folder \"Backup Susu Rakyat\".\n" +
    nT + " transaksi · " + nK + " pengeluaran · " + nA + " absen (semua cabang)\n" + ss.getUrl();
  try { kirimWA(antiDari(cfg), pesan); } catch (e) { console.error(e); }
  Logger.log(pesan);
  return ss.getUrl();
}
function jamLengkap(w) { return Utilities.formatDate(new Date(w), TZ, "yyyy-MM-dd HH:mm"); }
