import { updateLiveLocation } from './api';

/**
 * The driver's live location while out for delivery (one for the whole driver app, so it keeps
 * running when the driver moves between screens). Sends every 4 s while moving (15 m+) or every 30 s.
 */
const metresApart = (a, b) => {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

let watchId = null;
let lastSent = null;
let state = { sharing: false, error: '', last: null }; // last = { lat, lng, at }
const listeners = new Set();
const emit = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn(state)); };

export const getLocationState = () => state;
export const subscribeLocation = (fn) => { listeners.add(fn); fn(state); return () => listeners.delete(fn); };

export function startLocation() {
  if (watchId !== null) return;
  if (!navigator.geolocation) { emit({ sharing: false, error: 'This phone cannot share location.' }); return; }
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude, at: Date.now() };
      emit({ sharing: true, error: '', last: here });
      const moved = lastSent ? metresApart(lastSent, here) : Infinity;
      const waited = lastSent ? here.at - lastSent.at : Infinity;
      if (!((moved >= 15 && waited >= 4000) || waited >= 30000)) return;
      lastSent = here;
      const heading = Number.isFinite(pos.coords.heading) ? Math.round(pos.coords.heading) : undefined;
      updateLiveLocation({ lat: here.lat, lng: here.lng, heading }).catch(() => {});
    },
    (err) => {
      const blocked = err && err.code === 1;
      emit({ sharing: false, error: blocked
        ? 'Location is blocked. Allow location for this app in your phone settings so the customer can see you coming.'
        : 'Looking for GPS signal…' });
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
  );
}

export function stopLocation() {
  if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  lastSent = null;
  emit({ sharing: false, error: '' });
}
