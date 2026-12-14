import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { createMockShipment, calculateRates, calculateDomesticRates, getCountries, lookupCustomerPhone } from '../../services/api';
import InvoiceGenerator from './InvoiceGenerator';

const SearchableSelect = ({ options, value, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter(o => o.toLowerCase().includes(search.toLowerCase()));

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%' }}>
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="admin-field-input"
        style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: '2.5rem', background: '#fff', minHeight: '42px' }}
      >
        <span style={{ color: value ? '#0F172A' : '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value || placeholder}</span>
        <i className={`fa-solid fa-chevron-${isOpen ? 'up' : 'down'}`} style={{ fontSize: '0.8rem', color: '#64748B' }}></i>
      </div>
      {isOpen && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, background: '#fff', border: '1px solid #E2E8F0', borderRadius: '8px', marginTop: '4px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', maxHeight: '250px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '8px', borderBottom: '1px solid #E2E8F0' }}>
            <div style={{ position: 'relative' }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', fontSize: '0.8rem' }}></i>
              <input 
                type="text" 
                autoFocus
                placeholder="Search..." 
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ width: '100%', padding: '8px 10px 8px 30px', border: '1px solid #E2E8F0', borderRadius: '4px', outline: 'none', fontSize: '0.9rem' }}
              />
            </div>
          </div>
          <div style={{ overflowY: 'auto' }}>
            {filtered.map(opt => (
              <div 
                key={opt}
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                  setSearch('');
                }}
                style={{ padding: '10px 12px', cursor: 'pointer', background: value === opt ? '#F8FAFC' : 'transparent', color: '#0F172A', fontSize: '0.95rem' }}
                onMouseEnter={(e) => e.target.style.background = '#F8FAFC'}
                onMouseLeave={(e) => e.target.style.background = value === opt ? '#F8FAFC' : 'transparent'}
              >
                {opt}
              </div>
            ))}
            {filtered.length === 0 && <div style={{ padding: '10px 12px', color: '#64748B', fontSize: '0.9rem', textAlign: 'center' }}>No results found</div>}
          </div>
        </div>
      )}
    </div>
  );
};

