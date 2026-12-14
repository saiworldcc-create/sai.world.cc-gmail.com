// Live delivery trip helpers (Zomato-style tracking): distance, arrival time and what each viewer may see.
const R = 6371;
const toRad = (d) => (d * Math.PI) / 180;

function distanceKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const STALE_MS = 30 * 60 * 1000; // a position older than 30 minutes is not "live"
const ROAD_FACTOR = 1.35;        // roads are longer than a straight line
const CITY_KMH = 22;             // typical two-wheeler speed in town

const isCoord = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
const validPoint = (p) => Boolean(p) && isCoord(p.lat, 90) && isCoord(p.lng, 180) && !(p.lat === 0 && p.lng === 0);

function isFresh(live) {
  return validPoint(live) && Date.now() - new Date(live.timestamp || 0).getTime() < STALE_MS;
}

// Rough arrival estimate from the rider's position to the delivery point
function estimate(live, dest) {
  if (!validPoint(live) || !validPoint(dest)) return null;
  const km = distanceKm(live, dest) * ROAD_FACTOR;
  return {
    distanceKm: Math.round(km * 10) / 10,
    minutes: Math.max(1, Math.round((km / CITY_KMH) * 60) + 2),
    arriving: km < 0.2,
  };
}

// Visitors (anyone with the AWB) get only a rough delivery area (~1 km), never the exact doorstep
function destFor(dest, isOwner) {
  if (!validPoint(dest)) return null;
  if (isOwner && dest.precise) return { lat: dest.lat, lng: dest.lng, precise: true };
  return { lat: Math.round(dest.lat * 100) / 100, lng: Math.round(dest.lng * 100) / 100, precise: false };
}

// The live trip block sent to the tracking page (only while out for delivery)
function tripFor(s, isOwner) {
  if (!s || s.stage !== 4) return null;
  const live = isFresh(s.liveLocation)
    ? { lat: s.liveLocation.lat, lng: s.liveLocation.lng, heading: s.liveLocation.heading ?? null, timestamp: s.liveLocation.timestamp }
    : null;
  return {
    rider: live,
    destination: destFor(s.destLocation, isOwner),
    eta: estimate(live, s.destLocation),
  };
}

module.exports = { distanceKm, estimate, tripFor, validPoint, isCoord };
