// ЛСР реестрине göre kayıtları kapatır. LISTE: "id~YYYY-MM-DD~aktNo;..."  (yalnızca id / tarih / akt no)
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const dry = process.env.DRY === "evet";
const L = String(process.env.LISTE || "").split(";").map((x) => x.trim()).filter(Boolean);
const fd = (d) => d.split("-").reverse().join(".");
let k = 0, a = 0;
for (const e of L) {
  const [id, dt, akt] = e.split("~");
  const ref = db.doc("ncr/" + id), s = await ref.get();
  if (!s.exists) { console.log("YOK", id); continue; }
  const n = s.data();
  if (n.durum === "kapali") { console.log("ZATEN", id); a++; continue; }
  const t = dt ? new Date(dt + "T12:00:00+03:00").toISOString() : new Date().toISOString();
  const not = `ЛСР реестр: устранено${akt ? `, акт № ${akt}` : ""}${dt ? ` от ${fd(dt)}` : ""}`;
  const g = [...(n.gecmis || []), { t, k: "close", u: "ЛСР", n: not }];
  if (!dry) await ref.update({ durum: "kapali", kapanis: t, kapanisNot: not, gecmis: g, guncelleme: new Date().toISOString(), "bild.say": g.length });
  console.log(dry ? "KAPANACAK" : "KAPANDI", id, n.durum, "->", "kapali"); k++;
}
console.log("SONUC kapatilan", k, "zaten", a, dry ? "(deneme)" : "");
