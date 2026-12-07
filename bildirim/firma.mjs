// Eksik firmaları ekler: FIRMALAR = "Ad1,Ad2"
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const have = new Set((await db.collection("firmalar").get()).docs.map((d) => String(d.data().ad || "").trim().toLowerCase()));
for (const ad of String(process.env.FIRMALAR || "").split(",").map((x) => x.trim()).filter(Boolean)) {
  if (have.has(ad.toLowerCase())) { console.log("var:", ad); continue; }
  await db.collection("firmalar").add({ ad, aktif: true }); console.log("eklendi:", ad);
}
