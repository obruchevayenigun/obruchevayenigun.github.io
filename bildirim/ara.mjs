// LSR numarasına göre kayıtları listeler (yalnızca id / no / tarih / durum)
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const nk = (s) => String(s || "").toLowerCase().replace(/[^0-9a-zа-я]/g, "").replace(/^0+/, "");
const want = String(process.env.NOS || "").split(",").map((x) => x.trim()).filter(Boolean);
const all = (await db.collection("ncr").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
if (want[0] === "*LSR") {
  const L = all.filter((i) => i.kaynak === "LSR");
  console.log("TOPLAM", L.length);
  for (const i of L) console.log("LSR", `${i.id}|${i.disNo || ""}|${i.disTarih || ""}|${i.satir || 0}|${i.durum}|${i.no || ""}`);
  process.exit(0);
}
for (const w of want) {
  const hit = all.filter((i) => i.disNo && (nk(i.disNo) === nk(w) || String(i.disNo).trim() === w));
  console.log("ARA", w, "=>", hit.length ? hit.map((i) => `${i.id}|${i.disNo}|${i.disTarih}|${i.durum}|${i.no || ""}|k=${(i.kapanisFoto || []).length}|akt=${(i.kapanisFoto || []).filter((p) => /^lsr\d+a\d+$/.test(String(p.id))).length}|f=${(i.fotolar || []).length}`).join(" ; ") : "YOK");
}
