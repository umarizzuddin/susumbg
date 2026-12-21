/******************************************************************
 * SUSU RAKYAT – PENJAGA SEMUA CABANG & NOTIF OWNER (Google Apps Script) v3.0
 *
 * v3.0:
 *  - Notif ke TELEGRAM owner (standar). WA lewat Fonnte opsional.
 *    Dulu: kalau grup/nomor WA kosong, SEMUA alert berhenti diam-diam (bug).
 *  - Baca/tulis database pakai akun Google yang menjalankan script ini (bukan API key),
 *    karena database sekarang dikunci untuk orang luar. Akun ini harus pemilik / editor
 *    project Firebase.
 *  - Relay: app cuma kirim {cb, id}. Isi pesan dibaca dari database, jadi link relay
 *    tidak bisa dipakai orang lain untuk kirim pesan palsu ke owner.
 *  - Alert dari HP yang belum terkirim (HP offline / relay gagal) dikirim ulang tiap cek.
 *  - Daftar cabang dari pengaturan app (tidak ada lagi "cabang hantu" c2/c3 untuk usaha 1 outlet).
 *
 * Tiap 5 menit ngecek SEMUA cabang (cabang baru otomatis ikut):
 *  - belum absen opening lewat jam buka + toleransi
 *  - belum absen closing lewat jam tutup + toleransi
 *  - closing tanpa laporan kas & sisa cup
 *  - laporan closing (cadangan kalau HP karyawan gagal kirim)
 *  - outlet buka tapi lama tanpa transaksi
 *  - lama tanpa orderan GoFood/GrabFood/ShopeeFood (tanda toko online tutup/mati)
 * Tiap pagi jam 07.00 kirim REKAP HARIAN semua cabang.
 *
 * Tujuan kirim (grup & nomor), jadwal & toleransi diambil dari app
 * (⚙️ Pengaturan Owner → Alert WA Owner). Di sini cuma isi SETTING.
 ******************************************************************/

// ===================== SETTING =====================
const PROJECT_ID = "susu-rakyat-pos";
const NAMA_USAHA = "Susu Rakyat";
const TZ = "Asia/Jakarta";
const VERSI_APP = "3.0";
/* Token & penerima disimpan di Script Properties (Project Settings > Script Properties),
   BUKAN di kode:
     TG_TOKEN      token bot Telegram dari @BotFather            (wajib untuk Telegram)
     TG_CHAT       chat id penerima, pisah koma (isi otomatis lewat ambilChatTelegram)
     FONNTE_TOKEN  token Fonnte, kalau owner mau WA juga        (opsional) */
function prop(k) { return PropertiesService.getScriptProperties().getProperty(k) || ""; }
// ===================================================

const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents";
const ONLINE = ["GoFood", "GrabFood", "ShopeeFood"];

/* 1) Jalankan SEKALI setelah paste / update script */
function pasangPenjaga() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("cekSemua").timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger("rekapHarian").timeBased().atHour(7).nearMinute(0).everyDays(1).inTimezone(TZ).create();
  cekSemua();
  Logger.log("Penjaga terpasang: cek tiap 10 menit + rekap harian jam 07.00.");
}

/* 2) Telegram: owner buka bot-nya di Telegram, tekan START (atau kirim pesan apa saja),
      lalu jalankan fungsi ini sekali. Chat id penerima tersimpan otomatis. */
function ambilChatTelegram() {
  const tok = prop("TG_TOKEN");
  if (!tok) { Logger.log("Isi dulu TG_TOKEN di Script Properties."); return; }
  const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + tok + "/getUpdates", { muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText());
  const ada = {};
  (d.result || []).forEach(u => { const m = u.message || u.my_chat_member || u.channel_post; if (m && m.chat) ada[m.chat.id] = (m.chat.title || ((m.chat.first_name || "") + " " + (m.chat.last_name || ""))).trim(); });
  const ids = Object.keys(ada);
  if (!ids.length) { Logger.log("Belum ada chat. Minta owner buka bot di Telegram, tekan START, lalu jalankan lagi."); return; }
  const lama = prop("TG_CHAT").split(",").filter(Boolean);
  const gabung = Array.from(new Set(lama.concat(ids)));
  PropertiesService.getScriptProperties().setProperty("TG_CHAT", gabung.join(","));
  ids.forEach(i => Logger.log("Penerima: " + ada[i] + " → " + i));
  Logger.log("TG_CHAT sekarang: " + gabung.join(","));
}

