import { useState, useEffect, useCallback } from 'react';
import { updateDeliveryStatus, uploadPOD } from '../services/api';

/**
 * Driver updates made without internet are saved on the phone and sent later.
 * - One queue per driver (two drivers sharing a phone never send each other's updates).
 * - Sent from ANY driver screen: when the app opens, when signal returns, when the app comes back to the front,
 *   and every minute while something is waiting.
 * - A delivery photo/signature saved offline is uploaded first, then the "Delivered" status.
 * - "Signal but no data" counts as offline: the update is kept, never lost.
 */
const keyFor = (driverId) => `deliveryQueue_${driverId || 'unknown'}`;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
const write = (key, list) => {
  try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch { return false; } // full storage
};

const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

// No answer from the server (offline, no data, server asleep): keep the update for later
export const isNoConnection = (err) => !err || !err.status;

let syncing = false;
async function sendQueue(key) {
  if (syncing) return { sent: 0, kept: read(key).length, dropped: [] };
  syncing = true;
  const queue = read(key);
  const kept = [];
  const dropped = [];
  let sent = 0;
  for (const item of queue) {
    try {
      if (item.pod) {
        const form = new FormData();
        form.append('image', await dataUrlToBlob(item.pod), `pod_${item.awb}.jpg`);
        await uploadPOD(item.awb, form);
        item.pod = null; // uploaded; if the status below fails, don't upload twice
      }
      await updateDeliveryStatus(item.awb, { status: item.status, location: item.location, ...(item.extra || {}) });
      sent += 1;
    } catch (err) {
      if (isNoConnection(err)) kept.push(item);
      else dropped.push({ awb: item.awb, status: item.status, reason: err.message }); // e.g. job given to another driver
    }
  }
  // Keep anything added while we were sending
  const addedMeanwhile = read(key).filter(q => !queue.some(o => o.id === q.id));
  write(key, [...kept, ...addedMeanwhile]);
  syncing = false;
  return { sent, kept: kept.length + addedMeanwhile.length, dropped };
}

export function useOfflineQueue(driverId) {
  const key = keyFor(driverId);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queueCount, setQueueCount] = useState(() => read(key).length);
  const [syncMessage, setSyncMessage] = useState('');

  const syncNow = useCallback(async () => {
    if (!driverId || !read(key).length) { setQueueCount(read(key).length); return; }
    const r = await sendQueue(key);
    setQueueCount(r.kept);
    if (r.sent) setSyncMessage(`${r.sent} saved update${r.sent === 1 ? '' : 's'} sent.`);
    if (r.dropped.length) setSyncMessage(`Could not send ${r.dropped.map(d => `${d.awb} (${d.reason})`).join(', ')}. Please call dispatch.`);
  }, [driverId, key]);

  useEffect(() => {
    const online = () => { setIsOnline(true); syncNow(); };
    const offline = () => setIsOnline(false);
    const visible = () => { if (document.visibilityState === 'visible') syncNow(); };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', visible);
    syncNow(); // app opened
    const timer = setInterval(() => { if (read(key).length) syncNow(); }, 60000);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visible);
      clearInterval(timer);
    };
  }, [key, syncNow]);

  /** Save an update to send later. pod = optional photo/signature as a small JPEG data link. */
  const enqueueUpdate = (awb, status, location, extra = null, pod = null) => {
    const list = read(key);
    list.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, awb, status, location, extra, pod, timestamp: Date.now() });
    const ok = write(key, list);
    if (!ok && pod) { // phone storage full: keep the status at least
      list[list.length - 1].pod = null;
      write(key, list);
    }
    setQueueCount(read(key).length);
    return ok;
  };

  return { isOnline, queueCount, enqueueUpdate, syncNow, syncMessage, clearSyncMessage: () => setSyncMessage('') };
}

/** Shrink a photo (File or canvas) to a JPEG data link of about 100-250 KB, small enough to keep on the phone. */
export async function toSmallJpeg(source, maxSide = 1024) {
  const img = await new Promise((resolve, reject) => {
    if (source instanceof HTMLCanvasElement) return resolve(source);
    const url = URL.createObjectURL(source);
    const i = new Image();
    i.onload = () => { URL.revokeObjectURL(url); resolve(i); };
    i.onerror = reject;
    i.src = url;
  });
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}
