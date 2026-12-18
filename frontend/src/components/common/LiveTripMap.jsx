import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../../styles/live-trip.css';

/**
 * Zomato-style live delivery map, built only on open-source / free maps:
 *  - Map tiles: OpenStreetMap
 *  - Road route: OSRM (open-source routing on OpenStreetMap data)
 * Shows the rider moving smoothly, the road route to the door and the arrival time.
 *
 * trip: { rider: {lat,lng,heading,timestamp} | null, destination: {lat,lng,precise} | null, eta: {minutes,distanceKm,arriving} | null }
 */

const OSRM = 'https://router.project-osrm.org/route/v1/driving';
const STALE_AFTER_MS = 3 * 60 * 1000;

const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;
function metresBetween(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const riderIcon = L.divIcon({
  className: 'lt-rider',
  html: `<div class="lt-rider-pulse"></div>
         <div class="lt-rider-body"><div class="lt-rider-arrow"></div>
           <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 7c0-1.1-.9-2-2-2h-3v2h3v2.65L13.52 14H10V9H6c-2.21 0-4 1.79-4 4v3h2c0 1.66 1.34 3 3 3s3-1.34 3-3h4.48L19 10.35V7zM7 17c-.55 0-1-.45-1-1h2c0 .55-.45 1-1 1zm-1-8h3v2H6V9zm13 4c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3zm0 4c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/></svg>
         </div>`,
  iconSize: [44, 44],
  iconAnchor: [22, 22],
});

const homeIcon = L.divIcon({
  className: 'lt-home',
  html: `<div class="lt-home-pin"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg></div>`,
  iconSize: [38, 46],
  iconAnchor: [19, 44],
});

/** Draws and animates everything on the map. */
function TripLayer({ rider, destination, onRoute, recenterKey }) {
  const map = useMap();
  const riderRef = useRef(null);
  const posRef = useRef(null);        // where the marker is drawn now
  const animRef = useRef(null);
  const headingRef = useRef(0);
  const destRef = useRef(null);
  const routeRef = useRef(null);
  const routeFromRef = useRef(null);   // rider position the current route was fetched from
  const routeAtRef = useRef(0);
  const fittedRef = useRef(false);

  // Destination: exact door pin for the owner, a soft circle (delivery area) for everyone else
  useEffect(() => {
    if (destRef.current) { destRef.current.remove(); destRef.current = null; }
    if (!destination) return;
    destRef.current = destination.precise
      ? L.marker([destination.lat, destination.lng], { icon: homeIcon, keyboard: false, zIndexOffset: 500 }).addTo(map)
      : L.circle([destination.lat, destination.lng], { radius: 700, color: '#0F766E', weight: 2, dashArray: '6 6', fillColor: '#14B8A6', fillOpacity: 0.12 })
          .bindTooltip('Delivery area', { permanent: true, direction: 'center', className: 'lt-area-label' })
          .addTo(map);
    return () => { if (destRef.current) { destRef.current.remove(); destRef.current = null; } };
  }, [map, destination?.lat, destination?.lng, destination?.precise]);

  // Rider: glide smoothly from the old position to the new one and turn to face the direction of travel
  useEffect(() => {
    if (!rider) return;
    const target = { lat: rider.lat, lng: rider.lng };
    const from = posRef.current;

    if (from && metresBetween(from, target) > 4) {
      headingRef.current = Number.isFinite(rider.heading) && rider.heading !== null ? rider.heading : bearing(from, target);
    } else if (Number.isFinite(rider.heading) && rider.heading !== null) {
      headingRef.current = rider.heading;
    }

    if (!riderRef.current) {
      riderRef.current = L.marker([target.lat, target.lng], { icon: riderIcon, keyboard: false, zIndexOffset: 1000 }).addTo(map);
      posRef.current = target;
    }
    const el = riderRef.current.getElement();
    const arrow = el && el.querySelector('.lt-rider-arrow');
    if (arrow) arrow.style.transform = `rotate(${headingRef.current}deg)`;

    if (from && metresBetween(from, target) < 2000) {
      cancelAnimationFrame(animRef.current);
      const start = performance.now();
      const DURATION = 1500;
      const step = (now) => {
        const t = Math.min(1, (now - start) / DURATION);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
        const p = { lat: from.lat + (target.lat - from.lat) * e, lng: from.lng + (target.lng - from.lng) * e };
        posRef.current = p;
        riderRef.current.setLatLng([p.lat, p.lng]);
        if (t < 1) animRef.current = requestAnimationFrame(step);
      };
      animRef.current = requestAnimationFrame(step);
    } else {
      posRef.current = target;
      riderRef.current.setLatLng([target.lat, target.lng]);
    }
  }, [map, rider?.lat, rider?.lng, rider?.heading]);

  useEffect(() => () => {
    cancelAnimationFrame(animRef.current);
    if (riderRef.current) riderRef.current.remove();
    if (routeRef.current) routeRef.current.remove();
    // Forget them too, so they are drawn again if the map is mounted again
    riderRef.current = null;
    posRef.current = null;
    routeRef.current = null;
    routeFromRef.current = null;
    fittedRef.current = false;
  }, []);

  // Road route from the rider to the door (only when we know the exact door)
  useEffect(() => {
    if (!rider || !destination || !destination.precise) {
      if (routeRef.current) { routeRef.current.remove(); routeRef.current = null; }
      onRoute(null);
      return;
    }
    const last = routeFromRef.current;
    const movedFar = !last || metresBetween(last, rider) > 200;
    const old = Date.now() - routeAtRef.current > 90000;
    if (!movedFar && !old && routeRef.current) return;

    const drawStraight = () => {
      if (routeRef.current) routeRef.current.remove();
      routeRef.current = L.polyline([[rider.lat, rider.lng], [destination.lat, destination.lng]], {
        color: '#0F2A44', weight: 4, opacity: 0.7, dashArray: '2 10', lineCap: 'round',
      }).addTo(map);
      onRoute(null);
    };

    const ctrl = new AbortController();
    routeFromRef.current = { lat: rider.lat, lng: rider.lng };
    routeAtRef.current = Date.now();
    fetch(`${OSRM}/${rider.lng},${rider.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('route'))))
      .then(data => {
        const route = data && data.routes && data.routes[0];
        if (!route) return drawStraight();
        const latlngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        if (routeRef.current) routeRef.current.remove();
        routeRef.current = L.layerGroup([
          L.polyline(latlngs, { color: '#FFFFFF', weight: 9, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }),
          L.polyline(latlngs, { color: '#0F2A44', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }),
        ]).addTo(map);
        // Same speed rule as the server (two-wheeler in town, ~22 km/h), so everyone sees the same time
        const km = route.distance / 1000;
        onRoute({ km, minutes: Math.max(1, Math.round((km / 22) * 60) + 2) });
      })
      .catch(err => { if (err.name !== 'AbortError') drawStraight(); });
    return () => ctrl.abort();
  }, [map, rider?.lat, rider?.lng, destination?.lat, destination?.lng, destination?.precise]); // eslint-disable-line react-hooks/exhaustive-deps

  // Frame the rider and the destination (first time, and when "re-centre" is pressed)
  useEffect(() => {
    const pts = [];
    if (rider) pts.push([rider.lat, rider.lng]);
    if (destination) pts.push([destination.lat, destination.lng]);
    if (!pts.length) return;
    if (fittedRef.current && !recenterKey) return;
    fittedRef.current = true;
    if (pts.length === 1) map.setView(pts[0], 15);
    else map.fitBounds(pts, { padding: [60, 60], maxZoom: 16 });
  }, [map, recenterKey, Boolean(rider), Boolean(destination)]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

const ago = (ts, now) => {
  const s = Math.max(0, Math.round((now - new Date(ts).getTime()) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s} sec ago`;
  const m = Math.round(s / 60);
  return `${m} min ago`;
};

const DISPATCH_PHONE = '+919059949365';

/**
 * fullScreen: Rapido-style screen (map fills the screen, partner card at the bottom, back button).
 * onClose: shown as a back button in full-screen mode.
 */
export default function LiveTripMap({ trip, riderName, isOwner = false, fullScreen = false, onClose = null, awb = '' }) {
  const [now, setNow] = useState(Date.now());
  const [route, setRoute] = useState(null);
  const [recenterKey, setRecenterKey] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const rider = trip?.rider || null;
  const destination = trip?.destination || null;
  const stale = rider && now - new Date(rider.timestamp).getTime() > STALE_AFTER_MS;
  const isPickup = trip?.phase === 'pickup';
  const name = trip?.riderName || riderName || '';
  const vehicle = trip?.vehicle || null;
  const callNumber = (isOwner && trip?.riderPhone) || DISPATCH_PHONE;

  // Best arrival guess: the road route when we have it, otherwise the server's estimate
  const eta = route ? { minutes: route.minutes, distanceKm: Math.round(route.km * 10) / 10, arriving: route.km < 0.2 } : trip?.eta;
  const who = name ? `${name}, your Sai ${isPickup ? 'pickup' : 'delivery'} partner,` : `Your Sai ${isPickup ? 'pickup' : 'delivery'} partner`;

  let headline;
  let sub;
  if (!rider) {
    headline = isPickup ? 'Partner is starting' : 'Out for delivery';
    sub = 'The live map starts as soon as the partner’s location comes in.';
  } else if (eta?.arriving) {
    headline = isPickup ? 'Partner has arrived' : 'Arriving now';
    sub = isPickup ? `${who} is at your door to collect the parcel.` : `${who} is almost at the door.`;
  } else if (eta) {
    headline = `${isPickup ? 'Partner arriving' : 'Arriving'} in ${eta.minutes} min`;
    sub = `${who} is ${eta.distanceKm} km away${isPickup ? ', coming to collect your parcel' : ''}.`;
  } else {
    headline = 'On the way';
    sub = isPickup ? `${who} is on the way to collect your parcel.` : `${who} is on the way with your parcel.`;
  }

  const steps = isPickup
    ? ['Booked', 'Partner on the way', 'Picked up']
    : ['Picked up', 'Out for delivery', 'Delivered'];
  const stepIndex = 1;

  return (
    <section className={`lt-wrap${fullScreen ? ' is-full' : ''}`} aria-label={isPickup ? 'Live pickup map' : 'Live delivery map'}>
      <div className="lt-map">
        <MapContainer
          center={rider ? [rider.lat, rider.lng] : destination ? [destination.lat, destination.lng] : [14.4674, 78.8241]}
          zoom={14}
          zoomControl={false}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Route <a href="https://project-osrm.org/">OSRM</a>'
          />
          <TripLayer rider={rider} destination={destination} onRoute={setRoute} recenterKey={recenterKey} />
        </MapContainer>

        {fullScreen && onClose && (
          <button type="button" className="lt-back" onClick={onClose} aria-label="Back">
            <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
          </button>
        )}
        {rider && !stale && <span className="lt-live"><span className="lt-live-dot" aria-hidden="true"></span>LIVE</span>}
        {(rider || destination) && (
          <button type="button" className="lt-recenter" onClick={() => setRecenterKey(k => k + 1)} aria-label="Show rider and destination">
            <i className="fa-solid fa-location-crosshairs" aria-hidden="true"></i>
          </button>
        )}
      </div>

      <div className="lt-sheet">
        {fullScreen && <span className="lt-grabber" aria-hidden="true"></span>}
        <div className="lt-sheet-row">
          <div className="lt-sheet-text">
            <strong className="lt-eta" aria-live="polite">{headline}</strong>
            <p>{sub}</p>
          </div>
          {eta && !eta.arriving && <div className="lt-eta-pill" aria-hidden="true"><b>{eta.minutes}</b><span>min</span></div>}
        </div>

        <ol className="lt-steps" aria-label="Progress">
          {steps.map((st, i) => (
            <li key={st} className={i < stepIndex ? 'is-done' : i === stepIndex ? 'is-now' : ''}>{st}</li>
          ))}
        </ol>

        {/* Partner card (Rapido-style) */}
        <div className="lt-partner">
          <div className="lt-avatar" aria-hidden="true">{(name || 'S').charAt(0).toUpperCase()}</div>
          <div className="lt-partner-text">
            <strong>{name || 'Sai partner'}</strong>
            <span>{vehicle ? `${vehicle.type || 'Bike'} · Sai International` : 'Sai International'}</span>
            {vehicle?.number && <span className="lt-plate" aria-label={`Vehicle number ${vehicle.number}`}>{vehicle.number}</span>}
          </div>
          <a className="lt-call" href={`tel:${callNumber}`} aria-label={isOwner && trip?.riderPhone ? `Call ${name || 'partner'}` : 'Call Sai dispatch'}>
            <i className="fa-solid fa-phone" aria-hidden="true"></i>
            <span>{isOwner && trip?.riderPhone ? 'Call' : 'Call Sai'}</span>
          </a>
        </div>

        {rider && (
          <small className={`lt-updated${stale ? ' lt-stale' : ''}`}>
            {stale
              ? `Location last seen ${ago(rider.timestamp, now)}. It will update when the partner’s phone is back online.`
              : `Location updated ${ago(rider.timestamp, now)}`}{awb ? ` · AWB ${awb}` : ''}
          </small>
        )}
        {destination && !destination.precise && !isOwner && (
          <small className="lt-updated">The circle shows the area. Log in with the booking account to see the exact route and call the partner.</small>
        )}
      </div>
    </section>
  );
}
