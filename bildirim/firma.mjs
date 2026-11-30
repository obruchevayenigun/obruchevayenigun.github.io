// Firma ekler / "bizim firma" işaretler (GitHub'da elle çalıştırılır)
import admin from "firebase-admin";
const raw = process.env.FIREBASE_SA || "", ad = (process.env.FIRMA || "").trim(), bizim = process.env.BIZIM === "evet";
if (!raw.trim().startsWith("{") || !ad) { console.log("FIREBASE_SA ya da firma adı yok"); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const db = admin.firestore();
const all = (await db.collection("firmalar").get()).docs;
const same = all.find((d) => (d.data().ad || "").trim().toLocaleLowerCase() === ad.toLocaleLowerCase());
if (same) { await same.ref.update({ aktif: true, ...(bizim ? { bizim: true } : {}) }); console.log("Var olan firma güncellendi:", ad, same.id); }
else { const r = await db.collection("firmalar").add({ ad, aktif: true, bizim }); console.log("Firma eklendi:", ad, r.id); }
