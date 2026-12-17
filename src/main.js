// Saha Uygunsuzluk — ana uygulama
import { initializeApp } from "firebase/app";
import {
  initializeAuth, indexedDBLocalPersistence, inMemoryPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail,
} from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  doc, collection, query, where, onSnapshot, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, arrayUnion, arrayRemove,
} from "firebase/firestore";
import * as XLSX from "xlsx";
import { firebaseConfig } from "./firebase-config.js";
import { t, getLang, setLang, KATEGORI, ONEM, DURUMLAR, catN, sevN, durN, rolN } from "./i18n.js";
import { pickPhotos, saveAndShare, onBackButton, exitApp, registerSW, showIosHint } from "./native.js";
registerSW();
import { translate, cachedTr, isAutoTr, setAutoTr } from "./translate.js";
import { enablePush, pushStatus } from "./push.js";
import { makePdf } from "./pdf.js";
import { makeLsrAkt, splitItems, LSR_VARS, lsrVal, imagesToPdf } from "./lsrakt.js";

/* ---------- yardımcılar ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DUR_RU = { acik: "Не устранено", kontrol: "На проверке", kapali: "Устранено" };
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join(".") : "—");
const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString(getLang() === "ru" ? "ru-RU" : "tr-TR", { dateStyle: "short", timeStyle: "short" }) : "—");
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const toast = (m) => { const el = $("#toast"); el.textContent = m; el.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => (el.style.display = "none"), 3000); };
const noStr = (i) => (i.no ? "UY-" + String(i.no).padStart(3, "0") : t("noPending"));
const yer = (i, lg) => [i.blok, i.kat ? (/^отм/i.test(i.kat) ? i.kat : i.kat + t("katSuf", null, lg)) : "", i.aks].filter(Boolean).join(" · ") || t("yerYok", null, lg);
const isLate = (i) => i.durum !== "kapali" && i.termin && i.termin < today();
const authErr = (e) => {
  const c = e?.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return t("errLogin");
  if (c.includes("email-already-in-use")) return t("errEmailUsed");
  if (c.includes("weak-password")) return t("errWeak");
  if (c.includes("invalid-email")) return t("errEmail");
  if (c.includes("network")) return t("errNet");
  if (c.includes("too-many-requests")) return t("errMany");
  return t("errGeneric") + " (" + c + ")";
};
// Belge yazarken: internet yoksa beklemeden devam et (Firestore sonra gönderir)
const commitSoft = (p) => {
  p.catch((e) => toast(t("syncErr") + " (" + (e?.code || "?") + ")"));
  if (!navigator.onLine) return Promise.resolve();
  return Promise.race([p, new Promise((r) => setTimeout(r, 6000))]);
};

/* ---------- otomatik çeviri ---------- */
let trTimer = null;
function refreshAfterTr() {
  clearTimeout(trTimer);
  trTimer = setTimeout(() => {
    renderList();
    const a = document.activeElement;
    const typing = a && /INPUT|TEXTAREA/.test(a.tagName) && a.closest("#sheet");
    if (sheetOpen("det") && !D.mode && !typing) renderDet();
  }, 200);
}
// Metni seçili dilde göster: önbellekte çeviri varsa onu, yoksa orijinali (ve arkada çevir)
function tr(text) {
  if (!text || !isAutoTr() || D.orig) return text;
  const lg = getLang(), c = cachedTr(text, lg);
  if (c !== undefined) { if (c !== text) trUsed = true; return c; }
  translate(text, lg).then((r) => { if (r != null && r !== text) refreshAfterTr(); });
  return text;
}
let trUsed = false;
async function trNow(text, lg) {
  if (!text || !isAutoTr()) return text;
  const r = await Promise.race([translate(text, lg), new Promise((res) => setTimeout(() => res(null), 6000))]);
  return r ?? text;
}

/* ---------- fotoğraf sıkıştırma ---------- */
function shrink(dataUrl, max, q) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const s = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL("image/jpeg", q));
    };
    im.onerror = rej; im.src = dataUrl;
  });
}
async function newPhotos() {
  const raw = await pickPhotos({ header: t("photoHeader"), camera: t("camera"), gallery: t("gallery"), cancel: t("cancel") });
  const out = [];
  for (const r of raw) {
    try {
      let full = await shrink(r, 1280, 0.7);
      if (full.length > 850000) full = await shrink(r, 1024, 0.6);
      out.push({ id: rid(), th: await shrink(r, 320, 0.6), full, isNew: true });
    } catch { toast(t("photoErr")); }
  }
  return out;
}
const fullCache = new Map();
async function fullPhoto(ncrId, p) {
  if (p.full) return p.full;
  if (fullCache.has(p.id)) return fullCache.get(p.id);
  try {
    const s = await getDoc(doc(db, "ncr", ncrId, "foto", p.id));
    if (s.exists()) { fullCache.set(p.id, s.data().d); return s.data().d; }
  } catch {}
  return p.th;
}

/* ---------- Firebase ---------- */
const configured = !String(firebaseConfig.apiKey).startsWith("BURAYA");
let fbApp, auth, db;
if (configured) {
  fbApp = initializeApp(firebaseConfig);
  auth = initializeAuth(fbApp, { persistence: indexedDBLocalPersistence });
  db = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) });
}

/* ---------- durum ---------- */
const S = {
  user: null, profile: null, firms: {}, ayar: {}, items: [], ready: false, users: [],
  filt: "", q: "", ql: "", dk: "", lim: 120, sort: "", cat: "", firm: "", src: "", zone: "", bina: "", online: navigator.onLine, loginMode: "login",
};
let subs = [], profileUnsub = null, mainStarted = "";
const stopSubs = () => { subs.forEach((f) => f()); subs = []; mainStarted = ""; };
const isStaff = () => ["admin", "sef"].includes(S.profile?.rol);
const isAdmin = () => S.profile?.rol === "admin";
const isLsr = () => S.profile?.rol === "lsr";

/* ---------- kabuk ---------- */
const app = $("#app");
app.innerHTML = `<div id="view"></div><div id="sheet" class="sheet" role="dialog" aria-modal="true"></div><div id="sheet2" class="sheet" role="dialog" aria-modal="true"></div>`;
const view = $("#view");
const langToggle = () => `<div class="lang" role="group" aria-label="Dil / Язык">${["tr", "ru"].map((l) => `<button type="button" data-a="lang" data-l="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`).join("")}</div>`;
const offBanner = () => `<div class="offline" id="offline" ${S.online ? "hidden" : ""}>${esc(t("offline"))}</div>`;

function openSheet(html, id = "sheet") { const s = $("#" + id); s.innerHTML = html; s.classList.add("on"); s.scrollTop = 0; }
function closeSheet(id) {
  if (id) { $("#" + id).classList.remove("on"); return; }
  const s2 = $("#sheet2"); if (s2.classList.contains("on")) { s2.classList.remove("on"); return; }
  $("#sheet").classList.remove("on");
}
const sheetOpen = (kind, id = "sheet") => $("#" + id).classList.contains("on") && $("#" + id).dataset.kind === kind;
const bar = (title, right = "") => `<div class="bar"><button type="button" data-a="close">${esc(t("back"))}</button><h2>${esc(title)}</h2>${right || "<span></span>"}</div>`;

/* ---------- giriş / kurulum ekranları ---------- */
function viewSimple(title, body) {
  const words = t("appName").split(" ");
  view.innerHTML = `<div class="authbg"><div class="auth"><div class="authtop">${langToggle()}</div>
    <div class="hero">
      <img class="logo" src="img/logo-beyaz.png" alt="Обручева 30">
      <h1 class="t3d">${words.map((w) => `<span>${esc(w)}</span>`).join("")}</h1>
      <p class="tagline">${esc(t("tagline"))}</p>
    </div>
    <div class="card">${title ? `<h2>${esc(title)}</h2>` : ""}${body}</div>
    ${showIosHint() ? `<div class="ioshint">${esc(t("iosHint"))}</div>` : ""}</div></div>`;
}
function viewConfigMissing() { viewSimple(t("cfgTitle"), `<p>${esc(t("cfgText"))}</p>`); }
function viewLoading() { viewSimple("", `<p class="muted">${esc(t("loading"))}</p>`); }
function viewLogin() {
  const create = S.loginMode === "create";
  viewSimple(create ? t("firstSetup") : t("login"), `
    ${create ? `<p class="muted">${esc(t("firstSetupNote"))}</p><label>${esc(t("adSoyad"))}<input id="lAd" autocomplete="name"></label>` : ""}
    <label>${esc(create ? t("emailReg") : t("email"))}<input id="lEmail" type="email" autocomplete="username" inputmode="email"></label>
    <label>${esc(create ? t("newPass") : t("password"))}<input id="lPass" type="password" autocomplete="${create ? "new-password" : "current-password"}"${create ? ` placeholder="${esc(t("newPassPh"))}"` : ""}></label>
    ${create ? `<p class="passnote">${esc(t("newPassNote"))}</p>` : ""}
    <button class="primary wide" type="button" data-a="${create ? "doCreate" : "doLogin"}">${esc(create ? t("createAcc") : t("login"))}</button>
    <div class="links">${create
      ? `<button type="button" class="link" data-a="mode" data-m="login">${esc(t("haveAcc"))}</button>`
      : `<button type="button" class="link" data-a="forgot">${esc(t("forgot"))}</button><button type="button" class="link" data-a="mode" data-m="create">${esc(t("firstSetup"))}</button>`}</div>`);
}
function viewSetup() {
  viewSimple(t("setupTitle"), `<p>${esc(t("setupText"))}</p>
    <label>${esc(t("adSoyad"))}<input id="sAd" value="${esc(S.pendingName || "")}"></label>
    <label>${esc(t("gorev"))}<input id="sGorev" placeholder="${esc(t("phGorev"))}"></label>
    <button class="primary wide" type="button" data-a="doSetup">${esc(t("setupBtn"))}</button>
    <button type="button" class="link" data-a="logout">${esc(t("logout"))}</button>`);
}
let R_OWN = "";
async function viewRegister() {
  viewLoading();
  let firms = [];
  try { const q = await getDocs(collection(db, "firmalar")); firms = q.docs.map((d) => ({ id: d.id, ...d.data() })).filter((f) => f.aktif !== false).sort((a, b) => (a.ad || "").localeCompare(b.ad || "")); } catch {}
  viewSimple(t("regTitle"), `<p>${esc(t("regText"))}</p>
    <label>${esc(t("adSoyad"))}<input id="rAd" value="${esc(S.pendingName || "")}"></label>
    <label>${esc(t("gorev"))}<input id="rGorev" placeholder="${esc(t("phGorev"))}"></label>
    <label>${esc(t("regRole"))}<select id="rRol"><option value="taseron">${esc(t("regRoleTas"))}</option><option value="sef">${esc(t("regRoleSef"))}</option></select></label>
    <label id="rFirmWrap">${esc(t("firm"))}<select id="rFirma"><option value="">${esc(t("chooseFirm"))}</option>${firms.filter((f) => !f.bizim).map((f) => `<option value="${esc(f.id)}">${esc(f.ad)}</option>`).join("")}</select></label>
    <div id="rOwn" class="note" hidden>${esc(t("firm"))}: <b>${esc(firms.filter((f) => f.bizim).map((f) => f.ad).join(", "))}</b></div>
    ${firms.length ? "" : `<p class="note">${esc(t("regNoFirms"))}</p>`}
    <p class="note">${esc(t("regRoleNote"))}</p>
    <button class="primary wide" type="button" data-a="doRegister">${esc(t("regSend"))}</button>
    <button type="button" class="link" data-a="logout">${esc(t("logout"))}</button>`);
  const own = firms.filter((f) => f.bizim);
  R_OWN = own.length === 1 ? own[0].id : "";
  const sync = () => { const sef = $("#rRol").value === "sef"; $("#rFirmWrap").style.display = sef ? "none" : ""; $("#rOwn").hidden = !(sef && own.length); };
  $("#rRol").addEventListener("change", sync); sync();
}
function viewNoAccess(inactive) {
  viewSimple(t("noAccessTitle"), `<p>${esc(inactive ? t("inactiveText") : t("noAccessText"))}</p><p class="muted">${esc(S.user?.email || "")}</p>
    <button type="button" class="wide" data-a="logout">${esc(t("logout"))}</button>`);
}

/* ---------- ana ekran ---------- */
const firmList = (all) => Object.entries(S.firms).map(([id, f]) => ({ id, ...f })).filter((f) => all || f.aktif !== false).sort((a, b) => (a.ad || "").localeCompare(b.ad || ""));

