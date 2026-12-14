import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { socketOrigin } from '../services/api';

/**
 * Live delivery trip for one parcel (Zomato-style).
 * Listens for the rider's position while the parcel is out for delivery (stage 4),
 * and calls onStatusChange when the driver updates the status (e.g. delivered).
 * Returns the trip for <LiveTripMap />, or null when there is no live trip.
 */
export default function useLiveTrip(awb, stage, initialTrip, onStatusChange) {
  const [live, setLive] = useState(null);

  useEffect(() => {
    setLive(null);
    if (!awb || !stage || stage >= 5) return undefined;
    const socket = io(socketOrigin());
    socket.on('connect', () => socket.emit('customer_join_awb', awb)); // also re-joins after a dropped connection
    socket.on('live_location_update', (data) => setLive(data));
    socket.on('status_changed', () => { if (onStatusChange) onStatusChange(); });
    return () => socket.close();
  }, [awb, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage !== 4) return null;
  return {
    ...(initialTrip || {}),
    ...(live ? { rider: live, eta: live.eta ?? initialTrip?.eta ?? null } : {}),
  };
}
