import { apiRequest } from "./cloud.js";
const publicKey = import.meta.env?.VITE_VAPID_PUBLIC_KEY || "";
export function pushSubscriptionBody(subscription) {
  const value = subscription?.toJSON?.();
  if (!subscription?.endpoint || !value?.keys?.p256dh || !value?.keys?.auth)
    throw new Error("Data perangkat untuk notifikasi tidak lengkap.");
  return {
    endpoint: subscription.endpoint,
    p256dh: value.keys.p256dh,
    auth: value.keys.auth,
  };
}
export const registerPushSubscription = (subscription, request = apiRequest) =>
  request("/api/push/subscriptions", "POST", pushSubscriptionBody(subscription));
export const deletePushSubscription = (subscription, request = apiRequest) =>
  request("/api/push/subscriptions", "DELETE", { endpoint: subscription.endpoint });

function keyBytes(value) {
  const s = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "=".repeat((4 - (s.length % 4)) % 4)), (c) =>
    c.charCodeAt(0),
  );
}
function boundUser() {
  try {
    return localStorage.getItem("flexkas:push-user");
  } catch {
    return null;
  }
}
export async function enablePush(profile) {
  if (!publicKey)
    throw new Error("Pengingat HP belum diaktifkan oleh pengelola.");
  if (import.meta.env.DEV)
    throw new Error(
      "Buka FlexKas melalui HTTPS di HP untuk mengaktifkan notifikasi.",
    );
  if (
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("Notification" in window) ||
    !("PushManager" in window)
  )
    throw new Error(
      "Browser ini belum mendukung notifikasi. Di iPhone, pasang ke layar utama lalu buka ikon FlexKas.",
    );
  if (Notification.permission === "denied")
    throw new Error(
      "Notifikasi diblokir. Izinkan FlexKas lewat pengaturan browser atau HP.",
    );
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      "Izin notifikasi belum diberikan. Kamu tetap bisa melihat status iuran di aplikasi.",
    );
  let timer;
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise(
      (_, reject) =>
        (timer = setTimeout(
          () =>
            reject(
              new Error(
                "Aplikasi belum siap untuk notifikasi. Muat ulang lalu coba lagi.",
              ),
            ),
          10000,
        )),
    ),
  ]).finally(() => clearTimeout(timer));
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && boundUser() !== profile.user_id) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
  try {
    await registerPushSubscription(subscription);
  } catch {
    await subscription.unsubscribe().catch(() => {});
    throw new Error(
      "Izin browser sudah ada, tetapi perangkat belum terdaftar. Coba aktifkan lagi.",
    );
  }
  try {
    localStorage.setItem("flexkas:push-user", profile.user_id);
  } catch {}
  return true;
}
export async function disablePush() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const sub = await registration?.pushManager?.getSubscription();
  if (sub) {
    let removalError;
    try {
      await deletePushSubscription(sub);
    } catch (error) {
      removalError = error;
    }
    await sub.unsubscribe();
    try {
      localStorage.removeItem("flexkas:push-user");
    } catch {}
    if (removalError) throw removalError;
  }
  try {
    localStorage.removeItem("flexkas:push-user");
  } catch {}
}
export const testPush = (memberKey) =>
  apiRequest("/api/reminders/test", "POST", memberKey ? { memberKey } : {});
export const sendReminders = (memberKey, periodId) =>
  apiRequest("/api/reminders/send", "POST", {
    ...(memberKey ? { memberKey } : {}),
    ...(periodId ? { periodId } : {}),
  });
export function pushState(profile) {
  return (
    typeof Notification !== "undefined" &&
    Notification.permission === "granted" &&
    boundUser() === profile?.user_id
  );
}
