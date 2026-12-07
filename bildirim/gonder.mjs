// Saha Uygunsuzluk — bildirim gönderici (GitHub Actions'ta 5 dakikada bir çalışır)
// Yeni olayları bulur, ilgili kişilerin telefonlarına bildirim yollar.
// Hangi olayın bildirildiğini kaydın kendisinde (bild alanı) tutar; böylece aynı bildirim iki kez gitmez,
// internetsiz açılıp sonradan gönderilen kayıtlar da kaçmaz.
import admin from "firebase-admin";

const raw = process.env.FIREBASE_SA || "";
if (!raw.trim().startsWith("{")) { console.log("FIREBASE_SA anahtarı yok; bildirim gönderilmedi."); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const db = admin.firestore();
const fcm = admin.messaging();
const FV = admin.firestore.FieldValue;
const LINK = "https://obruchevayenigun.github.io/";
const ICON = LINK + "icons/icon-192.png";

const now = new Date();
const today = now.toISOString().slice(0, 10);
const since = new Date(now.getTime() - 3 * 24 * 3600e3).toISOString(); // son 3 günde güncellenenler

const T = {
  tr: {
    new: (n) => [`Yeni uygunsuzluk ${n.noS}`, `${n.baslik}${n.termin ? " · Termin " + fmt(n.termin) : ""}`],
    fix: (n) => [`Kontrol bekliyor ${n.noS}`, `${n.firmaAd || "Taşeron"} düzelttiğini bildirdi: ${n.baslik}`],
    close: (n) => [`Kapatıldı ${n.noS}`, n.baslik],
    reject: (n, x) => [`Reddedildi, tekrar açık ${n.noS}`, x || n.baslik],
    late: (n) => [`Termin geçti ${n.noS}`, `${n.baslik} · Termin ${fmt(n.termin)}`],
    lsrAkt: (n) => [`ЛСР kontrolüne akt ${n.noS}`, `Предписание № ${n.disNo || "—"}: ${n.baslik}`],
    reg: (u) => ["Yeni kayıt başvurusu", `${[u.ad || u.email, u.firmaAd, u.rol === "sef" ? "şef/mühendis" : "taşeron"].filter(Boolean).join(" · ")} — onay bekliyor`],
  },
  ru: {
    new: (n) => [`Новое несоответствие ${n.noS}`, `${n.baslik}${n.termin ? " · Срок " + fmt(n.termin) : ""}`],
    fix: (n) => [`На проверке ${n.noS}`, `${n.firmaAd || "Подрядчик"} сообщает об устранении: ${n.baslik}`],
    close: (n) => [`Закрыто ${n.noS}`, n.baslik],
    reject: (n, x) => [`Отклонено, снова открыто ${n.noS}`, x || n.baslik],
    late: (n) => [`Срок истёк ${n.noS}`, `${n.baslik} · Срок ${fmt(n.termin)}`],
    lsrAkt: (n) => [`Акт об устранении на проверку ${n.noS}`, `Предписание № ${n.disNo || "—"}: ${n.baslik}`],
    reg: (u) => ["Новая заявка на регистрацию", `${[u.ad || u.email, u.firmaAd, u.rol === "sef" ? "ИТР" : "подрядчик"].filter(Boolean).join(" · ")} — ждёт одобрения`],
  },
};
function fmt(d) { return d ? String(d).slice(0, 10).split("-").reverse().join(".") : ""; }

const usersSnap = await db.collection("users").get();
const users = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
const firms = Object.fromEntries((await db.collection("firmalar").get()).docs.map((d) => [d.id, d.data().ad]));
const active = users.filter((u) => u.aktif !== false);
const firmUsers = (fid) => active.filter((u) => u.rol === "taseron" && u.firmaId && u.firmaId === fid);
const admins = active.filter((u) => u.rol === "admin");
const lsrUsers = active.filter((u) => u.rol === "lsr");
const byId = (id) => active.filter((u) => u.id === id);
const uniq = (arr) => [...new Map(arr.map((u) => [u.id, u])).values()];

const out = []; // { to:[users], kind, args, ncrId }
const marks = []; // [ref, data]

// 1) Kayıtlar: yeni / düzeltildi / kapatıldı / reddedildi
const ncrSnap = await db.collection("ncr").where("guncelleme", ">", since).get();
for (const d of ncrSnap.docs) {
  const n = { id: d.id, ...d.data() };
  n.noS = n.no ? "UY-" + String(n.no).padStart(3, "0") : "";
  const g = n.gecmis || [];
  const from = n.bild?.say ?? 0;
  if (from >= g.length) continue;
  // Numara henüz verilmediyse (internetsiz açılmış) biraz bekle; 1 saatten eskiyse numarasız da bildir
  const fresh = Date.now() - new Date(n.acilis || 0).getTime() < 3600e3;
  if (!n.no && fresh && g.slice(from).some((h) => h.k === "open")) continue;
  for (let i = from; i < g.length; i++) {
    const h = g[i];
    if (h.k === "open") out.push({ to: uniq([...firmUsers(n.firmaId), ...(n.posta ? admins : [])]), kind: "new", args: [n], ncrId: n.id });
    else if (h.k === "fix") out.push({ to: uniq([...byId(n.acan), ...admins]), kind: "fix", args: [n], ncrId: n.id });
    else if (h.k === "close") out.push({ to: uniq([...firmUsers(n.firmaId), ...(n.kaynak === "LSR" ? admins : [])]), kind: "close", args: [n], ncrId: n.id });
    else if ((h.k === "status" && h.d === "acik") || h.k === "reject") out.push({ to: uniq([...firmUsers(n.firmaId), ...(n.kaynak === "LSR" && /^Технадзор ЛСР/.test(h.n || "") ? admins : [])]), kind: "reject", args: [n, h.n], ncrId: n.id });
    else if (h.k === "status" && h.d === "kontrol" && n.kaynak === "LSR" && /^Акт/.test(h.n || "")) out.push({ to: lsrUsers, kind: "lsrAkt", args: [n], ncrId: n.id });
  }
  marks.push([d.ref, { "bild.say": g.length }]);
}

// 2) Kayıt başvuruları → adminlere
for (const u of users) {
  if (u.basvuru && u.aktif === false && !u.bildirildi) {
    out.push({ to: admins, kind: "reg", args: [{ ...u, firmaAd: firms[u.firmaId] }] });
    marks.push([db.doc("users/" + u.id), { bildirildi: true }]);
  }
}

// 3) Termin geçenler (her kayıt için bir kez)
const openSnap = await db.collection("ncr").where("durum", "in", ["acik", "kismen", "kontrol"]).get();
for (const d of openSnap.docs) {
  const n = { id: d.id, ...d.data() };
  if (!n.termin || n.termin >= today || n.bild?.gec === n.termin) continue;
  n.noS = n.no ? "UY-" + String(n.no).padStart(3, "0") : "";
  out.push({ to: uniq([...firmUsers(n.firmaId), ...byId(n.acan)]), kind: "late", args: [n], ncrId: n.id });
  marks.push([d.ref, { "bild.gec": n.termin }]);
}

// Gönder
let sent = 0, failed = 0;
const dead = new Map(); // userId -> [token]
for (const m of out) {
  for (const u of m.to) {
    const tokens = (u.fcm || []).filter(Boolean);
    if (!tokens.length) continue;
    const lg = u.dil === "tr" || u.dil === "ru" ? u.dil : u.rol === "taseron" || u.rol === "lsr" ? "ru" : "tr";
    const [title, body] = T[lg][m.kind](...m.args);
    const res = await fcm.sendEachForMulticast({
      tokens,
      notification: { title, body: String(body || "").slice(0, 240) },
      data: { ncr: m.ncrId || "", tur: m.kind },
      android: { priority: "high", notification: { channelId: "default", sound: "default", tag: m.ncrId || m.kind } },
      webpush: { notification: { icon: ICON, badge: ICON }, fcmOptions: { link: LINK } },
    });
    res.responses.forEach((r, i) => {
      if (r.success) sent++;
      else {
        failed++;
        const c = r.error?.code || "";
        if (c.includes("registration-token-not-registered") || c.includes("invalid-registration-token") || c.includes("invalid-argument")) {
          dead.set(u.id, [...(dead.get(u.id) || []), tokens[i]]);
        }
      }
    });
  }
}
for (const [uid, toks] of dead) await db.doc("users/" + uid).update({ fcm: FV.arrayRemove(...toks) }).catch(() => {});
for (const [ref, data] of marks) await ref.update(data).catch((e) => console.warn("işaret", ref.path, e.message));

console.log(`Olay: ${out.length}, gönderilen: ${sent}, başarısız: ${failed}, silinen eski cihaz: ${[...dead.values()].flat().length}`);
