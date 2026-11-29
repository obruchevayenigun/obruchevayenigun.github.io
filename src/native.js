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
  const a = document.createElement("a");
  a.href = `data:${mime};base64,${base64}`; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

export function onBackButton(fn) { if (isNative) App.addListener("backButton", fn); }
export function exitApp() { if (isNative) App.exitApp(); }
