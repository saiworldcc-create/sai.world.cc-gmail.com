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

  // A live trip exists while out for delivery (stage 4), or while the partner is on the way to pick up
  // (the server sends liveTrip with phase 'pickup'), or as soon as a live position arrives.
  if (!awb || stage >= 5) return null;
  if (stage !== 4 && !initialTrip && !live) return null;
  return {
    phase: live?.phase || initialTrip?.phase || 'delivery',
    ...(initialTrip || {}),
    ...(live ? { rider: live, eta: live.eta ?? initialTrip?.eta ?? null } : {}),
  };
}
