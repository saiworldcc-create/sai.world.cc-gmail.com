import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';

export default function PayOnlinePage() {
  const [searchParams] = useSearchParams();
  const urlAwb = searchParams.get('awb') || '';
  const urlAmount = searchParams.get('amount') || '';

  const [awb, setAwb] = useState(urlAwb);
  const [amount, setAmount] = useState(urlAmount ? parseFloat(urlAmount) : '');
  const [shipmentDetails, setShipmentDetails] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState('');
  const [receiptModal, setReceiptModal] = useState(null);

  // Look up shipment/booking details if AWB is provided
  useEffect(() => {
    if (awb && awb.trim()) {
      handleLookup(awb.trim());
    }
  }, []);

  const handleLookup = async (awbCode) => {
    if (!awbCode) return;
    setLookupLoading(true);
    setLookupError('');
    try {
      // Try tracking first, then booking
      const res = await api.get(`/tracking/${encodeURIComponent(awbCode)}`).catch(() => null);
      if (res && res.data) {
        setShipmentDetails({
          awb: res.data.awb,
          sender: res.data.sender,
          receiver: res.data.receiver,
          contents: res.data.contents,
          status: res.data.status
        });
      } else {
        setShipmentDetails(null);
        setLookupError('No shipment found for this AWB. Please check the number.');
      }
    } catch {
      setShipmentDetails(null);
      setLookupError('Could not check this AWB right now. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  // Razorpay Checkout (handles UPI, cards and net banking on Razorpay's own secure page —
  // card numbers never touch our website). The server confirms every payment with Razorpay.
  const loadRazorpay = () => new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Could not load the payment window. Check your internet and try again.'));
    document.body.appendChild(el);
  });

  const startPayment = async () => {
    setPayError('');
    const value = Number(amount);
    if (!awb.trim()) return setPayError('Enter your AWB number first.');
    if (!Number.isFinite(value) || value < 1) return setPayError('Enter the amount to pay.');
    setProcessing(true);
    try {
      const orderRes = await api.post('/payments/create-order', { amount: value, awb: awb.trim().toUpperCase() });
      await loadRazorpay();
      const rzp = new window.Razorpay({
        key: orderRes.keyId,
        order_id: orderRes.order.id,
        amount: orderRes.order.amount,
        currency: orderRes.order.currency,
        name: 'Sai International Couriers',
        description: `Payment for AWB ${awb.trim().toUpperCase()}`,
        theme: { color: '#1D4ED8' },
        modal: { ondismiss: () => setProcessing(false) },
        handler: async (resp) => {
          try {
            const verifyRes = await api.post('/payments/verify', resp);
            setReceiptModal({
              txnId: verifyRes.payment.id,
              orderId: verifyRes.payment.orderId,
              method: verifyRes.payment.method || 'Online',
              amount: `₹${Number(verifyRes.payment.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
              awb: verifyRes.payment.awb || awb.trim().toUpperCase(),
            });
          } catch (err) {
            setPayError(`${err.message || 'We could not confirm the payment.'} If money was taken, contact us with payment ID ${resp.razorpay_payment_id}.`);
          } finally {
            setProcessing(false);
          }
        },
      });
      rzp.on('payment.failed', (r) => { setPayError(r?.error?.description || 'Payment failed. No money was taken.'); setProcessing(false); });
      rzp.open();
    } catch (err) {
      setPayError(err.message || 'Could not start the payment. Please try again.');
      setProcessing(false);
    }
  };

  return (
    <main style={{ paddingTop: '80px' }}>
      <section className="page-hero-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Home</Link>
            <span className="separator"><i className="fa-solid fa-chevron-right"></i></span>
            <span className="current">Pay Online</span>
          </div>
          <div className="eyebrow-pill teal">
            <i className="fa-solid fa-shield-check"></i> 256-Bit SSL Encrypted Checkout
          </div>
          <h1 className="page-hero-title">Pay Courier Invoices Online</h1>
          <p className="page-hero-desc">
            Direct online settlement for international courier shipments, doorstep pickups, and freight invoices.
          </p>
        </div>
      </section>

      <section className="section section-ivory">
        <div className="container" style={{ maxWidth: '960px' }}>
          
          {/* Invoice & AWB Lookup Card */}
          <div className="branch-toolbar-card" style={{ marginBottom: '2rem', padding: '1.75rem', background: '#fff', borderRadius: '16px', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', alignItems: 'center' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-teal)', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                  Consignment AWB / Booking ID
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    className="form-input-field"
                    value={awb}
                    onChange={(e) => setAwb(e.target.value.toUpperCase())}
                    placeholder="Your 12-digit AWB"
                    style={{ fontWeight: 700, letterSpacing: '0.5px' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleLookup(awb)}
                    className="btn btn-outline-slate btn-sm"
                    disabled={lookupLoading}
                  >
                    {lookupLoading ? 'Checking...' : 'Lookup'}
                  </button>
                </div>
                {lookupError && <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '0.35rem' }}>{lookupError}</div>}
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-slate-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '0.35rem' }}>
                  Invoice Amount (INR ₹)
                </label>
                <input
                  type="number"
                  className="form-input-field"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="1"
                  style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-coral)' }}
                />
              </div>
            </div>

            {shipmentDetails && (
              <div style={{ marginTop: '1.25rem', padding: '0.85rem 1rem', background: '#F8FAFC', borderRadius: '10px', fontSize: '0.88rem', border: '1px solid #E2E8F0', display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                <div><strong>Sender:</strong> {shipmentDetails.sender}</div>
                <div><strong>Receiver:</strong> {shipmentDetails.receiver}</div>
                <div><strong>Contents:</strong> {shipmentDetails.contents}</div>
                <div><strong>Status:</strong> <span style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>{shipmentDetails.status}</span></div>
              </div>
            )}
          </div>

          {/* Error Banner */}
          {payError && (
            <div style={{ padding: '1rem', background: '#FEF2F2', border: '1px solid #F87171', borderRadius: '12px', color: '#991B1B', marginBottom: '1.5rem', fontWeight: 600 }}>
              <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '8px' }}></i> {payError}
            </div>
          )}

          {/* Pay with Razorpay */}
          <div className="payment-checkout-card" style={{ background: '#fff', borderRadius: '16px', padding: '2rem', border: '1px solid var(--border-light)', boxShadow: 'var(--shadow-md)', textAlign: 'center' }}>
            <p style={{ margin: '0 0 1.25rem', color: '#475569', fontSize: '0.95rem' }}>
              Pay by <strong>UPI, debit/credit card or net banking</strong> in Razorpay's secure payment window.
            </p>
            <button
              type="button"
              onClick={startPayment}
              className="btn btn-teal"
              disabled={processing}
              style={{ width: '100%', maxWidth: '360px', justifyContent: 'center', padding: '0.9rem 1.5rem', fontSize: '1rem' }}
            >
              <i className="fa-solid fa-lock"></i> {processing ? 'Opening payment…' : Number(amount) > 0 ? `Pay ₹${Number(amount).toLocaleString('en-IN')} securely` : 'Pay securely'}
            </button>
            <p style={{ margin: '1rem 0 0', color: '#94A3B8', fontSize: '0.8rem' }}>
              Your booking is marked as paid only after Razorpay confirms the payment.
            </p>
          </div>
        </div>
      </section>

      {/* Verified Real Receipt Modal */}
      {receiptModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1.5rem' }}>
          <div className="payment-receipt-modal" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: '20px', maxWidth: '540px', width: '100%', padding: 'clamp(1.25rem, 4vw, 2.5rem)', textAlign: 'center', color: '#1E293B', boxShadow: '0 25px 60px rgba(0, 0, 0, 0.25)' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#DCFCE7', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 1.25rem auto' }}>
              <i className="fa-solid fa-circle-check"></i>
            </div>

            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#16A34A', textTransform: 'uppercase', letterSpacing: '1px' }}>Payment confirmed</span>
            <h3 style={{ fontSize: '1.5rem', color: '#0F172A', margin: '0.35rem 0 0.5rem 0' }}>Transaction Successful</h3>
            
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.25rem', margin: '1.25rem 0', textAlign: 'left', fontSize: '0.88rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Consignment AWB:</span>
                <strong style={{ color: 'var(--accent-teal)' }}>{receiptModal.awb}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Amount Paid:</span>
                <strong style={{ color: 'var(--accent-coral)' }}>{receiptModal.amount}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Payment Gateway Ref:</span>
                <strong style={{ fontFamily: 'monospace' }}>{receiptModal.txnId}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Payment Mode:</span>
                <strong>{receiptModal.method}</strong>
              </div>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 1.5, marginBottom: '1.5rem' }}>
              Payment has been securely committed to your consignment record. The booking is marked as <strong>Paid</strong> in the operational database.
            </p>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button onClick={() => window.print()} className="btn btn-outline-slate btn-sm" style={{ padding: '0.65rem 1.25rem' }}>
                <i className="fa-solid fa-print"></i> Print receipt
              </button>
              <Link to={`/tracking?awb=${encodeURIComponent(receiptModal.awb)}`} className="btn btn-teal btn-sm" style={{ padding: '0.65rem 1.25rem' }}>
                <i className="fa-solid fa-location-dot"></i> Track Consignment
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
