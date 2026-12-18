import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  QrCode,
  Phone,
  MapPin,
  Navigation,
  Camera,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Eraser,
  WifiOff,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useUser } from '../../context/UserContext';
import { getDeliveryTasks, updateDeliveryStatus, uploadPOD, acceptDeliveryJob, startPickupTrip } from '../../services/api';
import { useOfflineQueue, isNoConnection, toSmallJpeg } from '../../hooks/useOfflineQueue';
import { startLocation as startLiveLocation, stopLocation as stopLiveLocation, subscribeLocation, getLocationState } from '../../services/driverLocation';
import { extractAwbFromText } from '../../utils/awbExtractor';
import { taskStage, mapsLink } from './DeliveryDashboard';
import { useServiceQuote, ServiceOptionList, withGst, COUNTRY_API_NAME } from '../customer/serviceQuote';
import '../../styles/customer-sky-theme.css';
import '../../styles/delivery-sky.css';

const DISPATCH_PHONE = '+919059949365';
const UPI_ID = 'saiinternationalcouriers@upi';

export default function DeliveryTaskDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useUser();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(null); // { title, message } after a successful step

  // Doorstep weighing
  const [weighed, setWeighed] = useState({ weight: '', length: '', width: '', height: '' });
  const [serviceBrand, setServiceBrand] = useState('');
  const [payment, setPayment] = useState(''); // 'upi' | 'cash' | 'later'

  // Proof of delivery
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [podPhotoFile, setPodPhotoFile] = useState(null);
  const [podPhotoPreview, setPodPhotoPreview] = useState(null);

  // Live location while out for delivery
  // Live location runs app-wide (it keeps going if the driver leaves this screen)
  const [loc, setLoc] = useState(getLocationState());
  useEffect(() => subscribeLocation(setLoc), []);
  const isSharingLocation = loc.sharing;
  const [actionError, setActionError] = useState('');
  const [accepting, setAccepting] = useState(false);
  const [startingTrip, setStartingTrip] = useState(false);
  const startTrip = async () => {
    setStartingTrip(true); setActionError('');
    try {
      await startPickupTrip(task.awb);
      startLiveLocation();
      setTask(t => ({ ...t, pickupStarted: true }));
    } catch (err) {
      setActionError(err.message || 'Could not start the trip.');
    } finally {
      setStartingTrip(false);
    }
  };

  const { isOnline, queueCount, enqueueUpdate, syncMessage } = useOfflineQueue(user?._id || user?.id);
  const targetAwb = extractAwbFromText(params.awb || params['*'] || window.location.pathname);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user || user.role !== 'delivery_partner') {
      navigate('/delivery/login');
      return undefined;
    }
    fetchTask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading, targetAwb]);

  const fetchTask = async () => {
    setLoading(true);
    setErrorMsg('');
    if (!targetAwb) {
      setErrorMsg('This barcode could not be read.');
      setLoading(false);
      return;
    }
    let found = null;
    try {
      const res = await getDeliveryTasks();
      const list = Array.isArray(res?.data) ? res.data : [];
      found = list.find(t => t.awb?.toLowerCase() === targetAwb.toLowerCase()) || null;
    } catch (e) {
      console.warn('Driver tasks fetch warning:', e);
    }
    if (found) {
      setTask(found);
      setServiceBrand(prev => prev || found.serviceBrand || '');
      // Share location while out for delivery, and while on the way to a pickup (Rapido-style)
      if (taskStage(found.status) === 'delivery' || found.pickupStarted) startLiveLocation();
    } else {
      setErrorMsg(`${targetAwb} is not one of your jobs. Check the number, or ask dispatch to give you this job.`);
    }
    setLoading(false);
  };

  // ---------- Status updates ----------
  // Location is extra information on a status update, so never make the driver wait long for it:
  // reuse a fix from the last 2 minutes, otherwise accept a cached one (≤5 min) or give up after 1.5 s.
  const currentLocation = async () => {
    const fmt = (lat, lng) => `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
    const recent = getLocationState().last;
    if (recent && Date.now() - recent.at < 120000) return fmt(recent.lat, recent.lng);
    if (!navigator.geolocation) return 'Location unavailable';
    const pos = await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 1500, maximumAge: 300000, enableHighAccuracy: false });
    });
    if (!pos) return 'Location unavailable';
    return fmt(pos.coords.latitude, pos.coords.longitude);
  };

  // Sends now, or saves on the phone when there is no connection (also "signal but no data")
  const sendStatus = async (newStatus, extra = null, pod = null) => {
    const location = await currentLocation();
    const queue = () => {
      enqueueUpdate(task.awb, newStatus, location, extra, pod);
      setTask(t => ({ ...t, status: newStatus }));
      return 'queued';
    };
    if (!isOnline) return queue();
    try {
      await updateDeliveryStatus(task.awb, { status: newStatus, location, ...(extra || {}) });
    } catch (err) {
      if (isNoConnection(err)) return queue();
      throw err;
    }
    return 'sent';
  };

  // ---------- Pickup: real price for the measured parcel ----------
  const stage = task ? taskStage(task.status) : 'pickup';
  const isBooking = task?.source === 'booking';
  const isIndia = (task?.destCountry || '').toLowerCase() === 'india';
  const num = (v) => (Number(v) > 0 ? Number(v) : 0);
  const quote = useServiceQuote({
    mode: isIndia ? 'india' : 'abroad',
    country: COUNTRY_API_NAME[task?.destCountry] || task?.destCountry,
    fromPin: task?.senderPin,
    toPin: task?.receiverPin,
    weight: num(weighed.weight),
    length: num(weighed.length),
    width: num(weighed.width),
    height: num(weighed.height),
    enabled: Boolean(task) && stage === 'pickup' && isBooking && num(weighed.weight) > 0,
  });
  const chosen = quote.options.find(o => o.brand === serviceBrand) || null;
  const amount = chosen ? withGst(chosen.price) : 0;
  const canConfirmPickup = !isBooking || (num(weighed.weight) > 0 && chosen && payment);

  const confirmPickup = async () => {
    setIsUpdating(true);
    try {
      const pickup = isBooking ? {
        actualWeight: num(weighed.weight), length: num(weighed.length), width: num(weighed.width), height: num(weighed.height),
        chargeableWeight: quote.chargeableWeight, serviceBrand: chosen?.brand, amount, paymentMethod: payment,
      } : null;
      const result = await sendStatus('Picked Up', pickup ? { pickup } : null);
      setDone({
        title: 'Pickup confirmed',
        message: result === 'queued'
          ? "You're offline. This pickup is saved on the phone and will be sent when you're back online."
          : isBooking ? `${task.awb} · ₹${amount.toLocaleString('en-IN')} (${payment === 'upi' ? 'UPI' : payment === 'cash' ? 'cash' : 'to pay later'})` : task.awb,
      });
    } catch (err) {
      setActionError(err.message || 'Could not confirm pickup. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const startDelivery = async () => {
    setIsUpdating(true);
    try {
      await sendStatus('Out for Delivery');
      setTask(t => ({ ...t, status: 'Out for Delivery' }));
      startLiveLocation();
    } catch (err) {
      setActionError(err.message || 'Could not update. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  // ---------- Proof of delivery ----------
  const pointFor = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : e;
    // Map screen pixels to canvas pixels so the line is drawn under the finger.
    return {
      x: (touch.clientX - rect.left) * (canvas.width / rect.width),
      y: (touch.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = pointFor(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
  };
  const moveDraw = (e) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = pointFor(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasSignature) setHasSignature(true);
  };
  const endDraw = () => { drawingRef.current = false; };
  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPodPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setPodPhotoPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const markDelivered = async () => {
    if (!podPhotoFile && !hasSignature) {
      setActionError('Take a photo or get a signature first.');
      return;
    }
    setActionError('');
    setIsUpdating(true);
    try {
      // Proof: the photo if taken, otherwise the signature
      const podSource = podPhotoFile || canvasRef.current;
      let result;
      let photoSaved = false;
      if (isOnline) {
        try {
          const formData = new FormData();
          if (podPhotoFile) formData.append('image', podPhotoFile);
          else formData.append('image', await new Promise(res => canvasRef.current.toBlob(res, 'image/png')), `signature_${task.awb}.png`);
          await uploadPOD(task.awb, formData);
          photoSaved = true;
        } catch (err) {
          if (!isNoConnection(err)) throw err;
        }
      }
      if (photoSaved) {
        result = await sendStatus('Delivered');
      } else {
        // No connection: keep a small copy of the proof on the phone with the update
        const pod = await toSmallJpeg(podSource).catch(() => null);
        enqueueUpdate(task.awb, 'Delivered', await currentLocation(), null, pod);
        setTask(t => ({ ...t, status: 'Delivered' }));
        result = 'queued';
      }
      stopLiveLocation();
      setDone({
        title: 'Delivered',
        message: result === 'queued'
          ? 'No internet right now. The delivery and its photo are saved on this phone and will be sent automatically.'
          : `${task.awb} is marked delivered.`,
      });
    } catch (err) {
      setActionError(err.message || 'Could not mark as delivered. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  // ---------- Render ----------
  if (loading) {
    return (
      <div className="apple-app-shell theme-sky dlv-app">
        <div className="dlv-screen"><div className="dlv-empty" style={{ marginTop: 24 }}><p>Loading job…</p></div></div>
      </div>
    );
  }

  if (errorMsg || !task) {
    return (
      <div className="apple-app-shell theme-sky dlv-app">
        <div className="dlv-screen">
          <div className="dlv-empty" style={{ marginTop: 24 }}>
            <AlertCircle size={32} />
            <p>{errorMsg || 'Job not found.'}</p>
            <div className="dlv-row-btns">
              <button type="button" className="dlv-act" onClick={() => navigate('/delivery/scan')}><QrCode size={16} /><span>Scan again</span></button>
              <button type="button" className="dlv-act is-primary" onClick={() => navigate('/delivery')}><span>My jobs</span></button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const party = stage === 'pickup'
    ? { title: 'Collect from', name: task.sender, phone: task.senderPhone, address: task.senderAddress, callLabel: 'Call sender' }
    : stage === 'delivery'
    ? { title: 'Deliver to', name: task.receiver, phone: task.receiverPhone, address: task.destination, callLabel: 'Call receiver' }
    : { title: 'Going to', name: task.receiver, phone: null, address: task.destination, callLabel: null };
  const other = stage === 'pickup'
    ? { title: 'Going to', name: task.receiver, address: task.destination }
    : { title: 'From', name: task.sender, address: task.senderAddress };

  const STAGE_TEXT = { pickup: 'Pickup', delivery: 'Out for delivery', transit: 'In transit', done: 'Delivered' };

  return (
    <div className="apple-app-shell theme-sky dlv-app">
      {done && (
        <div className="dlv-modal" role="dialog" aria-modal="true" aria-labelledby="dlv-done-title">
          <div className="dlv-modal-card">
            <CheckCircle2 size={44} className="dlv-modal-icon" />
            <h2 id="dlv-done-title">{done.title}</h2>
            <p>{done.message}</p>
            <button type="button" className="dlv-btn-primary" onClick={() => navigate('/delivery')}>Back to my jobs</button>
          </div>
        </div>
      )}

      <div className="dlv-screen">
        <header className="dlv-topbar">
          <button type="button" className="dlv-round-btn" onClick={() => navigate('/delivery')} aria-label="Back to my jobs">
            <ChevronLeft size={22} />
          </button>
          <div className="dlv-topbar-title">
            <strong>{task.awb}</strong>
            <span className={`dlv-stage is-${stage}`}>{STAGE_TEXT[stage]}</span>
          </div>
          <button type="button" className="dlv-round-btn" onClick={() => navigate('/delivery/scan')} aria-label="Scan another parcel">
            <QrCode size={20} />
          </button>
        </header>

        {!isOnline && (
          <div className="dlv-banner is-warn"><WifiOff size={16} /><span>You're offline. Updates are saved on this phone{queueCount ? ` (${queueCount} waiting)` : ''}.</span></div>
        )}
        {isSharingLocation && (
          <div className="dlv-banner"><Navigation size={16} /><span>Sharing your live location with the customer.</span></div>
        )}
        {!isSharingLocation && loc.error && stage === 'delivery' && (
          <div className="dlv-banner is-warn"><AlertCircle size={16} /><span>{loc.error}</span></div>
        )}
        {syncMessage && <div className="dlv-banner" role="status"><CheckCircle2 size={16} /><span>{syncMessage}</span></div>}
        {actionError && <div className="dlv-banner is-warn" role="alert"><AlertCircle size={16} /><span>{actionError}</span></div>}

        {task.open && (
          <section className="dlv-card">
            <h2 className="dlv-h2">Open job</h2>
            <p className="dlv-muted">Nobody has taken this job yet. Take it to see the phone numbers and full address.</p>
            <button type="button" className="dlv-btn-primary" disabled={accepting} onClick={async () => {
              setAccepting(true); setActionError('');
              try { await acceptDeliveryJob(task.awb); await fetchTask(); }
              catch (err) { setActionError(err.message || 'Could not take this job.'); }
              finally { setAccepting(false); }
            }}>{accepting ? 'Taking…' : 'Take this job'}</button>
          </section>
        )}

        {/* Who & where */}
        <section className="dlv-card dlv-party">
          <span className="dlv-job-role">{party.title}</span>
          <strong className="dlv-party-name">{party.name || '—'}</strong>
          {party.address && <p className="dlv-job-addr"><MapPin size={15} /><span>{party.address}</span></p>}
          {party.phone && <p className="dlv-party-phone">{party.phone}</p>}
          {(stage === 'pickup' || stage === 'delivery') && (
            <div className="dlv-row-btns">
              {party.phone && <a className="dlv-act" href={`tel:${party.phone}`}><Phone size={16} /><span>{party.callLabel}</span></a>}
              {party.address && <a className="dlv-act is-primary" href={mapsLink(party.address)} target="_blank" rel="noopener noreferrer"><Navigation size={16} /><span>Navigate</span></a>}
            </div>
          )}
          {stage === 'transit' && (
            <div className="dlv-row-btns">
              <a className="dlv-act" href={`tel:${DISPATCH_PHONE}`}><Phone size={16} /><span>Call dispatch</span></a>
            </div>
          )}
          <dl className="dlv-facts">
            <div><dt>{other.title}</dt><dd>{[other.name, other.address].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div><dt>Parcel</dt><dd>{task.contents || 'Parcel'}</dd></div>
          </dl>
        </section>

        {/* ---------- PICKUP ---------- */}
        {!task.open && stage === 'pickup' && isBooking && (
          task.pickupStarted ? (
            <div className="dlv-banner" role="status"><Navigation size={16} /><span>Trip started. The customer can see you coming on the live map.</span></div>
          ) : (
            <section className="dlv-card">
              <h2 className="dlv-h2">Going to collect?</h2>
              <p className="dlv-muted">Tap when you leave. The customer sees you coming on a live map, with your name and vehicle number.</p>
              <button type="button" className="dlv-btn-primary" disabled={startingTrip} onClick={startTrip}>
                <Navigation size={18} /> {startingTrip ? 'Starting…' : 'Start trip to customer'}
              </button>
            </section>
          )
        )}

        {!task.open && stage === 'pickup' && (
          <>
            {isBooking ? (
              <section className="dlv-card">
                <h2 className="dlv-h2">1. Weigh &amp; measure</h2>
                <div className="dlv-measure">
                  <label className="dlv-num is-wide"><span>Weight (kg)</span>
                    <input type="number" inputMode="decimal" min="0" step="0.1" value={weighed.weight} onChange={e => setWeighed(w => ({ ...w, weight: e.target.value }))} placeholder="0.0" />
                  </label>
                  {['length', 'width', 'height'].map(k => (
                    <label key={k} className="dlv-num"><span>{k[0].toUpperCase() + k.slice(1)} (cm)</span>
                      <input type="number" inputMode="numeric" min="0" step="1" value={weighed[k]} onChange={e => setWeighed(w => ({ ...w, [k]: e.target.value }))} placeholder="0" />
                    </label>
                  ))}
                </div>
                {quote.chargeableWeight ? <p className="dlv-muted dlv-mt">Charged weight: <strong>{quote.chargeableWeight} kg</strong> (higher of weight and size)</p> : null}

                <h2 className="dlv-h2 dlv-mt-lg">2. Service &amp; price</h2>
                {num(weighed.weight) > 0 ? (
                  <ServiceOptionList quote={quote} selected={serviceBrand} onSelect={(o) => setServiceBrand(o.brand)} />
                ) : (
                  <p className="dlv-muted">Enter the weight to see the price.</p>
                )}
                {task.quotedPrice ? <p className="dlv-muted">Customer was quoted ₹{Number(task.quotedPrice).toLocaleString('en-IN')} when booking.</p> : null}

                <h2 className="dlv-h2 dlv-mt-lg">3. Payment</h2>
                <div className="sky-seg dlv-seg3" role="radiogroup" aria-label="Payment">
                  {[['upi', 'UPI'], ['cash', 'Cash'], ['later', 'Pay later']].map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={payment === id} className={payment === id ? 'is-on' : ''} onClick={() => setPayment(id)}>{label}</button>
                  ))}
                </div>
                {payment === 'upi' && chosen && (
                  <div className="dlv-qr">
                    <QRCodeSVG value={`upi://pay?pa=${UPI_ID}&pn=Sai%20International%20Couriers&am=${amount}&cu=INR&tn=${encodeURIComponent(task.awb)}`} size={180} level="M" />
                    <strong>₹{amount.toLocaleString('en-IN')}</strong>
                    <span className="dlv-muted">Ask the customer to scan with any UPI app</span>
                  </div>
                )}
                {payment === 'cash' && chosen && <p className="dlv-collect">Collect <strong>₹{amount.toLocaleString('en-IN')}</strong> in cash</p>}
                {payment === 'later' && <p className="dlv-muted dlv-mt">The office will collect payment from the customer.</p>}
              </section>
            ) : (
              <section className="dlv-card"><p className="dlv-muted">Price and payment for this job are handled by the office.</p></section>
            )}

            <div className="dlv-sticky-action">
              <button type="button" className="dlv-btn-primary" disabled={isUpdating || !canConfirmPickup} onClick={confirmPickup}>
                <CheckCircle2 size={20} />
                <span>{isUpdating ? 'Saving…' : 'Confirm pickup'}</span>
              </button>
              {!canConfirmPickup && <p className="dlv-muted dlv-hint">Enter the weight, choose a service and a payment option.</p>}
            </div>
          </>
        )}

        {/* ---------- IN TRANSIT ---------- */}
        {!task.open && stage === 'transit' && (
          <section className="dlv-card">
            {task.destCountry && task.destCountry.toLowerCase() !== 'india' ? (
              <p className="dlv-muted">This parcel is going abroad. Hand it over at the branch — our partner network delivers it. Nothing more to do here.</p>
            ) : (
              <>
                <p className="dlv-muted">This parcel is on its way. If you are delivering it locally, start the delivery when you leave.</p>
                <button type="button" className="dlv-btn-secondary dlv-mt" disabled={isUpdating} onClick={startDelivery}>
                  <Navigation size={18} /><span>{isUpdating ? 'Saving…' : 'Start delivery'}</span>
                </button>
              </>
            )}
          </section>
        )}

        {/* ---------- DELIVERY ---------- */}
        {!task.open && stage === 'delivery' && (
          <>
            <section className="dlv-card">
              <h2 className="dlv-h2">Proof of delivery</h2>
              <p className="dlv-muted">Take a photo of the parcel at the door, or ask the receiver to sign. One is enough.</p>

              {podPhotoPreview ? (
                <div className="dlv-photo">
                  <img src={podPhotoPreview} alt="Proof of delivery" />
                  <label htmlFor="dlv-pod-input" className="dlv-act"><RotateCcw size={16} /><span>Retake</span></label>
                </div>
              ) : (
                <label htmlFor="dlv-pod-input" className="dlv-photo-btn"><Camera size={26} /><span>Take photo</span></label>
              )}
              <input id="dlv-pod-input" type="file" accept="image/*" capture="environment" onChange={handlePhotoSelect} hidden />

              <div className="dlv-sign-head">
                <span>Signature</span>
                {hasSignature && <button type="button" className="dlv-link-btn" onClick={clearSignature}><Eraser size={14} /> Clear</button>}
              </div>
              <div className="dlv-sign">
                <canvas
                  ref={canvasRef}
                  width={720}
                  height={300}
                  aria-label="Signature pad"
                  onMouseDown={startDraw} onMouseMove={moveDraw} onMouseUp={endDraw} onMouseLeave={endDraw}
                  onTouchStart={startDraw} onTouchMove={moveDraw} onTouchEnd={endDraw}
                />
                {!hasSignature && <span className="dlv-sign-hint">Sign here with a finger</span>}
              </div>
            </section>

            <div className="dlv-sticky-action">
              <button type="button" className="dlv-btn-primary" disabled={isUpdating || (!podPhotoFile && !hasSignature)} onClick={markDelivered}>
                <CheckCircle2 size={20} />
                <span>{isUpdating ? 'Saving…' : 'Mark delivered'}</span>
              </button>
            </div>
          </>
        )}

        {/* ---------- DONE ---------- */}
        {stage === 'done' && (
          <section className="dlv-card dlv-done">
            <CheckCircle2 size={28} />
            <p>This parcel has been delivered.</p>
          </section>
        )}
      </div>
    </div>
  );
}
