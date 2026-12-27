// The computer that runs the AI sends the notice straight to this phone; there is no server in between.
const bytes = (text: string) =>
  Uint8Array.from(
    atob(
      text
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(text.length / 4) * 4, "="),
    ),
    (char) => char.charCodeAt(0),
  );
export const canNotify = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
export const notifying = () =>
  canNotify() && Notification.permission === "granted";

/** An address only the computer with this key can write to. */
export async function noticeAddress(
  key: string,
): Promise<PushSubscriptionJSON | null> {
  if (!notifying()) return null;
  const worker = await navigator.serviceWorker.register("/aviso.js");
  await navigator.serviceWorker.ready;
  const wanted = bytes(key);
  const old = await worker.pushManager.getSubscription();
  if (old) {
    const current = old.options.applicationServerKey;
    if (
      current &&
      new Uint8Array(current).every((byte, index) => byte === wanted[index])
    )
      return old.toJSON();
    await old.unsubscribe();
  }
  const made = await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: wanted,
  });
  return made.toJSON();
}
export const askToNotify = async () =>
  canNotify() && (await Notification.requestPermission()) === "granted";
