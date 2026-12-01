// Telefon özellikleri: kamera, dosya paylaşma, geri tuşu. Tarayıcıda denerken yedek yollar kullanılır.
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { App } from "@capacitor/app";

export const isNative = Capacitor.isNativePlatform();

// Fotoğraf çek / galeriden seç → dataURL listesi
export async function pickPhotos(labels) {
  if (isNative) {
    try {
      const r = await Camera.getPhoto({
        quality: 80, width: 1600, height: 1600, correctOrientation: true,
        resultType: CameraResultType.DataUrl, source: CameraSource.Prompt,
        promptLabelHeader: labels.header, promptLabelPhoto: labels.gallery,
        promptLabelPicture: labels.camera, promptLabelCancel: labels.cancel,
      });
      return r?.dataUrl ? [r.dataUrl] : [];
    } catch {
      return []; // kullanıcı vazgeçti
    }
  }
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
    inp.onchange = async () => {
      const files = [...(inp.files || [])];
      resolve(await Promise.all(files.map((f) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(null); fr.readAsDataURL(f); }))).then((a) => a.filter(Boolean)));
    };
    inp.click();
  });
}

// Oluşturulan dosyayı (PDF / Excel) telefonda paylaş menüsüyle aç: WhatsApp, Telegram, e-posta, Dosyalar…
export async function saveAndShare(filename, base64, mime) {
  if (isNative) {
    await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache });
    const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    try { await Share.share({ title: filename, files: [uri] }); } catch { /* paylaşım kapatıldı */ }
    return;
  }
  const bin = atob(base64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const file = new File([buf], filename, { type: mime });
  // iPhone ve Android tarayıcıda: paylaş menüsü (WhatsApp, Telegram, Dosyalar…)
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Web sürümü: internetsiz açılabilmesi için service worker
export function registerSW() {
  if (isNative || !("serviceWorker" in navigator) || location.protocol !== "https:") return;
  const had = !!navigator.serviceWorker.controller;
  let reloaded = false;
  // Yeni sürüm yayınlanınca açık sayfayı kendiliğinden yenile (form/akt açık değilse)
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had || reloaded) return;
    const busy = () => document.querySelector("#sheet.on, #sheet2.on");
    const go = () => { if (reloaded) return; if (busy()) return setTimeout(go, 5000); reloaded = true; location.reload(); };
    go();
  });
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    setInterval(check, 15 * 60e3);
  }).catch(() => {}));
}
// iPhone Safari'de, ana ekrana eklenmemişse ipucu göster
export const showIosHint = () => !isNative && /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;

export function onBackButton(fn) { if (isNative) App.addListener("backButton", fn); }
export function exitApp() { if (isNative) App.exitApp(); }