/* ---------- bölgeler ve sorumlular (Енигюн) ---------- */
const BOLGELER = [
  { k: "k1s1", ad: "К1 С1", sor: "İrfan Seyhan" },
  { k: "k1s26", ad: "К1 С2–6 · кровли / изоляция", sor: "Ferdi Kurt" },
  { k: "park", ad: "Паркинг", sor: "Kadir Kudu" },
  { k: "k2", ad: "К2 С1–5", sor: "Polat" },
  { k: "ppr", ad: "ППР", sor: "Vitaliy" },
  { k: "pto", ad: "ПТО", sor: "" },
  { k: "genel", ad: "Genel / Общее", sor: "" },
];
function zoneOf(i) {
  if (i.bolge) return i.bolge;
  const txt = [i.blok, i.kat, i.aks, i.baslik, i.aciklama].join(" ");
  if (/кровл|изоляц|гидроизол|пароизол|теплоизол|çatı|izolasyon/i.test(txt)) return "k1s26";
  const b = String(i.blok || "");
  if (/паркинг|parking|otopark/i.test(b)) return "park";
  const m = b.match(/[КK]\s*([12])\s*[СC]?\s*(\d)?/);
  if (m && m[1] === "2") return "k2";
  if (m && m[1] === "1" && m[2]) return m[2] === "1" ? "k1s1" : "k1s26";
  if (/паркинг|автостоянк|стилобат|otopark|отм\.?\s*(от\s*)?-\s*\d/i.test(txt)) return "park";
  const m2 = txt.match(/[КK]\s*([12])\s*[СC]\s*(\d)/);
  if (m2) return m2[1] === "2" ? "k2" : m2[2] === "1" ? "k1s1" : "k1s26";
  return "";
}
const BINALAR = [["K1", "К1"], ["K2", "К2"], ["P", "Паркинг"]];
function binaOf(i) {
  if (i.bina) return i.bina;
  const b = String(i.blok || "");
  if (/паркинг|parking|otopark/i.test(b)) return "P";
  const m = b.match(/^\s*[КK]\s*([12])/); if (m) return "K" + m[1];
  const z = zoneOf(i);
  if (z === "park") return "P";
  if (z === "k1s1") return "K1";
  if (z === "k2") return "K2";
  const txt = [i.baslik, i.aciklama].join(" ");
  if (/паркинг|автостоянк|стилобат/i.test(txt)) return "P";
  const m2 = txt.match(/[КK]\s*([12])\s*[СC]\s*\d/) || txt.match(/[Кк]орп\w*\.?\s*№?\s*([12])/);
  if (m2) return "K" + m2[1];
  if (z === "k1s26") return "K1";
  return "";
}
const binaName = (k) => BINALAR.find((b) => b[0] === k)?.[1] || t("binaNone");
const zoneName = (k) => { const z = BOLGELER.find((x) => x.k === k); return z ? [z.ad, z.sor].filter(Boolean).join(" — ") : t("zoneNone"); };
function viewMain() {
  const st = isStaff();
  const nv = (f, ico, label) => `<button type="button" class="snb" data-a="tab" data-f="${f}">${ico}<span>${esc(label)}</span><small data-cnt="${f || "all"}"></small></button>`;
  const h = new Date().getHours();
  const greet = t(h < 12 ? "greetM" : h < 18 ? "greetD" : "greetE");
  const today = new Date().toLocaleDateString(getLang() === "ru" ? "ru-RU" : "tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const who = S.profile.ad || S.user.email;
  view.innerHTML = `${offBanner()}<div class="shell">
  <nav class="snav" aria-label="${esc(t("appName"))}">
    <div class="snhead"><img class="snlogo" src="img/logo-beyaz.png" alt="Обручева 30"><div class="sntag">${esc(t("appName"))}</div></div>
    <div class="snm">
      ${nv("", ICO.grid, t("navPanel"))}
      ${nv("acik", ICO.warn, t("st_acik"))}
      ${nv("kismen", ICO.half, t("st_kismen"))}
      ${nv("kontrol", ICO.ok, t("st_kontrol"))}
      ${nv("gec", ICO.clock, t("st_gec"))}
      ${nv("kapali", ICO.check2, t("st_kapali"))}
      ${nv("fav", ICO.star, t("tabFav"))}
    </div>
    <div class="snm">
      <div class="snsec">${esc(t("navTools"))}</div>
      ${st ? `<button type="button" class="snb" data-a="excel">${ICO.xls}<span>${esc(t("excel"))}</span></button>` : ""}
      ${st || isLsr() ? `<button type="button" class="snb" data-a="listPdf">${ICO.doc}<span>PDF</span></button>` : ""}
      ${isAdmin() ? `<button type="button" class="snb" data-a="admin">${ICO.gear}<span>${esc(t("adminPanel"))}</span></button>` : ""}
      <button type="button" class="snb" data-a="profile">${ICO.user}<span>${esc(t("profile"))}</span></button>
    </div>
    <div class="snuser"><b>${esc(who)}</b><span>${esc(rolN(S.profile.rol))}${S.profile.firmaId && S.firms[S.profile.firmaId] ? " · " + esc(S.firms[S.profile.firmaId].ad) : ""}</span>${langToggle()}</div>
  </nav>
  <div class="wrap wide">
    <div class="phero">
      <div class="phtop"><img class="phlogo" src="img/logo-beyaz.png" alt="Обручева 30">
        <div class="phact">${langToggle()}
          <button type="button" class="hico" data-a="profile" aria-label="${esc(t("profile"))}" title="${esc(t("profile"))}">${ICO.user}</button>
          ${isAdmin() ? `<button type="button" class="hico" data-a="admin" aria-label="${esc(t("adminPanel"))}" title="${esc(t("adminPanel"))}">${ICO.gear}<span class="badge" id="pendBadge" hidden></span></button>` : ""}
        </div></div>
      <div class="phgreet"><div class="phdate">${esc(today)}</div><h1>${esc(greet)}, ${esc(String(who).split(" ")[0])}</h1><div class="sub">${esc(t("appName"))} · ${esc(rolN(S.profile.rol))}</div></div>
      <div class="kpis" id="stats"></div>
    </div>
    <div class="pushban" id="pushBanner" hidden><span>${esc(t("pushAsk"))}</span><button class="primary" type="button" data-a="pushOn">${esc(t("pushOnBtn"))}</button><button type="button" class="link" data-a="pushHide">${esc(t("later"))}</button></div>
    <div class="tbar">
      <label class="qbox">${ICO.search}<input id="q" type="search" placeholder="${esc(t("search2"))}" value="${esc(S.q)}" autocomplete="off" aria-label="${esc(t("search2"))}"></label>
      <button type="button" data-a="filtOpen" id="filtBtn">${ICO.filter}<span>${esc(t("filtre"))}</span></button>
      ${st ? `<button type="button" class="mobx" data-a="excel">${ICO.xls}<span>${esc(t("excel"))}</span></button>` : ""}
      ${st || isLsr() ? `<button type="button" class="mobx" data-a="listPdf" title="${esc(t("listPdfT"))}">${ICO.doc}<span>PDF</span></button>` : ""}
      ${st ? `<button type="button" class="primary" data-a="new">${ICO.plus}<span>${esc(t("newShort"))}</span></button>` : ""}
    </div>
    <div class="chips" id="chips"></div>
    <div class="dash${st ? "" : " solo"}">
      ${st ? `<div class="sidecol"><details class="gozet scard" id="gozet"${gOpen() ? " open" : ""}><summary><span>Сводка по разделам РД</span><b class="chv">▾</b></summary><div id="grp"></div></details><aside class="side" id="side"></aside></div>` : ""}
      <section class="mainc"><div class="lcard"><div class="tabs" id="tabs"></div><div class="sortbar" id="sortbar"></div><div class="list" id="list"></div></div></section>
    </div>
  </div>
  </div>
  ${st ? `<button class="primary fab mob" type="button" data-a="new">${esc(t("newBtn"))}</button>` : ""}`;
  renderList(); drawPushBanner();
  $("#gozet")?.addEventListener("toggle", (e) => { try { localStorage.setItem("uy-goz", e.target.open ? "1" : "0"); } catch {} });
}
const ICO = {
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
  half: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/></svg>',
  check2: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="m9 12 2 2 4-4"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M7 12h10M10 19h4"/></svg>',
  xls: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13l4 5M13 13l-4 5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
};
function renderSelects() {
  const fc = $("#fCat"); if (fc) { fc.innerHTML = `<option value="">${esc(t("allCat"))}</option>` + KATEGORI.map((k) => `<option value="${esc(k)}">${esc(catN(k))}</option>`).join(""); fc.value = S.cat; }
  const fs = $("#fSrc"); if (fs) fs.value = S.src;
  const fb = $("#fBina"); if (fb) fb.value = S.bina;
  const fz = $("#fZone"); if (fz) fz.value = S.zone;
  const ff = $("#fFirm"); if (ff) { ff.innerHTML = `<option value="">${esc(t("allFirm"))}</option>` + firmList().map((f) => `<option value="${esc(f.id)}">${esc(f.ad)}</option>`).join(""); ff.value = S.firm; }
}
function openFilters() {
  const st = isStaff();
  openSheet(`${bar(t("filtre"))}<div class="form">
    <label>${esc(t("cat"))}<select id="fCat"></select></label>
    ${st ? `<label>${esc(t("firm"))}<select id="fFirm"></select></label>` : ""}
    <label>${esc(t("bina"))}<select id="fBina"><option value="">${esc(t("binaAll"))}</option>${BINALAR.map(([k, a]) => `<option value="${k}">${esc(a)}</option>`).join("")}<option value="-">${esc(t("binaNone"))}</option></select></label>
    ${st ? `<label>${esc(t("ozZone"))}<select id="fZone"><option value="">${esc(t("zoneAll"))}</option>${BOLGELER.map((z) => `<option value="${z.k}">${esc(zoneName(z.k))}</option>`).join("")}<option value="-">${esc(t("zoneNone"))}</option></select></label>` : ""}
    <label>${esc(t("kaynak"))}<select id="fSrc"><option value="">${esc(t("srcAll"))}</option><option value="LSR">${esc(t("srcLsr"))}</option><option value="ic">${esc(t("srcIc"))}</option></select></label>
    <div class="pdfrow"><button type="button" data-a="filtClear">${esc(t("filtClear"))}</button><button class="primary" type="button" data-a="close">${esc(t("filtShow"))}</button></div>
  </div>`);
  renderSelects();
}
function renderChips() {
  const el = $("#chips"); if (!el) return;
  const c = [];
  if (S.cat) c.push(["cat", catN(S.cat)]);
  if (S.firm) c.push(["firm", S.firms[S.firm]?.ad || "?"]);
  if (S.bina) c.push(["bina", S.bina === "-" ? t("binaNone") : binaName(S.bina)]);
  if (S.zone) c.push(["zone", S.zone === "-" ? t("zoneNone") : zoneName(S.zone)]);
  if (S.src) c.push(["src", S.src === "LSR" ? t("srcLsr") : t("srcIc")]);
  el.innerHTML = c.map(([k, v]) => `<button type="button" class="chip" data-a="chipX" data-k="${k}">${esc(v)}${ICO.x}</button>`).join("") + (c.length > 1 ? `<button type="button" class="link" data-a="filtClear">${esc(t("filtClear"))}</button>` : "");
  const fbn = $("#filtBtn"); if (fbn) fbn.classList.toggle("on", c.length > 0);
}

const DAY = 864e5;
const lateDays = (i) => (i.termin ? Math.floor((Date.now() - Date.parse(i.termin + "T23:59:59")) / DAY) + 1 : 0);
const lastH = (i) => (i.gecmis || [])[(i.gecmis || []).length - 1] || {};
const recent = (iso, days) => iso && Date.now() - Date.parse(iso) < days * DAY;
// Сводка по разделам РД (panel başlığında açılır tablo): kategori + metinden otomatik
const RD = [["kj", "КЖ, КМ"], ["ar", "АР"], ["ovk", "ОВ, ВК"], ["el", "Электрика"], ["pr", "Прочее (ОТ, ППР, территория)"]];
const gOpen = () => { try { return localStorage.getItem("uy-goz") !== "0"; } catch { return true; } };
function rdOf(i) {
  if (i.rd) return i.rd;
  const c = i.kategori || "", tx = [i.baslik, i.aciklama].join(" ");
  if (/ЭОМ|электр|кабел|освещ|слаботоч|АПС|\bСС\b|щит|розет|заземл|УЭРВ/i.test(tx)) return "el";
  if (c === "Elektrik / Mekanik" || /\bОВ\b|\bВК\b|трубопров|вентиляц|отоплен|канализ|водопровод|ИТП|насос|лифт|мусоропровод/i.test(tx)) return "ovk";
  if (/^(Betonarme|Donatı|Kalıp|Kalite)/.test(c)) return "kj";
  if (c === "Duvar / Kladka" || c === "İzolasyon" || c === "Cephe / İnce iş" || /кладк|газоблок|кровл|гидроизол|фасад|отделк|штукатур|окраск|плитк|стяжк|шпатл/i.test(tx)) return "ar";
  if (/бетон|арматур|опалуб|монолит|металлоконстр/i.test(tx)) return "kj";
  return "pr";
}
function renderGrp(pool) {
  const el = $("#grp"); if (!el) return;
  const cnt = (arr) => ({ t: arr.length, k: arr.filter((i) => i.durum === "kapali").length, c: arr.filter((i) => i.durum === "kontrol").length, a: arr.filter((i) => i.durum === "acik" || i.durum === "kismen").length, l: arr.filter((i) => i.durum !== "kapali" && isLate(i)).length });
  const all = cnt(pool);
  const cell = (v, cls) => `<td class="${cls}">${v}</td>`;
  const rows = RD.map(([k, ad]) => ({ k, ad, c: cnt(pool.filter((i) => rdOf(i) === k)) })).filter((r) => r.c.t || r.k !== "pr");
  el.innerHTML = `<div class="gtw"><table class="gtab" lang="ru"><thead><tr><th>Сводка по разделам РД</th><th class="t">Всего</th><th class="k">Закрыто</th><th class="c">На проверке</th><th class="a">На устранении замечаний</th></tr></thead><tbody>
    ${rows.map((r) => `<tr data-a="dkSet" data-k="rd_${r.k}" class="${S.dk === "rd_" + r.k ? "sel" : ""}"><th>${esc(r.ad)}</th>${cell(r.c.t, "t")}${cell(r.c.k, "k")}${cell(r.c.c, "c")}${cell(r.c.a, "a")}</tr>`).join("")}
    <tr class="tot"><th>Итого</th>${cell(all.t, "t")}${cell(all.k, "k")}${cell(all.c, "c")}${cell(all.a, "a")}</tr>
  </tbody></table></div>`;
}
function renderSide(pool) {
  const el = $("#side"); if (!el) return;
  const own = firmList(true).find((f) => f.bizim)?.id || "";
  const op = (i) => i.durum !== "kapali";
  // Bugün dikkat
  const all = S.items, dk = [];
  const posta = all.filter((i) => i.posta && i.durum === "acik" && (i.gecmis || []).length === 1 && recent(i.guncelleme, 3));
  if (posta.length) dk.push(`<button type="button" class="dk" data-a="dkSet" data-k="posta">${ICO.mail}<span>${esc(t("dkPosta", posta.length))}</span></button>`);
  const fixW = all.filter((i) => i.durum === "kontrol" && !i.lsrAkt?.t);
  if (fixW.length) dk.push(`<button type="button" class="dk v" data-a="dkSet" data-k="fix">${ICO.clock}<span>${esc(t("dkFix", fixW.length))}</span></button>`);
  const lsrW = all.filter((i) => i.durum === "kontrol" && i.lsrAkt?.t);
  if (lsrW.length) dk.push(`<button type="button" class="dk b" data-a="dkSet" data-k="lsrw">${ICO.doc}<span>${esc(t("dkLsrW", lsrW.length))}</span></button>`);
  const acc = all.filter((i) => i.durum === "kapali" && /^Принято технадзором/.test(lastH(i).n || "") && recent(lastH(i).t, 7));
  if (acc.length) dk.push(`<button type="button" class="dk g" data-a="dkSet" data-k="acc">${ICO.ok}<span>${esc(t("dkAcc", acc.length))}</span></button>`);
  const rej = all.filter((i) => i.durum === "acik" && /^Технадзор ЛСР отклонил/.test(lastH(i).n || "") && recent(lastH(i).t, 7));
  if (rej.length) dk.push(`<button type="button" class="dk r" data-a="dkSet" data-k="rej">${ICO.x}<span>${esc(t("dkRej", rej.length))}</span></button>`);
  const soon = all.filter((i) => op(i) && i.termin && !isLate(i) && Date.parse(i.termin) - Date.now() < 7 * DAY);
  if (soon.length) dk.push(`<button type="button" class="dk a" data-a="dkSet" data-k="soon">${ICO.clock}<span>${esc(t("dkSoon", soon.length))}</span></button>`);
  const worst = all.filter((i) => op(i) && isLate(i)).sort((a, b) => (a.termin || "").localeCompare(b.termin || "")).slice(0, 3);
  for (const i of worst) dk.push(`<button type="button" class="dk r" data-a="det" data-id="${esc(i._id)}">${ICO.warn}<span>${esc(i.disNo ? "ЛСР " + i.disNo : noStr(i))} · ${esc(t("dkLate", lateDays(i)))}${i.firmaAd ? " · " + esc(i.firmaAd) : ""}</span></button>`);
  // firmalar
  const fr = {};
  for (const i of pool) { const k = i.firmaId || ""; (fr[k] ||= { a: 0, k: 0 }); op(i) ? fr[k].a++ : fr[k].k++; }
  const frows = Object.entries(fr).map(([id, v]) => ({ id, ad: S.firms[id]?.ad || t("noFirm"), ...v })).sort((a, b) => b.a - a.a || b.k - a.k);
  const br = {};
  for (const i of pool) { const k = binaOf(i) || "-"; (br[k] ||= { a: 0, c: 0 }); op(i) ? br[k].a++ : br[k].c++; }
  const brows = [...BINALAR.map((b) => b[0]), "-"].filter((k) => br[k]);
  const zr = {};
  for (const i of pool) { const k = zoneOf(i); (zr[k] ||= { a: 0, c: 0, tk: 0 }); if (op(i)) zr[k].a++; else { zr[k].c++; if (i.firmaId && i.firmaId !== own) zr[k].tk++; } }
  const zrows = [...BOLGELER.map((z) => z.k), ""].filter((k) => zr[k]).map((k) => ({ z: k, ...zr[k] }));
  el.innerHTML = `<div class="scard dkc"><div class="ch">${esc(t("dkT"))}</div>${dk.length ? dk.join("") : `<p class="note">${esc(t("dkNone"))}</p>`}</div>
    <div class="scard"><div class="ch">${esc(t("ozFirmT"))}<span class="lg"><i class="o"></i>${esc(t("ozOpen"))} <i class="c"></i>${esc(t("ozClosed"))}</span></div>
    ${frows.map((r) => { const tot = r.a + r.k || 1; return `<button type="button" class="fbar${S.firm === r.id ? " sel" : ""}" data-a="ozFirm" data-id="${esc(r.id)}"><span class="fn">${esc(r.ad)}</span><span class="fv"><b class="o">${r.a}</b> / ${r.a + r.k}</span><span class="fbr"><i style="width:${Math.round((r.a / tot) * 100)}%"></i></span></button>`; }).join("")}</div>
    <details class="scard ozz ozb" ${bOpen() ? "open" : ""}><summary class="ch">${esc(t("bina"))}</summary>
    ${brows.map((k) => `<button type="button" class="zrow${S.bina === k ? " sel" : ""}" data-a="ozBina" data-id="${k}"><span>${esc(k === "-" ? t("binaNone") : binaName(k))}</span><span><b class="o">${br[k].a}</b> · <b class="c">${br[k].c}</b></span></button>`).join("")}</details>
    <details class="scard ozz ozzz" ${zOpen() ? "open" : ""}><summary class="ch">${esc(t("ozZone"))}</summary>
    ${zrows.map((r) => `<button type="button" class="zrow${S.zone === (r.z || "-") ? " sel" : ""}" data-a="ozZone" data-id="${esc(r.z || "-")}"><span>${esc(zoneName(r.z))}</span><span><b class="o">${r.a}</b> · <b class="c">${r.c}</b>${r.tk ? ` <small>(${esc(t("ozTasShort"))} ${r.tk})</small>` : ""}</span></button>`).join("")}</details>`;
  el.querySelector(".ozzz")?.addEventListener("toggle", (e) => { try { localStorage.setItem("uy-ozz", e.target.open ? "1" : "0"); } catch {} });
  el.querySelector(".ozb")?.addEventListener("toggle", (e) => { try { localStorage.setItem("uy-ozb", e.target.open ? "1" : "0"); } catch {} });
}
const bOpen = () => { try { return localStorage.getItem("uy-ozb") === "1"; } catch { return false; } };
const zOpen = () => { try { return localStorage.getItem("uy-ozz") === "1"; } catch { return false; } };
// Arama: ЛСР numarası tam eşleşirse yalnız o; yoksa metin içinde (numara noktalama farkı gözetmeden)
const nrm = (x) => String(x || "").toLowerCase().replace(/[^0-9a-zа-яё]/g, "");
function qMatcher() {
  const q = S.q.trim().toLocaleLowerCase(), qn = nrm(q);
  if (!q) return () => true;
  const um = q.match(/^uy[\s-]*0*(\d+)$/);
  if (um) return (i) => String(i.no || "") === um[1];
  if (qn && S.items.some((x) => x.disNo && nrm(x.disNo) === qn)) return (i) => nrm(i.disNo) === qn;
  return (i) => [noStr(i), i.disNo ? "ЛСР " + i.disNo : "", i.baslik, i.blok, i.kat, i.aks, i.firmaAd, i.aciklama, i.kategori, catN(i.kategori)].join(" ").toLocaleLowerCase().includes(q)
    || (qn.length >= 3 && nrm(i.disNo).includes(qn));
}
const zoneOk = (i) => (!S.zone || (S.zone === "-" ? !zoneOf(i) : zoneOf(i) === S.zone)) && (!S.bina || (S.bina === "-" ? !binaOf(i) : binaOf(i) === S.bina));
const extraOk = (i) => {
  const k = S.dk; if (!k) return true;
  if (k.startsWith("rd_")) return rdOf(i) === k.slice(3);
  if (k === "posta") return i.posta && i.durum === "acik" && (i.gecmis || []).length === 1 && recent(i.guncelleme, 3);
  if (k === "fix") return i.durum === "kontrol" && !i.lsrAkt?.t;
  if (k === "lsrw") return i.durum === "kontrol" && i.lsrAkt?.t;
  if (k === "acc") return i.durum === "kapali" && /^Принято технадзором/.test(lastH(i).n || "") && recent(lastH(i).t, 7);
  if (k === "rej") return i.durum === "acik" && /^Технадзор ЛСР отклонил/.test(lastH(i).n || "");
  if (k === "soon") return i.durum !== "kapali" && i.termin && !isLate(i) && Date.parse(i.termin) - Date.now() < 7 * DAY;
  return true;
};

// Favoriler (yıldız): kullanıcının kendi listesi, telefonda ve bilgisayarda aynı
const isFav = (id) => (S.profile?.fav || []).includes(id);
function toggleFav(id) {
  const on = isFav(id);
  S.profile.fav = on ? (S.profile.fav || []).filter((x) => x !== id) : [...(S.profile.fav || []), id];
  commitSoft(updateDoc(doc(db, "users", S.user.uid), { fav: on ? arrayRemove(id) : arrayUnion(id) }));
  renderList();
  const d = document.querySelector(`#sheet [data-a="fav"][data-id="${id}"]`);
  if (d) { d.classList.toggle("on", !on); d.textContent = !on ? "★" : "☆"; }
}
// Görünen listedeki kayıtların предписание sayfalarını tek PDF'te indir (çıktı almak için)
async function listPdf(btn) {
  const rows = (S.curRows || []).filter((i) => (i.fotolar || []).length);
  if (!rows.length) { toast(t("listPdfNone")); return; }
  if (rows.length > 60 && !confirm(t("listPdfMany", rows.length))) return;
  if (!navigator.onLine) { toast(t("needOnline")); return; }
  const span = btn.querySelector("span"), old = span?.textContent; btn.disabled = true;
  try {
    const imgsAll = [];
    let k = 0;
    for (const i of rows) {
      k++; if (span) span.textContent = `${k}/${rows.length}`;
      // ilk sayfa (yazı) dahil предписаниеnin tüm sayfaları
      const d = await Promise.all(i.fotolar.map((p) => fullPhoto(i._id, p)));
      imgsAll.push(...d.filter(Boolean));
    }
    if (span) span.textContent = "…";
    const b64 = await imagesToPdf(imgsAll);
    const tab = { "": t("tabAll"), acik: t("st_acik"), kismen: t("st_kismen"), kontrol: t("st_kontrol"), gec: t("st_gec"), kapali: t("st_kapali"), fav: t("tabFav") }[S.filt] || "";
    await saveAndShare(`Предписания — ${tab} — ${fmt(today())} (${rows.length}).pdf`.replace(/[\\/:*?"<>|]/g, "-"), b64, "application/pdf");
  } catch (e) { console.error(e); toast(t("pdfErr")); }
  btn.disabled = false; if (span) span.textContent = old;
}
function badgeOf(i) {
  if (i.durum === "kapali") return `<span class="bdg g">${esc(durN("kapali"))}</span>`;
  if (i.durum === "kontrol") return i.lsrAkt?.t ? `<span class="bdg b">${esc(t("bdgLsr"))}</span>` : `<span class="bdg v">${esc(durN("kontrol"))}</span>`;
  if (i.durum === "kismen") return `<span class="bdg p">${esc(durN("kismen"))}</span>${isLate(i) ? ` <span class="bdg r">${esc(t("dkLate", lateDays(i)))}</span>` : ""}`;
  if (isLate(i)) return `<span class="bdg r">${esc(t("dkLate", lateDays(i)))}</span>`;
  return `<span class="bdg a">${esc(durN("acik"))}</span>`;
}
function renderList() {
  const stats = $("#stats"), list = $("#list"); if (!stats || !list) return;
  const qm = qMatcher();
  const srcOk = (i) => !S.src || (S.src === "LSR" ? i.kaynak === "LSR" : i.kaynak !== "LSR");
  const pool = S.items.filter((i) => (!S.bina || (S.bina === "-" ? !binaOf(i) : binaOf(i) === S.bina)) && (!S.cat || i.kategori === S.cat) && srcOk(i) && qm(i));
  if (S.ready) { renderSide(pool); renderGrp(pool); }
  renderChips();
  const base = S.items.filter((i) => zoneOk(i) && (!S.cat || i.kategori === S.cat) && (!S.firm || i.firmaId === S.firm) && srcOk(i) && qm(i) && extraOk(i));
  const n = (f) => base.filter(f).length;
  const kap = n((i) => i.durum === "kapali"), tot = base.length || 1;
  const k = [["acik", "o", n((i) => i.durum === "acik"), ""], ["kontrol", "v", n((i) => i.durum === "kontrol"), ""], ["gec", "a", n(isLate), ""], ["kapali", "g", kap, `%${Math.round((kap / tot) * 100)}`]];
  stats.innerHTML = k.map(([f, cls, v, x]) => `<button class="kpi ${cls}" type="button" data-a="filt" data-f="${f}" aria-pressed="${S.filt === f}"><span>${esc(t("st_" + f))}</span><b>${S.ready ? v : "–"}${x && S.ready ? ` <small>${x}</small>` : ""}</b></button>`).join("");
  const tabs = $("#tabs");
  if (tabs) tabs.innerHTML = [["", t("tabAll"), base.length], ["acik", t("st_acik"), n((i) => i.durum === "acik")], ["kismen", t("st_kismen"), n((i) => i.durum === "kismen")], ["kontrol", t("st_kontrol"), n((i) => i.durum === "kontrol")], ["gec", t("st_gec"), n(isLate)], ["kapali", t("st_kapali"), kap], ["fav", "★ " + t("tabFav"), base.filter((i) => isFav(i._id)).length]]
    .map(([f, l, v]) => `<button type="button" class="tab" data-a="tab" data-f="${f}" aria-pressed="${S.filt === f}">${esc(l)} <small>${S.ready ? v : ""}</small></button>`).join("")
    + (S.dk ? `<button type="button" class="chip" data-a="dkSet" data-k="">${esc(t("dk_" + S.dk))}${ICO.x}</button>` : "");
  const cnts = { all: base.length, acik: n((i) => i.durum === "acik"), kismen: n((i) => i.durum === "kismen"), kontrol: n((i) => i.durum === "kontrol"), gec: n(isLate), kapali: kap, fav: base.filter((i) => isFav(i._id)).length };
  document.querySelectorAll(".snav [data-cnt]").forEach((e) => { e.textContent = S.ready ? cnts[e.dataset.cnt] ?? "" : ""; });
  document.querySelectorAll(".snav .snb[data-a=tab]").forEach((e) => e.setAttribute("aria-current", String((S.filt || "") === e.dataset.f)));
  const order = { Kritik: 0, "Yüksek": 1, Orta: 2, "Düşük": 3 }, dOrder = { kontrol: 0, acik: 1, kapali: 2 };
  const dt = (i) => i.disTarih || String(i.acilis || "").slice(0, 10);
  const sb = $("#sortbar");
  if (sb) sb.innerHTML = `<span>${esc(t("sortT"))}</span>` + [["", t("sortGec")], ["eski", t("sortEski")], ["yeni", t("sortYeni")]]
    .map(([k, l]) => `<button type="button" class="sbtn" data-a="sortSet" data-k="${k}" aria-pressed="${(S.sort || "") === k}">${esc(l)}</button>`).join("");
  const rows0 = base.filter((i) => (S.filt === "gec" ? isLate(i) : S.filt === "fav" ? isFav(i._id) : !S.filt || i.durum === S.filt));
  const rows = S.curRows = S.sort ? rows0.sort((a, b) => (S.sort === "eski" ? 1 : -1) * dt(a).localeCompare(dt(b))) : rows0
    .sort((a, b) => (dOrder[a.durum] ?? 9) - (dOrder[b.durum] ?? 9) || (isLate(b) - isLate(a)) || (a.durum !== "kapali" && isLate(a) ? (a.termin || "").localeCompare(b.termin || "") : 0) || (order[a.onem] ?? 9) - (order[b.onem] ?? 9) || (b.acilis || "").localeCompare(a.acilis || ""));
  if (!S.ready) { list.innerHTML = `<div class="empty">${esc(t("loading"))}</div>`; return; }
  if (!rows.length) { list.innerHTML = `<div class="empty">${esc(S.items.length ? t("noMatch") : isStaff() ? t("emptyStaff") : t("emptyTas"))}</div>`; return; }
  const LIM = S.lim || 120;
  list.innerHTML = rows.slice(0, LIM).map((i) => {
    const th = (i.fotolar || [])[0]?.th;
    return `<button class="nrow d-${esc(i.durum)}${isLate(i) && i.durum !== "kapali" ? " late" : ""}" type="button" data-a="det" data-id="${esc(i._id)}">
      ${th && th.startsWith("data:image/") ? `<img class="rth" src="${esc(th)}" alt="" loading="lazy">` : `<div class="rth"></div>`}
      <div class="rb"><div class="r1"><span class="rno"><span class="star${isFav(i._id) ? " on" : ""}" role="button" aria-label="${esc(t("favT"))}" data-a="fav" data-id="${esc(i._id)}">${isFav(i._id) ? "★" : "☆"}</span>${esc(noStr(i))}${i.disNo ? ` · <b>ЛСР ${esc(i.disNo)}</b>` : ""}</span>${badgeOf(i)}</div>
      <div class="rt">${esc(tr(i.baslik))}</div>
      <div class="rm">${[yer(i), i.firmaAd, catN(i.kategori), i.termin ? t("terminShort") + " " + fmt(i.termin) : ""].filter(Boolean).map(esc).join(" · ")}${i._pending ? ` · <span class="pend">${esc(t("pending"))}</span>` : ""}</div></div></button>`;
  }).join("") + (rows.length > LIM ? `<button type="button" class="wide more" data-a="more">${esc(t("showMore", rows.length - LIM))}</button>` : "");
}

/* ---------- kayıt formu (şef/admin) ---------- */
// [akta yazılan Rusça ad, Türkçe açıklama]
const NORMLAR = [
  ["Правила по охране труда в строительстве (Приказ Минтруда № 883н), п. ", "883н — İnşaatta iş güvenliği kuralları"],
  ["Правила по охране труда при работе на высоте (Приказ Минтруда № 782н), п. ", "782н — Yüksekte çalışma güvenliği"],
  ["Правила противопожарного режима в РФ (Постановление № 1479), п. ", "1479 — Yangın güvenliği kuralları"],
  ["СНиП 12-03-2001 «Безопасность труда в строительстве. Часть 1», п. ", "СНиП 12-03 — İnşaatta iş güvenliği, 1. kısım"],
  ["СНиП 12-04-2002 «Безопасность труда в строительстве. Часть 2», п. ", "СНиП 12-04 — İnşaatta iş güvenliği, 2. kısım"],
  ["СП 48.13330.2019 «Организация строительства», п. ", "СП 48 — Şantiye organizasyonu"],
  ["СП 70.13330.2012 «Несущие и ограждающие конструкции», п. ", "СП 70 — Taşıyıcı yapı / betonarme imalat kuralları"],
  ["СП 63.13330.2018 «Бетонные и железобетонные конструкции», п. ", "СП 63 — Betonarme tasarım (paspayı, donatı)"],
  ["СП 15.13330.2020 «Каменные и армокаменные конструкции», п. ", "СП 15 — Duvar / kladka"],
  ["ГОСТ 12.4.026-2015 «Знаки безопасности и сигнальная разметка», п. ", "ГОСТ 12.4.026 — Güvenlik işaretleri"],
  ["Проект производства работ (ППР), лист ", "ППР — İş yapım projesi"],
  ["Рабочая документация, шифр ", "РД — Uygulama projesi"],
];

let F = null; // açık form durumu
function openForm(item) {
  F = { id: item?._id || null, photos: (item?.fotolar || []).map((p) => ({ ...p })), removed: [], onem: item?.onem || "Orta" };
  const d = new Date(); d.setDate(d.getDate() + 3);
  const firms = firmList();
  openSheet(`${bar(item ? t("editTitle") + " " + noStr(item) : t("newTitle"), `<button class="primary" type="button" data-a="saveForm">${esc(t("save"))}</button>`)}
  <div class="form">
    <div><div class="lbl">${esc(t("photos"))}</div><div class="photos" id="fPhotos"></div></div>
    <label>${esc(t("fBaslik"))}<input id="fBaslik" maxlength="120" placeholder="${esc(t("phBaslik"))}" value="${esc(item?.baslik || "")}"></label>
    <div class="row">
      <label>${esc(t("blok"))}<input id="fBlok" list="dlBlok" placeholder="${esc(t("phBlok"))}" value="${esc(item?.blok ?? S.items[0]?.blok ?? "")}"></label>
      <label>${esc(t("kat"))}<input id="fKat" list="dlKat" placeholder="${esc(t("phKat"))}" value="${esc(item?.kat || "")}"></label>
      <label>${esc(t("aks"))}<input id="fAks" placeholder="${esc(t("phAks"))}" value="${esc(item?.aks || "")}"></label>
    </div>
    <label>${esc(t("bina"))}<select id="fBina2"><option value="">${esc(t("zoneAuto"))}</option>${BINALAR.map(([k, a]) => `<option value="${k}">${esc(a)}</option>`).join("")}</select></label>
    <label>${esc(t("ozZone"))}<select id="fBolge"><option value="">${esc(t("zoneAuto"))}</option>${BOLGELER.map((z) => `<option value="${z.k}">${esc(zoneName(z.k))}</option>`).join("")}</select></label>
    <label>${esc(t("cat"))}<select id="fKategori">${KATEGORI.map((k) => `<option value="${esc(k)}">${esc(catN(k))}</option>`).join("")}</select></label>
    <div><div class="lbl">${esc(t("sev"))}</div><div class="seg" id="fOnem"></div></div>
    <label>${esc(t("desc"))}<textarea id="fAciklama" placeholder="${esc(t("phDesc"))}">${esc(item?.aciklama || "")}</textarea></label>
    <label>${esc(t("norm"))}<textarea id="fNorm" rows="3" placeholder="${esc(t("phNorm"))}">${esc(item?.normatif || "")}</textarea></label>
    <div class="normpick"><select id="fNormSec" aria-label="${esc(t("normPick"))}"><option value="">${esc(t("normPick"))}</option>${NORMLAR.map(([ru, tr], k) => `<option value="${k}">${esc(getLang() === "ru" ? ru.replace(/, (п\.|лист|шифр) $/, "") : tr)}</option>`).join("")}</select></div>
    <label>${esc(t("onlem"))}<textarea id="fOnlem" rows="2" placeholder="${esc(t("phOnlem"))}">${esc(item?.onlem || "")}</textarea></label>
    <div class="row">
      <label>${esc(t("resp"))}<select id="fFirma"><option value="">${esc(t("chooseFirm"))}</option>${firms.map((f) => `<option value="${esc(f.id)}">${esc(f.ad)}</option>`).join("")}</select></label>
      <label>${esc(t("termin"))}<input id="fTermin" type="date" value="${esc(item?.termin || d.toISOString().slice(0, 10))}"></label>
    </div>
    ${!firms.length ? `<p class="note">${esc(t("noFirmsNote"))}</p>` : ""}
    <datalist id="dlBlok">${[...new Set(S.items.map((i) => i.blok).filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
    <datalist id="dlKat">${[...new Set(S.items.map((i) => i.kat).filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
  </div>`);
  $("#sheet").dataset.kind = "form";
  $("#fKategori").value = item?.kategori || KATEGORI[0];
  $("#fBolge").value = item?.bolge || "";
  $("#fBina2").value = item?.bina || "";
  $("#fFirma").value = item?.firmaId || "";
  drawOnem(); drawFormPhotos();
}
function refreshFormFirms() {
  for (const id of ["fFirma", "uFirma"]) {
    const sel = document.getElementById(id); if (!sel) continue;
    const v = sel.value;
    sel.innerHTML = `<option value="">${esc(t("chooseFirm"))}</option>` + firmList().map((f) => `<option value="${esc(f.id)}">${esc(f.ad)}</option>`).join("");
    sel.value = v;
  }
  const note = document.querySelector("#sheet .form > p.note");
  if (note && firmList().length && note.textContent === t("noFirmsNote")) note.remove();
}
function drawOnem() { $("#fOnem").innerHTML = ONEM.map((o) => `<button type="button" data-a="onem" data-o="${esc(o)}" aria-pressed="${o === F.onem}">${esc(sevN(o))}</button>`).join(""); }
function photoGrid(list, actRemove) {
  return list.map((p, k) => `<figure><img src="${esc(p.th)}" alt=""><button type="button" class="x" data-a="${actRemove}" data-k="${k}" aria-label="✕">✕</button></figure>`).join("");
}
function drawFormPhotos() {
  $("#fPhotos").innerHTML = photoGrid(F.photos, "rmPhoto") + `<button type="button" class="addph" data-a="addPhoto">${esc(t("addPhoto"))}</button>`;
}
async function saveForm() {
  const baslik = $("#fBaslik").value.trim();
  if (!baslik) { $("#fBaslik").focus(); toast(t("needTitle")); return; }
  const firmaId = $("#fFirma").value;
  const now = new Date().toISOString();
  const body = {
    baslik, bolge: $("#fBolge").value, bina: $("#fBina2").value, blok: $("#fBlok").value.trim(), kat: $("#fKat").value.trim(), aks: $("#fAks").value.trim(),
    kategori: $("#fKategori").value, onem: F.onem, aciklama: $("#fAciklama").value.trim(), normatif: $("#fNorm").value.trim(), onlem: $("#fOnlem").value.trim(),
    firmaId, firmaAd: S.firms[firmaId]?.ad || "", termin: $("#fTermin").value,
    fotolar: F.photos.map((p) => ({ id: p.id, th: p.th })), guncelleme: now,
  };
  const ref = F.id ? doc(db, "ncr", F.id) : doc(collection(db, "ncr"));
  const b = writeBatch(db);
  if (F.id) b.update(ref, body);
  else b.set(ref, { ...body, no: null, durum: "acik", acan: S.user.uid, acanAd: S.profile.ad || S.user.email, acilis: now, gecmis: [{ t: now, k: "open", u: S.profile.ad || "" }] });
  for (const p of F.photos.filter((p) => p.isNew)) b.set(doc(db, "ncr", ref.id, "foto", p.id), { d: p.full, tur: "tespit", t: now });
  for (const id of F.removed) b.delete(doc(db, "ncr", ref.id, "foto", id));
  const btn = $("[data-a=saveForm]"); btn.disabled = true; btn.textContent = t("saving");
  const p = b.commit();
  p.then(assignNumbers, () => {});
  await commitSoft(p);
  F.photos.filter((x) => x.isNew).forEach((x) => fullCache.set(x.id, x.full));
  closeSheet("sheet");
  toast(navigator.onLine ? (F.id ? t("updated") : t("created")) : t("savedOffline"));
  F = null;
}

/* ---------- numara verme (internet varken) ---------- */
let numbering = false;
async function assignNumbers() {
  if (numbering || !navigator.onLine || !isStaff()) return;
  numbering = true;
  try {
    for (const i of S.items.filter((x) => !x.no && x.acan === S.user.uid)) {
      const ref = doc(db, "ncr", i._id), cnt = doc(db, "config", "counter");
      await runTransaction(db, async (tx) => {
        const [c, cur] = [await tx.get(cnt), await tx.get(ref)];
        if (!cur.exists() || cur.data().no) return;
        const n = (c.exists() ? c.data().n : 0) + 1;
        tx.set(cnt, { n }); tx.update(ref, { no: n });
      });
    }
  } catch (e) { console.warn("numara", e); }
  numbering = false;
}

/* ---------- detay ---------- */
let curId = null, D = { note: "", photos: [], mode: "" };
function openDet(id) {
  curId = id; D = { note: "", photos: [], mode: "", orig: false };
  renderDet(); $("#sheet").dataset.kind = "det"; $("#sheet").classList.add("on"); $("#sheet").scrollTop = 0;
}
function renderDet() {
  const i = S.items.find((x) => x._id === curId);
  const s = $("#sheet");
  if (!i) { s.classList.remove("on"); return; }
  const st = isStaff(), tas = S.profile.rol === "taseron";
  trUsed = false;
  const imgs = (arr, sec) => (arr || []).map((p) => `<div class="big"><img data-full="${esc(p.id)}" data-sec="${sec}" src="${esc(p.th)}" alt="">${st && sec !== "f" ? `<button type="button" class="phdel" data-a="delPh" data-sec="${sec}" data-id="${esc(p.id)}">${esc(t("delPhoto"))}</button>` : ""}</div>`).join("");
  const lsrU = isLsr();
  const action = (() => {
    if (lsrU) {
      if (i.durum !== "kontrol") return "";
      return `<div class="lsrbox"><div class="lbl">${esc(t("lsrCheckT"))}</div><p class="note">${esc(i.lsrAkt?.t ? t("lsrCheckNote", fmt(i.lsrAkt.tarih)) : t("lsrCheckNoAkt"))}</p>
        <label>${esc(t("statusNote"))}<input id="dNote" placeholder="${esc(t("lsrNotePh"))}"></label>
        <div class="pdfrow"><button class="ok" type="button" data-a="lsrKabul">${esc(t("lsrKabul"))}</button><button type="button" data-a="lsrRed">${esc(t("lsrRed"))}</button></div></div>`;
    }
    if (tas && (i.durum === "acik" || i.durum === "kismen")) return D.mode === "fix" ? fixBlock("sendFix", t("sendFix")) : `<button class="primary wide" type="button" data-a="mode2" data-m="fix">${esc(t("iFixed"))}</button>`;
    if (!st) return "";
    if (D.mode === "close") return fixBlock("doClose", t("closeSave"));
    return `${i.durum === "acik" || i.durum === "kismen" ? (i.kaynak === "LSR" ? `<button class="ok wide" type="button" data-a="lsrAkt">${esc(t("lsrDirect"))}</button><p class="note">${esc(t("lsrDirectNote"))}</p>` : `<button class="ok wide" type="button" data-a="mode2" data-m="close">${esc(t("closeDirect"))}</button><p class="note">${esc(t("closeDirectNote"))}</p>`) : ""}
      ${i.durum === "kontrol" && i.kaynak === "LSR" && i.lsrAkt?.t ? `<div class="pendbox">${esc(t("lsrWait", fmt(i.lsrAkt.tarih)))}</div>` : ""}<div><div class="lbl">${esc(t("changeStatus"))}</div>
      ${i.durum === "kontrol" ? `<div class="pdfrow"><button class="ok" type="button" ${i.kaynak === "LSR" && !i.lsrAkt?.t ? `data-a="lsrAkt"` : `data-a="mode2" data-m="close"`}>${esc(i.kaynak === "LSR" && i.lsrAkt?.t ? t("lsrAccepted") : t("approve"))}</button><button type="button" data-a="setDur" data-d="acik">${esc(t("reject"))}</button></div>`
        : `<div class="seg">${DURUMLAR.map((k) => `<button type="button" data-a="setDur" data-d="${k}" aria-pressed="${i.durum === k}">${esc(durN(k))}</button>`).join("")}</div>`}
      <label class="mt">${esc(t("statusNote"))}<input id="dNote" placeholder="${esc(t("phStatusNote"))}"></label></div>`;
  })();
  s.innerHTML = `${bar(noStr(i), `<span class="barr">${(i.fotolar || []).length ? `<button type="button" data-a="recPdf" title="${esc(t("recPdfT"))}">${ICO.doc}<span>PDF</span></button>` : ""}${st ? `<button type="button" data-a="edit">${esc(t("edit"))}</button>` : ""}</span>`)}
  <div class="form">
    <h2 class="dtitle"><span class="star${isFav(i._id) ? " on" : ""}" role="button" aria-label="${esc(t("favT"))}" data-a="fav" data-id="${esc(i._id)}">${isFav(i._id) ? "★" : "☆"}</span>${esc(tr(i.baslik))}</h2>
    ${i._pending ? `<div class="pendbox">${esc(t("pendingLong"))}</div>` : ""}
    ${imgs(i.fotolar, "f") || `<div class="empty">${esc(t("noPhoto"))}</div>`}
    <dl class="kv">
      ${i.kaynak === "LSR" ? `<dt>${esc(t("kaynak"))}</dt><dd><b>${esc(t("lsrRef", [i.disNo || "—", fmt(i.disTarih)]))}</b>${i.disTur ? " · " + esc(i.disTur) : ""}</dd>` : ""}
      <dt>${esc(t("durum"))}</dt><dd><b>${esc(durN(i.durum))}</b>${isLate(i) ? ` · <span class="late-t">${esc(t("terminGecti"))}</span>` : ""}</dd>
      <dt>${esc(t("yer"))}</dt><dd>${esc(yer(i))}</dd>
      ${st ? `<dt>${esc(t("bina"))}</dt><dd>${esc(binaName(binaOf(i)))}</dd><dt>${esc(t("ozZone"))}</dt><dd>${esc(zoneName(zoneOf(i)))}</dd>` : ""}
      <dt>${esc(t("cat"))}</dt><dd>${esc(catN(i.kategori))}</dd>
      <dt>${esc(t("sev"))}</dt><dd><span class="tag sev-${esc(i.onem)}">${esc(sevN(i.onem))}</span></dd>
      <dt>${esc(t("resp"))}</dt><dd>${esc(i.firmaAd || "—")}</dd>
      <dt>${esc(t("termin"))}</dt><dd>${esc(fmt(i.termin))}</dd>
      <dt>${esc(t("acan"))}</dt><dd>${esc(i.acanAd || "—")} · ${esc(fmtDT(i.acilis))}</dd>
      ${i.teblig?.t ? `<dt>${esc(t("signRecShort"))}</dt><dd>${esc(i.teblig.ad || "—")} · ${esc(fmtDT(i.teblig.t))}</dd>` : ""}
      <dt>${esc(t("desc"))}</dt><dd class="pre">${esc(tr(i.aciklama) || "—")}</dd>
      ${i.normatif ? `<dt>${esc(t("norm"))}</dt><dd class="pre">${esc(i.normatif)}</dd>` : ""}
      ${i.onlem ? `<dt>${esc(t("onlem"))}</dt><dd class="pre">${esc(tr(i.onlem))}</dd>` : ""}
      ${i.duzeltmeNot ? `<dt>${esc(t("fixNote"))}</dt><dd class="pre">${esc(tr(i.duzeltmeNot))}</dd>` : ""}
      ${i.kapanisNot ? `<dt>${esc(t("closeNote"))}</dt><dd class="pre">${esc(tr(i.kapanisNot))}</dd>` : ""}
    </dl>
    ${lsrU && (i.lsrAktlar || []).length ? `<div class="lsrbox"><div class="lbl">${esc(t("aktList"))}</div>${i.lsrAktlar.slice().reverse().map((a) => `<div class="aktrow"><span>${esc(fmt(a.tarih))} · ${esc(a.u || "")}</span><button type="button" class="blue" data-a="aktOpen" data-id="${esc(a.id)}">${esc(t("aktOpen"))}</button></div>`).join("")}</div>` : ""}
    ${st && i.kaynak === "LSR" ? `<div class="lsrbox"><div class="lbl">${esc(t("lsrAktT"))}</div><p class="note">${esc(i.lsrAkt?.t ? t("lsrAktDone", fmtDT(i.lsrAkt.t)) : i.durum === "kapali" ? t("lsrAktReady") : t("lsrAktNote"))}</p><button class="primary wide" type="button" data-a="lsrAkt">${esc(t("lsrAktBtn"))}</button>
      ${(i.lsrAktlar || []).length ? `<div class="lbl mt">${esc(t("aktList"))}</div>${i.lsrAktlar.slice().reverse().map((a) => `<div class="aktrow"><span>${esc(fmt(a.tarih))} · ${esc(a.u || "")}<br><small>${esc(t("aktMade"))} ${esc(fmtDT(a.t))}</small></span><button type="button" class="blue" data-a="aktOpen" data-id="${esc(a.id)}">${esc(t("aktOpen"))}</button></div>`).join("")}` : ""}</div>` : ""}
    ${(st || tas) && i.kaynak !== "LSR" ? `<div class="pdfbox"><div class="lbl">${esc(t(tas ? "pdfTitleTas" : "pdfTitle"))}</div><p class="note">${esc(t(tas ? "pdfNoteTas" : "pdfNote"))}</p><div class="pdfrow"><button class="blue" type="button" data-a="pdf" data-l="ru">${esc(t("pdfRu"))}</button><button class="blue" type="button" data-a="pdf" data-l="tr">${esc(t("pdfTr"))}</button></div></div>` : ""}
    ${isAutoTr() && (trUsed || D.orig) ? `<div class="trnote">${esc(D.orig ? t("origShown") : t("autoTr"))} · <button type="button" class="link" data-a="trToggle">${esc(D.orig ? t("showTr") : t("showOrig"))}</button></div>` : ""}
    ${(i.duzeltmeFoto || []).length ? `<h3>${esc(t("fixPhotos"))}</h3>${imgs(i.duzeltmeFoto, "d")}` : ""}
    ${(() => {
      const isAkt = (p) => /^lsr\d+a\d+$/.test(String(p.id));
      const akt = (i.kapanisFoto || []).filter(isAkt), ph = (i.kapanisFoto || []).filter((p) => !isAkt(p));
      return (akt.length ? `<h3>${esc(t("closeAktOld"))}</h3><button class="blue wide" type="button" data-a="oldAkt">${esc(t("oldAktPdf"))}</button>${imgs(akt, "k")}` : "")
        + (ph.length ? `<h3>${esc(t("closePhotos"))}</h3>${imgs(ph, "k")}` : "");
    })()}
    ${action}
    <div class="hist">${(i.gecmis || []).map((h) => `<div>${esc(fmtDT(h.t))} — ${esc(histTxt(h))}</div>`).join("")}</div>
    ${isAdmin() ? `<button type="button" class="danger" data-a="del">${esc(t("del"))}</button>` : ""}
  </div>`;
  // tam boy fotoğrafları arka planda yükle
  s.querySelectorAll("img[data-full]").forEach(async (im) => {
    const arr = im.dataset.sec === "f" ? i.fotolar : im.dataset.sec === "d" ? i.duzeltmeFoto : i.kapanisFoto;
    const p = (arr || []).find((x) => x.id === im.dataset.full);
    if (p) { const src = await fullPhoto(i._id, p); if (src && src.startsWith("data:image/")) im.src = src; }
  });
}
function fixBlock(act, label) {
  return `<div class="fixbox"><label>${esc(act === "sendFix" ? t("fixNote") : t("closeNote"))}<textarea id="dText" placeholder="${esc(t("phFix"))}">${esc(D.note)}</textarea></label>
    <div class="photos">${photoGrid(D.photos, "rmD")}<button type="button" class="addph" data-a="addD">${esc(t("addPhoto"))}</button></div>
    <div class="pdfrow"><button type="button" data-a="mode2" data-m="">${esc(t("cancel"))}</button><button class="primary" type="button" data-a="${act}">${esc(label)}</button></div></div>`;
}
function histTxt(h) {
  const base = h.k === "open" ? t("hOpen") : h.k === "fix" ? t("hFix") : h.k === "close" ? t("hClose") : h.k === "status" ? t("hStatus") + ": " + durN(h.d) : h.k === "sign" ? t("hSign") : h.m || "";
  return base + (h.u ? " (" + h.u + ")" : "") + (h.n ? " — " + tr(h.n) : "");
}
async function writeStatus(i, patch, entry, photos, tur) {
  const now = new Date().toISOString();
  const b = writeBatch(db);
  for (const p of photos) b.set(doc(db, "ncr", i._id, "foto", p.id), { d: p.full, tur, t: now });
  b.update(doc(db, "ncr", i._id), { ...patch, guncelleme: now, gecmis: [...(i.gecmis || []), { t: now, u: S.profile.ad || "", ...entry }] });
  photos.forEach((p) => fullCache.set(p.id, p.full));
  await commitSoft(b.commit());
  D = { note: "", photos: [], mode: "" };
  toast(navigator.onLine ? t("statusUpd") : t("savedOffline"));
  renderDet();
}

/* ---------- PDF & Excel ---------- */
async function doPdf(lg, btn, sig) {
  const i = S.items.find((x) => x._id === curId); if (!i) return;
  btn = btn || document.createElement("button");
  const old = btn.textContent; btn.disabled = true; btn.textContent = t("prep");
  try {
    const load = async (arr) => Promise.all((arr || []).map((p) => fullPhoto(i._id, p)));
    const photos = { f: await load((i.fotolar || []).slice(0, 4)), k: await load([...(i.duzeltmeFoto || []), ...(i.kapanisFoto || [])].slice(0, 2)) };
    const iT = { ...i, baslik: await trNow(i.baslik, lg), aciklama: await trNow(i.aciklama, lg), onlem: await trNow(i.onlem, lg), kapanisNot: await trNow(i.kapanisNot, lg) };
    const b64 = await makePdf({ i: iT, lg, ayar: S.ayar, profile: S.profile, photos, noStr: noStr(i), yer: yer(i, lg), fmt, sig });
    await saveAndShare(`${lg === "ru" ? "Akt" : "Tutanak"}_${noStr(i)}.pdf`, b64, "application/pdf");
  } catch (e) { console.error(e); toast(t("pdfErr")); }
  btn.disabled = false; btn.textContent = old;
}
/* ---------- parmakla imza ---------- */
function sigPad(canvas) {
  const g = canvas.getContext("2d"); let drawing = false, empty = true, last = null;
  const ink = "#0b2a6b";
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  g.scale(dpr, dpr); g.lineWidth = 2.6; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = ink; g.fillStyle = ink;
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault(); drawing = true; pad.dirty = true; empty = false;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    last = pos(e); g.beginPath(); g.arc(last.x, last.y, 1.3, 0, 7); g.fill();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return; e.preventDefault();
    const p = pos(e), mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
    g.beginPath(); g.moveTo(last.x, last.y); g.quadraticCurveTo(last.x, last.y, mid.x, mid.y); g.lineTo(p.x, p.y); g.stroke(); last = p;
  });
  const end = () => { drawing = false; };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end); canvas.addEventListener("pointerleave", end);
  const pad = {
    dirty: false,
    isEmpty: () => empty,
    clear() { g.clearRect(0, 0, canvas.width, canvas.height); empty = true; pad.dirty = true; },
    load(src) { const im = new Image(); im.onload = () => { const b = canvas.getBoundingClientRect(); g.drawImage(im, 0, 0, b.width, b.height); empty = false; }; im.src = src; },
    data() { const c = document.createElement("canvas"); c.width = 600; c.height = Math.round(600 * canvas.height / canvas.width); c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL("image/png"); },
  };
  return pad;
}
let SIG = null;
const sigKey = () => "uy-imza-" + (S.user?.uid || "");
function openSign(lg) {
  const i = S.items.find((x) => x._id === curId); if (!i) return;
  if (!S.ayar.proje && !S.ayar.firma && !S.ayar.isveren) toast(t("ayarEksik"));
  let mine = ""; try { mine = localStorage.getItem(sigKey()) || ""; } catch {}
  const tb = i.teblig || {};
  openSheet(`${bar(t("signTitle"))}
  <div class="form">
    <p class="note">${esc(t("signHint"))}</p>
    <div class="sigbox">
      <div class="lbl">${esc(t("signIss"))}</div>
      <div class="muted">${esc([S.profile.ad, S.profile.gorev].filter(Boolean).join(", ") || S.user.email)}</div>
      <canvas class="pad" id="padIss"></canvas>
      <div class="sigrow"><label class="check"><input type="checkbox" id="remSig" checked> ${esc(t("rememberSig"))}</label><button type="button" data-a="sigClear" data-p="iss">${esc(t("clear"))}</button></div>
    </div>
    <div class="sigbox">
      <div class="lbl">${esc(t("signRec"))}</div>
      <label>${esc(t("recName"))}<input id="recName" value="${esc(tb.ad || "")}" placeholder="${esc(t("phRecName"))}"></label>
      <canvas class="pad" id="padRec"></canvas>
      <div class="sigrow">${tb.t ? `<span class="note">${esc(t("signedAt"))} ${esc(fmtDT(tb.t))}</span>` : "<span></span>"}<button type="button" data-a="sigClear" data-p="rec">${esc(t("clear"))}</button></div>
    </div>
    <div class="pdfrow"><button type="button" data-a="pdfGo" data-sign="0">${esc(t("pdfNoSign"))}</button><button class="primary" type="button" data-a="pdfGo" data-sign="1">${esc(t("pdfSign"))}</button></div>
  </div>`, "sheet2");
  $("#sheet2").dataset.kind = "sign";
  SIG = { lg, pads: { iss: sigPad($("#padIss")), rec: sigPad($("#padRec")) } };
  if (mine) SIG.pads.iss.load(mine);
  if (tb.imza && tb.imza.startsWith("data:image/")) SIG.pads.rec.load(tb.imza);
}
async function pdfGo(withSig) {
  const i = S.items.find((x) => x._id === curId); if (!i || !SIG) return;
  const lg = SIG.lg;
  let sig = null;
  if (withSig) {
    const { iss, rec } = SIG.pads;
    if (iss.isEmpty() && rec.isEmpty()) { toast(t("needSign")); return; }
    const issImg = iss.isEmpty() ? "" : iss.data();
    const recName = $("#recName").value.trim();
    try {
      if (issImg && $("#remSig").checked) localStorage.setItem(sigKey(), issImg);
      if (!$("#remSig").checked) localStorage.removeItem(sigKey());
    } catch {}
    const tb = i.teblig || {};
    const recImg = rec.isEmpty() ? "" : rec.dirty ? rec.data() : tb.imza || rec.data();
    sig = { iss: issImg, rec: recImg, recName, date: rec.dirty || !tb.t ? today() : String(tb.t).slice(0, 10), issDate: today() };
    if (recImg && (rec.dirty || recName !== (tb.ad || ""))) {
      const now = new Date().toISOString();
      commitSoft(updateDoc(doc(db, "ncr", i._id), {
        teblig: { ad: recName, imza: recImg, t: now, alan: S.profile.ad || "" },
        gecmis: [...(i.gecmis || []), { t: now, k: "sign", n: recName, u: S.profile.ad || "" }],
      }));
    }
  }
  closeSheet("sheet2"); SIG = null;
  await doPdf(lg, document.querySelector(`#sheet [data-a=pdf][data-l=${lg}]`), sig);
}

/* ---------- ЛСР технадзор: kabul / ret ---------- */
async function lsrKarar(btn, ok) {
  const i = S.items.find((x) => x._id === curId); if (!i || i.durum !== "kontrol") return;
  const note = ($("#dNote")?.value || "").trim();
  if (!ok && !note) { toast(t("lsrRedNeed")); $("#dNote")?.focus(); return; }
  if (!navigator.onLine) { toast(t("needOnline")); return; }
  btn.disabled = true;
  const now = new Date().toISOString(), u = S.profile.ad || "ЛСР";
  const up = ok
    ? { durum: "kapali", kapanis: now, kapanisNot: note || "Принято технадзором ЛСР", gecmis: [...(i.gecmis || []), { t: now, k: "close", u, n: note || "Принято технадзором ЛСР" }], guncelleme: now }
    : { durum: "acik", gecmis: [...(i.gecmis || []), { t: now, k: "status", d: "acik", u, n: "Технадзор ЛСР отклонил: " + note }], guncelleme: now };
  try { await updateDoc(doc(db, "ncr", i._id), up); toast(ok ? t("lsrKabulDone") : t("lsrRedDone")); }
  catch (e) { console.error(e); toast(t("syncErr")); btn.disabled = false; }
}

/* ---------- ЛСР'ye устранение aktı ---------- */
let LA = null;
const lsrSigner = () => { try { return JSON.parse(localStorage.getItem("uy-lsr-imzaci") || "null"); } catch { return null; } };
function openLsrAkt() {
  const i = S.items.find((x) => x._id === curId); if (!i) return;
  const items = splitItems(i.aciklama || i.baslik);
  const tarih = String(i.kapanis || today()).slice(0, 10);
  const sg = lsrSigner() || { fio: S.profile.ad || "", gorev: S.profile.gorev || "" };
  const nPh = (i.duzeltmeFoto || []).length + (i.kapanisFoto || []).filter((p) => !String(p.id).startsWith("lsr")).length;
  let mine = ""; try { mine = localStorage.getItem(sigKey()) || ""; } catch {}
  openSheet(`${bar(t("lsrAktT"))}
  <div class="form">
    <p class="note">${esc(t("lsrAktHint", [i.disNo || "—", fmt(i.disTarih)]))}</p>
    <label>${esc(t("lsrAktDate"))}<input type="date" id="laDate" value="${esc(tarih)}"></label>
    ${items.map((x, k) => `<div class="lsrrow"><div class="tx">${items.length > 1 ? k + 1 + ". " : ""}${esc(x.length > 220 ? x.slice(0, 220) + "…" : x)}</div>
      <div class="two"><label>${esc(t("lsrFixDate"))}<input type="date" data-la-d="${k}" value="${esc(tarih)}"></label>
      <label>${esc(t("lsrNot"))}<input data-la-n="${k}" placeholder="${esc(t("lsrNotPh"))}"></label></div></div>`).join("")}
    <p class="note mt">${esc(t("lsrPhotos", nPh))}</p>
    <div class="lbl">${esc(t("lsrAddPh"))}</div><div class="photos" id="laPhotos"></div>
    <label>${esc(t("lsrMer"))}<textarea id="laMer" rows="3" placeholder="${esc(t("lsrMerPh"))}">${esc(i.onlem || "")}</textarea></label>
    <label class="check"><input type="checkbox" id="laBefore" checked> ${esc(t("lsrBefore"))}</label>
    ${(i.fotolar || []).length ? `<div class="note">${esc(t("lsrBeforePick"))}</div><div class="bpick">${(i.fotolar || []).map((p) => `<label><input type="checkbox" data-bp="${esc(p.id)}" ${/^lsr\d+[pe]1$/.test(String(p.id)) ? "" : "checked"}><img src="${esc(p.th)}" alt=""></label>`).join("")}</div>` : ""}
    <div class="sigbox">
      <div class="lbl">${esc(t("lsrSigner"))}</div>
      <label>${esc(t("adSoyad"))}<input id="laFio" value="${esc(sg.fio)}"></label>
      <label>${esc(t("gorev"))}<input id="laGorev" value="${esc(sg.gorev)}" placeholder="Руководитель проекта"></label>
      <canvas class="pad" id="padLa"></canvas>
      <div class="sigrow"><label class="check"><input type="checkbox" id="laSign" ${mine ? "checked" : ""}> ${esc(t("lsrSignPut"))}</label><button type="button" data-a="sigClear" data-p="la">${esc(t("clear"))}</button></div>
    </div>
    ${i.durum !== "kapali" ? `<p class="note">${esc(t("lsrWillClose"))}</p>` : ""}
    <button class="primary wide" type="button" data-a="lsrGo">${esc(i.durum !== "kapali" ? t("lsrCloseMake") : t("lsrMake"))}</button>
  </div>`, "sheet2");
  $("#sheet2").dataset.kind = "lsr";
  SIG = { lg: "ru", pads: { la: sigPad($("#padLa")) } };
  if (mine) SIG.pads.la.load(mine);
  LA = { items, photos: [] };
  drawLaPhotos();
}
function drawLaPhotos() {
  const el = $("#laPhotos"); if (!el || !LA) return;
  el.innerHTML = photoGrid(LA.photos, "rmLa") + `<button type="button" class="addph" data-a="addLa">${esc(t("addPhoto"))}</button>`;
}
async function lsrGo(btn) {
  const i = S.items.find((x) => x._id === curId); if (!i || !LA) return;
  const aktTarih = $("#laDate").value || today();
  const rows = LA.items.map((text, k) => ({ text, tarih: $(`[data-la-d="${k}"]`).value || aktTarih, not: $(`[data-la-n="${k}"]`).value.trim() }));
  const signer = { fio: $("#laFio").value.trim(), gorev: $("#laGorev").value.trim() };
  try { localStorage.setItem("uy-lsr-imzaci", JSON.stringify(signer)); } catch {}
  const pad = SIG?.pads.la; let sig = "";
  if ($("#laSign").checked && pad && !pad.isEmpty()) { sig = pad.data(); try { localStorage.setItem(sigKey(), sig); } catch {} }
  const before = $("#laBefore").checked;
  const isClosed = i.durum === "kapali";
  if (!isClosed && !LA.photos.length && !(i.duzeltmeFoto || []).length && !confirm(t("lsrNoPhoto"))) return;
  const old = btn.textContent; btn.disabled = true; btn.textContent = t("prep");
  try {
    // yeni fotoğrafları kayda yaz; kapalı değilse kaydı da kapat
    // aynı fotoğraf ikinci kez seçildiyse ekleme
    const haveTh = new Set([...(i.kapanisFoto || []), ...(i.duzeltmeFoto || [])].map((p) => p.th));
    LA.photos = LA.photos.filter((p, k, arr) => !haveTh.has(p.th) && arr.findIndex((x) => x.th === p.th) === k);
    const newPh = LA.photos.map((p) => ({ id: p.id, th: p.th }));
    if (newPh.length || !isClosed) {
      const now = new Date().toISOString();
      const notes = rows.map((r, k) => (r.not ? (rows.length > 1 ? k + 1 + ". " : "") + r.not : "")).filter(Boolean).join("\n");
      const b = writeBatch(db);
      for (const p of LA.photos) { b.set(doc(db, "ncr", i._id, "foto", p.id), { d: p.full, tur: "kapanis", t: now }); fullCache.set(p.id, p.full); }
      const patch = { kapanisFoto: [...(i.kapanisFoto || []), ...newPh], guncelleme: now };
      // Akt hazırlanınca kayıt kapanmaz: ЛСР kabul edene kadar "Kontrol bekliyor"da kalır
      if (!isClosed) Object.assign(patch, { durum: "kontrol", ...(notes ? { duzeltmeNot: notes } : {}), gecmis: [...(i.gecmis || []), { t: now, k: "status", d: "kontrol", u: S.profile.ad || "", n: "Акт об устранении сформирован, направлен в ЛСР" + (notes ? ": " + notes : "") }] });
      b.update(doc(db, "ncr", i._id), patch);
      commitSoft(b.commit());
      i.kapanisFoto = patch.kapanisFoto;
    }
    const after = [...(i.duzeltmeFoto || []), ...(i.kapanisFoto || []).filter((p) => !String(p.id).startsWith("lsr"))];
    const sec = new Set([...document.querySelectorAll("[data-bp]:checked")].map((x) => x.dataset.bp));
    const bl = before ? (i.fotolar || []).filter((p) => sec.has(p.id)).slice(0, 8) : [];
    const load = async (arr) => (await Promise.all(arr.map((p) => fullPhoto(i._id, p)))).filter(Boolean);
    const uniq = (arr) => arr.filter((d, k) => arr.indexOf(d) === k);
    const photos = uniq(await load(after)), oncesi = await load(bl);
    const mer = ($("#laMer")?.value || "").trim();
    if (mer && mer !== (i.onlem || "")) commitSoft(updateDoc(doc(db, "ncr", i._id), { onlem: mer }));
    const b64 = await makeLsrAkt({ i, ayar: S.ayar, fmt, rows, aktTarih, signer, sig, photos, oncesi, mer });
    const name = `Акт об устранении нарушений по предписанию №${String(i.disNo || noStr(i)).replace(/[\\/:*?"<>|]/g, "-")} от ${fmt(i.disTarih)}.pdf`;
    await saveAndShare(name, b64, "application/pdf");
    // PDF'i kayda sakla (900 KB'lık parçalar), sonra listeden tekrar açılabilsin
    const aid = "a" + Date.now().toString(36), CH = 850000, parts = Math.ceil(b64.length / CH);
    const meta = { id: aid, t: new Date().toISOString(), tarih: aktTarih, u: S.profile.ad || "", ad: name, n: parts };
    (async () => {
      try {
        let b = writeBatch(db), sz = 0;
        for (let k = 0; k < parts; k++) {
          const d = b64.slice(k * CH, (k + 1) * CH);
          if (sz && sz + d.length > 7e6) { await b.commit(); b = writeBatch(db); sz = 0; }
          b.set(doc(db, "ncr", i._id, "akt", `${aid}_${k}`), { d }); sz += d.length;
        }
        b.update(doc(db, "ncr", i._id), { lsrAkt: { t: meta.t, tarih: aktTarih, u: meta.u }, lsrAktlar: [...(i.lsrAktlar || []), meta] });
        await commitSoft(b.commit());
      } catch (e) { console.warn("akt kaydı", e); toast(t("aktSaveErr")); }
    })();
    closeSheet("sheet2"); SIG = null; LA = null;
  } catch (e) { console.error(e); toast(t("pdfErr")); }
  btn.disabled = false; btn.textContent = old;
}

async function doExcel() {
  const head = t("xl");
  const rows = S.items.slice().sort((a, b) => (a.no || 1e9) - (b.no || 1e9)).map((i) => [noStr(i) + (i.disNo ? " / ЛСР " + i.disNo : ""), i.baslik, i.blok, i.kat, i.aks, catN(i.kategori), sevN(i.onem), durN(i.durum), i.firmaAd, fmt(i.termin), fmt(i.acilis), i.acanAd, i.kapanis ? fmt(i.kapanis) : "", i.aciklama, i.normatif || "", i.onlem || "", i.duzeltmeNot || "", i.kapanisNot || ""]);
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  ws["!cols"] = head.map((_, k) => ({ wch: [10, 34, 12, 6, 10, 22, 11, 16, 24, 11, 11, 18, 11, 50, 50, 40, 40, 40][k] || 14 }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, getLang() === "ru" ? "Несоответствия" : "Uygunsuzluklar");
  const lsr = S.items.filter((i) => i.kaynak === "LSR").sort((a, b) => (a.satir || 0) - (b.satir || 0) || (a.disTarih || "").localeCompare(b.disTarih || ""));
  if (lsr.length) {
    const h2 = ["№ п.п.", "№ предписания", "Дата", "ОТ/СМР", "Содержание Предписания", "Срок устранения", "Устранено/Не устранено", "№ акта об устранении", "Дата устранения", "Ответственный", "Статус в приложении", "№ в приложении"];
    const r2 = lsr.map((i, k) => [k + 1, i.disNo, fmt(i.disTarih), i.disTur || "", i.aciklama, fmt(i.termin), i.durum === "kapali" ? "√" : "", i.durum === "kapali" ? i.disNo : "", i.durum === "kapali" ? fmt(i.lsrAkt?.tarih || i.kapanis) : "", i.firmaAd || "", DUR_RU[i.durum] || i.durum, noStr(i)]);
    const w2 = XLSX.utils.aoa_to_sheet([h2, ...r2]);
    w2["!cols"] = [6, 12, 11, 8, 70, 12, 12, 14, 12, 16, 14, 10].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, w2, "Реестр ЛСР");
  }
  try { await saveAndShare(`${getLang() === "ru" ? "Nesootvetstviya" : "Uygunsuzluklar"}_${today()}.xlsx`, XLSX.write(wb, { type: "base64", bookType: "xlsx" }), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); }
  catch (e) { toast(t("errGeneric")); }
}

/* ---------- profil ---------- */
function openProfile() {
  openSheet(`${bar(t("profile"), `<button class="primary" type="button" data-a="saveProfile">${esc(t("save"))}</button>`)}
  <div class="form">
    <dl class="kv"><dt>${esc(t("email"))}</dt><dd>${esc(S.user.email)}</dd><dt>${esc(t("rol"))}</dt><dd>${esc(rolN(S.profile.rol))}</dd>
    ${S.profile.firmaId ? `<dt>${esc(t("firm"))}</dt><dd>${esc(S.firms[S.profile.firmaId]?.ad || "")}</dd>` : ""}</dl>
    <label>${esc(t("adSoyad"))}<input id="pAd" value="${esc(S.profile.ad || "")}"></label>
    <label>${esc(t("gorev"))}<input id="pGorev" value="${esc(S.profile.gorev || "")}" placeholder="${esc(t("phGorev"))}"></label>
    <p class="note">${esc(t("profileNote"))}</p>
    <label class="check"><input type="checkbox" data-a="autoTr" ${isAutoTr() ? "checked" : ""}> ${esc(t("autoTrSetting"))}</label>
    <div class="sigbox"><div class="lbl">${esc(t("pushTitle"))}</div><p class="note" id="pushInfo">…</p><button type="button" data-a="pushOn">${esc(t("pushOnBtn"))}</button></div>
    <button type="button" data-a="resetMine">${esc(t("changePass"))}</button>
    <button type="button" class="danger" data-a="logout">${esc(t("logout"))}</button>
    <p class="note">v${esc(window.APP_VERSION || "1.0")}</p>
  </div>`);
  $("#sheet").dataset.kind = "profile";
  pushStatus().then((st) => { const el = $("#pushInfo"); if (el) el.textContent = t("push_" + st); });
}

/* ---------- admin paneli ---------- */
let adminTab = "users", usersUnsub = null;
function openAdmin() {
  if (S.users.some((u) => u.basvuru && u.aktif === false)) adminTab = "users";
  if (!usersUnsub) usersUnsub = onSnapshot(collection(db, "users"), (s) => { S.users = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (sheetOpen("admin") && adminTab === "users") renderAdmin(); }, () => {});
  $("#sheet").dataset.kind = "admin"; renderAdmin(); $("#sheet").classList.add("on"); $("#sheet").scrollTop = 0;
}
/* ---------- LSR предписания içe aktarma (admin) ---------- */
const TRL = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "c", ш: "s", щ: "s", ы: "i", э: "e", ю: "u", я: "a", ğ: "g", ü: "u", ş: "s", ı: "i", ö: "o", ç: "c", y: "i", x: "h", w: "v" };
const firmKey = (s) => String(s || "").toLowerCase().replace(/ооо|зао|llc|«|»|"/g, "").split("").map((c) => TRL[c] ?? c).join("").replace(/[^a-z0-9]/g, "").replace(/(.)\1+/g, "$1");
function findFirm(ad) {
  if (ad === "Енигюн") { const own = firmList(true).find((f) => f.bizim); if (own) return own.id; }
  const k = firmKey(ad);
  const f = firmList(true).find((f) => { const fk = firmKey(f.ad); return fk === k || (fk.length > 3 && k.length > 3 && (fk.includes(k) || k.includes(fk))); });
  return f?.id || "";
}
let importing = false;
async function lsrImport(input) {
  const files = [...(input.files || [])]; input.value = "";
  if (!files.length || importing) return;
  if (!navigator.onLine) { toast(t("needOnline")); return; }
  const log = (m) => { const el = $("#impLog"); if (el) { el.textContent += m + "\n"; el.scrollTop = el.scrollHeight; } };
  importing = true; let added = 0, skipped = 0;
  try {
    for (const file of files) {
      log(`${file.name} …`);
      const data = JSON.parse(await file.text());
      if (data.tur === "LSR-alan") {
        // mevcut kayıtlarda boş alanları doldur (ör. мероприятие)
        const izin = ["onlem"];
        for (const r of data.kayitlar) {
          const ref = doc(db, "ncr", r.id), snap = await getDoc(ref);
          if (!snap.exists()) { skipped++; continue; }
          const cur = snap.data(), up = {};
          for (const [k, v] of Object.entries(r.alan || {})) if (izin.includes(k) && v && !cur[k]) up[k] = v;
          if (!Object.keys(up).length) { skipped++; continue; }
          await updateDoc(ref, up); added++;
        }
        continue;
      }
      if (data.tur === "LSR-akt") {
        // mevcut kayıtlara ЛСР kapanış aktı sayfalarını ekle; açıksa kapat
        for (const r of data.kayitlar) {
          const ref = doc(db, "ncr", r.id), snap = await getDoc(ref);
          if (!snap.exists()) { skipped++; continue; }
          const n = snap.data(), cur = n.kapanisFoto || [], have = new Set(cur.map((p) => p.id));
          const yeni = (r.fotolar || []).filter((p) => !have.has(p.id));
          if (!yeni.length && n.durum === "kapali") { skipped++; continue; }
          let b = writeBatch(db), sz = 0;
          for (const f of (data.fotolar[r.id] || []).filter((f) => !have.has(f.id))) {
            if (sz && sz + f.d.length > 7e6) { await b.commit(); b = writeBatch(db); sz = 0; }
            b.set(doc(db, "ncr", r.id, "foto", f.id), { d: f.d, tur: "kapanis", t: new Date().toISOString() }); sz += f.d.length;
          }
          const up = { kapanisFoto: [...cur, ...yeni], guncelleme: new Date().toISOString() };
          if (n.durum !== "kapali") {
            const t = r.kapanis || new Date().toISOString(), g = [...(n.gecmis || []), { t, k: "close", u: "ЛСР", n: r.kapanisNot || "" }];
            Object.assign(up, { durum: "kapali", kapanis: t, kapanisNot: r.kapanisNot || "", gecmis: g, "bild.say": g.length });
          }
          b.update(ref, up);
          await b.commit(); added++;
        }
        continue;
      }
      if (data.tur === "LSR-ek") {
        // mevcut kayıtlara eksik fotoğrafları ekle
        for (const r of data.kayitlar) {
          const ref = doc(db, "ncr", r.id), snap = await getDoc(ref);
          if (!snap.exists()) { skipped++; continue; }
          const cur = snap.data().fotolar || [], have = new Set(cur.map((p) => p.id));
          const yeni = (r.fotolar || []).filter((p) => !have.has(p.id));
          if (!yeni.length) { skipped++; continue; }
          let b = writeBatch(db), sz = 0;
          for (const f of (data.fotolar[r.id] || []).filter((f) => !have.has(f.id))) {
            if (sz && sz + f.d.length > 7e6) { await b.commit(); b = writeBatch(db); sz = 0; }
            b.set(doc(db, "ncr", r.id, "foto", f.id), { d: f.d, tur: f.tur, t: new Date().toISOString() }); sz += f.d.length;
          }
          b.update(ref, { fotolar: [...cur, ...yeni] });
          await b.commit(); added++;
        }
        continue;
      }
      if (data.tur !== "LSR-ice-aktar") { log(t("impBad")); continue; }
      for (const ad of [...new Set(data.kayitlar.map((r) => r.firmaAd).filter(Boolean))]) {
        if (!findFirm(ad)) {
          const ref = doc(collection(db, "firmalar"));
          await setDoc(ref, { ad, aktif: true });
          S.firms[ref.id] = { ad, aktif: true };
          log(t("impFirmNew", ad));
        }
      }
      for (const r of data.kayitlar) {
        const ref = doc(db, "ncr", r.id);
        if ((await getDoc(ref)).exists()) { skipped++; continue; }
        // önce tam boy fotoğraflar (paket başına ~7 MB)
        let b = writeBatch(db), sz = 0;
        for (const f of data.fotolar[r.id] || []) {
          if (sz && sz + f.d.length > 7e6) { await b.commit(); b = writeBatch(db); sz = 0; }
          b.set(doc(db, "ncr", r.id, "foto", f.id), { d: f.d, tur: f.tur === "duzeltme" ? "kapanis" : f.tur, t: r.disTarih || "" });
          sz += f.d.length;
        }
        if (sz) await b.commit();
        const firmaId = findFirm(r.firmaAd);
        const now = new Date().toISOString();
        const acilis = r.disTarih ? r.disTarih + "T09:00:00.000Z" : now;
        const kapali = r.durum === "kapali";
        const kap = kapali ? (r.kapanis || r.termin || r.disTarih) + "T15:00:00.000Z" : "";
        const g = [{ t: acilis, k: "open", u: "ЛСР" }];
        if (kapali) g.push({ t: kap, k: "close", u: "ЛСР", n: r.kapanisNot || "" });
        else if (r.durumNot) g.push({ t: now, k: "status", d: "acik", u: "ЛСР", n: r.durumNot });
        await runTransaction(db, async (tx) => {
          const cnt = doc(db, "config", "counter"); const c = await tx.get(cnt);
          const n = (c.exists() ? c.data().n : 0) + 1;
          tx.set(cnt, { n });
          tx.set(ref, {
            no: n, kaynak: "LSR", disNo: r.disNo || "", disTarih: r.disTarih || "", disTur: r.disTur || "", satir: r.satir || 0,
            baslik: r.baslik, aciklama: r.aciklama || "", normatif: r.normatif || "", onlem: r.onlem || "",
            blok: r.blok || "", kat: r.kat || "", aks: r.aks || "", kategori: r.kategori, onem: r.onem,
            firmaId, firmaAd: S.firms[firmaId]?.ad || r.firmaAd || "", termin: r.termin || "",
            durum: r.durum, acan: S.user.uid, acanAd: "ЛСР", acilis,
            fotolar: r.fotolar || [], kapanisFoto: r.duzeltmeFoto || [],
            ...(kapali ? { kapanis: kap, kapanisNot: r.kapanisNot || "" } : {}),
            gecmis: g, guncelleme: now,
            // kapalılar için bildirim gitmesin; açıklar taşerona bir kez "yeni" olarak gider, eski terminler için "termin geçti" yağmuru olmasın
            bild: { say: kapali ? g.length : 0, gec: r.termin || "" },
          });
        });
        added++;
        if (added % 10 === 0) log(t("impProg", [added, skipped]));
      }
    }
    log(t("impDone", [added, skipped])); toast(t("impDone", [added, skipped]));
  } catch (e) {
    console.error(e); log(t("impErr") + " " + (e.message || e));
  }
  importing = false;
}
function renderAdmin() {
  const tabs = ["users", "firms", "settings"].map((k) => `<button type="button" data-a="atab" data-t="${k}" aria-pressed="${adminTab === k}">${esc(t("tab_" + k))}</button>`).join("");
  let body = "";
  if (adminTab === "users") {
    const us = S.users.slice().sort((a, b) => (b.basvuru && b.aktif === false) - (a.basvuru && a.aktif === false) || (a.ad || "").localeCompare(b.ad || ""));
    body = `<button class="primary wide" type="button" data-a="userForm">${esc(t("addUser"))}</button>
      <div class="rows">${us.map((u) => `<button type="button" class="urow ${u.aktif === false ? "off" : ""}" data-a="userForm" data-id="${esc(u.id)}">
        <b>${esc(u.ad || "—")}</b><span>${esc(u.email || "")}</span><span class="tag">${esc(rolN(u.rol))}${u.firmaId ? " · " + esc(S.firms[u.firmaId]?.ad || "") : ""}</span>${u.basvuru && u.aktif === false ? `<span class="tag wait">${esc(t("waitApprove"))}</span>` : u.aktif === false ? `<span class="tag off">${esc(t("passive"))}</span>` : ""}</button>`).join("")}</div>`;
  } else if (adminTab === "firms") {
    body = `<p class="note">${esc(t("firmsNote"))}</p>
      <div class="addrow"><input id="newFirm" placeholder="${esc(t("phFirm"))}"><button class="primary" type="button" data-a="addFirm">${esc(t("add"))}</button></div>
      <div class="rows">${firmList(true).map((f) => `<div class="frow ${f.aktif === false ? "off" : ""}"><input data-fid="${esc(f.id)}" value="${esc(f.ad)}" aria-label="${esc(t("firm"))}">
        <button type="button" data-a="saveFirm" data-id="${esc(f.id)}">${esc(t("save"))}</button>
        <button type="button" class="${f.bizim ? "ok" : ""}" data-a="ownFirm" data-id="${esc(f.id)}" aria-pressed="${!!f.bizim}">${esc(f.bizim ? t("ownFirmOn") : t("ownFirm"))}</button>
        <button type="button" class="danger" data-a="delFirm" data-id="${esc(f.id)}">${esc(t("del2"))}</button></div>`).join("") || `<div class="empty">${esc(t("noFirms"))}</div>`}</div>`;
  } else {
    body = `<p class="note">${esc(t("settingsNote"))}</p>
      <label>${esc(t("setFirma"))}<input id="aFirma" value="${esc(S.ayar.firma || "")}" placeholder="ООО «…»"></label>
      <label>${esc(t("setProje"))}<input id="aProje" value="${esc(S.ayar.proje || "")}" placeholder="ЖК «…», корпус 1"></label>
      <label>${esc(t("setIsveren"))}<input id="aIsveren" value="${esc(S.ayar.isveren || "")}" placeholder="ООО «…»"></label>
      <button class="primary wide" type="button" data-a="saveAyar">${esc(t("save"))}</button>
      <div class="lbl mt">${esc(t("lsrSetT"))}</div><p class="note">${esc(t("lsrSetNote"))}</p>
      ${Object.keys(LSR_VARS).map((k) => `<label>${esc(t("ls_" + k))}<textarea id="a_${k}" rows="${k === "lsrObj" ? 3 : 1}">${esc(lsrVal(S.ayar, k))}</textarea></label>`).join("")}
      <button class="primary wide" type="button" data-a="saveLsr">${esc(t("save"))}</button>
      <div class="lbl mt">${esc(t("impTitle"))}</div><p class="note">${esc(t("impNote"))}</p>
      <label class="btnfile">${esc(t("impPick"))}<input id="impFile" type="file" accept=".json,application/json" multiple hidden></label>
      <div id="impLog" class="implog"></div>`;
  }
  $("#sheet").innerHTML = `${bar(t("adminPanel"))}<div class="form"><div class="seg tabs">${tabs}</div>${body}</div>`;
}
function openUserForm(id) {
  const u = id ? S.users.find((x) => x.id === id) : null;
  openSheet(`${bar(u ? t("editUser") : t("addUser"), `<button class="primary" type="button" data-a="saveUser" ${u ? `data-id="${esc(u.id)}"` : ""}>${esc(t("save"))}</button>`)}
  <div class="form">
    <label>${esc(t("adSoyad"))}<input id="uAd" value="${esc(u?.ad || "")}"></label>
    ${u ? `<dl class="kv"><dt>${esc(t("email"))}</dt><dd>${esc(u.email)}</dd></dl>`
        : `<label>${esc(t("email"))}<input id="uEmail" type="email" inputmode="email"></label>
           <label>${esc(t("tempPass"))}<input id="uPass" type="text" value="${esc(rid().slice(0, 8))}"></label><p class="note">${esc(t("tempPassNote"))}</p>`}
    <label>${esc(t("gorev"))}<input id="uGorev" value="${esc(u?.gorev || "")}" placeholder="${esc(t("phGorev"))}"></label>
    <label>${esc(t("rol"))}<select id="uRol">${["sef", "taseron", "lsr", "bot", "admin"].map((r) => `<option value="${r}">${esc(rolN(r))}</option>`).join("")}</select></label>
    <label id="uFirmWrap">${esc(t("firm"))}<select id="uFirma"><option value="">${esc(t("chooseFirm"))}</option>${firmList().map((f) => `<option value="${esc(f.id)}">${esc(f.ad)}</option>`).join("")}</select></label>
    <p class="note">${esc(t("rolesNote"))}</p>
    ${u?.basvuru && u.aktif === false ? `<div class="pendbox">${esc(t("approveNote"))}</div><button class="ok wide" type="button" data-a="approveUser" data-id="${esc(u.id)}">${esc(t("approve2"))}</button>` : ""}
    ${u ? `<label class="check"><input type="checkbox" id="uAktif" ${u.aktif !== false ? "checked" : ""}> ${esc(t("activeUser"))}</label>
           <button type="button" data-a="resetUser" data-email="${esc(u.email)}">${esc(t("sendReset"))}</button>` : ""}
  </div>`, "sheet2");
  $("#sheet2").dataset.kind = "user";
  $("#uRol").value = u?.rol || "sef"; $("#uFirma").value = u?.firmaId || "";
  const sync = () => ($("#uFirmWrap").style.display = $("#uRol").value === "taseron" ? "" : "none");
  $("#uRol").addEventListener("change", sync); sync();
}
async function saveUser(id, btn, el2approve = false) {
  const rol = $("#uRol").value;
  const prev = id ? S.users.find((x) => x.id === id) : null;
  const ownId = firmList().find((f) => f.bizim)?.id || "";
  const firmaId = rol === "taseron" ? $("#uFirma").value : rol === "sef" ? (prev?.firmaId && S.firms[prev.firmaId]?.bizim ? prev.firmaId : ownId) : "";
  if (rol === "taseron" && !firmaId) { toast(t("needFirm")); return; }
  const data = { ad: $("#uAd").value.trim(), gorev: $("#uGorev").value.trim(), rol, firmaId };
  if (!navigator.onLine) { toast(t("needOnline")); return; }
  btn.disabled = true;
  try {
    if (id) {
      if (id === S.user.uid && (rol !== "admin" || !$("#uAktif").checked)) { toast(t("selfAdmin")); btn.disabled = false; return; }
      const ak = el2approve ? true : $("#uAktif").checked;
      await updateDoc(doc(db, "users", id), { ...data, aktif: ak, ...(ak ? { basvuru: false } : {}) });
      if (el2approve) toast(t("approved"));
    } else {
      const email = $("#uEmail").value.trim(), pass = $("#uPass").value;
      if (!email || pass.length < 6) { toast(t("errWeak")); btn.disabled = false; return; }
      // Admin'in oturumunu bozmadan yeni kullanıcı oluşturmak için ikinci bir Firebase örneği
      const sec = initializeApp(firebaseConfig, "ikincil-" + rid());
      const secAuth = initializeAuth(sec, { persistence: inMemoryPersistence });
      const cred = await createUserWithEmailAndPassword(secAuth, email, pass);
      await signOut(secAuth);
      await setDoc(doc(db, "users", cred.user.uid), { ...data, email, aktif: true, olusturma: new Date().toISOString() });
      toast(t("userCreated"));
    }
    closeSheet("sheet2");
  } catch (e) { toast(authErr(e)); }
  btn.disabled = false;
}

/* ---------- oturum akışı ---------- */
function startMain() {
  try { if (isLsr() && !localStorage.getItem("uy-lang")) setLang("ru"); } catch {}
  const key = S.user.uid + S.profile.rol + (S.profile.firmaId || "");
  if (mainStarted === key) { viewMain(); return; }
  stopSubs(); mainStarted = key; S.ready = false; S.items = [];
  subs.push(onSnapshot(collection(db, "firmalar"), (s) => { S.firms = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); renderSelects(); renderList(); refreshFormFirms(); if (sheetOpen("admin")) renderAdmin(); }, retryMain));
  if (isAdmin()) {
    usersUnsub?.();
    usersUnsub = onSnapshot(collection(db, "users"), (s) => {
      S.users = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      const n = S.users.filter((u) => u.basvuru && u.aktif === false).length, b = $("#pendBadge");
      if (b) { b.hidden = !n; b.textContent = n; }
      if (sheetOpen("admin") && adminTab === "users") renderAdmin();
    }, () => {});
  }
  subs.push(onSnapshot(doc(db, "config", "ayar"), (s) => { S.ayar = s.exists() ? s.data() : {}; }, retryMain));
  const q = isStaff() ? collection(db, "ncr") : isLsr() ? query(collection(db, "ncr"), where("kaynak", "==", "LSR")) : query(collection(db, "ncr"), where("firmaId", "==", S.profile.firmaId || "-"));
  subs.push(onSnapshot(q, { includeMetadataChanges: true }, (s) => {
    S.items = s.docs.map((d) => ({ ...d.data(), _id: d.id, _pending: d.metadata.hasPendingWrites }));
    S.ready = true; retries = 0; renderList();
    if (sheetOpen("det") && !D.mode) renderDet();
    if (!s.metadata.fromCache) assignNumbers();
  }, (e) => { S.ready = true; renderList(); if (retries >= 3) toast(t("readErr") + " (" + e.code + ")"); retryMain(e); }));
  viewMain();
  saveDil();
  setupPush(false);
}

