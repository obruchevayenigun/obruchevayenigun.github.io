// Veritabanı özet kontrolü: yalnızca sayılar yazdırılır (içerik yok)
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const firms = Object.fromEntries((await db.collection("firmalar").get()).docs.map((d) => [d.id, d.data()]));
console.log("Firmalar:", Object.values(firms).map((f) => f.ad + (f.bizim ? " (bizim)" : "")).join(", "));
const ncr = (await db.collection("ncr").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const lsr = ncr.filter((n) => n.kaynak === "LSR");
console.log(`Toplam kayıt: ${ncr.length}, LSR: ${lsr.length}`);
const c = {};
for (const n of lsr) { const k = `${n.firmaAd || "?"} / ${n.durum}${n.firmaId && firms[n.firmaId] ? "" : " (FİRMA EŞLEŞMEDİ)"}`; c[k] = (c[k] || 0) + 1; }
console.log(c);
const satirlar = new Set(lsr.map((n) => n.satir));
const eksik = []; for (let r = 4; r <= 301; r++) if (!satirlar.has(r)) eksik.push(r);
console.log("Eksik Excel satırları:", eksik.length ? eksik.join(",") : "yok");
let fotoEksik = 0, fotoSay = 0;
for (const n of lsr) {
  const ids = [...(n.fotolar || []), ...(n.kapanisFoto || [])].map((p) => p.id);
  if (!ids.length) continue;
  const fs = await db.collection("ncr").doc(n.id).collection("foto").select().get();
  const have = new Set(fs.docs.map((d) => d.id)); fotoSay += have.size;
  fotoEksik += ids.filter((i) => !have.has(i)).length;
}
console.log(`Tam boy fotoğraf: ${fotoSay}, eksik: ${fotoEksik}`);
const nos = lsr.map((n) => n.no).sort((a, b) => a - b);
console.log(`UY numaraları: ${nos[0]}–${nos[nos.length - 1]}, numarasız: ${lsr.filter((n) => !n.no).length}, tekrar eden: ${nos.length - new Set(nos).size}`);
const cnt = (await db.doc("config/counter").get()).data();
console.log("Sayaç:", cnt?.n);
const fotosuz = lsr.filter((n) => !(n.fotolar || []).length).sort((a, b) => (a.satir || 0) - (b.satir || 0));
console.log(`Fotoğrafsız LSR: ${fotosuz.length}`);
const by = {}; for (const n of fotosuz) { const y = String(n.disTarih || "").slice(0, 4) || "?"; (by[y] ||= []).push(`${n.disNo}(${n.durum === "kapali" ? "K" : "A"})`); }
for (const [y, l] of Object.entries(by)) console.log(y, l.length, l.join(" "));
const gel = (await db.collection("gelen").get()).docs.map((d) => d.data());
const gc = {}; for (const g of gel) gc[g.durum] = (gc[g.durum] || 0) + 1;
console.log("Postadan gelen PDF:", gel.length, JSON.stringify(gc));
const pst = ncr.filter((n) => n.posta);
console.log("Postadan açılan kayıt:", pst.length, pst.map((n) => "UY-" + String(n.no).padStart(3, "0")).join(" "));
const hatalar = gel.filter((g) => g.durum === "hata").map((g) => (g.hata || "").slice(0, 80));
if (hatalar.length) console.log("Hatalar:", hatalar.join(" | "));
const sonra = lsr.filter((n) => !/^lsr-\d+$/.test(n.id));
console.log("İçe aktarma dışı LSR kayıtları:", sonra.length, sonra.map((n) => `${n.disNo}@${n.disTarih}`).join(" "));
const y26 = lsr.filter((n) => String(n.disTarih || "") >= "2026-04-01").map((n) => n.disNo);
console.log("2026-04 sonrası LSR no:", y26.join(" "));
