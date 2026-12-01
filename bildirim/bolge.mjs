// Kayıtlara elle bölge atar: ATAMA = {"ncrId":"bolgeKodu", ...}
import admin from "firebase-admin";
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const m = JSON.parse(process.env.ATAMA || "{}");
for (const [id, b] of Object.entries(m)) {
  const ref = db.doc("ncr/" + id);
  if (!(await ref.get()).exists) { console.log("yok:", id); continue; }
  await ref.update(typeof b === "string" ? { bolge: b } : b); console.log(id, "→", JSON.stringify(b));
}