/* 2b) WA opsional: cari ID grup WA. Nomor pengirim Fonnte harus sudah jadi anggota grup. */
function lihatGrup() {
  const FONNTE_TOKEN = prop("FONNTE_TOKEN");
  UrlFetchApp.fetch("https://api.fonnte.com/fetch-group", { method: "post", headers: { Authorization: FONNTE_TOKEN }, muteHttpExceptions: true });
  Utilities.sleep(3000);
  const r = UrlFetchApp.fetch("https://api.fonnte.com/get-whatsapp-group", { method: "post", headers: { Authorization: FONNTE_TOKEN }, muteHttpExceptions: true });
  const d = JSON.parse(r.getContentText());
  if (!d.status) { Logger.log("Gagal: " + r.getContentText()); return; }
  d.data.forEach(g => Logger.log(g.name + "  →  " + g.id));
  Logger.log("Copy ID grup manajemen (yang berakhiran @g.us) ke app: Pengaturan Owner → ID grup WA.");
}

/* 3) Tes kirim ke semua penerima */
function tesKirim() { kirim(antiDari(bacaConfig()), "✅ Tes dari Apps Script berhasil. Penjaga semua cabang aktif."); }
function tesWA() { tesKirim(); }

/* Relay: app POST {cb, id} setelah alert tersimpan. Isi pesan dibaca dari database. */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d && /^c\d{1,3}$/.test(d.cb || "") && /^[A-Za-z0-9_\-.:]{1,120}$/.test(d.id || "")) {
      const lock = LockService.getScriptLock();
      if (lock.tryLock(20000)) {
        try {
          const cfg = bacaConfig();
          const nama = (daftarCabang(cfg).find(x => x[0] === d.cb) || [d.cb, d.cb])[1];
          kirimAlertDb(antiDari(cfg), d.cb, nama, d.id);
        } finally { lock.releaseLock(); }
      }
    }
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput("ok");
}
function doGet() { return ContentService.createTextOutput("Relay notif " + NAMA_USAHA + " aktif v" + VERSI_APP); }

