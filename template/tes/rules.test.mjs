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
  await setDoc(doc(d, "config/app"), { pin: "1234" });
  await setDoc(doc(d, "produk/p1"), { nama: "Susu", stok: 10 });
  await setDoc(doc(d, "toko/c1/transaksi/t1"), { total: 10000, batal: false });
  await setDoc(doc(d, "toko/c1/absen/a1"), { nama: "Rina", foto: "x" });
  await setDoc(doc(d, "toko/c1/alert/al1"), { teks: "x" });
});
const anon = env.unauthenticatedContext().firestore();
const asing = env.authenticatedContext("orangLain").firestore();   // login tapi ga terdaftar
const kasir = env.authenticatedContext("kasir1").firestore();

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
await t("kasir update stok produk", assertSucceeds(updateDoc(doc(kasir, "produk/p1"), { stok: 9 })));
await t("kasir tambah transaksi", assertSucceeds(setDoc(doc(kasir, "toko/c1/transaksi/t2"), { total: 5000 })));
await t("kasir batalkan transaksi", assertSucceeds(setDoc(doc(kasir, "toko/c1/transaksi/t1"), { batal: true, alasanBatal: "salah", waktuBatal: "x", olehBatal: "Rina" }, { merge: true })));
await t("kasir ga bisa ubah nominal transaksi", assertFails(updateDoc(doc(kasir, "toko/c1/transaksi/t1"), { total: 1 })));
await t("kasir ga bisa hapus transaksi", assertFails(deleteDoc(doc(kasir, "toko/c1/transaksi/t1"))));
await t("kasir tambah absen", assertSucceeds(setDoc(doc(kasir, "toko/c1/absen/a2"), { nama: "Dimas", foto: "y" })));
await t("kasir isi jam server absen", assertSucceeds(setDoc(doc(kasir, "toko/c1/absen/a1"), { waktuServer: new Date() }, { merge: true })));
await t("kasir ga bisa ganti foto absen", assertFails(updateDoc(doc(kasir, "toko/c1/absen/a1"), { foto: "palsu" })));
await t("kasir ga bisa edit alert", assertFails(updateDoc(doc(kasir, "toko/c1/alert/al1"), { teks: "hapus jejak" })));
await t("kasir ga bisa hapus alert", assertFails(deleteDoc(doc(kasir, "toko/c1/alert/al1"))));
await t("kasir ga bisa ubah daftar akses", assertFails(setDoc(doc(kasir, "akses/kasir1"), { peran: "owner" })));
await t("kasir baca akses dirinya", assertSucceeds(getDoc(doc(kasir, "akses/kasir1"))));

await env.cleanup();
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
