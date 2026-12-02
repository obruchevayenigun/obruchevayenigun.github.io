// Postadan gelen LSR "Акт-предписание" PDF'lerini (gelen/ koleksiyonu) işler ve uygulamaya kayıt olarak ekler.
// Bilgisayardaki Outlook programı PDF'i gelen/{id} + gelen/{id}/p/{k} parçaları olarak yükler.
// Güvenlik: depo herkese açık; bu betik içerik (metin, isim) loglamaz, yalnızca sayılar yazar.
import admin from "firebase-admin";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const MODE = process.argv[2] || "isle"; // "say" → yalnız bekleyen sayısını yazar

const bekleyen = (await db.collection("gelen").where("durum", "==", "yeni").get()).docs;
if (MODE === "say") { console.log(bekleyen.length); process.exit(0); }
console.log("Bekleyen:", bekleyen.length);

const firms = (await db.collection("firmalar").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const TRL = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "c", ш: "s", щ: "s", ы: "i", э: "e", ю: "u", я: "a", y: "i", x: "h", w: "v" };
const fk = (s) => String(s || "").toLowerCase().replace(/ооо|зао|llc|«|»|"/g, "").split("").map((c) => TRL[c] ?? c).join("").replace(/[^a-z0-9]/g, "").replace(/(.)\1+/g, "$1");
const findFirm = (ad) => {
  if (ad === "Енигюн") return firms.find((f) => f.bizim) || null;
  const k = fk(ad);
  return firms.find((f) => { const x = fk(f.ad); return x === k || (x.length > 3 && k.length > 3 && (x.includes(k) || k.includes(x))); }) || null;
};

// Metinden firma / kategori / önem tahmini
function tahmin(t) {
  const s = t.toLowerCase();
  const ks = s.match(/[кk]\s*([12])\s*[,.]?\s*[сc](?:ек\w*\.?)?\s*([1-6])/i) || s.match(/корп\w*\.?\s*([12])\s*,?\s*сек\w*\.?\s*([1-6])/i);
  if (/эом|\bсс\b|электр|кабел|освещ|щит|заземл|слаботоч/.test(s)) return { firma: "3М Групп", kategori: "Elektrik / Mekanik" };
  if (/\bов\b|\bвк\b|вентиляц|отоплен|водопровод|канализ|трубопровод|сантех|дымоудал|воздуховод/.test(s)) return { firma: "Солид", kategori: "Elektrik / Mekanik" };
  if (/штукатур|шпакл|окраск|покраск|отделк|стяжк/.test(s)) {
    let firma = "Енигюн";
    if (ks) firma = ks[1] === "1" ? (ks[2] === "1" ? "Реставратор" : "Старстрой") : (ks[2] === "1" ? "Технограф" : "Старстрой");
    return { firma, kategori: "Cephe / İnce iş" };
  }
  if (/изоляц|кровл|гидроизол|пароизол|теплоизол/.test(s)) return { firma: "Енигюн", kategori: "İzolasyon" };
  if (/бетон|арматур|опалуб|монолит|защитн\w* сло/.test(s)) return { firma: "Енигюн", kategori: "Betonarme / Beton" };
  if (/кладк|газобетон|кирпич|перегород/.test(s)) return { firma: "Енигюн", kategori: "Duvar / Kladka" };
  if (/охран\w* труда|сиз|каск|страхов|огражден|пожар|леса|подмост/.test(s)) return { firma: "Енигюн", kategori: "İSG (iş güvenliği)", onem: "Yüksek" };
  return { firma: "Енигюн", kategori: "Diğer" };
}
function blokOf(t) {
  const s = t.replace(/\s+/g, " ");
  let m = s.match(/[КK](?:орп\w*\.?)?\s*([12])\s*[,.]?\s*[СC](?:ек\w*\.?)?\s*(\d(?:[\d.,\-]*\d)?)/);
  if (m) return `К${m[1]} С${m[2]}`;
  if (/паркинг|автостоянк|стилобат/i.test(s)) return "Паркинг";
  m = s.match(/корп\w*\.?\s*([12])/i); return m ? "К" + m[1] : "";
}
const title = (s) => {
  s = s.replace(/\s+/g, " ").trim();
  const m = s.match(/выявлен[оы]?\s*:?\s*(.+)/i);
  let t = m && m[1].length > 15 ? m[1] : s;
  t = t.replace(/^\d+\.\s*/, "");
  return t.length > 100 ? t.slice(0, 95).replace(/\s\S*$/, "") + "…" : t;
};

let ok = 0, err = 0;
for (const g of bekleyen) {
  const meta = g.data();
  const dir = mkdtempSync(join(tmpdir(), "lsr-"));
  try {
    const parts = (await g.ref.collection("p").get()).docs.sort((a, b) => +a.id - +b.id);
    if (parts.length < (meta.n || 1)) { // parçalar henüz tamamlanmadı
      if (Date.now() - (meta.t?.toMillis?.() || Date.parse(meta.t) || 0) > 6 * 3600e3) await g.ref.update({ durum: "hata", hata: "eksik parça" });
      continue;
    }
    const pdf = join(dir, "a.pdf");
    writeFileSync(pdf, Buffer.from(parts.map((p) => p.data().d).join(""), "base64"));
    const r = JSON.parse(execFileSync("python3", [join(here, "lsr_isle.py"), pdf, join(dir, "img"), String(meta.ad || "") + " " + String(meta.konu || "")], { maxBuffer: 64e6 }).toString());

    // Aynı предписание zaten varsa ekleme
    if (r.disNo) {
      const dup = await db.collection("ncr").where("disNo", "==", r.disNo).where("disTarih", "==", r.disTarih).limit(1).get();
      if (!dup.empty) { await g.ref.update({ durum: "zaten", ncrId: dup.docs[0].id }); for (const p of parts) await p.ref.delete(); ok++; continue; }
    }
    const txt = `${r.aciklama} ${r.onlem}`;
    const tm = tahmin(txt);
    const firm = findFirm(tm.firma) || findFirm("Енигюн");
    const id = "lsrm-" + g.id;
    const ref = db.collection("ncr").doc(id);

    // Sayfaları fotoğraf olarak yaz (tam boy + küçük resim)
    const fotolar = [];
    let i = 0;
    for (const p of r.pages) {
      i++;
      const fid = `lsrm${g.id.slice(0, 8)}p${i}`;
      const big = execFileSync("python3", ["-c", `
import sys,io,base64
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB')
def enc(m,q):
    a=im.copy(); a.thumbnail((m,m)); b=io.BytesIO(); a.save(b,'JPEG',quality=q,optimize=True); return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
d=enc(1500,62)
if len(d)>880000: d=enc(1200,50)
print(d); print(enc(240,45))`, p], { maxBuffer: 64e6 }).toString().trim().split("\n");
      await ref.collection("foto").doc(fid).set({ d: big[0], tur: "tespit", t: r.disTarih || "" });
      fotolar.push({ id: fid, th: big[1] });
    }
    const now = new Date().toISOString();
    const acilis = r.disTarih ? r.disTarih + "T09:00:00.000Z" : now;
    await db.runTransaction(async (tx) => {
      const cnt = db.doc("config/counter"); const c = await tx.get(cnt);
      const n = (c.exists ? c.data().n : 0) + 1;
      tx.set(cnt, { n });
      tx.set(ref, {
        no: n, kaynak: "LSR", disNo: r.disNo || "", disTarih: r.disTarih || "", disTur: "", posta: true,
        baslik: title(r.aciklama || meta.ad || "Предписание ЛСР"), aciklama: r.aciklama || "", normatif: r.normatif || "", onlem: r.onlem || "",
        blok: blokOf(r.aciklama || ""), kat: "", aks: "", kategori: tm.kategori, onem: tm.onem || "Orta",
        firmaId: firm?.id || "", firmaAd: firm?.ad || "", termin: r.termin || r.disTarih || "",
        durum: "acik", acan: "posta", acanAd: "ЛСР (почта)", acilis,
        fotolar, kapanisFoto: [], gecmis: [{ t: acilis, k: "open", u: "ЛСР (почта)" }], guncelleme: now,
        bild: { say: 0, gec: "" },
      });
    });
    await g.ref.update({ durum: "islendi", ncrId: id });
    for (const p of parts) await p.ref.delete();
    ok++;
  } catch (e) {
    err++;
    console.log("Hata:", e?.message?.slice(0, 120) || "?");
    await g.ref.update({ durum: "hata", hata: String(e?.message || e).slice(0, 300) }).catch(() => {});
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(`İşlendi: ${ok}, hata: ${err}`);
