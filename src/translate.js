// Kullanıcının yazdığı metinleri (başlık, açıklama, notlar) seçili dile otomatik çevirir.
// Ücretsiz Google Çeviri adresini kullanır; sonuçlar telefonda saklanır, aynı metin bir daha çevrilmez.
// İnternet yoksa ya da servis cevap vermezse orijinal metin gösterilir.
import { Capacitor, CapacitorHttp } from "@capacitor/core";

const mem = new Map();
const pending = new Map();
const LS = "uy-ceviri:";
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; };
const keyOf = (text, tl) => tl + ":" + hash(text);

let enabled = true;
try { enabled = localStorage.getItem("uy-ceviri-acik") !== "0"; } catch {}
export const isAutoTr = () => enabled;
export function setAutoTr(v) { enabled = !!v; try { localStorage.setItem("uy-ceviri-acik", v ? "1" : "0"); } catch {} }

// Önbellekte varsa çeviriyi döndürür, yoksa undefined
export function cachedTr(text, tl) {
  if (!text) return text;
  const k = keyOf(text, tl);
  if (mem.has(k)) return mem.get(k);
  try { const v = localStorage.getItem(LS + k); if (v !== null) { mem.set(k, v); return v; } } catch {}
  return undefined;
}

let active = 0; const queue = [];
const slot = () => new Promise((r) => { if (active < 3) { active++; r(); } else queue.push(r); });
const free = () => { active--; const n = queue.shift(); if (n) { active++; n(); } };

async function request(text, tl) {
  const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + tl + "&dt=t&q=" + encodeURIComponent(text);
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url, responseType: "json", connectTimeout: 8000, readTimeout: 8000 });
    return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
  }
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctl.signal }); return await r.json(); } finally { clearTimeout(tm); }
}

// Çeviriyi getirir (önbellek → servis). Başarısızsa null.
export async function translate(text, tl) {
  if (!text || !text.trim()) return text;
  const c = cachedTr(text, tl); if (c !== undefined) return c;
  if (!navigator.onLine) return null;
  const k = keyOf(text, tl);
  if (pending.has(k)) return pending.get(k);
  const p = (async () => {
    await slot();
    try {
      const j = await request(text.slice(0, 4500), tl);
      const out = (j?.[0] || []).map((x) => x?.[0] || "").join("") || text;
      const res = j?.[2] === tl ? text : out;
      mem.set(k, res); try { localStorage.setItem(LS + k, res); } catch {}
      return res;
    } catch { return null; } finally { free(); pending.delete(k); }
  })();
  pending.set(k, p);
  return p;
}
