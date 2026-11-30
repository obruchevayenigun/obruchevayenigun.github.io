// firestore.rules dosyasını Firebase'e yükler (GitHub'da, dosya değişince otomatik)
import admin from "firebase-admin";
import { readFileSync } from "node:fs";
const raw = process.env.FIREBASE_SA || "";
if (!raw.trim().startsWith("{")) { console.log("FIREBASE_SA yok"); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const src = readFileSync("firestore.rules", "utf8");
const rs = await admin.securityRules().releaseFirestoreRulesetFromSource(src);
console.log("Kurallar yayınlandı:", rs.name);
