import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Home,
  Package, 
  Search, 
  Calculator, 
  Clock, 
  MapPin, 
  Navigation, 
  ShieldCheck, 
  CheckCircle2, 
  ChevronRight, 
  Phone, 
  ArrowRight, 
  Upload, 
  Sparkles, 
  CreditCard, 
  QrCode, 
  FileText, 
  Plane, 
  Truck, 
  Box, 
  Share2, 
  AlertCircle,
  HelpCircle,
  Calendar,
  Layers,
  Check,
  Bell,
  User,
  LogOut,
  X,
  Lock,
  Mail,
  Fingerprint,
  Radar,
  UtensilsCrossed,
  MessageCircle,
  Minus,
  Plus
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { createBooking, trackShipment, getUserShipments } from '../../services/api';
import LiveTripMap from '../../components/common/LiveTripMap';
import useLiveTrip from '../../hooks/useLiveTrip';
import { COUNTRY_RATES } from '../../constants/appData';
import { useUser } from '../../context/UserContext';
import SkyIcon from '../../components/common/SkyIcon';
import AccountTab from './AccountTab';
import { useServiceQuote, ServiceOptionList, withGst, GST_RATE, SAI_SERVICES, PIN_RE } from './serviceQuote';
import '../../styles/customer-sky-theme.css';

const DESTINATION_COUNTRIES = [
  { code: 'USA', name: 'United States', flag: '🇺🇸', transit: '4–5 Days', minDays: 4, apiName: 'USA' },
  { code: 'UK', name: 'United Kingdom', flag: '🇬🇧', transit: '4–5 Days', minDays: 4, apiName: 'United Kingdom' },
  { code: 'Canada', name: 'Canada', flag: '🇨🇦', transit: '4–5 Days', minDays: 4, apiName: 'Canada' },
  { code: 'Australia', name: 'Australia', flag: '🇦🇺', transit: '4–5 Days', minDays: 4, apiName: 'Australia' },
  { code: 'UAE', name: 'UAE & Dubai', flag: '🇦🇪', transit: '3–4 Days', minDays: 3, apiName: 'UAE' },
  { code: 'Germany', name: 'Germany & Europe', flag: '🇩🇪', transit: '4–5 Days', minDays: 4, apiName: 'Germany' },
  { code: 'Singapore', name: 'Singapore', flag: '🇸🇬', transit: '3–4 Days', minDays: 3, apiName: 'Singapore' },
  { code: 'New Zealand', name: 'New Zealand', flag: '🇳🇿', transit: '5–6 Days', minDays: 5, apiName: 'New Zealand' }
];

const PARCEL_CATEGORIES = [
  { id: 'nri_food', name: 'NRI Pickles & Homemade Food', icon: '🍲', desc: 'Complimentary 5-stage leakproof vacuum packing & spices certification.' },
  { id: 'sweets', name: 'Traditional Sweets & Snacks', icon: '🍬', desc: 'Pootharekulu, Laddu, Halwa with moisture-barrier export sealing.' },
  { id: 'documents', name: 'University Transcripts & Passports', icon: '🎓', desc: 'Tamper-evident waterproof security envelope with priority courier flight.' },
  { id: 'garments', name: 'Textiles & Ready-made Clothes', icon: '👕', desc: 'Proddatur & regional silks, wedding sarees, and export clothing.' },
  { id: 'medicines', name: 'Prescription Healthcare & Medicines', icon: '💊', desc: 'Requires doctor prescription, item invoice & customs medical declaration.' },
  { id: 'general_cargo', name: 'General Commercial Cargo & Samples', icon: '📦', desc: 'Heavy freight, business samples, and e-commerce exports.' }
];

const REGIONAL_HUBS = [
  { id: 'kadapa-ho', name: 'Kadapa Head Office Hub', address: 'Co-operative Colony, Kadapa', phone: '+91 90599 49365' },
  { id: 'hyd-admin', name: 'Hyderabad Administrative & RGIA Hub', address: 'Kushaiguda / RGIA Cargo, Hyderabad', phone: '+91 90000 22821' },
  { id: 'kadapa-b2', name: 'Kadapa Branch 2 (Nagarajupeta)', address: 'Near Visweswaraiah Circle, Kadapa', phone: '+91 90008 67874' },
  { id: 'tirupati', name: 'Tirupati Regional Center', address: 'Bairagi Patteda, Near Babanikethan School', phone: '+91 90599 49365' },
  { id: 'proddatur', name: 'Proddatur Regional Hub', address: 'Bollavaram, Sastry Nagar, Proddatur', phone: '+91 90599 49365' }
];

// ---------- Booking step 1 helpers ----------
const PHONE_RE = /^\+?[0-9][0-9\s-]{8,16}$/;
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const addDaysISO = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoOf(d); };
const PICKUP_SLOTS = [
  { value: 'Morning (09:00 AM – 12:00 PM)', label: 'Morning (9 am – 12 pm)', endHour: 12 },
  { value: 'Afternoon (12:00 PM – 03:00 PM)', label: 'Afternoon (12 – 3 pm)', endHour: 15 },
  { value: 'Evening (03:00 PM – 07:00 PM)', label: 'Evening (3 – 7 pm)', endHour: 19 },
];
/** Slots for a date; for today, a slot is closed once less than 1 hour of it is left. */
const pickupSlotsFor = (dateISO) => {
  const isToday = dateISO === todayISO();
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  return PICKUP_SLOTS.map(sl => ({ ...sl, disabled: isToday && hour > sl.endHour - 1 }));
};
/** Nearest branch from the pickup PIN code (customer can still change it). */
const hubForPin = (pin = '') => {
  if (pin.startsWith('50')) return 'Hyderabad Administrative & RGIA Hub';
  if (pin.startsWith('517')) return 'Tirupati Regional Center';
  if (pin.startsWith('51636')) return 'Proddatur Regional Hub';
  return 'Kadapa Head Office Hub';
};
/** Today if a pickup slot is still open, otherwise tomorrow. */
const firstOpenPickupDate = () => (pickupSlotsFor(todayISO()).some(sl => !sl.disabled) ? todayISO() : addDaysISO(1));

const validateStep1 = (f) => {
  const e = {};
  if (!f.senderName.trim()) e.senderName = 'Enter your full name.';
  if (!PHONE_RE.test(f.senderPhone.trim())) e.senderPhone = 'Enter a valid mobile number, e.g. +91 98765 43210.';
  if (f.senderAddress.trim().length < 8) e.senderAddress = 'Enter your full pickup address.';
  if (!/^[1-9][0-9]{5}$/.test(f.senderPin)) e.senderPin = 'Enter your 6-digit PIN code.';
  if (!f.pickupDate || f.pickupDate < todayISO()) e.pickupDate = 'Choose today or a later date.';
  else if (pickupSlotsFor(f.pickupDate).every(sl => sl.disabled)) e.pickupDate = 'No more pickups today. Choose tomorrow.';
  return e;
};

