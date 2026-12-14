import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { SAI_SERVICES } from '../customer/serviceQuote';

// Sai's GST number for invoices. Set VITE_SAI_GSTIN in the website's settings (Cloudflare Pages).
const GSTIN = import.meta.env.VITE_SAI_GSTIN || '37BOPPS1122H1ZS'; // as shown in the website footer
const SITE = 'https://saiexpresscourier.com';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const PAY_LABEL = { cash: 'Cash', upi: 'UPI', later: 'To be paid' };

/**
 * Tax invoice / receipt for a counter booking.
 * shipment = the data returned by POST /admin/shipments (awb, names, price {base, gst, total}, ...)
 * The invoice number is fixed per parcel (from the AWB), so reprints match.
 */
export default function InvoiceGenerator({ shipment }) {
  const handlePrint = () => {
    const s = shipment || {};
    const date = s.createdAt ? new Date(s.createdAt) : new Date();
    const invoiceNo = `SAI/${date.getFullYear()}/${s.awb}`;
    const service = SAI_SERVICES[s.serviceBrand]?.name || 'Sai Courier Service';
    const price = s.price || {};
    const paid = s.paymentStatus === 'Paid';
    // QR holds only the public tracking link (no names or phone numbers)
    const qr = renderToStaticMarkup(<QRCodeSVG value={`${SITE}/tracking?awb=${s.awb}`} size={96} />);

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Tax Invoice ${esc(invoiceNo)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #1E293B; margin: 0; padding: 32px; }
  .box { max-width: 780px; margin: auto; }
  h1 { font-size: 20px; margin: 0; } .muted { color: #64748B; font-size: 13px; }
  .row { display: flex; justify-content: space-between; gap: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
  th, td { padding: 8px; border-bottom: 1px solid #E2E8F0; text-align: left; vertical-align: top; }
  th { background: #F1F5F9; } .r { text-align: right; } .total td { font-weight: bold; font-size: 16px; border-top: 2px solid #0F172A; }
  .party { width: 50%; font-size: 14px; line-height: 1.5; }
  .stamp { display: inline-block; padding: 4px 10px; border-radius: 6px; font-weight: bold; }
  @media print { body { padding: 0; } }
</style></head>
<body><div class="box">
  <div class="row">
    <div>
      <img src="${window.location.origin}/assets/images/sai_logo_transparent.png" alt="Sai International" style="max-height:60px" /><br/>
      <strong>Sai International Couriers &amp; Cargo</strong><br/>
      <span class="muted">Kadapa, Andhra Pradesh, India · +91 90599 49365</span><br/>
      <span class="muted">GSTIN: ${GSTIN ? esc(GSTIN) : 'not added yet'}</span>
    </div>
    <div class="r">
      <h1>TAX INVOICE</h1>
      <div>Invoice no: <strong>${esc(invoiceNo)}</strong></div>
      <div>Date: ${esc(date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }))}</div>
      <div>AWB: <strong>${esc(s.awb)}</strong></div>
      <div style="margin-top:8px">${qr}</div>
    </div>
  </div>

  <div class="row" style="margin-top:24px">
    <div class="party"><strong>Sender</strong><br/>${esc(s.senderName)}<br/>${esc(s.senderPhone)}<br/>${esc(s.senderAddress)}<br/><span class="muted">Booked at ${esc(s.branch)}</span></div>
    <div class="party"><strong>Receiver</strong><br/>${esc(s.receiverName)}<br/>${esc(s.receiverPhone)}<br/>${esc(s.receiverAddress)}<br/>${esc(s.destination)}</div>
  </div>

  <table>
    <tr><th>Description</th><th class="r">Amount</th></tr>
    <tr><td>${esc(service)} — ${esc(s.items)}<br/><span class="muted">Weight ${esc(s.actualWeight)} kg · charged ${esc(s.chargeableWeight)} kg${s.customsValue ? ` · declared value ₹${esc(Number(s.customsValue).toLocaleString('en-IN'))}` : ''}</span></td><td class="r">${rupees(price.base)}</td></tr>
    <tr><td>GST 18%</td><td class="r">${rupees(price.gst)}</td></tr>
    <tr class="total"><td>Total</td><td class="r">${rupees(price.total)}</td></tr>
  </table>

  <p style="margin-top:16px">Payment: <strong>${esc(PAY_LABEL[s.paymentMethod] || s.paymentMethod)}</strong>
    <span class="stamp" style="background:${paid ? '#DCFCE7' : '#FEE2E2'};color:${paid ? '#166534' : '#991B1B'}">${paid ? 'PAID' : 'NOT PAID YET'}</span></p>
  <p class="muted" style="margin-top:32px;text-align:center">Computer-generated invoice. Track your parcel at ${SITE}/tracking</p>
</div>
<script>window.onload = function () { window.print(); };</script>
</body></html>`);
    w.document.close();
  };

  return (
    <button type="button" onClick={handlePrint} className="btn btn-teal">
      <i className="fa-solid fa-print"></i> Print tax invoice
    </button>
  );
}
