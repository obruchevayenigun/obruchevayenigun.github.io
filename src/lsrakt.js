// ЛСР formatında "Акт об устранении нарушений правил производства СМР по предписанию № …" (A4 PDF)
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const LSR_VARS = {
  lsrObj: "Многофункциональный жилой комплекс с подземной автостоянкой, расположенный по адресу: ул. Обручева, вл. 30а, район Коньково, Юго-Западный административный округ города Москвы",
  lsrZak: "АО \"Специализированный застройщик \"ЛСР. Недвижимость-М\"",
  lsrSk: "АО \"Специализированный застройщик \"ЛСР. Недвижимость-М\"",
  lsrGp: "ООО «ЕНИГЮН КОНСТРАКШН»",
  lsrSkFio: "В.В. Спивак",
  lsrSkGorev: "Инженер строительного контроля",
};
export const lsrVal = (ayar, k) => (ayar && ayar[k]) || LSR_VARS[k];

// Açıklamayı "1. … 2. …" maddelerine böler
export function splitItems(text) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  const parts = s.split(/(?:^|\s)(?=\d{1,2}\.\s+[А-ЯЁA-Zа-яё])/).map((x) => x.trim()).filter(Boolean);
  const numbered = parts.length > 1 && parts.every((p) => /^\d{1,2}\.\s/.test(p));
  return (numbered ? parts.map((p) => p.replace(/^\d{1,2}\.\s+/, "")) : [s.replace(/^1\.\s+/, "")]).filter(Boolean);
}

function html({ i, ayar, fmt, rows, aktTarih, signer, sig, photos, oncesi = [], mer = "" }) {
  const v = (k) => esc(lsrVal(ayar, k));
  const no = esc(i.disNo || ""), dt = esc(fmt(i.disTarih));
  const img = (src) => (src && src.startsWith("data:image/") ? `<img class="si" src="${esc(src)}" alt="">` : "");
  let h = `<div class="pg la">
  <div class="lh"><b>АКТ</b><br>ОБ УСТРАНЕНИИ НАРУШЕНИЙ ПРАВИЛ ПРОИЗВОДСТВА СМР<br><b>ПО ПРЕДПИСАНИЮ №${no} от ${dt}</b><br>
   <span class="sc">при строительстве объекта «${v("lsrObj")}»</span></div>
  <p><b>Объект: ${v("lsrObj")}</b></p>
  <p>Заказчик:<br><b>${v("lsrZak")}</b></p>
  <p>Строительный контроль:<br><b>${v("lsrSk")}</b></p>
  <p>Генеральный подрядчик<br><b>${v("lsrGp")}</b></p>
  <table class="lt"><thead><tr><th style="width:52%">Нарушение:</th><th>Срок устранения по предписанию</th><th>Дата устранения предписания</th><th>Примечания</th></tr></thead>
  <tbody>${rows.map((r, k) => `<tr><td>${rows.length > 1 ? k + 1 + ". " : ""}${esc(r.text)}</td><td class="c">${esc(fmt(i.termin))}</td><td class="c">${esc(fmt(r.tarih))}</td><td class="c">${esc(r.not)}</td></tr>`).join("")}
  ${mer ? `<tr><td colspan="4"><b>Мероприятие по устранению (по предписанию):</b> ${esc(mer)}</td></tr>` : ""}</tbody></table>
  <p class="mt2">Приложение:<br>Фотофиксация об устранении выявленных недостатков и дефектов${photos.length ? ` (${photos.length} фото)` : ""}${oncesi.length ? " — «до» и «после» устранения" : ""}.</p>
  <p class="mt2">Подписи<br><b>Технический заказчик</b></p>
  <div class="sgr"><div>${v("lsrSk")}<br>${v("lsrSkGorev")}</div><div class="sl"></div><div class="fio">${v("lsrSkFio")}</div></div>
  <p class="mt2"><b>Генеральный подрядчик</b></p>
  <div class="sgr"><div>${v("lsrGp")}<br>${esc(signer.gorev || "")}</div><div class="sl">${img(sig)}</div><div class="fio">${esc(signer.fio || "")}</div></div>
  <div class="ad">${esc(fmt(aktTarih))}</div>
  </div>`;
  const cap = `Предписание №${no} от ${dt}`;
  if (oncesi.length) {
    // önce / sonra: solda предписание sayfası, sağda düzeltilmiş hâl; sayfa başına 2 satır
    const n = Math.max(oncesi.length, photos.length);
    for (let k = 0; k < n; k += 2) {
      h += `<div class="pg la ph2 ba"><div class="phh">Фотофиксация · ${cap}</div><div class="bah"><span>До устранения (из предписания)</span><span>После устранения</span></div>
        ${[k, k + 1].filter((j) => j < n).map((j) => `<div class="bar"><figure>${oncesi[j] ? `<img src="${esc(oncesi[j])}" alt="">` : ""}</figure><figure>${photos[j] ? `<img src="${esc(photos[j])}" alt=""><figcaption>Фото ${j + 1}</figcaption>` : ""}</figure></div>`).join("")}</div>`;
    }
  } else {
    for (let k = 0; k < photos.length; k += 2) {
      h += `<div class="pg la ph2"><div class="phh">Фотофиксация об устранении · ${cap}</div>
        ${photos.slice(k, k + 2).map((p, j) => `<figure><img src="${esc(p)}" alt=""><figcaption>Фото ${k + j + 1}</figcaption></figure>`).join("")}</div>`;
    }
  }
  return h;
}

export async function makeLsrAkt(ctx) {
  const box = document.getElementById("akt");
  box.innerHTML = html(ctx);
  await Promise.all([...box.querySelectorAll("img")].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  const p1 = box.querySelector(".pg");
  for (let fs = 13; p1 && p1.scrollHeight > p1.clientHeight && fs >= 10; fs -= 0.5) p1.style.fontSize = fs + "px";
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let n = 0;
  try {
    for (const pg of box.querySelectorAll(".pg")) {
      const c = await html2canvas(pg, { scale: 2, backgroundColor: "#ffffff", logging: false });
      if (n++) pdf.addPage();
      pdf.addImage(c.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, 210, 297);
    }
  } finally { box.innerHTML = ""; }
  return pdf.output("datauristring").split(",")[1];
}

// Sayfa görüntülerinden (taranmış akt) A4 PDF
export async function imagesToPdf(list) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let n = 0;
  for (const src of list) {
    const im = await new Promise((r) => { const x = new Image(); x.onload = () => r(x); x.onerror = () => r(null); x.src = src; });
    if (!im) continue;
    const land = im.width > im.height, W = land ? 297 : 210, H = land ? 210 : 297;
    if (n++) pdf.addPage("a4", land ? "l" : "p"); else if (land) { pdf.deletePage(1); pdf.addPage("a4", "l"); }
    const k = Math.min(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
    pdf.addImage(src, "JPEG", (W - w) / 2, (H - h) / 2, w, h);
  }
  return pdf.output("datauristring").split(",")[1];
}