/* ---------- bildirimler ---------- */
let pushState = "";
function saveDil() {
  if (S.user && S.profile && S.profile.dil !== getLang()) commitSoft(updateDoc(doc(db, "users", S.user.uid), { dil: getLang() }));
}
async function setupPush(ask) {
  if (!S.user || !S.profile) return;
  pushState = await enablePush(fbApp, {
    ask: ask || isNativeApp(),
    onToken: (tok) => {
      if ((S.profile.fcm || []).includes(tok)) return;
      commitSoft(updateDoc(doc(db, "users", S.user.uid), { fcm: arrayUnion(tok), dil: getLang() }));
    },
    onForeground: (title, body) => toast([title, body].filter(Boolean).join(" — ")),
  });
  if (ask && pushState === "granted") toast(t("pushOn"));
  if (ask && pushState === "denied") toast(t("pushDenied"));
  drawPushBanner();
}
const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();
function drawPushBanner() {
  const el = $("#pushBanner"); if (!el) return;
  let off = false; try { off = localStorage.getItem("uy-push-gizle") === "1"; } catch {}
  el.hidden = pushState !== "prompt" || off;
}
// Bir dinleme koparsa (ör. yetki henüz sunucuya yansımadıysa) 3 sn sonra baştan bağlan
let retries = 0, retryTimer = null;
function retryMain(e) {
  console.warn("dinleme hatası", e?.code);
  if (retryTimer || retries >= 5 || !S.user || !S.profile) return;
  retries++;
  retryTimer = setTimeout(() => { retryTimer = null; if (S.user && S.profile) { mainStarted = ""; startMain(); } }, 3000);
}
function watchProfile(u) {
  profileUnsub?.();
  profileUnsub = onSnapshot(doc(db, "users", u.uid), { includeMetadataChanges: true }, async (snap) => {
    if (!snap.exists()) {
      if (snap.metadata.fromCache) { if (!navigator.onLine) viewNoAccess(false); return; }
      try {
        const setup = await getDoc(doc(db, "config", "setup"));
        if (!setup.exists()) viewSetup(); else viewRegister();
      } catch { viewNoAccess(false); }
      return;
    }
    // Kendi yazdığımız profil henüz sunucuya ulaşmadıysa bekle (yoksa kurallar dinlemeleri reddeder)
    if (snap.metadata.hasPendingWrites && !mainStarted) return;
    if (S.profile && JSON.stringify(S.profile) === JSON.stringify(snap.data()) && mainStarted) return;
    S.profile = snap.data();
    if (S.profile.aktif === false) {
      stopSubs();
      if (S.profile.basvuru) viewSimple(t("pendTitle"), `<p>${esc(t("pendText"))}</p><p class="muted">${esc(S.profile.ad || "")} · ${esc(S.user.email || "")}</p><button type="button" class="wide" data-a="logout">${esc(t("logout"))}</button>`);
      else viewNoAccess(true);
      return;
    }
    if (!sheetOpen("form") && !sheetOpen("profile")) startMain();
    else { const k = S.user.uid + S.profile.rol + (S.profile.firmaId || ""); if (k !== mainStarted) startMain(); }
  }, () => viewNoAccess(false));
}

