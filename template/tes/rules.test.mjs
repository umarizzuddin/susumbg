// Tes Firestore rules pakai emulator.
// Jalankan: cd template/tes && npm i && npx firebase emulators:exec --only firestore --project demo-tes "node rules.test.mjs"
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-tes",
  firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
});
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, "akses/kasir1"), { peran: "kasir" });
  await setDoc(doc(d, "akses/kasirC2"), { peran: "kasir", cabang: ["c2"] });
  await setDoc(doc(d, "akses/owner1"), { peran: "owner" });
  await setDoc(doc(d, "toko/c1/pengeluaran/k1"), { detail: "es", total: 10000 });
  await setDoc(doc(d, "toko/c1/transaksi/t3"), { total: 20000, batal: true, alasanBatal: "salah input" });
  await setDoc(doc(d, "config/app"), { pin: "1234" });
  await setDoc(doc(d, "produk/p1"), { nama: "Susu", harga: 10000, stok: 10, stokCabang: { c1: 10 } });
  await setDoc(doc(d, "toko/c1/transaksi/t1"), { total: 10000, batal: false });
  await setDoc(doc(d, "toko/c1/absen/a1"), { nama: "Rina", foto: "x" });
  await setDoc(doc(d, "toko/c1/alert/al1"), { teks: "x" });
});
const anon = env.unauthenticatedContext().firestore();
const asing = env.authenticatedContext("orangLain").firestore();   // login tapi ga terdaftar
const kasir = env.authenticatedContext("kasir1").firestore();
const kasirC2 = env.authenticatedContext("kasirC2").firestore();
const owner = env.authenticatedContext("owner1").firestore();

let lulus = 0, gagal = 0;
async function t(nama, p) { try { await p; lulus++; console.log("OK  ", nama); } catch (e) { gagal++; console.log("GAGAL", nama, e.message); } }

// Orang luar
await t("tanpa login ga bisa baca config (PIN)", assertFails(getDoc(doc(anon, "config/app"))));
await t("tanpa login ga bisa baca transaksi", assertFails(getDocs(collection(anon, "toko/c1/transaksi"))));
await t("tanpa login ga bisa nulis produk", assertFails(setDoc(doc(anon, "produk/p2"), { nama: "x" })));
await t("akun asing ga bisa baca config", assertFails(getDoc(doc(asing, "config/app"))));
await t("akun asing ga bisa nambah transaksi", assertFails(setDoc(doc(asing, "toko/c1/transaksi/t9"), { total: 1 })));
await t("akun asing ga bisa daftarin dirinya", assertFails(setDoc(doc(asing, "akses/orangLain"), { peran: "owner" })));
await t("koleksi lain ketutup", assertFails(setDoc(doc(kasir, "sampah/x"), { a: 1 })));

// Akun terdaftar
await t("kasir baca config", assertSucceeds(getDoc(doc(kasir, "config/app"))));
await t("kasir update stok produk", assertSucceeds(updateDoc(doc(kasir, "produk/p1"), { stok: 9, stokCabang: { c1: 9 } })));
await t("kasir tambah transaksi", assertSucceeds(setDoc(doc(kasir, "toko/c1/transaksi/t2"), { total: 5000 })));
await t("kasir batalkan transaksi", assertSucceeds(setDoc(doc(kasir, "toko/c1/transaksi/t1"), { batal: true, alasanBatal: "salah", waktuBatal: "x", olehBatal: "Rina" }, { merge: true })));
await t("kasir ga bisa ubah nominal transaksi", assertFails(updateDoc(doc(kasir, "toko/c1/transaksi/t1"), { total: 1 })));
await t("kasir ga bisa hapus transaksi", assertFails(deleteDoc(doc(kasir, "toko/c1/transaksi/t1"))));
await t("kasir tambah absen", assertSucceeds(setDoc(doc(kasir, "toko/c1/absen/a2"), { nama: "Dimas", foto: "data:image/jpeg;base64,y" })));
await t("kasir isi jam server absen", assertSucceeds(setDoc(doc(kasir, "toko/c1/absen/a1"), { waktuServer: new Date() }, { merge: true })));
await t("kasir ga bisa ganti foto absen", assertFails(updateDoc(doc(kasir, "toko/c1/absen/a1"), { foto: "palsu" })));
await t("kasir ga bisa edit alert", assertFails(updateDoc(doc(kasir, "toko/c1/alert/al1"), { teks: "hapus jejak" })));
await t("kasir ga bisa hapus alert", assertFails(deleteDoc(doc(kasir, "toko/c1/alert/al1"))));
await t("kasir ga bisa ubah daftar akses", assertFails(setDoc(doc(kasir, "akses/kasir1"), { peran: "owner" })));
await t("kasir baca akses dirinya", assertSucceeds(getDoc(doc(kasir, "akses/kasir1"))));


