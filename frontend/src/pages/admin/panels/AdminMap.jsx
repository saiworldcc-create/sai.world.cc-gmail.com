import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

// Kadapa head office
const HOME = [14.4674, 78.8241];

const timeAgo = (date) => {
  const mins = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
};

/**
 * Shows only real positions that drivers' phones have sent (while "Out for delivery").
 * points: [{ id, lat, lng, title, subtitle, at }]
 */
export default function AdminMap({ points = [] }) {
  const center = points.length ? [points[0].lat, points[0].lng] : HOME;

  return (
    <div className="as-map">
      <MapContainer center={center} zoom={points.length ? 12 : 11} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {points.map(p => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={9}
            pathOptions={{ color: '#1D4ED8', fillColor: '#3B82F6', fillOpacity: 0.9, weight: 3 }}
          >
            <Popup>
              <strong>{p.title}</strong><br />
              {p.subtitle && <>{p.subtitle}<br /></>}
              <span style={{ color: '#64748B' }}>Location sent {timeAgo(p.at)}</span>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {points.length === 0 && (
        <div className="as-map-note">
          <i className="fa-solid fa-location-crosshairs" aria-hidden="true"></i>
          No live locations right now. A driver's position shows here while they are out for delivery with location sharing on.
        </div>
      )}
    </div>
  );
}
