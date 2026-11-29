// Bildirim izni ve cihaz kaydı. Android: yerel bildirim (FCM). iPhone/bilgisayar: web bildirimi (ana ekrana eklenmiş uygulamada).
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

const VAPID = "BB12rYm0Yn4V_e0dgV0ifb1-4nySfezfk4DRfOG_J9rxbHFeLTSEDOhPzJI_bXxeIhSEjEmHLVtgeD3UYTMhhMM";
let nativeHooked = false;

// Durum: "granted" | "prompt" | "denied" | "unsupported"
export async function pushStatus() {
  try {
    if (Capacitor.isNativePlatform()) {
      const p = await PushNotifications.checkPermissions();
      return p.receive === "granted" ? "granted" : p.receive === "denied" ? "denied" : "prompt";
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !(await isSupported())) return "unsupported";
    return Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "prompt";
  } catch { return "unsupported"; }
}

// ask=true yalnızca kullanıcı bir düğmeye bastığında (iPhone bunu şart koşar)
export async function enablePush(app, { ask, onToken, onForeground }) {
  try {
    if (Capacitor.isNativePlatform()) {
      let p = await PushNotifications.checkPermissions();
      if (p.receive !== "granted") {
        if (!ask && p.receive === "denied") return "denied";
        p = await PushNotifications.requestPermissions();
      }
      if (p.receive !== "granted") return "denied";
      if (!nativeHooked) {
        nativeHooked = true;
        await PushNotifications.addListener("registration", (t) => onToken(t.value, "android"));
        await PushNotifications.addListener("pushNotificationReceived", (n) => onForeground?.(n.title, n.body));
        await PushNotifications.createChannel?.({ id: "default", name: "Uygunsuzluklar", importance: 4 }).catch(() => {});
      }
      await PushNotifications.register();
      return "granted";
    }
    if (!(await isSupported()) || !("serviceWorker" in navigator)) return "unsupported";
    if (Notification.permission === "default") {
      if (!ask) return "prompt";
      if ((await Notification.requestPermission()) !== "granted") return "denied";
    }
    if (Notification.permission !== "granted") return "denied";
    const reg = await navigator.serviceWorker.ready;
    const tok = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
    if (tok) onToken(tok, "web");
    return tok ? "granted" : "denied";
  } catch (e) { console.warn("bildirim", e); return "unsupported"; }
}
