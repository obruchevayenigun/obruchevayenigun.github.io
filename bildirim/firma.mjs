// Firmaları siler (kayıt bağlı değilse): FIRMALAR = "Ad1,Ad2"
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const ads = String(process.env.FIRMALAR || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
for (const d of (await db.collection("firmalar").get()).docs) {
  const ad = String(d.data().ad || "").trim();
  if (!ads.includes(ad.toLowerCase())) continue;
  const n = (await db.collection("ncr").where("firmaId", "==", d.id).limit(1).get()).size;
  const u = (await db.collection("users").where("firmaId", "==", d.id).limit(1).get()).size;
  if (n || u) { console.log("bağlı kayıt var, silinmedi:", ad); continue; }
  await d.ref.delete(); console.log("silindi:", ad);
}
