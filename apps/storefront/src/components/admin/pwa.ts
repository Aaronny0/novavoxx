/** PWA admin : enregistrement du service worker (portée /admin/) et abonnement aux notifications push. */

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function registerAdminSw() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' });
  } catch {
    return null;
  }
}

const b64ToBytes = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function enablePush(): Promise<'on' | 'denied' | 'unsupported' | 'error'> {
  if (!pushSupported()) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'error';
  try {
    const { api } = await import('@/services/api-client');
    const { publicKey } = await api<{ publicKey: string | null }>('GET', '/admin/push/key');
    if (!publicKey) return 'error';
    const reg = (await registerAdminSw()) ?? (await navigator.serviceWorker.ready);
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
    await api('POST', '/admin/push/subscribe', { body: sub.toJSON() });
    return 'on';
  } catch {
    return 'error';
  }
}
