import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import usePageContent from '../../hooks/usePageContent';
import { createBooking } from '../../services/api';
import { useUser } from '../../context/UserContext';
import { COUNTRIES } from '../../constants/countries';
import SearchableSelect from '../../components/common/SearchableSelect';

export default function BookPickupPage() {
  const { content } = usePageContent('book-pickup', {});
  const hero = content.hero || {};
  const { user, isAuth, openAuthModal } = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = location.state?.prefill || null;

  // Keep the half-filled form if the customer logs in or reloads the page (saved only in this browser tab)
  const DRAFT_KEY = 'sai_book_pickup_draft';
  const savedDraft = (() => { try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; } })();
  const weightBand = (kg) => (!(kg > 0) ? null : kg < 2 ? 'Under 2 kg' : kg <= 5 ? '2 - 5 kg' : kg <= 10 ? '5 - 10 kg' : kg <= 20 ? '10 - 20 kg' : kg <= 50 ? '20 - 50 kg' : 'Above 50 kg');

  const [currentStep, setCurrentStep] = useState(savedDraft?.step || 1);
  const [formData, setFormData] = useState(() => ({
    senderName: '',
    senderCountryCode: '+91',
    senderPhone: '',
    pickupDate: (() => {
      const d = new Date();
      if (d.getHours() >= 20) d.setDate(d.getDate() + 1);
      return d.toISOString().split('T')[0];
    })(),
    senderDoorNo: '',
    senderStreet: '',
    senderCity: '',
    senderPincode: '',
    locationLat: null,
    locationLng: null,
    pickupTimeSlot: 'Morning (09:00 AM - 12:00 PM)',
    destCountry: 'USA',
    receiverName: '',
    receiverCountryCode: '+1',
    receiverPhone: '',
    receiverAddress: '',
    itemCategory: 'NRI Food & Pickles',
    estimatedWeight: '5 - 10 kg',
    specialInstructions: '',
    branchZone: 'Kadapa Head Office (Co-operative Colony)',
    ...(savedDraft?.form || {}),
    // From the price calculator: country, weight, chosen service and its price
    ...(prefill ? {
      destCountry: prefill.destination || 'USA',
      estimatedWeight: weightBand(Number(prefill.actualWeight || prefill.weight)) || '5 - 10 kg',
      serviceBrand: prefill.serviceBrand || '',
      quotedPrice: Number(prefill.estimatedCost) || undefined,
    } : {}),
  }));

  useEffect(() => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form: formData, step: currentStep })); } catch { /* storage full or blocked */ }
  }, [formData, currentStep]);

  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  
  // Email invoice states
  const [emailAddress, setEmailAddress] = useState(user?.email || '');
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  // Auto-update email if user logs in while on page
  useEffect(() => {
    if (user?.email) setEmailAddress(user.email);
  }, [user]);

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const getMaxPhoneLength = (code) => {
    if (['+91', '+1', '+44'].includes(code)) return 10;
    if (['+61', '+971'].includes(code)) return 9;
    return 15;
  };

  const getMinMaxDates = () => {
    const today = new Date();
    // If past 8 PM, today is no longer an option for pickup
    if (today.getHours() >= 20) {
      today.setDate(today.getDate() + 1);
    }
    const minDate = today.toISOString().split('T')[0];
    const max = new Date(today);
    max.setDate(today.getDate() + 15);
    const maxDate = max.toISOString().split('T')[0];
    return { minDate, maxDate };
  };
  const { minDate, maxDate } = getMinMaxDates();

  const getAvailableSlots = () => {
    const today = new Date();
    const isToday = formData.pickupDate === today.toISOString().split('T')[0];
    const currentHour = today.getHours();

    return [
      { slot: 'Morning (09:00 AM - 12:00 PM)', title: '🌅 Morning', sub: '09:00 AM – 12:00 PM', disabled: isToday && currentHour >= 12 },
      { slot: 'Afternoon (12:00 PM - 04:00 PM)', title: '☀️ Afternoon', sub: '12:00 PM – 04:00 PM', disabled: isToday && currentHour >= 16 },
      { slot: 'Evening (04:00 PM - 08:00 PM)', title: '🌆 Evening', sub: '04:00 PM – 08:00 PM', disabled: isToday && currentHour >= 20 },
    ];
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        try {
          // OpenStreetMap Reverse Geocoding with address details
          const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`);
          const data = await response.json();
          if (data && (data.address || data.display_name)) {
            let house = '';
            let streetArea = data.display_name;
            let city = '';
            let postcode = '';
            
            // Try to construct a cleaner, more accurate address prioritizing local details
            if (data.address) {
              const { address } = data;
              house = address.house_number || address.house_name || address.building || '';
              const road = address.road || address.pedestrian || '';
              const area = address.neighbourhood || address.suburb || address.residential || '';
              city = address.city || address.town || address.village || address.county || '';
              postcode = address.postcode || '';
              
              streetArea = [road, area].filter(Boolean).join(', ') || data.display_name;
            }

            setFormData(prev => ({ 
              ...prev, 
              senderDoorNo: house,
              senderStreet: streetArea,
              senderCity: city,
              senderPincode: postcode,
              locationLat: lat,
              locationLng: lng
            }));
          } else {
            setError('Could not auto-fill address. Please enter it manually.');
          }
        } catch (err) {
          setError('Failed to fetch address details. Please enter manually.');
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setError('Location access denied or unavailable. Please enter address manually.');
        setLocating(false);
      }
    );
  };

  const handleNextStep1 = () => {
    if (!isAuth) {
      setError('Please login or create an account first to continue your booking.');
      openAuthModal();
      return;
    }
    if (!formData.senderName.trim() || !formData.senderPhone.trim()) {
      setError('Please fill in your Name and Phone Number to continue.');
      return;
    }
    if (!formData.senderDoorNo.trim() || !formData.senderStreet.trim() || !formData.senderCity.trim()) {
      setError('Please provide your complete pickup address including Door No, Street, and City.');
      return;
    }
    const cleanPhone = formData.senderPhone.replace(/\D/g, '');
    if (formData.senderCountryCode === '+91' && cleanPhone.length !== 10) {
      setError('Indian mobile numbers must be exactly 10 digits.');
      return;
    }
    if ((formData.senderCountryCode === '+1' || formData.senderCountryCode === '+44') && cleanPhone.length !== 10) {
      setError('This country code requires exactly 10 digits.');
      return;
    }
    if ((formData.senderCountryCode === '+61' || formData.senderCountryCode === '+971') && cleanPhone.length !== 9) {
      setError('This country code requires exactly 9 digits.');
      return;
    }
    const availableSlots = getAvailableSlots();
    const selectedSlot = availableSlots.find(s => s.slot === formData.pickupTimeSlot);
    if (selectedSlot && selectedSlot.disabled) {
      setError('The selected time slot has already passed for today. Please select a later slot or change the date.');
      return;
    }

    setError('');
    setCurrentStep(2);
    window.scrollTo({ top: 220, behavior: 'smooth' });
  };

  const handleNextStep2 = () => {
    if (!isAuth) {
      openAuthModal();
      return;
    }
    if (!formData.destCountry || !formData.receiverName.trim() || !formData.receiverPhone.trim() || formData.receiverAddress.trim().length < 8) {
      setError('Please enter the destination country, receiver name, phone number and full delivery address.');
      return;
    }
    const cleanPhone = formData.receiverPhone.replace(/\D/g, '');
    if (formData.receiverCountryCode === '+91' && cleanPhone.length !== 10) {
      setError('Indian mobile numbers must be exactly 10 digits.');
      return;
    }
    if ((formData.receiverCountryCode === '+1' || formData.receiverCountryCode === '+44') && cleanPhone.length !== 10) {
      setError('This country code requires exactly 10 digits.');
      return;
    }
    if ((formData.receiverCountryCode === '+61' || formData.receiverCountryCode === '+971') && cleanPhone.length !== 9) {
      setError('This country code requires exactly 9 digits.');
      return;
    }
    setError('');
    setCurrentStep(3);
    window.scrollTo({ top: 220, behavior: 'smooth' });
  };

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    if (!isAuth) {
      openAuthModal();
      return;
    }
    
    setLoading(true);
    setError('');
    
    // Construct payload for API
    const payload = { ...formData };
    payload.receiverPhone = `${formData.receiverCountryCode} ${formData.receiverPhone}`;
    payload.receiverAddress = formData.receiverAddress.trim();
    // Combine separated address fields into one string for the backend
    payload.senderAddress = `${formData.senderDoorNo}, ${formData.senderStreet}, ${formData.senderCity} - ${formData.senderPincode}`;
    
    if (formData.locationLat && formData.locationLng) {
      payload.location = {
        lat: formData.locationLat,
        lng: formData.locationLng
      };
    }
    
    try {
      const res = await createBooking(payload);
      setConfirmedBooking(res.data);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      // If user is logged in, backend auto-sends invoice to their email
      if (user?.email) {
        setEmailAddress(user.email);
        setEmailSent(true);  // Already sent by backend automatically
        setEmailSending(false);
      } else {
        setEmailAddress('');
        setEmailSent(false);
        setEmailSending(false);
      }
    } catch (err) {
      // Never show a made-up AWB: nothing was saved, so tell the customer plainly and keep their details
      setError(`${err.message || 'We could not save your booking.'} Your details are kept, so please try again, or call / WhatsApp us on 90599 49365 to book.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="site-light" style={{ paddingTop: '80px' }}>
      <section className="page-hero-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Home</Link>
            <span className="separator"><i className="fa-solid fa-chevron-right"></i></span>
            <span className="current">Book Doorstep Pickup</span>
          </div>
          <div className="eyebrow-pill">
            <i className="fa-solid fa-truck-ramp-box"></i> Free Doorstep Dispatch
          </div>
          <h1 className="page-hero-title">{hero.heading || 'Schedule International Parcel Pickup'}</h1>
          <p className="page-hero-desc">
            {hero.lead || 'Our mobile pickup executive arrives at your doorstep equipped with digital weighing scales, multi-barrier vacuum sealing pouches, and export corrugated cartons.'}
          </p>
        </div>
      </section>

      <section className="section section-ivory book-pickup-wizard-section">
        <div className="container" style={{ maxWidth: '920px' }}>
          
          {/* Stepper Indicator */}
          <div className="wizard-stepper-header">
            <div className={`wizard-step-indicator${currentStep === 1 ? ' active' : currentStep > 1 ? ' completed' : ''}`}>
              <div className="wizard-step-number-circle">1</div>
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                  <span className="step-label-desktop">Sender & Pickup</span>
                  <span className="step-label-mobile">Pickup</span>
                </div>
                <div className="wizard-step-sub" style={{ fontSize: '0.72rem', color: 'var(--text-slate-muted)' }}>Address & Time Slot</div>
              </div>
            </div>

            <div className={`wizard-step-indicator${currentStep === 2 ? ' active' : currentStep > 2 ? ' completed' : ''}`}>
              <div className="wizard-step-number-circle">2</div>
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                  <span className="step-label-desktop">Parcel & Destination</span>
                  <span className="step-label-mobile">Parcel</span>
                </div>
                <div className="wizard-step-sub" style={{ fontSize: '0.72rem', color: 'var(--text-slate-muted)' }}>Receiver & Contents</div>
              </div>
            </div>

            <div className={`wizard-step-indicator${currentStep === 3 ? ' active' : ''}`}>
              <div className="wizard-step-number-circle">3</div>
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                  <span className="step-label-desktop">Review & Confirm</span>
                  <span className="step-label-mobile">Review</span>
                </div>
                <div className="wizard-step-sub" style={{ fontSize: '0.72rem', color: 'var(--text-slate-muted)' }}>AWB Generation</div>
              </div>
            </div>
          </div>

          {error && (
            <div style={{ padding: '0.85rem 1.25rem', background: '#FDEDEC', color: '#E74C3C', borderRadius: 'var(--radius-md)', marginBottom: '1.5rem', border: '1px solid #FADBD8', fontWeight: 600 }}>
              <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '6px' }}></i> {error}
            </div>
          )}

          {/* Form Wizard Card */}
          <div className="contact-form-container" style={{ padding: 'clamp(1.5rem, 4vw, 3rem) clamp(1.25rem, 3vw, 2.5rem)', background: 'var(--bg-card-tint)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-light)' }}>
            <form onSubmit={handleFinalSubmit}>
              
              {/* STEP 1 */}
              {currentStep === 1 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--accent-coral-soft)', color: 'var(--accent-coral)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>1</div>
                    <div>
                      <h3 style={{ fontSize: '1.25rem', color: 'var(--text-slate-dark)', margin: 0 }}>Sender Information & Pickup Slot</h3>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-slate-muted)', margin: 0 }}>Where should our pickup van arrive?</p>
                    </div>
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="sender-name">
                        <i className="fa-solid fa-user" style={{ color: 'var(--accent-coral)' }}></i> Full Name *
                      </label>
                      <input
                        type="text"
                        id="sender-name"
                        className="form-input-field"
                        placeholder="e.g. Venkata Raman"
                        value={formData.senderName}
                        onChange={(e) => updateField('senderName', e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="sender-phone">
                        <i className="fa-solid fa-phone" style={{ color: 'var(--accent-teal)' }}></i> Mobile Number (WhatsApp) *
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select
                          className="form-input-field"
                          style={{ width: '100px', padding: '0.8rem 0.5rem' }}
                          value={formData.senderCountryCode}
                          onChange={(e) => updateField('senderCountryCode', e.target.value)}
                        >
                          <option value="+91">🇮🇳 +91</option>
                          <option value="+1">🇺🇸 +1</option>
                          <option value="+44">🇬🇧 +44</option>
                          <option value="+61">🇦🇺 +61</option>
                          <option value="+971">🇦🇪 +971</option>
                        </select>
                        <input
                          type="tel"
                          id="sender-phone"
                          className="form-input-field"
                          style={{ flex: 1 }}
                          placeholder="e.g. 9059949365"
                          value={formData.senderPhone}
                          maxLength={getMaxPhoneLength(formData.senderCountryCode)}
                          onChange={(e) => {
                            const onlyNums = e.target.value.replace(/\D/g, '');
                            updateField('senderPhone', onlyNums);
                          }}
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {!user?.email && (
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="sender-email">
                        <i className="fa-solid fa-envelope" style={{ color: 'var(--accent-teal)' }}></i> Email (optional)
                      </label>
                      <input type="email" id="sender-email" className="form-input-field" autoComplete="email" placeholder="you@example.com"
                        value={formData.senderEmail || ''} onChange={(e) => updateField('senderEmail', e.target.value)} />
                      <small style={{ color: 'var(--text-slate-muted)' }}>We email your booking confirmation and AWB here.</small>
                    </div>
                  )}

                  <div className="form-row-two">
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="sender-branch">
                        <i className="fa-solid fa-building" style={{ color: 'var(--accent-coral)' }}></i> Nearest Branch Hub *
                      </label>
                      <select
                        id="sender-branch"
                        className="form-input-field"
                        value={formData.branchZone}
                        onChange={(e) => updateField('branchZone', e.target.value)}
                      >
                        <option value="Kadapa Head Office (Co-operative Colony)">Kadapa Head Office (Co-operative Colony)</option>
                        <option value="Kadapa Branch 2 (Nagarajupeta)">Kadapa Branch 2 (Nagarajupeta)</option>
                        <option value="Tirupati Branch (Bhavani Nagar)">Tirupati Branch (Bhavani Nagar)</option>
                        <option value="Nellore Branch (Trunk Road)">Nellore Branch (Trunk Road)</option>
                        <option value="Proddatur Branch (Gandhi Road)">Proddatur Branch (Gandhi Road)</option>
                        <option value="Rayachoty Branch (Sundupalli Circle)">Rayachoty Branch (Sundupalli Circle)</option>
                      </select>
                    </div>

                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="pickup-date">
                        <i className="fa-solid fa-calendar-day" style={{ color: 'var(--accent-teal)' }}></i> Preferred Pickup Date *
                      </label>
                      <input
                        type="date"
                        id="pickup-date"
                        className="form-input-field"
                        value={formData.pickupDate}
                        min={minDate}
                        max={maxDate}
                        onChange={(e) => updateField('pickupDate', e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="form-group-item" style={{ marginTop: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <label className="form-label-title" style={{ margin: 0 }}>
                        <i className="fa-solid fa-location-dot" style={{ color: 'var(--accent-coral)' }}></i> Complete Pickup Address *
                      </label>
                      <button
                        type="button"
                        onClick={handleGetLocation}
                        disabled={locating}
                        style={{
                          background: 'var(--accent-teal-soft)', color: 'var(--accent-teal)',
                          border: 'none', borderRadius: '4px', padding: '0.4rem 0.8rem',
                          fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: '6px', transition: '0.2s'
                        }}
                      >
                        {locating ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-location-crosshairs"></i>}
                        {locating ? 'Locating...' : 'Auto-Fill Location'}
                      </button>
                    </div>

                    <div style={{ background: 'var(--bg-card)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
                      <div className="form-row-two" style={{ marginBottom: '1rem' }}>
                        <div>
                          <label className="form-label-title" style={{ fontSize: '0.8rem' }}>Flat / Door No. *</label>
                          <input
                            type="text"
                            className="form-input-field"
                            placeholder="e.g. Flat 302 / Door 4-12"
                            value={formData.senderDoorNo}
                            onChange={(e) => updateField('senderDoorNo', e.target.value)}
                            required
                            style={{ background: 'var(--bg-body)' }}
                          />
                        </div>
                        <div>
                          <label className="form-label-title" style={{ fontSize: '0.8rem' }}>City *</label>
                          <input
                            type="text"
                            className="form-input-field"
                            placeholder="e.g. Kadapa"
                            value={formData.senderCity}
                            onChange={(e) => updateField('senderCity', e.target.value)}
                            required
                            style={{ background: 'var(--bg-body)' }}
                          />
                        </div>
                      </div>

                      <div className="form-row-two">
                        <div style={{ flex: 2 }}>
                          <label className="form-label-title" style={{ fontSize: '0.8rem' }}>Street / Area / Landmark *</label>
                          <input
                            type="text"
                            className="form-input-field"
                            placeholder="e.g. Balaji Nagar, Near Water Tank"
                            value={formData.senderStreet}
                            onChange={(e) => updateField('senderStreet', e.target.value)}
                            required
                            style={{ background: 'var(--bg-body)' }}
                          />
                        </div>
                        <div style={{ flex: 1 }}>
                          <label className="form-label-title" style={{ fontSize: '0.8rem' }}>Pincode</label>
                          <input
                            type="text"
                            className="form-input-field"
                            placeholder="e.g. 516001"
                            value={formData.senderPincode}
                            onChange={(e) => updateField('senderPincode', e.target.value)}
                            style={{ background: 'var(--bg-body)' }}
                          />
                        </div>
                      </div>

                      {formData.locationLat && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent-teal)', marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-circle-check"></i> GPS Location captured successfully!
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                    <label className="form-label-title">
                      <i className="fa-solid fa-clock" style={{ color: 'var(--accent-teal)' }}></i> Preferred Arrival Slot
                    </label>
                    <div className="time-slot-grid">
                      {getAvailableSlots().map(t => (
                        <button
                          type="button"
                          key={t.slot}
                          className={`time-slot-btn${formData.pickupTimeSlot === t.slot ? ' active' : ''}`}
                          disabled={t.disabled}
                          onClick={() => {
                            if (!t.disabled) updateField('pickupTimeSlot', t.slot);
                          }}
                          style={t.disabled ? { opacity: 0.4, cursor: 'not-allowed', background: 'var(--bg-body)' } : {}}
                        >
                          {t.title}<br /><span style={{ fontSize: '0.72rem', fontWeight: 500 }}>{t.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem' }}>
                    <button type="button" onClick={handleNextStep1} className="btn btn-coral btn-lg">
                      Continue to Parcel Details <i className="fa-solid fa-arrow-right"></i>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2 */}
              {currentStep === 2 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--accent-teal-soft)', color: 'var(--accent-teal)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>2</div>
                    <div>
                      <h3 style={{ fontSize: '1.25rem', color: 'var(--text-slate-dark)', margin: 0 }}>Destination & Parcel Specifications</h3>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-slate-muted)', margin: 0 }}>Where is the parcel travelling?</p>
                    </div>
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="dest-country">
                        <i className="fa-solid fa-earth-americas" style={{ color: 'var(--accent-coral)' }}></i> Destination Country *
                      </label>
                      <SearchableSelect
                        id="dest-country"
                        value={formData.destCountry}
                        onChange={(val) => updateField('destCountry', val)}
                        options={COUNTRIES}
                        placeholder="Search country..."
                      />
                    </div>

                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="receiver-name">
                        <i className="fa-solid fa-user-tag" style={{ color: 'var(--accent-teal)' }}></i> Receiver Full Name *
                      </label>
                      <input
                        type="text"
                        id="receiver-name"
                        className="form-input-field"
                        placeholder="e.g. Prasad Reddy"
                        value={formData.receiverName}
                        onChange={(e) => updateField('receiverName', e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="receiver-phone">
                        <i className="fa-solid fa-phone-volume" style={{ color: 'var(--accent-coral)' }}></i> Receiver Phone Number *
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select
                          className="form-input-field"
                          style={{ width: '100px', padding: '0.8rem 0.5rem' }}
                          value={formData.receiverCountryCode}
                          onChange={(e) => updateField('receiverCountryCode', e.target.value)}
                        >
                          <option value="+1">🇺🇸 +1</option>
                          <option value="+91">🇮🇳 +91</option>
                          <option value="+44">🇬🇧 +44</option>
                          <option value="+61">🇦🇺 +61</option>
                          <option value="+971">🇦🇪 +971</option>
                        </select>
                        <input
                          type="tel"
                          id="receiver-phone"
                          className="form-input-field"
                          style={{ flex: 1 }}
                          placeholder="e.g. 4695550192"
                          value={formData.receiverPhone}
                          maxLength={getMaxPhoneLength(formData.receiverCountryCode)}
                          onChange={(e) => {
                            const onlyNums = e.target.value.replace(/\D/g, '');
                            updateField('receiverPhone', onlyNums);
                          }}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="item-category">
                        <i className="fa-solid fa-box-archive" style={{ color: 'var(--accent-teal)' }}></i> Shipment Category *
                      </label>
                      <select
                        id="item-category"
                        className="form-input-field"
                        value={formData.itemCategory}
                        onChange={(e) => updateField('itemCategory', e.target.value)}
                      >
                        <option value="NRI Food & Pickles">NRI Food, Sweets & Pickles</option>
                        <option value="Documents & Transcripts">University Transcripts & Legal Docs</option>
                        <option value="Personal Parcel & Gifts">Personal Clothes & Gifts</option>
                        <option value="Student Baggage">Student Excess Relocation Baggage</option>
                        <option value="Commercial Cargo">Commercial Export Cargo</option>
                        <option value="Other">Other Miscellaneous Items</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group-item">
                    <label className="form-label-title" htmlFor="receiver-address">
                      <i className="fa-solid fa-location-dot" style={{ color: 'var(--accent-teal)' }}></i> Delivery Address *
                    </label>
                    <textarea
                      id="receiver-address"
                      className="form-input-field"
                      rows="2"
                      maxLength={500}
                      placeholder="House / flat, street, city, ZIP or postcode"
                      value={formData.receiverAddress}
                      onChange={(e) => updateField('receiverAddress', e.target.value)}
                      required
                      style={{ resize: 'vertical' }}
                    />
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="est-weight">
                        <i className="fa-solid fa-weight-scale" style={{ color: 'var(--accent-coral)' }}></i> Estimated Weight (Approx)
                      </label>
                      <select
                        id="est-weight"
                        className="form-input-field"
                        value={formData.estimatedWeight}
                        onChange={(e) => updateField('estimatedWeight', e.target.value)}
                      >
                        <option value="Under 2 kg">Under 2 kg (Small Packet / Docs)</option>
                        <option value="2 - 5 kg">2 to 5 kg (Standard Box)</option>
                        <option value="5 - 10 kg">5 to 10 kg (Pickles / Sweets)</option>
                        <option value="10 - 20 kg">10 to 20 kg (Family Care Package)</option>
                        <option value="20 - 50 kg">20 to 50 kg (Student Baggage)</option>
                        <option value="Above 50 kg">Above 50 kg (Heavy Air Cargo)</option>
                      </select>
                    </div>

                    <div className="form-group-item">
                      <label className="form-label-title" htmlFor="special-notes">
                        <i className="fa-solid fa-comment-dots" style={{ color: 'var(--accent-teal)' }}></i> Special Packing Notes
                      </label>
                      <input
                        type="text"
                        id="special-notes"
                        className="form-input-field"
                        placeholder="e.g. 3 jars mango pickle, need extra bubble wrap"
                        value={formData.specialInstructions}
                        onChange={(e) => updateField('specialInstructions', e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem' }}>
                    <button type="button" onClick={() => setCurrentStep(1)} className="btn btn-soft-cream">
                      <i className="fa-solid fa-arrow-left"></i> Back to Sender Info
                    </button>
                    <button type="button" onClick={handleNextStep2} className="btn btn-teal btn-lg">
                      Review Summary <i className="fa-solid fa-arrow-right"></i>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3 */}
              {currentStep === 3 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--accent-coral-soft)', color: 'var(--accent-coral)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>3</div>
                    <div>
                      <h3 style={{ fontSize: '1.25rem', color: 'var(--text-slate-dark)', margin: 0 }}>Review Details & Dispatch Pickup</h3>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-slate-muted)', margin: 0 }}>Verify before booking confirmation</p>
                    </div>
                  </div>

                  <div style={{ background: 'var(--bg-card-tint)', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '1.5rem', marginBottom: '1.5rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                      <div>
                        <span className="eyebrow-pill teal" style={{ margin: '0 0 0.5rem 0', fontSize: '0.75rem' }}>Sender & Pickup</span>
                        <div style={{ fontSize: '0.92rem', color: 'var(--text-slate-dark)', lineHeight: 1.6 }}>
                          <strong>{formData.senderName}</strong> ({formData.senderCountryCode} {formData.senderPhone})<br />
                          {formData.senderDoorNo}, {formData.senderStreet}, {formData.senderCity} - {formData.senderPincode}<br />
                          <span style={{ color: 'var(--accent-teal)' }}>Branch:</span> {formData.branchZone}<br />
                          <span style={{ color: 'var(--accent-coral)' }}>Slot:</span> {formData.pickupDate} • {formData.pickupTimeSlot}
                        </div>
                      </div>

                      <div>
                        <span className="eyebrow-pill" style={{ margin: '0 0 0.5rem 0', fontSize: '0.75rem' }}>Destination & Consignee</span>
                        <div style={{ fontSize: '0.92rem', color: 'var(--text-slate-dark)', lineHeight: 1.6 }}>
                          <strong>{formData.receiverName}</strong> ({formData.destCountry})<br />
                          Contact: {formData.receiverCountryCode} {formData.receiverPhone}<br />
                          {formData.receiverAddress && <>{formData.receiverAddress}<br /></>}
                          <span style={{ color: 'var(--accent-teal)' }}>Category:</span> {formData.itemCategory}<br />
                          <span style={{ color: 'var(--accent-teal)' }}>Estimated Weight:</span> {formData.estimatedWeight}<br />
                          <span style={{ color: '#27AE60' }}>Packaging:</span> Free 5-Ply Export Box + Vacuum Sealing<br />
                          {formData.specialInstructions && (
                            <><span style={{ color: 'var(--accent-coral)' }}>Special Notes:</span> <em>{formData.specialInstructions}</em></>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <button type="button" onClick={() => setCurrentStep(2)} className="btn btn-soft-cream">
                      <i className="fa-solid fa-arrow-left"></i> Edit Details
                    </button>
                    <button type="submit" className="btn btn-coral btn-lg" disabled={loading}>
                      {loading ? <><i className="fa-solid fa-circle-notch fa-spin"></i> Confirming…</> : <><i className="fa-solid fa-check-circle"></i> Confirm Pickup Booking</>}
                    </button>
                  </div>
                </div>
              )}

            </form>
          </div>
        </div>
      </section>

      {/* Confirmation Success Modal */}
      {confirmedBooking && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(32, 54, 72, 0.65)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1.5rem' }}>
          <div className="print-modal" style={{ background: 'var(--bg-card-tint)', border: '1px solid #DDEFF7', borderRadius: '24px', maxWidth: '560px', width: '100%', padding: '2.5rem', textAlign: 'center', color: '#203648', boxShadow: '0 25px 60px rgba(32, 54, 72, 0.22)' }}>
            <div style={{ width: '68px', height: '68px', borderRadius: '50%', background: 'rgba(60, 146, 144, 0.15)', color: '#3C9290', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.2rem', margin: '0 auto 1.25rem auto' }}>
              <i className="fa-solid fa-truck-fast"></i>
            </div>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#3C9290', textTransform: 'uppercase', letterSpacing: '1px' }}>Booking Confirmed</span>
            <h3 style={{ fontSize: '1.7rem', color: '#1E3446', margin: '0.35rem 0 0.5rem 0' }}>Pickup Scheduled!</h3>
            
            <div style={{ background: '#F4F8FA', border: '1.5px dashed #3C9290', borderRadius: '12px', padding: '1rem', margin: '1rem 0' }}>
              <span style={{ fontSize: '0.8rem', color: '#7091A8' }}>Generated Air Waybill (AWB)</span>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#E97856', letterSpacing: '1px' }}>{confirmedBooking.awb}</div>
            </div>

            <p style={{ fontSize: '0.95rem', color: '#4A6B82', lineHeight: 1.6, marginBottom: '1.5rem' }}>
              Our pickup executive from <strong>{formData.branchZone}</strong> will arrive at your address with digital weighing scales, export cartons, and vacuum sealing machine.
            </p>

            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to={`/tracking?awb=${confirmedBooking.awb}`} className="btn btn-coral btn-sm" style={{ padding: '0.75rem 1.5rem' }}>
                <i className="fa-solid fa-location-crosshairs"></i> Track Shipment
              </Link>
              <a
                href={`https://wa.me/919059949365?text=${encodeURIComponent(`Hello Sai International Couriers,\n\nI have confirmed a doorstep pickup on your website:\n- *AWB Reference:* ${confirmedBooking.awb}\n- *Sender:* ${formData.senderName} (${formData.senderPhone})\n- *Branch:* ${formData.branchZone}\n- *Destination:* ${formData.destCountry}\n\nPlease dispatch the pickup vehicle.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-teal btn-sm"
                style={{ padding: '0.75rem 1.5rem' }}
              >
                <i className="fa-brands fa-whatsapp"></i> Notify WhatsApp
              </a>
              <button 
                onClick={() => window.print()} 
                className="btn btn-soft-cream btn-sm" 
                style={{ padding: '0.75rem 1.5rem', background: '#E2E8F0', color: '#1E293B' }}
              >
                <i className="fa-solid fa-print"></i> Print Receipt
              </button>
            </div>

            {/* Email Invoice */}
            {user?.email ? (
              /* Logged-in user: auto-sent, just show confirmation */
              <div className="no-print" style={{ marginTop: '1.5rem', padding: '1rem', background: '#F0FDF4', color: '#166534', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, border: '1px solid #BBF7D0' }}>
                <i className="fa-solid fa-check-circle"></i> Invoice PDF automatically sent to <strong>{user.email}</strong>
              </div>
            ) : formData.senderEmail ? (
              <div className="no-print" style={{ marginTop: '1.5rem', padding: '1rem', background: '#F0FDF4', color: '#166534', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, border: '1px solid #BBF7D0' }}>
                <i className="fa-solid fa-check-circle"></i> Confirmation and invoice sent to <strong>{formData.senderEmail}</strong>
              </div>
            ) : (
              <div className="no-print" style={{ marginTop: '1.5rem', padding: '1rem', background: '#FFFBEB', color: '#92400E', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, border: '1px solid #FDE68A' }}>
                <i className="fa-solid fa-circle-info"></i> Please save your AWB number <strong>{confirmedBooking.awb}</strong> (take a screenshot, or send it to yourself on WhatsApp below).
              </div>
            )}

            <div className="no-print" style={{ marginTop: '1.5rem' }}>
              <button onClick={() => setConfirmedBooking(null)} style={{ background: 'none', border: 'none', color: 'var(--text-slate-muted)', cursor: 'pointer', fontSize: '0.85rem', textDecoration: 'underline' }}>
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Hidden Print Label - Only visible when printing */}
      {confirmedBooking && (
        <div className="shipping-label-print" style={{ display: 'none' }}>
          <div style={{ border: '2px solid #000', padding: '20px', width: '400px', fontFamily: 'Arial, sans-serif', color: '#000', background: '#fff' }}>
            <div style={{ borderBottom: '2px solid #000', paddingBottom: '10px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 900 }}>SAI EXPRESS</h1>
              <h2 style={{ margin: 0, fontSize: '32px', fontWeight: 900 }}>{formData.destCountry?.substring(0, 3).toUpperCase() || 'EXP'}</h2>
            </div>
            
            <div style={{ borderBottom: '2px solid #000', paddingBottom: '10px', marginBottom: '10px', display: 'flex', gap: '20px', fontSize: '13px', lineHeight: 1.4 }}>
              <div style={{ flex: 1 }}>
                <strong>SHIP FROM:</strong><br/>
                {formData.senderName}<br/>
                {formData.senderAddress}<br/>
                Ph: {formData.senderPhone}
              </div>
              <div style={{ flex: 1 }}>
                <strong>SHIP TO:</strong><br/>
                {formData.receiverName}<br/>
                Ph: {formData.receiverCountryCode} {formData.receiverPhone}<br/>
                <strong>{formData.destCountry}</strong>
              </div>
            </div>
            
            <div style={{ textAlign: 'center', margin: '20px 0' }}>
               <div style={{ fontSize: '12px', letterSpacing: '2px', marginBottom: '5px', fontWeight: 'bold' }}>TRACKING #: {confirmedBooking.awb}</div>
               {/* Synthetic Barcode Using Gradients */}
               <div style={{ width: '100%', height: '70px', background: 'repeating-linear-gradient(90deg, #000, #000 3px, #fff 3px, #fff 6px, #000 6px, #000 10px, #fff 10px, #fff 12px, #000 12px, #000 14px, #fff 14px, #fff 18px, #000 18px, #000 24px, #fff 24px, #fff 26px)', margin: '0 auto' }}></div>
               <div style={{ fontSize: '20px', fontWeight: 900, marginTop: '5px', letterSpacing: '1px' }}>{confirmedBooking.awb}</div>
            </div>
            
            <div style={{ borderTop: '2px solid #000', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 'bold' }}>
              <div>
                 WEIGHT: {formData.estimatedWeight}<br/>
                 CONTENTS: {formData.itemCategory}
              </div>
              <div style={{ textAlign: 'right' }}>
                 DATE: {new Date().toLocaleDateString()}<br/>
                 SVC: INTL PRIORITY
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* CSS for printing just the label */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-modal { display: none !important; }
          .shipping-label-print, .shipping-label-print * { visibility: visible; display: block !important; }
          .shipping-label-print { position: absolute; left: 0; top: 0; margin: 0; padding: 20px; width: 100%; }
        }
      `}</style>
    </main>
  );
}