/* Kirim 1 alert dari database (kalau belum pernah terkirim), lalu tandai terkirim. */
function kirimAlertDb(anti, cb, nama, id) {
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + "/alert/" + encodeURIComponent(id), { headers: hdr(), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return false;
  const dok = JSON.parse(r.getContentText());
  const a = objek(dok.fields);
  if (a.terkirim) return false;
  if (!tandaiTerkirim(cb, id, dok.updateTime)) return false;   // gagal = sudah ditandai proses lain, jangan kirim dobel
  kirim(anti, "🚨 *" + NAMA_USAHA + " · " + nama + "*\n" + String(a.teks || "").slice(0, 3500));
  return true;
}
function tandaiTerkirim(cb, id, updateTime) {
  const url = BASE + "/toko/" + cb + "/alert/" + encodeURIComponent(id) + "?updateMask.fieldPaths=terkirim&currentDocument.updateTime=" + encodeURIComponent(updateTime);
  const r = UrlFetchApp.fetch(url, { method: "patch", contentType: "application/json", headers: hdr(),
    payload: JSON.stringify({ fields: { terkirim: { booleanValue: true } } }), muteHttpExceptions: true });
  return r.getResponseCode() === 200;
}
/* Alert yang dibuat HP tapi belum terkirim (HP offline, relay belum diisi, dll.) */
function kirimTertunda(anti, cb, nama) {
  const sejak = new Date(Date.now() - 6 * 3600000).toISOString();
  query(cb, "alert", ["id", "terkirim", "oleh"], sejak, 30)
    .filter(a => !a.terkirim && a.id)
    .forEach(a => { try { kirimAlertDb(anti, cb, nama, a.id); } catch (err) { console.error(err); } });
}

/* ================= PENGECEKAN TIAP 5 MENIT ================= */
function cekSemua() {
  const cfg = bacaConfig();
  const anti = antiDari(cfg);
  if (!adaPenerima(anti)) { Logger.log("Belum ada penerima: isi TG_TOKEN + TG_CHAT (Telegram) atau FONNTE_TOKEN + grup/nomor WA di app."); return; }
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
      try { kirimTertunda(anti, cb, nama); } catch (err) { console.error("tertunda " + cb + ": " + err); }
      const kepala = "🚨 *" + NAMA_USAHA + " · " + nama + "*\n";
      const kirim = (kunci, jenis, teks) => { if (buatAlertSekali(cb, kunci, jenis, teks)) kirimSaja(anti, kepala + teks); };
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
  if (daftarCabang(cfg).length > 1) L.push("*TOTAL SEMUA CABANG: " + rp(totOmzet) + " (" + totTrx + " trx)*");
  kirim(anti, L.join("\n"));
}

/* ================= HELPER ================= */
function antiDari(cfg) { return Object.assign({ telat: 5, telatTutup: 30, sepi: 90, onlineSepi: 180 }, cfg.anti || {}); }
function daftarCabang(cfg) {
  /* Cabang dasar dikirim app (config.cabangDasar). Fallback c1 saja, bukan c1-c3. */
  const nama = {};
  const dasar = cfg.cabangDasar || { c1: { nama: "Cabang 1" } };
  Object.keys(dasar).forEach(k => nama[k] = (dasar[k] && dasar[k].nama) || k);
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

/* Akses database pakai akun Google yang menjalankan script (database dikunci untuk orang luar). */
function hdr() { return { Authorization: "Bearer " + ScriptApp.getOAuthToken() }; }

function bacaConfig() {
  const url = BASE + "/config/app?" +
    "mask.fieldPaths=anti&mask.fieldPaths=jadwal&mask.fieldPaths=cabangExtra&mask.fieldPaths=namaCabang&mask.fieldPaths=cabangDasar";
  const r = UrlFetchApp.fetch(url, { headers: hdr(), muteHttpExceptions: true });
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
    { method: "post", contentType: "application/json", headers: hdr(), payload: JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error("Query " + koleksi + " gagal: " + r.getContentText());
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x => objek(x.document.fields));
}

/* Bikin dokumen alert dengan ID tetap. Sudah ada (dikirim app / run sebelumnya) → false, ga kirim dobel. */
function buatAlertSekali(cb, kunci, jenis, teks) {
  const body = { fields: {
    id: { stringValue: kunci }, jenis: { stringValue: jenis }, teks: { stringValue: teks },
    waktu: { stringValue: new Date().toISOString() }, cabang: { stringValue: cb }, oleh: { stringValue: "Apps Script" },
    dibuat: { timestampValue: new Date().toISOString() }, terkirim: { booleanValue: true }
  } };
  const r = UrlFetchApp.fetch(BASE + "/toko/" + cb + "/alert?documentId=" + encodeURIComponent(kunci),
    { method: "post", contentType: "application/json", headers: hdr(), payload: JSON.stringify(body), muteHttpExceptions: true });
  return r.getResponseCode() === 200;
}

/* ================= KIRIM NOTIF ================= */
function adaPenerima(anti) { return !!((prop("TG_TOKEN") && prop("TG_CHAT")) || (prop("FONNTE_TOKEN") && (anti.grup || anti.wa))); }
/* Kirim ke semua penerima: Telegram (standar) + WA Fonnte (opsional). */
function kirim(anti, pesan) { kirimSaja(anti, pesan); }
function kirimSaja(anti, pesan) {
  let terkirim = false;
  const tok = prop("TG_TOKEN"), chats = prop("TG_CHAT").split(",").map(x => x.trim()).filter(Boolean);
  if (tok && chats.length) {
    const teks = String(pesan).replace(/\*/g, "");   // tanda tebal WA (*...*) dibuang untuk Telegram
    chats.forEach(c => {
      const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + tok + "/sendMessage", {
        method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ chat_id: c, text: teks.slice(0, 4000), disable_web_page_preview: true }) });
      if (r.getResponseCode() === 200) terkirim = true; else Logger.log("Telegram " + c + ": " + r.getContentText());
    });
  }
  const fon = prop("FONNTE_TOKEN"), target = [anti.grup, anti.wa].filter(Boolean).join(",");
  if (fon && target) {
    const r = UrlFetchApp.fetch("https://api.fonnte.com/send", {
      method: "post", headers: { Authorization: fon }, payload: { target: target, message: pesan }, muteHttpExceptions: true });
    Logger.log("Fonnte: " + r.getContentText());
    terkirim = true;
  }
  if (!terkirim) Logger.log("Notif TIDAK terkirim (penerima belum diatur): " + String(pesan).slice(0, 80));
  return terkirim;
}
function kirimWA(anti, pesan) { return kirimSaja(anti, pesan); }   // nama lama, biar fungsi lama tetap jalan