export default function CustomerApp() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, login, register, logout, isAuth } = useUser();

  // The signed-in customer's own bookings -> home card and notifications
  useEffect(() => {
    if (!isAuth) { setMyBookings([]); setNotifications([]); return undefined; }
    let cancelled = false;
    getUserShipments().then((res) => {
      if (cancelled) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      setMyBookings(list);
      const ago = (d) => {
        const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
        return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
      };
      setNotifications(list.slice(0, 6).map((b, i) => ({
        id: b._id || b.awb, awb: b.awb,
        title: `${b.awb} · ${b.status}`,
        text: `To ${b.receiverName || 'receiver'}, ${b.destCountry}`,
        time: ago(b.updatedAt || b.createdAt),
        unread: i === 0 && b.status !== 'Delivered',
        palette: b.status === 'Delivered' ? 'green' : 'blue',
      })));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isAuth]);

  // Native Splash Screen State
  const [showSplash, setShowSplash] = useState(() => {
    try { return !sessionStorage.getItem('sai_splash_seen'); } catch { return true; }
  });

  useEffect(() => {
    if (!showSplash) return;
    try { sessionStorage.setItem('sai_splash_seen', '1'); } catch { /* storage unavailable */ }
    const t = setTimeout(() => setShowSplash(false), 2200);
    return () => clearTimeout(t);
  }, [showSplash]);

  // In-App Notification Center State
  const [showNotifSheet, setShowNotifSheet] = useState(false);
  // Real updates only: built from the customer's own bookings (empty for guests)
  const [notifications, setNotifications] = useState([]);
  const [myBookings, setMyBookings] = useState([]);

  // Customer Authentication Sheet State
  const [showAuthSheet, setShowAuthSheet] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Active Tab: 'home' | 'book' | 'track' | 'rates' | 'account' | 'passes'
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'home');

  // Booking Flow Wizard State
  // The booking form survives a page refresh (kept only in this browser tab)
  const BOOK_DRAFT = 'sai_app_booking_draft';
  const draft = (() => { try { return JSON.parse(sessionStorage.getItem(BOOK_DRAFT) || 'null'); } catch { return null; } })();
  const [bookingStep, setBookingStep] = useState(draft?.step && draft.step <= 5 ? draft.step : 1);
  const [formData, setFormData] = useState(() => ({
    senderName: user?.name || '',
    senderEmail: user?.email || '',
    senderPhone: user?.phone || '',
    senderAddress: '',
    pickupDate: firstOpenPickupDate(),
    pickupSlot: 'Morning (09:00 AM – 12:00 PM)',
    hubZone: 'Kadapa Head Office Hub',
    destCountry: 'USA',
    receiverName: '',
    receiverPhone: '',
    receiverAddress: '',
    receiverCity: '',
    receiverPostal: '',
    category: 'nri_food',
    actualWeight: 5,
    length: 30,
    width: 25,
    height: 20,
    packagingSpecial: true,
    paymentMethod: 'pay_at_doorstep', // 'upi_instant' | 'pay_at_doorstep'
    serviceBrand: '', // Sai service chosen from the live quote (e.g. 'Sai Exp')
    shipMode: 'abroad', // 'abroad' | 'india'
    senderPin: '',
    specialNotes: '',
    ...(draft?.form || {}),
  }));

  // After sign-in, fill the sender's name and phone if the customer hasn't typed them yet
  useEffect(() => {
    if (!user) return;
    setFormData(prev => ({
      ...prev,
      senderName: prev.senderName || user.name || '',
      senderPhone: prev.senderPhone || user.phone || ''
    }));
  }, [user]);

  const [step1Errors, setStep1Errors] = useState({});
  // Clear each step-1 error as soon as that field becomes valid
  useEffect(() => {
    setStep1Errors(prev => {
      const keys = Object.keys(prev);
      if (!keys.length) return prev;
      const now = validateStep1(formData);
      const next = {};
      keys.forEach(k => { if (now[k]) next[k] = now[k]; });
      return Object.keys(next).length === keys.length ? prev : next;
    });
  }, [formData]);
  // If the default time slot has already passed today, move to the next open one
  useEffect(() => {
    if (formData.pickupDate === todayISO() && pickupSlotsFor(todayISO()).every(sl => sl.disabled)) {
      setFormData(prev => ({ ...prev, pickupDate: addDaysISO(1), pickupSlot: PICKUP_SLOTS[0].value }));
      return;
    }
    const slots = pickupSlotsFor(formData.pickupDate);
    const current = slots.find(sl => sl.value === formData.pickupSlot);
    if (current && current.disabled) {
      const firstOpen = slots.find(sl => !sl.disabled);
      if (firstOpen) setFormData(prev => ({ ...prev, pickupSlot: firstOpen.value }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.pickupDate]);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(draft?.confirmed || null);
  useEffect(() => {
    try { sessionStorage.setItem(BOOK_DRAFT, JSON.stringify({ form: formData, step: bookingStep, confirmed: confirmedBooking })); } catch { /* storage blocked */ }
  }, [formData, bookingStep, confirmedBooking]);

  // Tracking Flow State
  const [trackInput, setTrackInput] = useState(searchParams.get('awb') || '');
  const [trackResult, setTrackResult] = useState(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [bookError, setBookError] = useState(''); // shown on the booking screen instead of a pop-up
  useEffect(() => { setBookError(''); }, [bookingStep]);

  // Rate Calculator State
  const [calcCountry, setCalcCountry] = useState('USA');
  const [calcWeight, setCalcWeight] = useState(7);
  const [calcMode, setCalcMode] = useState('abroad'); // 'abroad' | 'india'
  const [calcFromPin, setCalcFromPin] = useState('');
  const [calcToPin, setCalcToPin] = useState('');

  // Automatically dismiss splash screen after 1.8s
  useEffect(() => {
    const t = setTimeout(() => setShowSplash(false), 1800);
    return () => clearTimeout(t);
  }, []);

  // Sync user info into sender fields if logged in
  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        senderName: prev.senderName || user.name || '',
        senderPhone: prev.senderPhone || user.phone || ''
      }));
    }
  }, [user]);

  // Auto-track if AWB provided in query
  useEffect(() => {
    const awbParam = searchParams.get('awb');
    if (awbParam) {
      setTrackInput(awbParam);
      setActiveTab('track');
      performTrack(awbParam);
    }
  }, [searchParams]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const res = await login(authEmail, authPassword);
        if (res.success) {
          setShowAuthSheet(false);
        } else {
          setAuthError(res.message || 'Login failed. Please verify credentials.');
        }
      } else {
        const res = await register(authName, authEmail, authPassword, authPhone);
        if (res.success) {
          setShowAuthSheet(false);
        } else {
          setAuthError(res.message || 'Registration failed.');
        }
      }
    } catch (err) {
      setAuthError(err.message || 'Authentication error.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Live pricing from the rate engine (white-label: Sai service names only)
  const getSelectedCountryObj = () => DESTINATION_COUNTRIES.find(c => c.code === formData.destCountry) || DESTINATION_COUNTRIES[0];
  const countryObj = getSelectedCountryObj();
  const volWeight = Math.ceil((formData.length * formData.width * formData.height) / 5000);
  const isIndiaBooking = formData.shipMode === 'india';
  const bookingQuote = useServiceQuote({
    mode: formData.shipMode,
    fromPin: formData.senderPin,
    toPin: formData.receiverPostal,
    country: countryObj.apiName,
    weight: formData.actualWeight,
    length: formData.length,
    width: formData.width,
    height: formData.height,
    enabled: activeTab === 'book' && bookingStep === 4
  });
  const chargeableWeight = bookingQuote.chargeableWeight ?? Math.max(Number(formData.actualWeight) || 1, volWeight);
  const selectedService = bookingQuote.options.find(o => o.brand === formData.serviceBrand) || null;
  const servicePrice = selectedService ? selectedService.price : 0;
  const gstTax = Math.round(servicePrice * GST_RATE);
  const totalAmount = selectedService ? withGst(servicePrice) : 0;

  // Rates tab quote
  const ratesCountryObj = DESTINATION_COUNTRIES.find(c => c.code === calcCountry) || DESTINATION_COUNTRIES[0];
  const ratesQuote = useServiceQuote({
    mode: calcMode,
    fromPin: calcFromPin,
    toPin: calcToPin,
    country: ratesCountryObj.apiName,
    weight: calcWeight,
    enabled: activeTab === 'rates'
  });
  // Home quick price: same inputs as the Rates tab, cheapest Sai service shown
  const homeQuote = useServiceQuote({
    mode: calcMode,
    fromPin: calcFromPin,
    toPin: calcToPin,
    country: ratesCountryObj.apiName,
    weight: calcWeight,
    enabled: activeTab === 'home'
  });
  const homeCheapest = homeQuote.options[0] || null;
  const bookFromQuote = (option) => {
    setFormData(prev => ({
      ...prev,
      shipMode: calcMode,
      destCountry: calcMode === 'abroad' ? ratesCountryObj.code : prev.destCountry,
      senderPin: calcMode === 'india' ? calcFromPin : prev.senderPin,
      hubZone: calcMode === 'india' && PIN_RE.test(calcFromPin || '') ? hubForPin(calcFromPin) : prev.hubZone,
      receiverPostal: calcMode === 'india' ? calcToPin : prev.receiverPostal,
      actualWeight: calcWeight,
      serviceBrand: option.brand
    }));
    setActiveTab('book');
    setBookingStep(1);
  };
  const quoteModeToggle = (
    <div className="sky-seg" role="tablist" aria-label="Destination type">
      <button type="button" role="tab" aria-selected={calcMode === 'abroad'} className={calcMode === 'abroad' ? 'is-on' : ''} onClick={() => setCalcMode('abroad')}>Abroad</button>
      <button type="button" role="tab" aria-selected={calcMode === 'india'} className={calcMode === 'india' ? 'is-on' : ''} onClick={() => setCalcMode('india')}>Within India</button>
    </div>
  );
  const pinInput = (id, label, value, setter) => (
    <label className="sky-quote-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="text" inputMode="numeric" maxLength={6} placeholder="6-digit PIN" value={value} onChange={e => setter(e.target.value.replace(/\D/g, ''))} />
    </label>
  );

  const handleBookingSubmit = async () => {
    if (!selectedService) {
      setBookError('Please choose a service to continue.');
      return;
    }
    setBookingLoading(true);
    try {
      const payload = {
        senderName: formData.senderName,
        senderPhone: formData.senderPhone,
        senderAddress: formData.senderAddress,
        branchZone: formData.hubZone,
        pickupDate: formData.pickupDate,
        pickupTimeSlot: formData.pickupSlot,
        destCountry: isIndiaBooking ? 'India' : formData.destCountry,
        receiverPin: isIndiaBooking ? formData.receiverPostal : undefined,
        senderPin: formData.senderPin || undefined,
        receiverName: formData.receiverName,
        receiverPhone: formData.receiverPhone,
        receiverAddress: [formData.receiverAddress, [formData.receiverCity, formData.receiverPostal].filter(v => v && String(v).trim()).join(' ')].map(v => String(v || '').trim()).filter(Boolean).join(', '),
        itemCategory: PARCEL_CATEGORIES.find(p => p.id === formData.category)?.name || 'Express Parcel',
        estimatedWeight: `${chargeableWeight} kg (Vol: ${volWeight}kg / Act: ${formData.actualWeight}kg)`,
        serviceBrand: selectedService.brand,
        quotedPrice: totalAmount,
        // Saved as proper fields (not mixed into the notes)
        senderEmail: formData.senderEmail || undefined,
        packaging: formData.packagingSpecial ? 'vacuum' : 'standard',
        paymentPreference: 'at_pickup',
        declaredWeight: Number(formData.actualWeight) || undefined,
        declaredDims: { length: Number(formData.length) || 0, width: Number(formData.width) || 0, height: Number(formData.height) || 0 },
        specialInstructions: formData.specialNotes || ''
      };

      const res = await createBooking(payload);
      if (res && (res.data || res.success)) {
        const bData = res.data || res;
        setConfirmedBooking({
          ...bData,
          totalAmount,
          serviceName: selectedService.name,
          chargeableWeight,
          destCountry: isIndiaBooking ? `India · ${formData.receiverPostal}` : formData.destCountry,
          receiverName: formData.receiverName,
          categoryName: PARCEL_CATEGORIES.find(p => p.id === formData.category)?.name
        });
        setBookingStep(5); // Success confirmation view
      }
    } catch (err) {
      setBookError(err.message || 'Booking could not be saved. Please try again, or call / WhatsApp us on 90599 49365.');
    } finally {
      setBookingLoading(false);
    }
  };

  const performTrack = async (awbCode, quiet = false) => {
    if (!awbCode?.trim()) return;
    if (!quiet) setTrackLoading(true);
    setTrackError('');
    try {
      const res = await trackShipment(awbCode.trim());
      if (res && res.data) {
        setTrackResult(res.data);
      } else {
        setTrackError('Consignment not found. Please verify the 12-digit AWB number.');
      }
    } catch (err) {
      setTrackError(err.message || 'Shipment not found in live telemetry network.');
    } finally {
      setTrackLoading(false);
    }
  };

  // Zomato-style live map while the parcel is out for delivery
  const liveTrip = useLiveTrip(trackResult?.awb, trackResult?.stage, trackResult?.liveTrip,
    () => trackResult?.awb && performTrack(trackResult.awb, true));
  // Rapido-style full-screen tracking: opens by itself once for each parcel with a live trip
  const [liveFull, setLiveFull] = useState(false);
  const [autoOpenedFor, setAutoOpenedFor] = useState('');
  useEffect(() => {
    if (liveTrip && trackResult?.awb && autoOpenedFor !== trackResult.awb) {
      setLiveFull(true);
      setAutoOpenedFor(trackResult.awb);
    }
    if (!liveTrip) setLiveFull(false);
  }, [Boolean(liveTrip), trackResult?.awb]); // eslint-disable-line react-hooks/exhaustive-deps

  const unreadCount = notifications.filter(n => n.unread).length;

  return (
    <div className="apple-app-shell theme-sky">
      {/* =========================================================================
          1. NATIVE APPLE APP SPLASH SCREEN (1.8s Animated Brand Launch)
          ========================================================================= */}
      {showSplash && (
        <div className="apple-splash-screen" onClick={() => setShowSplash(false)}>
          <div className="splash-logo-container">
            <div className="splash-pulse-ring"></div>
            <img src="/assets/images/sai_logo_transparent.png" alt="Sai International" className="splash-logo-img" />
          </div>
          <h1 className="splash-title">SAI INTERNATIONAL</h1>
          <p className="splash-subtitle">Worldwide Air Cargo &amp; NRI Logistics</p>
          <div className="splash-loader-bar">
            <div className="splash-loader-fill"></div>
          </div>
          <span className="splash-version">Loading…</span>
        </div>
      )}

      {/* =========================================================================
          2. IN-APP NOTIFICATION CENTER SHEET
          ========================================================================= */}
      {showNotifSheet && (
        <div className="apple-notif-backdrop" onClick={() => setShowNotifSheet(false)}>
          <div className="apple-notif-sheet" onClick={e => e.stopPropagation()}>
            <div className="notif-sheet-header">
              <div className="notif-title-row">
                <SkyIcon tone="blue" size={40} icon={Bell} />
                <h3 className="notif-title" style={{ fontSize: '1.05rem', fontWeight: '900' }}>Notifications</h3>
                {unreadCount > 0 && <span className="notif-count-pill">{unreadCount} New</span>}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="notif-clear-btn"
                  onClick={() => setNotifications(prev => prev.map(n => ({ ...n, unread: false })))}
                >
                  Mark all read
                </button>
                <button
                  type="button"
                  onClick={() => setShowNotifSheet(false)}
                  style={{ background: 'none', border: 'none', color: 'var(--sky-muted)', cursor: 'pointer' }}
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            <div className="notif-items-list">
              {notifications.length === 0 && (
                <p className="notif-card-text" style={{ padding: '1rem 0.25rem' }}>
                  {isAuth ? 'No updates yet. Updates about your parcels appear here.' : 'Sign in to see updates about your parcels.'}
                </p>
              )}
              {notifications.map(n => (
                <div key={n.id} className={`notif-card-item ${n.unread ? 'unread' : ''}`} role="button" tabIndex={0}
                  onClick={() => { setShowNotifSheet(false); setTrackInput(n.awb); setActiveTab('track'); performTrack(n.awb); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { setShowNotifSheet(false); setTrackInput(n.awb); setActiveTab('track'); performTrack(n.awb); } }}>
                  <SkyIcon tone={n.palette || 'blue'} size={42} icon={Plane} />
                  <div className="notif-card-content">
                    <div className="notif-card-top">
                      <span className="notif-card-title">{n.title}</span>
                      <span className="notif-card-time">{n.time}</span>
                    </div>
                    <p className="notif-card-text">{n.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          3. CUSTOMER AUTHENTICATION MODAL SHEET
          ========================================================================= */}
      {showAuthSheet && (
        <div className="apple-auth-backdrop" onClick={() => setShowAuthSheet(false)}>
          <div className="apple-auth-sheet" onClick={e => e.stopPropagation()}>
            <div className="auth-sheet-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src="/assets/images/sai_logo_transparent.png" alt="Sai Logo" style={{ height: '36px', width: 'auto' }} />
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--sky-text)' }}>Customer Account</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--sky-primary)' }}>Sai Doorstep Express</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthSheet(false)}
                style={{ background: 'none', border: 'none', color: 'var(--sky-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Segmented Control: Login vs Register */}
            <div className="auth-segmented-tabs">
              <button
                type="button"
                className={`auth-tab-btn ${authMode === 'login' ? 'active' : ''}`}
                onClick={() => setAuthMode('login')}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`auth-tab-btn ${authMode === 'register' ? 'active' : ''}`}
                onClick={() => setAuthMode('register')}
              >
                New Account
              </button>
            </div>


            {authError && (
              <div style={{
                padding: '10px 12px',
                borderRadius: '12px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#dc2626',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={16} />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {authMode === 'register' && (
                <>
                  <div className="apple-input-group" style={{ marginBottom: 0 }}>
                    <label className="apple-field-label">Full Name</label>
                    <input
                      type="text"
                      className="apple-text-input"
                      placeholder="e.g. S. Venkata Raman"
                      value={authName}
                      onChange={e => setAuthName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="apple-input-group" style={{ marginBottom: 0 }}>
                    <label className="apple-field-label">Phone / WhatsApp Number</label>
                    <input
                      type="tel"
                      className="apple-text-input"
                      placeholder="+91 90599 49365"
                      value={authPhone}
                      onChange={e => setAuthPhone(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              <div className="apple-input-group" style={{ marginBottom: 0 }}>
                <label className="apple-field-label">Email Address</label>
                <input
                  type="email"
                  className="apple-text-input"
                  placeholder="you@example.com"
                  value={authEmail}
                  onChange={e => setAuthEmail(e.target.value)}
                  required
                />
              </div>

              <div className="apple-input-group" style={{ marginBottom: 0 }}>
                <label className="apple-field-label">Password</label>
                <input
                  type="password"
                  className="apple-text-input"
                  placeholder="••••••••••••"
                  value={authPassword}
                  onChange={e => setAuthPassword(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="apple-btn-primary"
                style={{ marginTop: '8px' }}
              >
                {authLoading ? 'Verifying...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowAuthSheet(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--sky-primary)',
                fontSize: '0.8rem',
                fontWeight: '700',
                cursor: 'pointer',
                textAlign: 'center'
              }}
            >
              Continue as Guest (Instant Self-Booking) →
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Background Mesh Gradients */}
      <div className="apple-ambient-glow-top"></div>
      <div className="apple-ambient-glow-bottom"></div>

      <div className="apple-mobile-device-viewport">
        {/* =========================================================================
            TOP iOS STATUS BAR & OFFICIAL BRAND HEADER
            ========================================================================= */}
        <header className="apple-app-header">
          <div 
            className="apple-brand-pill" 
            onClick={() => setActiveTab('home')}
            title="Sai International Home"
          >
            <img
              src="/assets/images/sai_logo_transparent.png"
              alt="Sai International Logo"
              className="apple-logo-img"
            />
            <div className="apple-brand-text">
              <span className="apple-brand-name">SAI INTERNATIONAL</span>
              <span className="apple-brand-sub">Air Cargo &amp; NRI Logistics</span>
            </div>
          </div>

          <div className="apple-header-actions">
            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => setShowNotifSheet(true)}
              style={{
                position: 'relative',
                background: 'var(--sky-surface-2)',
                border: '1px solid var(--sky-border)',
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--sky-text)',
                flexShrink: 0
              }}
              title="Open Notifications"
            >
              <Bell size={22} strokeWidth={2.2} />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-4px',
                  backgroundColor: '#ff3b30',
                  color: '#ffffff',
                  fontSize: '0.68rem',
                  fontWeight: '900',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 8px #ff3b30'
                }}>
                  {unreadCount}
                </span>
              )}
            </button>

            {/* User Profile Pill or Sign-in Trigger */}
            {isAuth && user ? (
              <button
                type="button"
                className="apple-signin-btn apple-user-pill"
                onClick={() => setActiveTab('account')}
                aria-label={`My account (${user.name || 'signed in'})`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  padding: '0 14px',
                  borderRadius: '14px',
                  fontSize: '0.84rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  height: '44px',
                  boxSizing: 'border-box',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <User size={18} strokeWidth={2.4} />
                <span className="apple-signin-label">{user.name?.split(' ')[0] || 'Account'}</span>
              </button>
            ) : (
              <button
                type="button"
                className="apple-signin-btn"
                aria-label="Sign In"
                onClick={() => setActiveTab('account')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  backgroundColor: 'rgba(2, 132, 199, 0.22)',
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  padding: '0 14px',
                  borderRadius: '14px',
                  color: 'var(--sky-primary)',
                  fontSize: '0.84rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  height: '44px',
                  boxSizing: 'border-box',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <User size={18} strokeWidth={2.4} />
                <span className="apple-signin-label">Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Dynamic Main App Screen */}
        <main className="apple-screen-body">
          {/* =========================================================================
              TAB 0: APPLE HOME & EXPLORE DASHBOARD (DEFAULT APPLICATION SCREEN)
              ========================================================================= */}
          {activeTab === 'home' && (
            <div className="apple-view-content fade-in apple-home-container">
              {/* 1. Apple Hero Banner */}
              <div className="apple-hero-banner">
                <div className="apple-hero-deco" aria-hidden="true">
                  <Plane size={120} strokeWidth={1.2} />
                </div>
                <div className="apple-hero-tag">
                  <span className="apple-hero-tag-dot"></span>
                  <span>Doorstep pickup • worldwide delivery</span>
                </div>
                <h2 className="apple-hero-title">
                  Send home food &amp; cargo <span>worldwide</span>
                </h2>
                <p className="apple-hero-desc">
                  Free leakproof vacuum packing. We pick up from your doorstep.
                </p>
                <button 
                  type="button" 
                  className="apple-hero-cta"
                  onClick={() => {
                    setActiveTab('book');
                    setBookingStep(1);
                  }}
                >
                  <span>Book a pickup</span>
                  <ArrowRight size={16} />
                </button>
              </div>

              {/* 2. Quick Services */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3>Quick Services</h3>
                  <span className="apple-section-link">Express Desk</span>
                </div>
                <div className="apple-quick-grid">
                  <div className="apple-quick-card" onClick={() => { setActiveTab('book'); setBookingStep(1); }}>
                    <SkyIcon tone="blue" size={56} icon={Truck} />
                    <span className="apple-quick-label">Book Pickup</span>
                    <span className="apple-quick-sub">At Doorstep</span>
                  </div>
                  <div className="apple-quick-card" onClick={() => setActiveTab('track')}>
                    <SkyIcon tone="teal" size={56} icon={Radar} />
                    <span className="apple-quick-label">Live Track</span>
                    <span className="apple-quick-sub">Flight Radar</span>
                  </div>
                  <div className="apple-quick-card" onClick={() => setActiveTab('rates')}>
                    <SkyIcon tone="gold" size={56} icon={Calculator} />
                    <span className="apple-quick-label">Rates</span>
                    <span className="apple-quick-sub">Check prices</span>
                  </div>
                  <div
                    className="apple-quick-card"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, category: 'nri_food', packagingSpecial: true }));
                      setActiveTab('book');
                      setBookingStep(1); // sender and receiver details are still checked first
                    }}
                  >
                    <SkyIcon tone="orange" size={56} icon={UtensilsCrossed} />
                    <span className="apple-quick-label">NRI Food</span>
                    <span className="apple-quick-sub">Vacuum Pack</span>
                  </div>
                  <div className="apple-quick-card" onClick={() => setActiveTab('account')}>
                    <SkyIcon tone="purple" size={56} icon={User} />
                    <span className="apple-quick-label">My Account</span>
                    <span className="apple-quick-sub">{isAuth ? 'Logged In' : 'Sign In'}</span>
                  </div>
                  <a
                    href="https://wa.me/919059949365?text=Hello%20Sai%20International%20Couriers,%20I%20want%20to%20inquire%20about%20international%20courier%20booking"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apple-quick-card"
                    style={{ textDecoration: 'none' }}
                  >
                    <SkyIcon tone="green" size={56} icon={MessageCircle} />
                    <span className="apple-quick-label">WhatsApp</span>
                    <span className="apple-quick-sub">24/7 Hotline</span>
                  </a>
                </div>
              </div>

              {/* 3. The customer's latest parcel (only real bookings; hidden when there are none) */}
              {(() => {
                const latest = myBookings.find(b => b.status !== 'Delivered' && b.status !== 'Cancelled') || myBookings[0];
                if (!latest) return null;
                return (
                  <div className="apple-radar-card">
                    <div className="apple-radar-top">
                      <div className="apple-radar-beacon">
                        <span className="beacon-dot"></span>
                        <span>Your latest parcel</span>
                      </div>
                      <span className="apple-radar-awb">AWB #{latest.awb}</span>
                    </div>
                    <div className="apple-radar-flight">
                      <div className="radar-airport">
                        <span className="airport-code">FROM</span>
                        <span className="airport-city">{latest.branchZone || 'Sai International'}</span>
                      </div>
                      <div className="radar-flight-mid">
                        <Plane size={18} className="flight-plane-glyph" />
                        <div className="flight-track-line"></div>
                        <span className="flight-eta-pill">{latest.status}</span>
                      </div>
                      <div className="radar-airport" style={{ textAlign: 'right' }}>
                        <span className="airport-code">TO</span>
                        <span className="airport-city">{latest.destCountry}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="apple-radar-btn"
                      onClick={() => { setTrackInput(latest.awb); setActiveTab('track'); performTrack(latest.awb); }}
                    >
                      <span>Track this parcel</span>
                      <ChevronRight size={15} />
                    </button>
                  </div>
                );
              })()}

              {/* 4. Check a price (real prices; replaces the old fixed-price country cards) */}
              <section className="sky-quote-card" aria-labelledby="home-quote-title">
                <div className="sky-card-head">
                  <h3 id="home-quote-title">Check a price</h3>
                  <button type="button" className="sky-link-btn" onClick={() => setActiveTab('rates')}>
                    All options <ChevronRight size={14} />
                  </button>
                </div>

                {quoteModeToggle}

                {calcMode === 'india' && (
                  <div className="sky-quote-pins">
                    {pinInput('home-from-pin', 'From PIN', calcFromPin, setCalcFromPin)}
                    {pinInput('home-to-pin', 'To PIN', calcToPin, setCalcToPin)}
                  </div>
                )}

                <div className={`sky-quote-inputs${calcMode === 'india' ? ' is-weight-only' : ''}`}>
                  {calcMode === 'abroad' && (
                  <label className="sky-quote-field">
                    <span>To</span>
                    <select value={calcCountry} onChange={e => setCalcCountry(e.target.value)}>
                      {DESTINATION_COUNTRIES.map(c => (
                        <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                      ))}
                    </select>
                  </label>
                  )}
                  <div className="sky-quote-field">
                    <span id="home-weight-label">Weight</span>
                    <div className="sky-stepper" role="group" aria-labelledby="home-weight-label">
                      <button type="button" aria-label="Decrease weight" disabled={calcWeight <= 1} onClick={() => setCalcWeight(w => Math.max(1, w - 1))}><Minus size={16} /></button>
                      <output aria-live="polite">{calcWeight} kg</output>
                      <button type="button" aria-label="Increase weight" disabled={calcWeight >= 60} onClick={() => setCalcWeight(w => Math.min(60, w + 1))}><Plus size={16} /></button>
                    </div>
                  </div>
                </div>

                <div className="sky-quote-result" aria-live="polite">
                  {homeQuote.needsPins ? (
                    <span className="sky-quote-muted">Enter both PIN codes to see the price.</span>
                  ) : homeQuote.loading && !homeCheapest ? (
                    <span className="sky-quote-muted">Getting prices…</span>
                  ) : homeQuote.error ? (
                    <span className="sky-quote-muted">{homeQuote.error}</span>
                  ) : homeCheapest ? (
                    <>
                      <div>
                        <span className="sky-quote-from">From</span>
                        <strong>₹{withGst(homeCheapest.price).toLocaleString('en-IN')}</strong>
                        <span className="sky-quote-muted">incl. GST · {homeCheapest.transit.replace(' working', '')}</span>
                      </div>
                      <button
                        type="button"
                        className="sky-quote-book"
                        onClick={() => bookFromQuote(homeCheapest)}
                      >
                        Book
                      </button>
                    </>
                  ) : null}
                </div>
              </section>

              {/* 5. Why Sai — one compact list */}
              <div>
                <h3>Why Sai Express?</h3>
                <ul className="sky-why-list">
                  <li>
                    <Check size={16} strokeWidth={2.4} className="sky-why-check" />
                    <div>
                      <strong>Free food vacuum sealing</strong>
                      <span>Leakproof, odour-free packing for pickles &amp; sweets</span>
                    </div>
                  </li>
                  <li>
                    <Check size={16} strokeWidth={2.4} className="sky-why-check" />
                    <div>
                      <strong>Weighed at your doorstep</strong>
                      <span>See the certified scale reading before you pay</span>
                    </div>
                  </li>
                  <li>
                    <Check size={16} strokeWidth={2.4} className="sky-why-check" />
                    <div>
                      <strong>Customs handled for you</strong>
                      <span>USA, UK, Canada &amp; Australia clearance included</span>
                    </div>
                  </li>
                </ul>
              </div>

              {/* 6. Office footer */}
              <footer className="sky-office-footer">
                <div>
                  <strong>Hyderabad office</strong>
                  <span>1-9-202/29/15A, Hanuman Nagar Colony, Kushaiguda, Hyderabad 500062</span>
                </div>
                <a href="tel:+919059949365" className="sky-call-btn">
                  <Phone size={15} strokeWidth={2} />
                  <span>Call us</span>
                </a>
              </footer>
            </div>
          )}

          {/* =========================================================================
              TAB 1: CUSTOMER SELF-BOOKING WIZARD
              ========================================================================= */}
          {activeTab === 'book' && (
            <div className="apple-view-content fade-in">
              {/* Wizard Step Progress Tracker (Apple Segmented Pills) */}
              {bookingStep <= 4 && (
                <div className="apple-wizard-stepper">
                  <div className="stepper-pills-row">
                    <div className={`stepper-pill-item ${bookingStep === 1 ? 'active' : bookingStep > 1 ? 'completed' : ''}`}>
                      <span className="stepper-num-circle">{bookingStep > 1 ? '✓' : '1'}</span>
                      <span>Pickup</span>
                    </div>
                    <div className={`stepper-pill-item ${bookingStep === 2 ? 'active' : bookingStep > 2 ? 'completed' : ''}`}>
                      <span className="stepper-num-circle">{bookingStep > 2 ? '✓' : '2'}</span>
                      <span>Dest</span>
                    </div>
                    <div className={`stepper-pill-item ${bookingStep === 3 ? 'active' : bookingStep > 3 ? 'completed' : ''}`}>
                      <span className="stepper-num-circle">{bookingStep > 3 ? '✓' : '3'}</span>
                      <span>Packing</span>
                    </div>
                    <div className={`stepper-pill-item ${bookingStep === 4 ? 'active' : ''}`}>
                      <span className="stepper-num-circle">4</span>
                      <span>Review</span>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 1: Doorstep Pickup Details */}
              {bookError && bookingStep <= 4 && (
                <div role="alert" className="sky-book-error">
                  {bookError}
                </div>
              )}

              {bookingStep === 1 && (() => {
                const slotsToday = pickupSlotsFor(formData.pickupDate);
                const noSlotsLeft = slotsToday.every(sl => sl.disabled);
                const saved = (isAuth && user?.savedAddresses) || [];
                const err = step1Errors;
                return (
                <div className="apple-card-panel">
                  <div className="panel-title-row">
                    <SkyIcon tone="blue" size={48} icon={MapPin} />
                    <div>
                      <h2 className="panel-title">Pickup details</h2>
                      <p className="panel-subtitle">Our executive comes to your door with a scale and packing kit.</p>
                    </div>
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="sender-name">Your full name *</label>
                    <input
                      id="sender-name"
                      type="text"
                      autoComplete="name"
                      className={`apple-text-input${err.senderName ? ' has-error' : ''}`}
                      value={formData.senderName}
                      onChange={e => setFormData({ ...formData, senderName: e.target.value })}
                      aria-invalid={Boolean(err.senderName)}
                    />
                    {err.senderName && <p className="sky-field-error">{err.senderName}</p>}
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="sender-phone">Mobile / WhatsApp *</label>
                    <input
                      id="sender-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      className={`apple-text-input${err.senderPhone ? ' has-error' : ''}`}
                      placeholder="+91 98xxx xxxxx"
                      value={formData.senderPhone}
                      onChange={e => setFormData({ ...formData, senderPhone: e.target.value })}
                      aria-invalid={Boolean(err.senderPhone)}
                    />
                    <p className="sky-field-hint">Our executive will call this number before pickup.</p>
                    {err.senderPhone && <p className="sky-field-error">{err.senderPhone}</p>}
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="sender-email">Email (optional)</label>
                    <input
                      id="sender-email"
                      type="email"
                      autoComplete="email"
                      className="apple-text-input"
                      placeholder="you@example.com"
                      value={formData.senderEmail || ''}
                      onChange={e => setFormData({ ...formData, senderEmail: e.target.value })}
                    />
                    <p className="sky-field-hint">We email the booking confirmation and AWB here, so you don't lose it.</p>
                  </div>

                  {saved.length > 0 && (
                    <div className="sky-saved-addr" role="group" aria-label="Use a saved address">
                      <span>Use a saved address</span>
                      <div>
                        {saved.map(sa => (
                          <button
                            key={sa._id}
                            type="button"
                            className={formData.senderPin === sa.postalCode && formData.senderAddress.startsWith(sa.address) ? 'is-on' : ''}
                            onClick={() => setFormData(prev => ({
                              ...prev,
                              senderAddress: [sa.address, sa.city].filter(Boolean).join(', '),
                              senderPin: sa.postalCode,
                              hubZone: hubForPin(sa.postalCode)
                            }))}
                          >
                            <MapPin size={14} /> {sa.label || 'Address'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="sender-address">Pickup address *</label>
                    <textarea
                      id="sender-address"
                      className={`apple-textarea${err.senderAddress ? ' has-error' : ''}`}
                      rows="3"
                      autoComplete="street-address"
                      placeholder="House no, street, colony, landmark"
                      value={formData.senderAddress}
                      onChange={e => setFormData({ ...formData, senderAddress: e.target.value })}
                      aria-invalid={Boolean(err.senderAddress)}
                    ></textarea>
                    {err.senderAddress && <p className="sky-field-error">{err.senderAddress}</p>}
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="sender-pin">Pickup PIN code *</label>
                    <input
                      id="sender-pin"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      className={`apple-text-input${err.senderPin ? ' has-error' : ''}`}
                      placeholder="6 digits"
                      value={formData.senderPin}
                      onChange={e => {
                        const pin = e.target.value.replace(/\D/g, '');
                        setFormData(prev => ({ ...prev, senderPin: pin, hubZone: PIN_RE.test(pin) ? hubForPin(pin) : prev.hubZone }));
                      }}
                      aria-invalid={Boolean(err.senderPin)}
                    />
                    {err.senderPin && <p className="sky-field-error">{err.senderPin}</p>}
                  </div>

                  <div className="apple-two-col-grid">
                    <div className="apple-input-group">
                      <label className="apple-field-label" htmlFor="pickup-date">Pickup date</label>
                      <input
                        id="pickup-date"
                        type="date"
                        className={`apple-text-input${err.pickupDate ? ' has-error' : ''}`}
                        min={todayISO()}
                        max={addDaysISO(30)}
                        value={formData.pickupDate}
                        onChange={e => {
                          const d = e.target.value;
                          const first = pickupSlotsFor(d).find(sl => !sl.disabled);
                          setFormData(prev => ({
                            ...prev,
                            pickupDate: d,
                            pickupSlot: pickupSlotsFor(d).find(sl => sl.value === prev.pickupSlot && !sl.disabled) ? prev.pickupSlot : (first ? first.value : prev.pickupSlot)
                          }));
                        }}
                      />
                      {err.pickupDate && <p className="sky-field-error">{err.pickupDate}</p>}
                    </div>
                    <div className="apple-input-group">
                      <label className="apple-field-label" htmlFor="pickup-slot">Time</label>
                      <select
                        id="pickup-slot"
                        className="apple-select"
                        value={formData.pickupSlot}
                        onChange={e => setFormData({ ...formData, pickupSlot: e.target.value })}
                        disabled={noSlotsLeft}
                      >
                        {slotsToday.map(sl => (
                          <option key={sl.value} value={sl.value} disabled={sl.disabled}>
                            {sl.label}{sl.disabled ? ' — passed' : ''}
                          </option>
                        ))}
                      </select>
                      {noSlotsLeft && <p className="sky-field-hint">No more pickups today. Choose tomorrow or later.</p>}
                    </div>
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label" htmlFor="pickup-hub">Nearest Sai branch</label>
                    <select
                      id="pickup-hub"
                      className="apple-select"
                      value={formData.hubZone}
                      onChange={e => setFormData({ ...formData, hubZone: e.target.value })}
                    >
                      {REGIONAL_HUBS.map(hub => (
                        <option key={hub.id} value={hub.name}>{hub.name}</option>
                      ))}
                    </select>
                    <p className="sky-field-hint">Picked from your PIN code. Change it if another branch is closer.</p>
                  </div>

                  <button
                    className="apple-btn-primary"
                    onClick={() => {
                      const errors = validateStep1(formData);
                      setStep1Errors(errors);
                      const first = Object.keys(errors)[0];
                      if (first) {
                        const el = document.getElementById({ senderName: 'sender-name', senderPhone: 'sender-phone', senderAddress: 'sender-address', senderPin: 'sender-pin', pickupDate: 'pickup-date' }[first]);
                        if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
                        return;
                      }
                      setBookingStep(2);
                    }}
                  >
                    <span>Continue</span>
                    <ArrowRight size={18} />
                  </button>
                </div>
                );
              })()}

              {/* STEP 2: International Destination */}
              {bookingStep === 2 && (
                <div className="apple-card-panel">
                  <div className="panel-title-row">
                    <SkyIcon tone="purple" size={48} icon={Plane} />
                    <div>
                      <h2 className="panel-title">Where is it going?</h2>
                      <p className="panel-subtitle">Choose the destination and add the receiver's details.</p>
                    </div>
                  </div>

                  <div className="sky-seg" role="tablist" aria-label="Destination type">
                    <button type="button" role="tab" aria-selected={formData.shipMode === 'abroad'} className={formData.shipMode === 'abroad' ? 'is-on' : ''} onClick={() => setFormData({ ...formData, shipMode: 'abroad', serviceBrand: '' })}>Abroad</button>
                    <button type="button" role="tab" aria-selected={formData.shipMode === 'india'} className={formData.shipMode === 'india' ? 'is-on' : ''} onClick={() => setFormData({ ...formData, shipMode: 'india', serviceBrand: '' })}>Within India</button>
                  </div>

                  {formData.shipMode === 'abroad' && (<>
                  <label className="apple-field-label">Select Destination Country *</label>
                  <div className="apple-country-chips-grid">
                    {DESTINATION_COUNTRIES.map(c => (
                      <div 
                        key={c.code}
                        className={`country-chip ${formData.destCountry === c.code ? 'chip-selected' : ''}`}
                        onClick={() => setFormData({ ...formData, destCountry: c.code })}
                      >
                        <span className="country-flag">{c.flag}</span>
                        <div className="country-meta">
                          <strong className="country-name">{c.name}</strong>
                          <span className="country-transit">{c.transit}</span>
                        </div>
                        {formData.destCountry === c.code && <CheckCircle2 size={18} className="chip-check" />}
                      </div>
                    ))}
                  </div>
                  </>)}

                  <div className="apple-input-group">
                    <label className="apple-field-label">Consignee / Receiver Name *</label>
                    <input 
                      type="text" 
                      className="apple-text-input" 
                      placeholder={formData.shipMode === 'india' ? 'Full name' : 'Full name as on foreign passport/ID'}
                      value={formData.receiverName}
                      onChange={e => setFormData({ ...formData, receiverName: e.target.value })}
                      required
                    />
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label">Receiver mobile / WhatsApp *</label>
                    <input 
                      type="tel" 
                      className="apple-text-input" 
                      placeholder={formData.shipMode === 'india' ? '+91 98xxx xxxxx' : '+1 (USA) / +44 (UK) / +971 (UAE)'}
                      value={formData.receiverPhone}
                      onChange={e => setFormData({ ...formData, receiverPhone: e.target.value })}
                      required
                    />
                  </div>

                  <div className="apple-input-group">
                    <label className="apple-field-label">Delivery address *</label>
                    <input 
                      type="text" 
                      className="apple-text-input" 
                      placeholder="Apartment, Suite, Street name"
                      value={formData.receiverAddress}
                      onChange={e => setFormData({ ...formData, receiverAddress: e.target.value })}
                    />
                  </div>

                  <div className="apple-two-col-grid">
                    <div className="apple-input-group">
                      <label className="apple-field-label">City *</label>
                      <input 
                        type="text" 
                        className="apple-text-input" 
                        placeholder={formData.shipMode === 'india' ? 'e.g. Chennai' : 'e.g. Dallas, London'}
                        value={formData.receiverCity}
                        onChange={e => setFormData({ ...formData, receiverCity: e.target.value })}
                      />
                    </div>
                    <div className="apple-input-group">
                      <label className="apple-field-label">{formData.shipMode === 'india' ? 'Delivery PIN code *' : 'Postal / ZIP code *'}</label>
                      <input 
                        type="text" 
                        className="apple-text-input" 
                        placeholder={formData.shipMode === 'india' ? 'e.g. 600001' : 'e.g. 75001'}
                        inputMode={formData.shipMode === 'india' ? 'numeric' : 'text'}
                        maxLength={formData.shipMode === 'india' ? 6 : 12}
                        value={formData.receiverPostal}
                        onChange={e => setFormData({ ...formData, receiverPostal: formData.shipMode === 'india' ? e.target.value.replace(/\D/g, '') : e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="apple-button-row">
                    <button className="apple-btn-secondary" onClick={() => setBookingStep(1)}>
                      Back
                    </button>
                    <button 
                      className="apple-btn-primary" 
                      onClick={() => {
                        if (!formData.receiverName.trim() || !formData.receiverPhone.trim()) {
                          setBookError('Please enter the receiver\'s name and phone number.');
                          return;
                        }
                        if (formData.receiverAddress.trim().length < 5 || !formData.receiverCity.trim()) {
                          setBookError('Please enter the full delivery address and city, so the parcel can be delivered.');
                          return;
                        }
                        if (formData.shipMode === 'india' && (!PIN_RE.test(formData.senderPin) || !PIN_RE.test(formData.receiverPostal))) {
                          setBookError('Please enter valid 6-digit pickup and delivery PIN codes.');
                          return;
                        }
                        if (formData.shipMode !== 'india' && formData.receiverPostal.trim().length < 3) {
                          setBookError('Please enter the postal / ZIP code of the delivery address.');
                          return;
                        }
                        setBookError('');
                        setBookingStep(3);
                      }}
                    >
                      <span>Next: Packaging</span>
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Parcel Category & Weight Estimator */}
              {bookingStep === 3 && (
                <div className="apple-card-panel">
                  <div className="panel-title-row">
                    <SkyIcon tone="orange" size={48} icon={Box} />
                    <div>
                      <h2 className="panel-title">Parcel &amp; Weight Estimator</h2>
                      <p className="panel-subtitle">Specialized vacuum packaging and live weight calculation.</p>
                    </div>
                  </div>

                  <label className="apple-field-label">Shipment Category *</label>
                  <div className="apple-category-list">
                    {PARCEL_CATEGORIES.map(cat => {
                      const paletteMap = {
                        nri_food: 'orange',
                        sweets: 'gold',
                        documents: 'blue',
                        garments: 'purple',
                        medicines: 'red',
                        general_cargo: 'teal'
                      };
                      return (
                        <div 
                          key={cat.id}
                          className={`category-item-card ${formData.category === cat.id ? 'cat-selected' : ''}`}
                          onClick={() => setFormData({ ...formData, category: cat.id })}
                        >
                          <SkyIcon
                            tone={paletteMap[cat.id] || 'blue'}
                            size={44}
                            icon={cat.id === 'nri_food' ? UtensilsCrossed : cat.id === 'general_cargo' ? Package : undefined}
                          >
                            <span style={{ fontSize: '1.35rem', lineHeight: 1 }}>{cat.icon}</span>
                          </SkyIcon>
                          <div className="cat-info">
                            <strong>{cat.name}</strong>
                            <p>{cat.desc}</p>
                          </div>
                          {formData.category === cat.id && <CheckCircle2 size={18} className="cat-check" />}
                        </div>
                      );
                    })}
                  </div>

                  <div className="apple-weight-slider-box">
                    <div className="slider-header">
                      <span className="slider-title">Estimated Actual Weight</span>
                      <span className="slider-val">{formData.actualWeight} KG</span>
                    </div>
                    <input 
                      type="range" 
                      min="1" 
                      max="50" 
                      step="1"
                      className="apple-slider"
                      value={formData.actualWeight}
                      onChange={e => setFormData({ ...formData, actualWeight: Number(e.target.value) })}
                    />
                    <div className="slider-ticks">
                      <span>1 kg</span>
                      <span>10 kg</span>
                      <span>25 kg</span>
                      <span>50 kg</span>
                    </div>
                  </div>

                  {/* Volumetric Dimensions */}
                  <div className="apple-dimensions-box">
                    <span className="box-title">Box Dimensions (For Volumetric Weight Calculation)</span>
                    <div className="dimension-inputs-row">
                      <div>
                        <label>Length (cm)</label>
                        <input 
                          type="number" 
                          value={formData.length} 
                          onChange={e => setFormData({ ...formData, length: Number(e.target.value) || 1 })} 
                        />
                      </div>
                      <div>
                        <label>Width (cm)</label>
                        <input 
                          type="number" 
                          value={formData.width} 
                          onChange={e => setFormData({ ...formData, width: Number(e.target.value) || 1 })} 
                        />
                      </div>
                      <div>
                        <label>Height (cm)</label>
                        <input 
                          type="number" 
                          value={formData.height} 
                          onChange={e => setFormData({ ...formData, height: Number(e.target.value) || 1 })} 
                        />
                      </div>
                    </div>
                    <div className="chargeable-note">
                      Volumetric Weight: <strong>{volWeight} kg</strong> • Chargeable Weight: <span className="highlight">{chargeableWeight} kg</span>
                    </div>
                  </div>

                  {/* Special Packaging Toggle */}
                  <div 
                    className="apple-toggle-box"
                    onClick={() => setFormData({ ...formData, packagingSpecial: !formData.packagingSpecial })}
                  >
                    <div className="toggle-info">
                      <strong>Complimentary 5-Layer Export Sealing</strong>
                      <p>Moisture-barrier vacuum sealing, bubble wrap &amp; tamper-proof security carton (Included Free).</p>
                    </div>
                    <div className={`apple-switch ${formData.packagingSpecial ? 'switch-on' : ''}`}>
                      <div className="switch-thumb"></div>
                    </div>
                  </div>

                  <div className="apple-button-row">
                    <button className="apple-btn-secondary" onClick={() => setBookingStep(2)}>
                      Back
                    </button>
                    <button className="apple-btn-primary" onClick={() => setBookingStep(4)}>
                      <span>Review &amp; Quote</span>
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: Review, Live Pricing & Confirmation */}
              {bookingStep === 4 && (
                <div className="apple-card-panel">
                  <div className="panel-title-row">
                    <SkyIcon tone="green" size={48} icon={CheckCircle2} />
                    <div>
                      <h2 className="panel-title">Review &amp; Instant Booking</h2>
                      <p className="panel-subtitle">Transparent billing with zero hidden customs charges.</p>
                    </div>
                  </div>

                  {/* Order Summary Pass */}
                  <div className="apple-boarding-pass">
                    <div className="pass-header">
                      <div>
                        <span className="pass-eyebrow">ORIGIN</span>
                        <strong className="pass-city">{(formData.senderAddress.split(',').map(x => x.trim()).filter(Boolean).pop()) || 'Pickup'}</strong>
                        <span className="pass-hub">{formData.hubZone.split('Hub')[0]}</span>
                      </div>
                      <div className="pass-flight-route">
                        <Plane size={24} className="flight-icon" />
                        <span className="route-line"></span>
                        <span className="transit-badge">{selectedService ? selectedService.transit.replace(' working', '') : countryObj.transit}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className="pass-eyebrow">DESTINATION</span>
                        <strong className="pass-city">{isIndiaBooking ? (formData.receiverCity || 'India') : countryObj.name}</strong>
                        <span className="pass-hub">{isIndiaBooking ? `PIN ${formData.receiverPostal}` : `${countryObj.flag} ${countryObj.code}`}</span>
                      </div>
                    </div>

                    <div className="pass-details-grid">
                      <div>
                        <span className="label">Sender</span>
                        <strong>{formData.senderName}</strong>
                        <span className="sub">{formData.senderPhone}</span>
                      </div>
                      <div>
                        <span className="label">Receiver</span>
                        <strong>{formData.receiverName}</strong>
                        <span className="sub">{formData.receiverPhone}</span>
                      </div>
                      <div>
                        <span className="label">Category</span>
                        <strong>{PARCEL_CATEGORIES.find(p => p.id === formData.category)?.name}</strong>
                      </div>
                      <div>
                        <span className="label">Chargeable Wt.</span>
                        <strong className="highlight">{chargeableWeight} KG</strong>
                      </div>
                    </div>

                  </div>

                  {/* Choose a Sai service — live prices from the rate engine */}
                  <div className="sky-svc-block">
                    <label className="apple-field-label">Choose a service</label>
                    <ServiceOptionList
                      quote={bookingQuote}
                      selected={formData.serviceBrand}
                      onSelect={(o) => setFormData(prev => ({ ...prev, serviceBrand: o.brand }))}
                    />
                    {selectedService && (
                      <div className="sky-price-summary">
                        <div><span>{selectedService.name} · {chargeableWeight} kg</span><span>₹{servicePrice.toLocaleString('en-IN')}</span></div>
                        {formData.packagingSpecial && (
                          <div><span>Food vacuum sealing</span><span className="is-free">Free</span></div>
                        )}
                        <div><span>GST (18%)</span><span>₹{gstTax.toLocaleString('en-IN')}</span></div>
                        <div className="is-total"><span>Total</span><span>₹{totalAmount.toLocaleString('en-IN')}</span></div>
                        <p className="sky-price-note">Final price is confirmed when our executive weighs your parcel at pickup.</p>
                      </div>
                    )}
                  </div>

                  {/* Payment Selection */}
                  <div className="payment-select-group">
                    <label className="apple-field-label">Payment Preference</label>
                    <div className="payment-options-grid">
                      <div 
                        className={`pay-card ${formData.paymentMethod === 'pay_at_doorstep' ? 'pay-selected' : ''}`}
                        onClick={() => setFormData({ ...formData, paymentMethod: 'pay_at_doorstep' })}
                      >
                        <div className="pay-icon"><Truck size={20} /></div>
                        <div>
                          <strong>Pay at Doorstep Pickup (UPI / Cash)</strong>
                          <p>Weigh with executive on calibrated scale, then pay via UPI QR or Cash.</p>
                        </div>
                        {formData.paymentMethod === 'pay_at_doorstep' && <CheckCircle2 size={18} className="pay-check" />}
                      </div>

                    </div>
                  </div>

                  <p className="sky-price-note" style={{ marginTop: '0.75rem' }}>
                    You pay after the parcel is weighed at pickup: UPI or cash to the Sai pickup executive, who gives you a receipt.
                  </p>

                  <div className="apple-button-row">
                    <button className="apple-btn-secondary" onClick={() => setBookingStep(3)}>
                      Back
                    </button>
                    <button 
                      className="apple-btn-primary glow"
                      disabled={bookingLoading || !selectedService}
                      onClick={handleBookingSubmit}
                    >
                      {bookingLoading ? (
                        <span>Saving your booking…</span>
                      ) : (
                        <>
                          <CheckCircle2 size={18} />
                          <span>Confirm Doorstep Booking &amp; Generate Pass</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 5: Success & Digital Air Waybill Boarding Pass */}
              {bookingStep === 5 && confirmedBooking && (
                <div className="apple-card-panel success-view">
                  <div className="success-badge-circle">
                    <CheckCircle2 size={40} color="#10b981" />
                  </div>
                  <span className="success-pill">BOOKING CONFIRMED</span>
                  <h2 className="success-title">Your pickup is booked</h2>
                  <p className="success-desc">
                    Our <strong>{confirmedBooking.branchZone}</strong> team will call you before pickup on <strong>{new Date(`${formData.pickupDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</strong>, {(PICKUP_SLOTS.find(sl => sl.value === formData.pickupSlot)?.label || formData.pickupSlot).toLowerCase()}. Keep your AWB number to track the parcel.
                  </p>

                  <div className="apple-digital-ticket">
                    <div className="ticket-awb-row">
                      <div>
                        <span className="awb-label">TRACKING AWB NUMBER</span>
                        <strong className="awb-number">{confirmedBooking.awb}</strong>
                      </div>
                      <div className="qr-wrapper">
                        <QRCodeSVG value={`https://saiexpresscourier.com/tracking?awb=${confirmedBooking.awb}`} size={76} />
                      </div>
                    </div>

                    <div className="ticket-meta-grid">
                      <div>
                        <span>Sender:</span>
                        <strong>{confirmedBooking.senderName}</strong>
                      </div>
                      <div>
                        <span>Destination:</span>
                        <strong>{confirmedBooking.destCountry}</strong>
                      </div>
                      <div>
                        <span>Service:</span>
                        <strong>{confirmedBooking.serviceName}</strong>
                      </div>
                      <div>
                        <span>Est. Total:</span>
                        <strong className="highlight">₹{confirmedBooking.totalAmount?.toLocaleString('en-IN')}</strong>
                      </div>
                      <div>
                        <span>Status:</span>{' '}
                        <span className="status-live">Pickup booked</span>
                      </div>
                    </div>
                  </div>

                  <div className="ticket-actions-grid">
                    <button 
                      className="apple-btn-secondary"
                      onClick={() => {
                        setTrackInput(confirmedBooking.awb);
                        setActiveTab('track');
                        performTrack(confirmedBooking.awb);
                      }}
                    >
                      <Navigation size={16} /> Track parcel
                    </button>

                    <a 
                      href={`https://wa.me/?text=${encodeURIComponent(`Here is my Sai International Air Waybill Pass: AWB ${confirmedBooking.awb}. Track live flight status at https://saiexpresscourier.com/tracking?awb=${confirmedBooking.awb}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="apple-btn-secondary"
                      style={{ textDecoration: 'none', color: '#25D366' }}
                    >
                      <Share2 size={16} /> Share on WhatsApp
                    </a>
                  </div>

                  <button 
                    className="apple-btn-ghost"
                    onClick={() => {
                      setBookingStep(1);
                      setConfirmedBooking(null);
                    }}
                  >
                    + Book another parcel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 2: LIVE SATELLITE TRACKING & TELEMETRY
              ========================================================================= */}
          {activeTab === 'track' && (
            <div className="apple-view-content fade-in">
              <div className="apple-card-panel">
                <div className="panel-title-row">
                  <SkyIcon tone="teal" size={48} icon={Navigation} />
                  <div>
                    <h2 className="panel-title">Track your parcel</h2>
                    <p className="panel-subtitle">Enter your 12-digit Air Waybill for live flight &amp; courier telemetry.</p>
                  </div>
                </div>

                <div className="apple-search-bar">
                  <Search size={18} className="search-icon" />
                  <input 
                    type="text"
                    className="search-input"
                    placeholder="Enter AWB number"
                    value={trackInput}
                    onChange={e => setTrackInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && performTrack(trackInput)}
                  />
                  <button 
                    className="search-submit-btn" 
                    onClick={() => performTrack(trackInput)}
                    disabled={trackLoading}
                  >
                    {trackLoading ? 'Pinging...' : 'Locate'}
                  </button>
                </div>


                {trackError && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '14px',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#dc2626',
                    fontSize: '0.84rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '14px'
                  }}>
                    <AlertCircle size={18} />
                    <span>{trackError}</span>
                  </div>
                )}

                {trackResult && (
                  <div className="apple-telemetry-result">
                    <div className="telemetry-top-bar">
                      <div>
                        <span className="telemetry-awb">{trackResult.awb || trackInput}</span>
                        <h3 className="telemetry-status">{trackResult.status}</h3>
                      </div>
                      <span className="telemetry-carrier-tag">
                        <Plane size={14} />
                        {/* White-label: never show the partner carrier to customers */}
                        {SAI_SERVICES[trackResult.serviceBrand]?.name || 'Sai International'}
                      </span>
                    </div>

                    <div className="telemetry-stats-row">
                      <div>
                        <span>Origin</span>
                        <strong>{trackResult.origin || 'Hyderabad Central Hub'}</strong>
                      </div>
                      <div>
                        <span>Destination</span>
                        <strong>{trackResult.destination || 'International Corridor'}</strong>
                      </div>
                      <div>
                        <span>ETA Arrival</span>
                        <strong>{liveTrip?.eta && liveTrip.phase !== 'pickup' ? (liveTrip.eta.arriving ? 'Arriving now' : `Today, ~${liveTrip.eta.minutes} min`) : (trackResult.eta && trackResult.eta !== 'Pending Schedule' ? trackResult.eta : 'Set after pickup')}</strong>
                      </div>
                    </div>

                    {liveTrip && (
                      <button type="button" className="sky-live-card" onClick={() => setLiveFull(true)}>
                        <span className="sky-live-dot" aria-hidden="true"></span>
                        <span className="sky-live-text">
                          <strong>{liveTrip.phase === 'pickup' ? 'Pickup partner on the way' : 'Out for delivery'}</strong>
                          <span>{liveTrip.eta ? (liveTrip.eta.arriving ? 'Arriving now' : `Arriving in ${liveTrip.eta.minutes} min`) : 'Live location'} · Tap to track live</span>
                        </span>
                        <ChevronRight size={20} />
                      </button>
                    )}
                    {liveTrip && liveFull && (
                      <LiveTripMap trip={liveTrip} riderName={trackResult.liveTrip?.riderName} isOwner={Boolean(trackResult.canManage)}
                        fullScreen onClose={() => setLiveFull(false)} awb={trackResult.awb} />
                    )}

                    {/* Progress checkpoints (real updates only) */}
                    {!(trackResult.history || []).length && (
                      <p className="sky-price-note">No updates yet. We'll show each step here as your parcel moves.</p>
                    )}
                    <div className="telemetry-timeline">
                      {(trackResult.history || []).map((item, idx) => (
                        <div key={idx} className={`timeline-checkpoint ${item.completed ? 'cp-done' : item.active ? 'cp-active' : 'cp-pending'}`}>
                          <div className="cp-marker">
                            {item.completed ? <Check size={12} /> : item.active ? <span className="cp-ping"></span> : null}
                          </div>
                          <div className="cp-content">
                            <strong>{item.status}</strong>
                            <p>{item.location} • <span className="cp-time">{item.time}</span></p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 3: TRANSPARENT RATE CALCULATOR
              ========================================================================= */}
          {activeTab === 'rates' && (
            <div className="apple-view-content fade-in">
              <div className="apple-card-panel">
                <div className="panel-title-row">
                  <SkyIcon tone="gold" size={48} icon={Calculator} />
                  <div>
                    <h2 className="panel-title">Check prices</h2>
                    <p className="panel-subtitle">Door-to-door prices, abroad or within India.</p>
                  </div>
                </div>

                {quoteModeToggle}

                {calcMode === 'india' ? (
                  <div className="sky-quote-pins sky-rates-pins">
                    {pinInput('rates-from-pin', 'From PIN', calcFromPin, setCalcFromPin)}
                    {pinInput('rates-to-pin', 'To PIN', calcToPin, setCalcToPin)}
                  </div>
                ) : (
                <div className="apple-input-group">
                  <label className="apple-field-label" htmlFor="rates-country">Sending to</label>
                  <select
                    id="rates-country"
                    className="apple-select"
                    value={calcCountry}
                    onChange={e => setCalcCountry(e.target.value)}
                  >
                    {DESTINATION_COUNTRIES.map(c => (
                      <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                    ))}
                  </select>
                </div>
                )}

                <div className="apple-weight-slider-box">
                  <div className="slider-header">
                    <span className="slider-title">Weight</span>
                    <span className="slider-val">{calcWeight} kg</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    step="1"
                    className="apple-slider"
                    aria-label="Parcel weight in kilograms"
                    value={calcWeight}
                    onChange={e => setCalcWeight(Number(e.target.value))}
                  />
                  <div className="slider-ticks">
                    <span>1 kg</span>
                    <span>15 kg</span>
                    <span>30 kg</span>
                    <span>60 kg</span>
                  </div>
                </div>

                <ServiceOptionList
                  quote={ratesQuote}
                  selected={formData.shipMode === calcMode && (calcMode === 'india' || formData.destCountry === ratesCountryObj.code) ? formData.serviceBrand : ''}
                  onSelect={bookFromQuote}
                />
                <p className="sky-price-note">Prices include GST. Tap a service to book it. Food vacuum sealing is free.</p>
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 4: DIGITAL PASSES & 24/7 SUPPORT
              ========================================================================= */}
          {activeTab === 'passes' && (
            <div className="apple-view-content fade-in">
              <div className="apple-card-panel">
                <div className="panel-title-row">
                  <SkyIcon tone="purple" size={48} icon={ShieldCheck} />
                  <div>
                    <h2 className="panel-title">Customer Care &amp; Hubs</h2>
                    <p className="panel-subtitle">Managing Director desks and 24/7 dispatch hotlines.</p>
                  </div>
                </div>

                <div className="apple-support-cards-list">
                  <div className="support-officer-card">
                    <div className="officer-avatar">CB</div>
                    <div className="officer-meta">
                      <strong>S. Chandra Babu</strong>
                      <span>Managing Director — Regional Network &amp; NRI Logistics</span>
                      <a href="tel:+919059949365" className="officer-call-btn">
                        <Phone size={14} /> Call Dispatch Desk
                      </a>
                    </div>
                  </div>

                  <div className="support-officer-card">
                    <div className="officer-avatar">JM</div>
                    <div className="officer-meta">
                      <strong>S. Junaid Mohuddin</strong>
                      <span>Managing Director — International Air Freight &amp; Customs</span>
                      <a href="tel:+919000022821" className="officer-call-btn">
                        <Phone size={14} /> Call International Desk
                      </a>
                    </div>
                  </div>
                </div>

                <div className="apple-hubs-summary">
                  <span className="summary-title">Official Branch Centers</span>
                  {REGIONAL_HUBS.map(hub => (
                    <div key={hub.id} className="hub-quick-item">
                      <div className="hub-dot"></div>
                      <div>
                        <strong>{hub.name}</strong>
                        <p>{hub.address} • <a href={`tel:${hub.phone}`}>{hub.phone}</a></p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 5: CUSTOMER ACCOUNT & AUTHENTICATION PORTAL
              ========================================================================= */}
          {activeTab === 'account' && (
            <div className="apple-view-content fade-in">
              <AccountTab
                onBook={() => { setActiveTab('book'); setBookingStep(1); }}
                onUseAddress={(a) => {
                  setFormData(prev => ({
                    ...prev,
                    senderAddress: [a.address, a.city].filter(Boolean).join(', '),
                    senderPin: a.postalCode || prev.senderPin,
                    hubZone: PIN_RE.test(a.postalCode || '') ? hubForPin(a.postalCode) : prev.hubZone
                  }));
                  setActiveTab('book');
                  setBookingStep(1);
                }}
                onTrack={(awb) => {
                  setActiveTab('track');
                  if (awb) { setTrackInput(awb); performTrack(awb); }
                }}
              />
            </div>
          )}
        </main>

        {/* =========================================================================
            iOS CUPERTINO FLOATING DOCK (BOTTOM TAB BAR - 5 APPLE ICONS)
            ========================================================================= */}
        <nav className="apple-dock-nav">
          <button 
            className={`dock-tab-btn ${activeTab === 'home' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('home')}
            aria-current={activeTab === 'home' ? 'page' : undefined}
          >
            <span className="dock-icon-pill"><Home size={21} strokeWidth={activeTab === 'home' ? 2.1 : 1.7} /></span>
            <span className="dock-label">Home</span>
          </button>

          <button 
            className={`dock-tab-btn ${activeTab === 'book' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('book')}
            aria-current={activeTab === 'book' ? 'page' : undefined}
          >
            <span className="dock-icon-pill"><Package size={21} strokeWidth={activeTab === 'book' ? 2.1 : 1.7} /></span>
            <span className="dock-label">Book</span>
          </button>

          <button 
            className={`dock-tab-btn ${activeTab === 'track' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('track')}
            aria-current={activeTab === 'track' ? 'page' : undefined}
          >
            <span className="dock-icon-pill"><Radar size={21} strokeWidth={activeTab === 'track' ? 2.1 : 1.7} /></span>
            <span className="dock-label">Track</span>
          </button>

          <button 
            className={`dock-tab-btn ${activeTab === 'rates' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('rates')}
            aria-current={activeTab === 'rates' ? 'page' : undefined}
          >
            <span className="dock-icon-pill"><Calculator size={21} strokeWidth={activeTab === 'rates' ? 2.1 : 1.7} /></span>
            <span className="dock-label">Rates</span>
          </button>

          <button 
            className={`dock-tab-btn ${activeTab === 'account' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('account')}
            aria-current={activeTab === 'account' ? 'page' : undefined}
          >
            <span className="dock-icon-pill"><User size={21} strokeWidth={activeTab === 'account' ? 2.1 : 1.7} /></span>
            <span className="dock-label">Account</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