/* ---------- olaylar ---------- */
const A = {
  lang: (el) => { setLang(el.dataset.l); rerender(); saveDil(); },
  pushOn: () => setupPush(true).then(() => pushStatus().then((st) => { const el = $("#pushInfo"); if (el) el.textContent = t("push_" + st); })),
  pushHide: () => { try { localStorage.setItem("uy-push-gizle", "1"); } catch {} drawPushBanner(); },
  mode: (el) => { S.loginMode = el.dataset.m; viewLogin(); },
  async doLogin(el) {
    const email = $("#lEmail").value.trim(), pass = $("#lPass").value;
    if (!email || !pass) return;
    el.disabled = true;
    try { await signInWithEmailAndPassword(auth, email, pass); } catch (e) { toast(authErr(e)); el.disabled = false; }
  },
  async doCreate(el) {
    const email = $("#lEmail").value.trim(), pass = $("#lPass").value;
    S.pendingName = $("#lAd").value.trim();
    el.disabled = true;
    try { await createUserWithEmailAndPassword(auth, email, pass); } catch (e) { toast(authErr(e)); el.disabled = false; }
  },
  async forgot() {
    const email = $("#lEmail").value.trim();
    if (!email) { toast(t("needEmail")); $("#lEmail").focus(); return; }
    try { await sendPasswordResetEmail(auth, email); toast(t("resetSent")); } catch (e) { toast(authErr(e)); }
  },
  async doSetup(el) {
    el.disabled = true;
    try {
      const b = writeBatch(db);
      b.set(doc(db, "users", S.user.uid), { ad: $("#sAd").value.trim(), gorev: $("#sGorev").value.trim(), email: S.user.email, rol: "admin", firmaId: "", aktif: true, olusturma: new Date().toISOString() });
      b.set(doc(db, "config", "setup"), { admin: S.user.uid });
      await b.commit();
      toast(t("setupDone"));
    } catch (e) { toast(t("errGeneric") + " (" + (e.code || "") + ")"); el.disabled = false; }
  },
  async logout() { closeSheet("sheet2"); closeSheet("sheet"); stopSubs(); usersUnsub?.(); usersUnsub = null; profileUnsub?.(); profileUnsub = null; await signOut(auth); },
  close: (el) => closeSheet(el.closest(".sheet").id),
  filt: (el) => { S.filt = S.filt === el.dataset.f ? "" : el.dataset.f; S.lim = 120; renderList(); },
  tab: (el) => { S.filt = el.dataset.f; S.lim = 120; renderList(); },
  more: () => { S.lim += 200; renderList(); },
  fav: (el) => toggleFav(el.dataset.id),
  listPdf: (el) => listPdf(el),
  sortSet: (el) => { S.sort = el.dataset.k; S.lim = 120; renderList(); },
  filtOpen: () => openFilters(),
  filtClear: () => { S.cat = S.firm = S.bina = S.zone = S.src = ""; renderSelects(); renderList(); },
  chipX: (el) => { S[el.dataset.k] = ""; renderList(); },
  dkSet: (el) => { S.dk = S.dk === el.dataset.k ? "" : el.dataset.k; S.filt = ""; S.lim = 120; renderList(); window.scrollTo({ top: ($("#tabs")?.offsetTop || 0) - 10, behavior: "smooth" }); },
  new: () => openForm(null),
  det: (el) => openDet(el.dataset.id),
  edit: () => { const i = S.items.find((x) => x._id === curId); if (i) openForm(i); },
  recPdf: async (el) => {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const ph = i.fotolar || []; if (!ph.length) { toast(t("listPdfNone")); return; }
    if (!navigator.onLine) { toast(t("needOnline")); return; }
    const sp = el.querySelector("span"), old = sp?.textContent; el.disabled = true; if (sp) sp.textContent = "…";
    try {
      // yalnızca uygunsuzluk / предписание sayfaları — kapanış aktı ve düzeltme fotoğrafları dahil değil
      const imgs = (await Promise.all(ph.map((p) => fullPhoto(i._id, p)))).filter(Boolean);
      const b64 = await imagesToPdf(imgs);
      const ad = (i.disNo ? `ЛСР ${i.disNo}` : noStr(i)) + (yer(i) ? " — " + yer(i) : "");
      await saveAndShare(`${ad}.pdf`.replace(/[\\/:*?"<>|]/g, "-").slice(0, 120), b64, "application/pdf");
    } catch (e) { console.error(e); toast(t("pdfErr")); }
    el.disabled = false; if (sp) sp.textContent = old;
  },
  onem: (el) => { F.onem = el.dataset.o; drawOnem(); },
  async addPhoto() { if (F.photos.length >= 6) { toast(t("maxPhotos")); return; } F.photos.push(...(await newPhotos()).slice(0, 6 - F.photos.length)); drawFormPhotos(); },
  rmPhoto: (el) => { const [p] = F.photos.splice(+el.dataset.k, 1); if (p && !p.isNew) F.removed.push(p.id); drawFormPhotos(); },
  saveForm: () => saveForm(),
  mode2: (el) => { const n = $("#dText"); if (n) D.note = n.value; D.mode = el.dataset.m; if (!D.mode) D.photos = []; renderDet(); },
  async addD() { const n = $("#dText"); if (n) D.note = n.value; if (D.photos.length >= 4) { toast(t("maxPhotos")); return; } D.photos.push(...(await newPhotos()).slice(0, 4 - D.photos.length)); renderDet(); },
  rmD: (el) => { const n = $("#dText"); if (n) D.note = n.value; D.photos.splice(+el.dataset.k, 1); renderDet(); },
  async sendFix() {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const note = $("#dText").value.trim();
    if (!note && !D.photos.length) { toast(t("needFixInfo")); return; }
    await writeStatus(i, { durum: "kontrol", duzeltmeNot: note, duzeltmeFoto: [...(i.duzeltmeFoto || []), ...D.photos.map((p) => ({ id: p.id, th: p.th }))] }, { k: "fix", n: note }, D.photos, "duzeltme");
  },
  async doClose() {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const note = $("#dText").value.trim();
    await writeStatus(i, { durum: "kapali", kapanis: new Date().toISOString(), kapanisNot: note, kapanisFoto: [...(i.kapanisFoto || []), ...D.photos.map((p) => ({ id: p.id, th: p.th }))] }, { k: "close", n: note }, D.photos, "kapanis");
    if (i.kaynak === "LSR" && !i.lsrAkt?.t) openLsrAkt();
  },
  async setDur(el) {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const d = el.dataset.d; if (d === i.durum) return;
    if (d === "kapali") { D.mode = "close"; renderDet(); return; }
    const n = ($("#dNote")?.value || "").trim();
    await writeStatus(i, { durum: d }, { k: "status", d, n }, [], "");
  },
  pdf: (el) => (isStaff() ? openSign(el.dataset.l) : doPdf(el.dataset.l, el, null)),
  sigClear: (el) => SIG?.pads[el.dataset.p]?.clear(),
  pdfGo: (el) => pdfGo(el.dataset.sign === "1"),
  lsrAkt: () => openLsrAkt(),
  lsrKabul: (el) => lsrKarar(el, true),
  lsrRed: (el) => lsrKarar(el, false),
  async oldAkt(el) {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const pages = (i.kapanisFoto || []).filter((p) => /^lsr\d+a\d+$/.test(String(p.id)));
    const old = el.textContent; el.disabled = true; el.textContent = t("prep");
    try {
      const imgsD = (await Promise.all(pages.map((p) => fullPhoto(i._id, p)))).filter(Boolean);
      const b64 = await imagesToPdf(imgsD);
      await saveAndShare(`Акт об устранении по предписанию №${String(i.disNo || "").replace(/[\\/:*?"<>|]/g, "-")} от ${fmt(i.disTarih)}.pdf`, b64, "application/pdf");
    } catch (e) { console.error(e); toast(t("pdfErr")); }
    el.disabled = false; el.textContent = old;
  },
  async aktOpen(el) {
    const i = S.items.find((x) => x._id === curId); const a = (i?.lsrAktlar || []).find((x) => x.id === el.dataset.id); if (!a) return;
    if (!navigator.onLine) { toast(t("needOnline")); return; }
    const old = el.textContent; el.disabled = true; el.textContent = t("prep");
    try {
      const parts = await Promise.all(Array.from({ length: a.n }, (_, k) => getDoc(doc(db, "ncr", i._id, "akt", `${a.id}_${k}`))));
      if (parts.some((p) => !p.exists())) throw new Error("eksik");
      await saveAndShare(a.ad, parts.map((p) => p.data().d).join(""), "application/pdf");
    } catch (e) { console.error(e); toast(t("aktLoadErr")); }
    el.disabled = false; el.textContent = old;
  },
  ozFirm: (el) => { S.firm = S.firm === el.dataset.id ? "" : el.dataset.id; renderSelects(); renderList(); },
  ozBina: (el) => { S.bina = S.bina === el.dataset.id ? "" : el.dataset.id; renderSelects(); renderList(); },
  ozZone: (el) => { S.zone = S.zone === el.dataset.id ? "" : el.dataset.id; renderList(); },
  async delPh(el) {
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = t("delSure"); return; }
    const key = el.dataset.sec === "d" ? "duzeltmeFoto" : "kapanisFoto", id = el.dataset.id;
    const b = writeBatch(db);
    b.delete(doc(db, "ncr", i._id, "foto", id));
    b.update(doc(db, "ncr", i._id), { [key]: (i[key] || []).filter((p) => p.id !== id), guncelleme: new Date().toISOString() });
    await commitSoft(b.commit()); toast(t("deleted"));
  },
  async addLa() { if (!LA) return; if (LA.photos.length >= 8) { toast(t("maxPhotos")); return; } LA.photos.push(...(await newPhotos()).slice(0, 8 - LA.photos.length)); drawLaPhotos(); },
  rmLa: (el) => { if (!LA) return; LA.photos.splice(+el.dataset.k, 1); drawLaPhotos(); },
  lsrGo: (el) => lsrGo(el),
  saveLsr: async () => { const o = {}; Object.keys(LSR_VARS).forEach((k) => (o[k] = $("#a_" + k).value.trim())); await commitSoft(setDoc(doc(db, "config", "ayar"), { ...S.ayar, ...o })); toast(t("saved")); },
  async del(el) {
    if (!el.dataset.sure) { el.dataset.sure = "1"; el.textContent = t("delSure"); return; }
    const i = S.items.find((x) => x._id === curId); if (!i) return;
    const b = writeBatch(db);
    [...(i.fotolar || []), ...(i.duzeltmeFoto || []), ...(i.kapanisFoto || [])].forEach((p) => b.delete(doc(db, "ncr", i._id, "foto", p.id)));
    b.delete(doc(db, "ncr", i._id));
    closeSheet("sheet"); await commitSoft(b.commit()); toast(t("deleted"));
  },
  excel: () => doExcel(),
  profile: () => openProfile(),
  async saveProfile() {
    const p = updateDoc(doc(db, "users", S.user.uid), { ad: $("#pAd").value.trim(), gorev: $("#pGorev").value.trim() });
    await commitSoft(p); closeSheet("sheet"); toast(t("saved"));
  },
  async resetMine() { try { await sendPasswordResetEmail(auth, S.user.email); toast(t("resetSent")); } catch (e) { toast(authErr(e)); } },
  admin: () => openAdmin(),
  atab: (el) => { adminTab = el.dataset.t; renderAdmin(); },
  userForm: (el) => { if (!S.firms || !firmList().length) toast(t("noFirmsNote")); openUserForm(el.dataset.id); },
  saveUser: (el) => saveUser(el.dataset.id, el),
  approveUser: (el) => saveUser(el.dataset.id, el, true),
  async doRegister(el) {
    const rol = $("#rRol").value === "sef" ? "sef" : "taseron";
    const ad = $("#rAd").value.trim(), firmaId = rol === "sef" ? R_OWN : $("#rFirma").value;
    if (!ad) { $("#rAd").focus(); toast(t("needName")); return; }
    if (rol === "taseron" && !firmaId) { toast(t("needFirm")); return; }
    el.disabled = true;
    try {
      await setDoc(doc(db, "users", S.user.uid), { ad, gorev: $("#rGorev").value.trim(), email: S.user.email, rol, firmaId, aktif: false, basvuru: true, olusturma: new Date().toISOString() });
      toast(t("regSent"));
    } catch (e) { toast(t("errGeneric") + " (" + (e.code || "") + ")"); el.disabled = false; }
  },
  async resetUser(el) { try { await sendPasswordResetEmail(auth, el.dataset.email); toast(t("resetSent")); } catch (e) { toast(authErr(e)); } },
  async addFirm() {
    const ad = $("#newFirm").value.trim(); if (!ad) return;
    await commitSoft(setDoc(doc(collection(db, "firmalar")), { ad, aktif: true }));
    $("#newFirm").value = ""; toast(t("saved"));
  },
  async saveFirm(el) {
    const ad = document.querySelector(`input[data-fid="${CSS.escape(el.dataset.id)}"]`).value.trim(); if (!ad) return;
    await commitSoft(updateDoc(doc(db, "firmalar", el.dataset.id), { ad })); toast(t("saved"));
  },
  async delFirm(el) {
    const id = el.dataset.id;
    if (!el.dataset.sure) {
      el.dataset.sure = "1"; el.textContent = t("sureShort");
      const r = S.items.filter((i) => i.firmaId === id).length, u = S.users.filter((x) => x.firmaId === id && x.aktif !== false).length;
      if (r || u) toast(t("firmInUse", { r, u }));
      return;
    }
    await commitSoft(deleteDoc(doc(db, "firmalar", id))); toast(t("deleted"));
  },
  trToggle: () => { D.orig = !D.orig; renderDet(); },
  async ownFirm(el) { const f = S.firms[el.dataset.id]; await commitSoft(updateDoc(doc(db, "firmalar", el.dataset.id), { bizim: !f?.bizim })); },
  autoTr: (el) => { setAutoTr(el.checked); renderList(); },
  async toggleFirm(el) { const f = S.firms[el.dataset.id]; await commitSoft(updateDoc(doc(db, "firmalar", el.dataset.id), { aktif: f?.aktif === false })); },
  async saveAyar() { await commitSoft(setDoc(doc(db, "config", "ayar"), { ...S.ayar, firma: $("#aFirma").value.trim(), proje: $("#aProje").value.trim(), isveren: $("#aIsveren").value.trim() })); toast(t("saved")); },
};
app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]"); if (!el || el.disabled) return;
  const f = A[el.dataset.a]; if (f) f(el, e);
});
app.addEventListener("change", (e) => {
  if (e.target.id === "impFile") { lsrImport(e.target); return; }
  if (e.target.id === "fNormSec" && e.target.value) {
    const ta = $("#fNorm"), ru = NORMLAR[+e.target.value]?.[0] || "";
    const lines = ta.value.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^\d+\.\s*/, ""));
    lines.push(ru); ta.value = lines.map((x, k) => `${k + 1}. ${x}`).join("\n"); e.target.value = "";
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
});
app.addEventListener("input", (e) => {
  if (e.target.id === "q") { S.q = e.target.value; renderList(); }
  if (e.target.id === "fCat") { S.cat = e.target.value; renderList(); }
  if (e.target.id === "fFirm") { S.firm = e.target.value; renderList(); }
  if (e.target.id === "fSrc") { S.src = e.target.value; renderList(); }
  if (e.target.id === "fBina") { S.bina = e.target.value; renderList(); }
  if (e.target.id === "fZone") { S.zone = e.target.value; renderList(); }
});
app.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.target.id === "lPass" || e.target.id === "lEmail")) { const b = view.querySelector("[data-a=doLogin],[data-a=doCreate]"); b?.click(); }
});

function rerender() {
  if (!configured) return viewConfigMissing();
  if (!S.user) return viewLogin();
  if (!S.profile) return viewLoading();
  if (mainStarted) {
    viewMain();
    if (sheetOpen("det")) renderDet();
    if (sheetOpen("admin")) renderAdmin();
  }
}

const setOnline = () => { S.online = navigator.onLine; const b = $("#offline"); if (b) b.hidden = S.online; if (S.online) assignNumbers(); };
window.addEventListener("online", setOnline); window.addEventListener("offline", setOnline);

onBackButton(() => {
  if ($("#sheet2").classList.contains("on") || $("#sheet").classList.contains("on")) closeSheet();
  else exitApp();
});

/* ---------- başlat ---------- */
if (!configured) viewConfigMissing();
else {
  viewLoading();
  onAuthStateChanged(auth, (u) => {
    S.user = u; S.profile = null;
    if (!u) { stopSubs(); profileUnsub?.(); profileUnsub = null; S.loginMode = "login"; viewLogin(); return; }
    viewLoading(); watchProfile(u);
  });
}
