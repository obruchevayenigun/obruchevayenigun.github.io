// Rusça / Türkçe uygunsuzluk tutanağı (A4 PDF)
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { KAT_RU, SEV_RU, DUR } from "./i18n.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const L = {
  ru: { t: "АКТ (ПРЕДПИСАНИЕ)<br>О ВЫЯВЛЕННОМ НЕСООТВЕТСТВИИ", no: "№", obj: "Объект", cust: "Заказчик", firm: "Генподрядчик", loc: "Место (корпус / этаж / ось)", cat: "Вид работ / категория", sev: "Степень значимости", resp: "Ответственная организация", st: "Статус", desc: "Описание несоответствия", norm: "Нарушены требования нормативных документов", onlem: "Предписывается выполнить следующие мероприятия", req: "Требуется устранить несоответствие и письменно уведомить генподрядчика в срок до:", iss: "Выдал", rec: "Получил (представитель подрядчика)", fio: "ФИО, должность", sign: "Подпись", sd: "Дата", photos: "Фототаблица к акту", before: "Фото", after: "После устранения", close: "Отметка об устранении", cd: "Дата устранения", note: "Примечание", page: "Лист", oblig: "Предписание обязательно к исполнению. Работы на данном участке до устранения несоответствия не принимаются.",
    sv: SEV_RU, du: DUR.ru, cat_: (c) => KAT_RU[c] || c },
  tr: { t: "UYGUNSUZLUK TESPİT TUTANAĞI", no: "No", obj: "Proje / obje", cust: "İşveren", firm: "Ana yüklenici", loc: "Yer (blok / kat / aks)", cat: "İş kalemi / kategori", sev: "Önem derecesi", resp: "Sorumlu firma / ekip", st: "Durum", desc: "Uygunsuzluğun tanımı", norm: "İhlal edilen normatif belgeler", onlem: "Yapılması gereken önlemler", req: "Uygunsuzluğun giderilip ana yükleniciye yazılı bildirilmesi gereken son tarih:", iss: "Düzenleyen", rec: "Tebliğ alan (taşeron temsilcisi)", fio: "Ad soyad, görev", sign: "İmza", sd: "Tarih", photos: "Tutanak fotoğraf eki", before: "Fotoğraf", after: "Düzeltme sonrası", close: "Kapanış kaydı", cd: "Kapanış tarihi", note: "Not", page: "Sayfa", oblig: "Bu tutanağın gereğinin yapılması zorunludur. Uygunsuzluk giderilmeden ilgili bölgedeki iş kabul edilmez.",
    sv: {}, du: DUR.tr, cat_: (c) => c },
};

function html({ i, lg, ayar, profile, photos, noStr, yer, fmt, sig }) {
  const T = L[lg], d = fmt(i.acilis), S = sig || {};
  const lines = (n) => Array.from({ length: n }, () => '<span class="wl"></span>').join("");
  const img = (src) => (src && src.startsWith("data:image/") ? `<img src="${esc(src)}" alt="">` : "");
  const ph = (photos.f || []).filter(Boolean), kp = (photos.k || []).filter(Boolean);
  const hd = `<div class="hd"><div><b>${esc(ayar.firma || "")}</b><br>${esc(ayar.proje || "")}</div><div style="text-align:right">${T.no} ${esc(noStr)}<br>${esc(d)}</div></div>`;
  const ft = (n) => `<div class="ft"><span>${esc(noStr)}</span><span>${T.page} ${n}</span></div>`;
  const row = (k, v) => `<tr><td>${k}</td><td>${esc(v || "—")}</td></tr>`;
  const closed = i.durum === "kapali";
  let h = `<div class="pg">${hd}<h1>${T.t}</h1><div class="no">${T.no} ${esc(noStr)} · ${esc(d)}</div>
   <table>${row(T.obj, ayar.proje)}${row(T.cust, ayar.isveren)}${row(T.firm, ayar.firma)}${row(T.loc, yer)}${row(T.cat, T.cat_(i.kategori))}
   ${row(T.sev, T.sv[i.onem] || i.onem)}${row(T.resp, i.firmaAd)}${row(T.st, T.du[i.durum])}</table>
   <div><div class="lbl">${T.desc}</div><div class="box"><b>${esc(i.baslik)}</b>${i.aciklama ? "\n" + esc(i.aciklama) : ""}</div></div>
   <div><div class="lbl">${T.norm}</div><div class="box sm">${i.normatif ? esc(i.normatif) : lines(2)}</div></div>
   <div><div class="lbl">${T.onlem}</div><div class="box sm">${i.onlem ? esc(i.onlem) : lines(3)}</div></div>
   <div><span class="lbl">${T.req}</span> <b style="font-size:15px">${esc(fmt(i.termin))}</b></div>
   ${ph.length ? `<div class="cap">${T.photos}: ${ph.length}</div>` : ""}
   ${closed ? `<div><div class="lbl">${T.close}</div><div class="box" style="min-height:50px">${T.cd}: ${esc(fmt(i.kapanis))}${i.kapanisNot ? "\n" + T.note + ": " + esc(i.kapanisNot) : ""}</div></div>` : ""}
   <div style="font-size:12px">${T.oblig}</div>
   <div class="sig"><div><div class="lbl">${T.iss}</div><div class="ln">${esc([profile.ad, profile.gorev].filter(Boolean).join(", "))}</div><div class="cap">${T.fio}</div><div class="ln sg">${img(S.iss)}</div><div class="cap">${T.sign}</div><div class="ln">${S.iss ? esc(fmt(S.issDate)) : ""}</div><div class="cap">${T.sd}</div></div>
   <div><div class="lbl">${T.rec}</div><div class="ln">${esc(S.rec ? S.recName || "" : "")}</div><div class="cap">${T.fio}</div><div class="ln sg">${img(S.rec)}</div><div class="cap">${T.sign}</div><div class="ln">${S.rec ? esc(fmt(S.date)) : ""}</div><div class="cap">${T.sd}</div></div></div>${ft(1)}</div>`;
  if (ph.length || kp.length) {
    const fig = (src, c) => `<figure><img src="${esc(src)}" alt=""><div class="cap">${c}</div></figure>`;
    h += `<div class="pg">${hd}<div class="lbl" style="font-size:15px">${T.photos} ${T.no} ${esc(noStr)}</div>
     <div class="ph">${ph.map((p, k) => fig(p, T.before + " " + (k + 1))).join("")}${kp.map((p, k) => fig(p, T.after + " " + (k + 1))).join("")}</div>
     <div style="flex:1"></div>${ft(2)}</div>`;
  }
  return h;
}

// PDF'i base64 olarak döndürür
export async function makePdf(ctx) {
  const box = document.getElementById("akt");
  box.innerHTML = html(ctx);
  await Promise.all([...box.querySelectorAll("img")].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  // Metin çok uzunsa ilk sayfayı sığdırmak için yazıyı biraz küçült (en az 12px)
  const p1 = box.querySelector(".pg");
  for (let fs = 13; p1 && p1.scrollHeight > p1.clientHeight && fs >= 12; fs -= 0.5) p1.style.fontSize = fs + "px";
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let n = 0;
  try {
    for (const pg of box.querySelectorAll(".pg")) {
      const c = await html2canvas(pg, { scale: 2, backgroundColor: "#ffffff", logging: false });
      if (n++) pdf.addPage();
      pdf.addImage(c.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
    }
  } finally { box.innerHTML = ""; }
  return pdf.output("datauristring").split(",")[1];
}