export default function AdminCreateShipment() {
  const EMPTY_FORM = {
    senderName: '', senderEmail: '', senderPhone: '', senderAddress: '', senderPin: '',
    receiverName: '', receiverEmail: '', receiverPhone: '', receiverAddress: '', receiverPin: '', destination: '',
    originHub: 'Kadapa Head Office',
    weight: '', length: '', width: '', height: '',
    serviceBrand: 'Sai Exp',
    items: '',
    images: [],
    customsValue: '', shipmentType: 'Non-Document (Parcel)', customShipmentType: '',
    kycFiles: [], paymentMethod: 'cash',
    upiId: 'saicouriers@ybl'
  };
  const [formData, setFormData] = useState(EMPTY_FORM);
  // Price from the server (incl. GST); the form can't type its own price
  const [quote, setQuote] = useState({ state: 'idle', total: 0, gst: 0, base: 0, message: '' });
  const [submitError, setSubmitError] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [createdShipment, setCreatedShipment] = useState(null);
  // QR Code States
  const [showQrGenerator, setShowQrGenerator] = useState(false);
  
  const [countries, setCountries] = useState([]);

  // Auto-calculate rates
  useEffect(() => {
    // Fetch available countries
    getCountries()
      .then(res => {
        if (res.success && res.countries) setCountries(res.countries);
      })
      .catch(err => console.error('Failed to load countries', err));

    const fetchAutoRate = async () => {
      const numericWeight = parseFloat(String(formData.weight).replace(/[^0-9.]/g, ''));
      const country = formData.destination.trim();
      if (!country || !(numericWeight > 0)) { setQuote({ state: 'idle', total: 0, gst: 0, base: 0, message: '' }); return; }
      const isIndia = /^india$/i.test(country);
      if (isIndia && !(/^[1-9]\d{5}$/.test(formData.senderPin) && /^[1-9]\d{5}$/.test(formData.receiverPin))) {
        setQuote({ state: 'error', total: 0, gst: 0, base: 0, message: 'Enter both PIN codes for a price within India.' });
        return;
      }
      setQuote(q => ({ ...q, state: 'loading' }));
      try {
        const dims = { actualWeight: numericWeight, length: Number(formData.length) || 0, width: Number(formData.width) || 0, height: Number(formData.height) || 0 };
        const res = isIndia
          ? await calculateDomesticRates({ ...dims, fromPin: formData.senderPin, toPin: formData.receiverPin })
          : await calculateRates({ ...dims, country });
        const option = (res?.options || []).find(o => o.brand === formData.serviceBrand);
        if (option) {
          const gst = option.gst ?? Math.round(option.totalCost * 0.18);
          setQuote({ state: 'ok', base: option.totalCost, gst, total: option.totalWithGst ?? option.totalCost + gst, message: '' });
        } else {
          setQuote({ state: 'error', total: 0, gst: 0, base: 0, message: 'This service has no price for this destination. Choose another service.' });
        }
      } catch (err) {
        setQuote({ state: 'error', total: 0, gst: 0, base: 0, message: err.message || 'No price available for this destination.' });
      }
    };

    const timeout = setTimeout(fetchAutoRate, 800);
    return () => clearTimeout(timeout);
  }, [formData.weight, formData.length, formData.width, formData.height, formData.destination, formData.serviceBrand, formData.senderPin, formData.receiverPin]);
  
  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    Promise.all(files.map(file => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(ev.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    })).then(base64Images => {
      setFormData(prev => ({
        ...prev,
        images: [...(prev.images || []), ...base64Images]
      }));
    });
  };

  const handleKycUpload = (e) => {
    const files = Array.from(e.target.files);
    Promise.all(files.map(file => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve({ name: file.name, url: ev.target.result });
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    })).then(base64Files => {
      setFormData(prev => ({
        ...prev,
        kycFiles: [...(prev.kycFiles || []), ...base64Files]
      }));
    });
  };

  const handleWeightChange = (e) => {
    const newWeight = e.target.value;
    
    setFormData({ 
      ...formData, 
      weight: newWeight
    });
  };

  // Fill details from this customer's earlier bookings (real data from the server)
  const handleSenderPhoneBlur = async (e) => {
    const phone = e.target.value.trim();
    if (phone.replace(/\D/g, '').length < 10) return;
    try {
      const res = await lookupCustomerPhone(phone);
      const past = res?.data?.sender;
      if (past) setFormData(prev => ({
        ...prev,
        senderName: prev.senderName || past.senderName || '',
        senderAddress: prev.senderAddress || past.senderAddress || '',
        senderEmail: prev.senderEmail || past.senderEmail || '',
        senderPin: prev.senderPin || past.senderPin || '',
      }));
    } catch { /* lookup is only a help */ }
  };

  const handleReceiverPhoneBlur = async (e) => {
    const phone = e.target.value.trim();
    if (phone.replace(/\D/g, '').length < 10) return;
    try {
      const res = await lookupCustomerPhone(phone);
      const past = res?.data?.receiver;
      if (past) setFormData(prev => ({
        ...prev,
        receiverName: prev.receiverName || past.receiverName || '',
        receiverAddress: prev.receiverAddress || past.receiverAddress || '',
        receiverEmail: prev.receiverEmail || past.receiverEmail || '',
        receiverPin: prev.receiverPin || past.receiverPin || '',
        destination: prev.destination || past.destCountry || '',
      }));
    } catch { /* lookup is only a help */ }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return; // no double booking from a double click
    setSubmitError('');
    if (quote.state !== 'ok') {
      setSubmitError(quote.message || 'Wait for the price to appear before creating the shipment.');
      return;
    }
    setLoading(true);
    try {
      const finalShipmentType = formData.shipmentType === 'Other (Custom)'
        ? formData.customShipmentType || 'Custom Parcel'
        : formData.shipmentType;
      const res = await createMockShipment({ ...formData, shipmentType: finalShipmentType });
      setCreatedShipment(res.data);
    } catch (err) {
      setSubmitError(err.message || 'Failed to create shipment.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setCreatedShipment(null);
    setSubmitError('');
    setFormData(EMPTY_FORM);
  };


  const handleDownloadQR = () => {
    const svg = document.getElementById("customer-qr-svg");
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    
    // Add extra height for the text
    const padding = 20;
    const textHeight = 40;
    
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width + padding * 2;
      canvas.height = img.height + padding * 2 + textHeight;
      
      // White background
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Draw QR Code
      ctx.drawImage(img, padding, padding);
      
      // Draw AWB Text
      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 20px monospace";
      ctx.textAlign = "center";
      ctx.fillText(createdShipment?.awb || 'UNKNOWN', canvas.width / 2, canvas.height - padding);
      
      // Download
      const pngFile = canvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.download = `QR_${createdShipment?.awb || 'Shipment'}.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
    };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <div className="admin-panel-content" style={{ display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: '1000px' }}>
        {createdShipment ? (
          <div style={{ background: '#FFFFFF', padding: '3rem', borderRadius: '16px', border: '1px solid #E2E8F0', boxShadow: '0 8px 30px rgba(15, 23, 42, 0.08)', textAlign: 'center' }}>
            <div style={{ width: '80px', height: '80px', background: '#EFF6FF', color: '#1D4ED8', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', margin: '0 auto 1.5rem auto' }}>
              <i className="fa-solid fa-check"></i>
            </div>
            <h2 style={{ color: '#0F172A', marginBottom: '1rem', fontSize: '1.8rem' }}>Shipment Created Successfully!</h2>
            <div style={{ background: '#F8FAFC', border: '1px dashed #CBD5E1', padding: '1.5rem', borderRadius: '12px', display: 'inline-block', marginBottom: '2rem' }}>
              <span style={{ display: 'block', fontSize: '0.9rem', color: '#64748B', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.5rem', fontWeight: 700 }}>Tracking Number (AWB)</span>
              <strong style={{ color: '#0F172A', fontSize: '1.5rem', letterSpacing: '2px', fontFamily: 'monospace' }}>{createdShipment.awb}</strong>
            </div>
            <p style={{ color: '#475569', marginBottom: '2.5rem', fontSize: '1.1rem' }}>This shipment is now live in the database and can be tracked by the customer immediately.</p>
            
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setShowQrGenerator(true)} className="admin-btn admin-btn-outline" style={{ padding: '0.8rem 1.5rem', fontSize: '1rem', borderColor: 'var(--accent-teal)', color: 'var(--accent-teal)' }}>
                <i className="fa-solid fa-qrcode"></i> Save&generate the Qr code
              </button>
              <InvoiceGenerator shipment={createdShipment} />
              <button onClick={resetForm} className="admin-btn admin-btn-outline" style={{ padding: '0.8rem 1.5rem', fontSize: '1rem' }}>
                <i className="fa-solid fa-plus"></i> Create Another
              </button>
            </div>
          </div>
        ) : (
          <div style={{ background: '#FFFFFF', padding: '3rem', borderRadius: '16px', boxShadow: '0 8px 30px rgba(15, 23, 42, 0.08)', border: '1px solid #E2E8F0' }}>
            <h2 style={{ margin: '0 0 2rem 0', color: '#0F172A', fontSize: '1.8rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderBottom: '2px solid #F8FAFC', paddingBottom: '1rem' }}>
              <i className="fa-solid fa-box-open" style={{ color: 'var(--accent-teal)' }}></i> Create New Shipment
            </h2>
            
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              
              {/* Customer Details Section */}
              <div>
                <h4 style={{ color: '#475569', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <i className="fa-solid fa-users"></i> Sender Details
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Sender Full Name</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-regular fa-user" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="text" name="senderName" className="admin-field-input" value={formData.senderName} onChange={handleChange} required placeholder="e.g. John Doe" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Sender Phone</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-phone" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="tel" pattern="[\+]?[0-9\s\-]{10,15}" title="Enter a valid phone number (10-15 digits)" name="senderPhone" className="admin-field-input" value={formData.senderPhone} onChange={handleChange} onBlur={handleSenderPhoneBlur} required placeholder="e.g. +91 9876543210" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Sender Email <span style={{ color: '#64748B', fontWeight: 'normal' }}>(Optional)</span></label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-envelope" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="email" name="senderEmail" className="admin-field-input" value={formData.senderEmail} onChange={handleChange} placeholder="e.g. sender@example.com" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Sender Full Address</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-map-location-dot" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="text" minLength="10" name="senderAddress" className="admin-field-input" value={formData.senderAddress} onChange={handleChange} required placeholder="e.g. 12-34, Main Road, Kadapa, AP" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Sender PIN code{/^india$/i.test(formData.destination.trim()) ? ' *' : ''}</label>
                    <input type="text" inputMode="numeric" maxLength={6} name="senderPin" className="admin-field-input" value={formData.senderPin} onChange={e => setFormData(f => ({ ...f, senderPin: e.target.value.replace(/\D/g, '') }))} placeholder="e.g. 516001" />
                  </div>
                </div>
                
                <div className="admin-field" style={{ marginBottom: '2.5rem' }}>
                  <label className="admin-field-label">Sender KYC / ID Proof <span style={{ color: '#64748B', fontWeight: 'normal' }}>(Aadhar, PAN, or Passport)</span></label>
                  <input type="file" multiple accept="image/*,application/pdf" onChange={handleKycUpload} className="admin-field-input" style={{ padding: '0.5rem' }} />
                  {formData.kycFiles && formData.kycFiles.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                      {formData.kycFiles.map((file, idx) => (
                        <div key={idx} style={{ position: 'relative', width: '90px', height: '90px', borderRadius: '8px', overflow: 'hidden', border: '2px solid #E2E8F0', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' }}>
                          {file.startsWith('data:image') ? (
                            <img src={file} alt={`KYC ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ width: '100%', height: '100%', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1D4ED8' }}><i className="fa-solid fa-file-pdf fa-2x"></i></div>
                          )}
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              const newFiles = [...formData.kycFiles];
                              newFiles.splice(idx, 1);
                              setFormData({ ...formData, kycFiles: newFiles });
                            }}
                            style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(231,76,60,0.9)', color: 'white', border: 'none', borderRadius: '50%', width: '20px', height: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <h4 style={{ color: '#475569', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <i className="fa-solid fa-user-check"></i> Receiver Details
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Receiver Full Name</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-regular fa-user" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="text" name="receiverName" className="admin-field-input" value={formData.receiverName} onChange={handleChange} required placeholder="e.g. Jane Smith" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Receiver Phone</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-phone" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="tel" pattern="[\+]?[0-9\s\-]{10,15}" title="Enter a valid phone number (10-15 digits)" name="receiverPhone" className="admin-field-input" value={formData.receiverPhone} onChange={handleChange} onBlur={handleReceiverPhoneBlur} required placeholder="e.g. +44 20 7123 4567" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Receiver Email <span style={{ color: '#64748B', fontWeight: 'normal' }}>(Optional)</span></label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-envelope" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="email" name="receiverEmail" className="admin-field-input" value={formData.receiverEmail} onChange={handleChange} placeholder="e.g. receiver@example.com" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Destination Country</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-earth-americas" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                      <SearchableSelect 
                        options={countries}
                        value={formData.destination}
                        onChange={(val) => setFormData({ ...formData, destination: val })}
                        placeholder="-- Select Country --"
                      />
                    </div>
                  </div>
                </div>
                <div className="admin-field" style={{ marginBottom: '1.5rem' }}>
                  <label className="admin-field-label">Receiver Full Address</label>
                  <div style={{ position: 'relative' }}>
                    <i className="fa-solid fa-location-dot" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                    <input type="text" minLength="10" name="receiverAddress" className="admin-field-input" value={formData.receiverAddress} onChange={handleChange} required placeholder="e.g. 10 Downing St, Westminster" style={{ paddingLeft: '2.5rem' }} />
                  </div>
                </div>
                {/^india$/i.test(formData.destination.trim()) && (
                  <div className="admin-field" style={{ marginBottom: '1.5rem' }}>
                    <label className="admin-field-label">Delivery PIN code *</label>
                    <input type="text" inputMode="numeric" maxLength={6} name="receiverPin" className="admin-field-input" value={formData.receiverPin} onChange={e => setFormData(f => ({ ...f, receiverPin: e.target.value.replace(/\D/g, '') }))} placeholder="e.g. 600001" />
                  </div>
                )}
              </div>

              {/* Shipment Details Section */}
              <div>
                <h4 style={{ color: '#475569', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <i className="fa-solid fa-box-open"></i> Package Dimensions & Details
                </h4>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Shipment Type</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-box" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                      <select 
                        name="shipmentType" 
                        className="admin-field-input" 
                        value={formData.shipmentType} 
                        onChange={handleChange} 
                        style={{ paddingLeft: '2.5rem' }} 
                        required
                      >
                        <option value="Non-Document (Parcel)">Non-Document (Parcel)</option>
                        <option value="Document">Document</option>
                        <option value="Food Items">Food Items</option>
                        <option value="Electronics">Electronics</option>
                        <option value="Garments / Clothes">Garments / Clothes</option>
                        <option value="Medicines">Medicines</option>
                        <option value="Commercial Cargo">Commercial Cargo</option>
                        <option value="Other (Custom)">Other (Custom)</option>
                      </select>
                    </div>
                    {formData.shipmentType === 'Other (Custom)' && (
                      <div style={{ marginTop: '0.5rem', position: 'relative' }}>
                        <i className="fa-solid fa-pen" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                        <input
                          type="text"
                          name="customShipmentType"
                          className="admin-field-input"
                          value={formData.customShipmentType}
                          onChange={handleChange}
                          style={{ paddingLeft: '2.5rem' }}
                          placeholder="Enter custom type..."
                          required
                        />
                      </div>
                    )}
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Customs Declared Value</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-file-invoice-dollar" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="text" name="customsValue" className="admin-field-input" placeholder="e.g. ₹5,000 or $50" value={formData.customsValue} onChange={handleChange} required style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Weight (Calculates Price)</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-weight-hanging" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}></i>
                      <input type="text" name="weight" className="admin-field-input" placeholder="e.g. 15 kg" value={formData.weight} onChange={handleWeightChange} required style={{ paddingLeft: '2.5rem' }} />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Length (cm)</label>
                    <input type="number" min="1" max="500" name="length" className="admin-field-input" placeholder="L" value={formData.length} onChange={handleChange} />
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Width (cm)</label>
                    <input type="number" min="1" max="500" name="width" className="admin-field-input" placeholder="W" value={formData.width} onChange={handleChange} />
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Height (cm)</label>
                    <input type="number" min="1" max="500" name="height" className="admin-field-input" placeholder="H" value={formData.height} onChange={handleChange} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div className="admin-field">
                    <label className="admin-field-label">Price (from price list, incl. 18% GST)</label>
                    <div className="admin-field-input" aria-live="polite" style={{ background: '#F8FAFC', fontWeight: 700, color: quote.state === 'error' ? '#B42318' : '#0F172A', minHeight: '42px', display: 'flex', alignItems: 'center' }}>
                      {quote.state === 'ok' && <>₹{quote.total.toLocaleString('en-IN')} <span style={{ fontWeight: 400, color: '#64748B', marginLeft: '0.4rem', fontSize: '0.85rem' }}>(₹{quote.base.toLocaleString('en-IN')} + ₹{quote.gst.toLocaleString('en-IN')} GST)</span></>}
                      {quote.state === 'loading' && 'Working out the price…'}
                      {quote.state === 'idle' && <span style={{ fontWeight: 400, color: '#64748B' }}>Enter destination and weight</span>}
                      {quote.state === 'error' && quote.message}
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Service</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-plane-departure" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                      <select name="serviceBrand" className="admin-field-input" value={formData.serviceBrand} onChange={handleChange} style={{ cursor: 'pointer', paddingLeft: '2.5rem' }}>
                        {/^india$/i.test(formData.destination.trim()) ? (
                          <>
                            <option value="dom-express">Sai Domestic Express</option>
                            <option value="dom-standard">Sai Domestic Standard</option>
                          </>
                        ) : (
                          <>
                            <option value="Sai Exp">Sai Express</option>
                            <option value="Sai Priority">Sai Priority</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>
                  <div className="admin-field">
                    <label className="admin-field-label">Origin Hub</label>
                    <div style={{ position: 'relative' }}>
                      <i className="fa-solid fa-building" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                      <select name="originHub" className="admin-field-input" value={formData.originHub} onChange={handleChange} style={{ cursor: 'pointer', paddingLeft: '2.5rem' }}>
                        <option>Kadapa Head Office</option>
                        <option>Kadapa Branch 2 (Nagarajupeta)</option>
                        <option>Tirupati Branch</option>
                        <option>Nellore Branch</option>
                        <option>Proddatur Branch</option>
                        <option>Rayachoty Branch</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="admin-field" style={{ marginBottom: '1.5rem' }}>
                  <label className="admin-field-label">Payment</label>
                  <div style={{ position: 'relative' }}>
                    <i className="fa-solid fa-credit-card" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B', zIndex: 1 }}></i>
                    <select name="paymentMethod" className="admin-field-input" value={formData.paymentMethod} onChange={handleChange} style={{ cursor: 'pointer', paddingLeft: '2.5rem' }}>
                      <option value="cash">Cash received (paid)</option>
                      <option value="upi">UPI received (paid)</option>
                      <option value="later">Not paid yet (to be billed)</option>
                    </select>
                  </div>
                </div>

                {formData.paymentMethod === 'upi' && quote.state === 'ok' && (
                  <div style={{ background: '#F8FAFC', padding: '1rem 1.5rem', borderRadius: '8px', border: '1px dashed var(--accent-teal)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ width: '40px', height: '40px', background: 'var(--accent-teal)', color: 'white', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
                        <i className="fa-solid fa-qrcode"></i>
                      </div>
                      <div style={{ width: '100%' }}>
                        <div style={{ fontSize: '0.85rem', color: '#64748B', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700, marginBottom: '0.2rem' }}>Official UPI ID for Payment</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input type="text" name="upiId" value={formData.upiId} onChange={handleChange} className="admin-field-input" style={{ width: '220px', fontFamily: 'monospace', fontSize: '1.1rem', padding: '0.5rem', margin: 0, border: '1px solid #CBD5E1' }} />
                          <button type="button" onClick={() => { navigator.clipboard.writeText(formData.upiId).catch(() => {}); }} style={{ background: 'transparent', border: 'none', color: 'var(--accent-teal)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.5rem' }} title="Copy UPI ID">
                            <i className="fa-regular fa-copy"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                    <div style={{ background: 'white', padding: '0.5rem', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <QRCodeSVG 
                        value={`upi://pay?pa=${encodeURIComponent(formData.upiId)}&pn=Sai%20International%20Couriers&cu=INR&am=${quote.total.toFixed(2)}`} 
                        size={80} 
                      />
                      <span style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '0.3rem', fontWeight: 'bold' }}>Scan to Pay</span>
                    </div>
                  </div>
                )}

                <div className="admin-field">
                  <label className="admin-field-label">Declared Items (Contents)</label>
                  <textarea name="items" className="admin-field-input" placeholder="e.g. Homemade Sweets, Pickles, Clothes" value={formData.items} onChange={handleChange} required rows="3" style={{ resize: 'vertical', padding: '1rem' }}></textarea>
                </div>

                <div className="admin-field" style={{ marginTop: '0.5rem' }}>
                  <label className="admin-field-label">Upload Stock / Items Images <span style={{ color: '#64748B', fontWeight: 'normal' }}>(Will be printed on receipt)</span></label>
                  <input type="file" multiple accept="image/*" onChange={handleImageUpload} className="admin-field-input" style={{ padding: '0.5rem' }} />
                  {formData.images && formData.images.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                      {formData.images.map((img, idx) => (
                        <div key={idx} style={{ position: 'relative', width: '90px', height: '90px', borderRadius: '8px', overflow: 'hidden', border: '2px solid #E2E8F0', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' }}>
                          <img src={img} alt={`Stock ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              const newImgs = [...formData.images];
                              newImgs.splice(idx, 1);
                              setFormData({ ...formData, images: newImgs });
                            }}
                            style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(231,76,60,0.9)', color: 'white', border: 'none', borderRadius: '50%', width: '20px', height: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ borderTop: '2px solid #F8FAFC', paddingTop: '1.5rem', marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {submitError && (
                  <div role="alert" style={{ padding: '0.85rem 1rem', background: '#FEF2F2', color: '#991B1B', border: '1px solid #FCA5A5', borderRadius: '10px', fontWeight: 600 }}>
                    {submitError}
                  </div>
                )}

                <button type="submit" disabled={loading} className="admin-btn admin-btn-primary" style={{ padding: '1rem', fontSize: '1.1rem', width: '100%', justifyContent: 'center' }}>
                  {loading ? (
                    <><i className="fa-solid fa-circle-notch fa-spin"></i> Saving…</>
                  ) : (
                    <><i className="fa-solid fa-barcode"></i> Create shipment &amp; AWB</>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* QR Generator Modal */}
        {showQrGenerator && (
          <div className="admin-modal-overlay" onClick={() => setShowQrGenerator(false)} style={{ zIndex: 9999 }}>
            <div className="admin-modal" onClick={e => e.stopPropagation()} style={{ textAlign: 'center', padding: '2rem' }}>
              <h3 style={{ marginBottom: '1.5rem', color: '#0F172A' }}>Customer Details QR Code</h3>
              <div style={{ background: 'white', padding: '1rem', borderRadius: '8px', display: 'inline-block', border: '1px solid #E2E8F0' }}>
                <QRCodeSVG 
                  id="customer-qr-svg"
                  value={JSON.stringify({
                    qrId: `QR-${Date.now()}`,
                    generatedAt: new Date().toISOString(),
                    awb: createdShipment?.awb || formData.awb || 'UNKNOWN',
                    senderName: createdShipment?.senderName || formData.senderName, 
                    senderPhone: createdShipment?.senderPhone || formData.senderPhone, 
                    senderAddress: createdShipment?.senderAddress || formData.senderAddress,
                    receiverName: createdShipment?.receiverName || formData.receiverName, 
                    receiverPhone: createdShipment?.receiverPhone || formData.receiverPhone, 
                    receiverAddress: createdShipment?.receiverAddress || formData.receiverAddress,
                    destination: createdShipment?.destination || formData.destination
                  })} 
                  size={250} 
                />
                <div style={{ marginTop: '1rem', fontWeight: 'bold', color: '#0F172A', fontSize: '1.2rem', letterSpacing: '2px', fontFamily: 'monospace' }}>
                  {createdShipment?.awb || 'UNKNOWN'}
                </div>
              </div>
              <p style={{ marginTop: '1rem', color: '#64748B', fontSize: '0.9rem' }}>Scan this code to instantly fill customer details</p>
              
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1.5rem' }}>
                <button className="admin-btn admin-btn-outline" onClick={() => setShowQrGenerator(false)}>
                  Close
                </button>
                <button className="admin-btn admin-btn-primary" onClick={handleDownloadQR}>
                  <i className="fa-solid fa-download"></i> Save QR Code
                </button>
              </div>
            </div>
          </div>
        )}



      </div>
    </div>
  );
}
