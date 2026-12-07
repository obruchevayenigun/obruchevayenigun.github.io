// Сводка по разделам РД: yalnızca sayılar (JSON)
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const today = new Date().toISOString().slice(0, 10);
function rdOf(i) {
  if (i.rd) return i.rd;
  const c = i.kategori || "", tx = [i.baslik, i.aciklama].join(" ");
  if (/ЭОМ|электр|кабел|освещ|слаботоч|АПС|\bСС\b|щит|розет|заземл|УЭРВ/i.test(tx)) return "el";
  if (c === "Elektrik / Mekanik" || /\bОВ\b|\bВК\b|трубопров|вентиляц|отоплен|канализ|водопровод|ИТП|насос|лифт|мусоропровод/i.test(tx)) return "ovk";
  if (/^(Betonarme|Donatı|Kalıp|Kalite)/.test(c)) return "kj";
  if (c === "Duvar / Kladka" || c === "İzolasyon" || c === "Cephe / İnce iş" || /кладк|газоблок|кровл|гидроизол|фасад|отделк|штукатур|окраск|плитк|стяжк|шпатл/i.test(tx)) return "ar";
  if (/бетон|арматур|опалуб|монолит|металлоконстр/i.test(tx)) return "kj";
  return "pr";
}
const firms = Object.fromEntries((await db.collection("firmalar").get()).docs.map((d) => [d.id, d.data().ad]));
const items = (await db.collection("ncr").get()).docs.map((d) => d.data());
const out = {}; const add = (k, f, i) => { const o = ((out[k] ||= {})[f] ||= { t: 0, k: 0, c: 0, a: 0, l: 0 }); o.t++; if (i.durum === "kapali") o.k++; else { if (i.durum === "kontrol") o.c++; else o.a++; if (i.termin && i.termin < today) o.l++; } };
for (const i of items) { const k = rdOf(i), f = firms[i.firmaId] || i.firmaAd || "-"; add(k, "_", i); add(k, f, i); }
console.log("RDJSON " + JSON.stringify({ today, out }).replace(/\{/g, "<").replace(/\}/g, ">"));