// Serangan kasir (temuan QA 21 Des, K2): semuanya harus DITOLAK
await t("kasir ga bisa ganti PIN / QRIS / notif", assertFails(setDoc(doc(kasir, "config/app"), { pin: "0000", qr: "rekening-pribadi", anti: {} }, { merge: true })));
await t("kasir ga bisa ubah harga produk", assertFails(updateDoc(doc(kasir, "produk/p1"), { harga: 1 })));
await t("kasir ga bisa ubah harga sambil ubah stok", assertFails(updateDoc(doc(kasir, "produk/p1"), { harga: 1, stok: 8 })));
await t("kasir ga bisa tambah produk", assertFails(setDoc(doc(kasir, "produk/p9"), { nama: "x", harga: 1 })));
await t("kasir ga bisa hapus produk", assertFails(deleteDoc(doc(kasir, "produk/p1"))));
await t("kasir ga bisa batal tanpa alasan", assertFails(setDoc(doc(kasir, "toko/c1/transaksi/t2"), { batal: true }, { merge: true })));
await t("kasir ga bisa un-batal transaksi", assertFails(setDoc(doc(kasir, "toko/c1/transaksi/t3"), { batal: false, alasanBatal: "balik lagi" }, { merge: true })));
await t("kasir ga bisa bikin transaksi minus", assertFails(setDoc(doc(kasir, "toko/c1/transaksi/t8"), { total: -500000 })));
await t("kasir ga bisa bikin transaksi langsung batal", assertFails(setDoc(doc(kasir, "toko/c1/transaksi/t7"), { total: 10000, batal: true, alasanBatal: "xxx" })));
await t("kasir ga bisa hapus absen", assertFails(deleteDoc(doc(kasir, "toko/c1/absen/a1"))));
await t("kasir ga bisa absen tanpa foto", assertFails(setDoc(doc(kasir, "toko/c1/absen/a9"), { nama: "Dimas" })));
await t("kasir ga bisa ubah pengeluaran", assertFails(updateDoc(doc(kasir, "toko/c1/pengeluaran/k1"), { total: 1 })));
await t("kasir ga bisa hapus pengeluaran", assertFails(deleteDoc(doc(kasir, "toko/c1/pengeluaran/k1"))));
await t("kasir boleh catat pengeluaran", assertSucceeds(setDoc(doc(kasir, "toko/c1/pengeluaran/k2"), { detail: "gas", total: 25000 })));
await t("kasir cabang c2 ga bisa baca transaksi c1", assertFails(getDocs(collection(kasirC2, "toko/c1/transaksi"))));
await t("kasir cabang c2 ga bisa nambah transaksi c1", assertFails(setDoc(doc(kasirC2, "toko/c1/transaksi/t6"), { total: 1000 })));
await t("kasir cabang c2 bisa jualan di c2", assertSucceeds(setDoc(doc(kasirC2, "toko/c2/transaksi/t1"), { total: 1000 })));

// Owner
await t("owner ubah PIN / QRIS / notif", assertSucceeds(setDoc(doc(owner, "config/app"), { pin: "4321", qr: "qris-asli" }, { merge: true })));
await t("owner ubah harga produk", assertSucceeds(updateDoc(doc(owner, "produk/p1"), { harga: 12000 })));
await t("owner tambah & hapus produk", assertSucceeds(setDoc(doc(owner, "produk/p5"), { nama: "Baru", harga: 5000 }).then(() => deleteDoc(doc(owner, "produk/p5")))));
await t("owner hapus pengeluaran", assertSucceeds(deleteDoc(doc(owner, "toko/c1/pengeluaran/k1"))));
await t("owner hapus absen", assertSucceeds(deleteDoc(doc(owner, "toko/c1/absen/a2"))));
await t("owner tetap ga bisa hapus transaksi", assertFails(deleteDoc(doc(owner, "toko/c1/transaksi/t1"))));
await t("owner tetap ga bisa ubah daftar akses", assertFails(setDoc(doc(owner, "akses/kasir1"), { peran: "owner" })));

await env.cleanup();
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
