const nodemailer = require('nodemailer');
const { generateBookingInvoicePDF } = require('./pdfService');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '465', 10),
  secure: process.env.SMTP_SECURE === 'true' || true,
  auth: {
    user: process.env.SMTP_USER || 'sai.world.cc@gmail.com',
    pass: process.env.SMTP_PASS || 'YOUR_APP_PASSWORD_HERE',
  },
});

const DEFAULT_FROM = process.env.EMAIL_FROM || '"Sai International Couriers & Cargo" <sai.world.cc@gmail.com>';
const ALERT_RECIPIENT = process.env.ALERT_EMAIL || 'sai.world.cc@gmail.com';

/**
 * Verify SMTP connection
 */
async function verifySMTP() {
  try {
    await transporter.verify();
    console.log('✅ SMTP Mailer connected successfully (sai.world.cc@gmail.com)');
    return true;
  } catch (err) {
    console.error('⚠️ SMTP Verification failed:', err.message);
    return false;
  }
}

/**
 * Send New Doorstep Pickup Booking Alert
 */
async function sendBookingAlert(booking) {
  try {
    const {
      awb,
      senderName,
      senderPhone,
      senderAddress,
      branchZone,
      pickupDate,
      pickupTimeSlot,
      destCountry,
      receiverName,
      receiverPhone,
      itemCategory,
      estimatedWeight,
      specialInstructions,
    } = booking;

    const adminHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #1E3446; padding: 20px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
          <p style="margin: 5px 0 0 0; font-size: 13px; color: #3C9290;">New Doorstep Pickup Booking Alert</p>
        </div>
        
        <div style="padding: 24px; color: #2D3748;">
          <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px;">
            <span style="font-size: 12px; color: #166534; font-weight: bold; text-transform: uppercase;">AWB Reference:</span>
            <div style="font-size: 22px; font-weight: 800; color: #0056B3; margin-top: 4px;">${awb}</div>
          </div>

          <h3 style="font-size: 15px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 14px 0;">Sender Details (Pickup Location)</h3>
          <table style="width: 100%; font-size: 14px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #718096; width: 140px;"><strong>Sender Name:</strong></td><td style="padding: 6px 0; color: #1A202C;">${senderName}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Phone:</strong></td><td style="padding: 6px 0; color: #1A202C;"><a href="tel:${senderPhone}" style="color: #0056B3; text-decoration: none; font-weight: bold;">${senderPhone}</a></td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Pickup Address:</strong></td><td style="padding: 6px 0; color: #1A202C;">${senderAddress}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Branch Zone:</strong></td><td style="padding: 6px 0; color: #1A202C;">${branchZone || 'Kadapa Main'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Preferred Time:</strong></td><td style="padding: 6px 0; color: #1A202C;">${pickupDate || 'Earliest available'} (${pickupTimeSlot || 'Standard'})</td></tr>
          </table>

          <h3 style="font-size: 15px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 14px 0;">Shipment & Destination Details</h3>
          <table style="width: 100%; font-size: 14px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #718096; width: 140px;"><strong>Destination Country:</strong></td><td style="padding: 6px 0; color: #1A202C; font-weight: bold; font-size: 15px; color: #0056B3;">${destCountry}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Receiver Name:</strong></td><td style="padding: 6px 0; color: #1A202C;">${receiverName}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Receiver Phone:</strong></td><td style="padding: 6px 0; color: #1A202C;">${receiverPhone}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Item Category:</strong></td><td style="padding: 6px 0; color: #1A202C;">${itemCategory || 'NRI Food / Courier'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Estimated Weight:</strong></td><td style="padding: 6px 0; color: #1A202C;">${estimatedWeight || 'Standard'}</td></tr>
            ${specialInstructions ? `<tr><td style="padding: 6px 0; color: #718096;"><strong>Instructions:</strong></td><td style="padding: 6px 0; color: #1A202C;">${specialInstructions}</td></tr>` : ''}
          </table>

          <div style="background: #F8FAFC; border-radius: 8px; padding: 14px; text-align: center;">
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #64748B;">Dispatch pickup van or contact customer immediately:</p>
            <a href="tel:${senderPhone}" style="display: inline-block; background: #0056B3; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px; margin-right: 8px;">Call Sender (${senderPhone})</a>
            <a href="https://wa.me/${senderPhone.replace(/[^0-9]/g, '')}" style="display: inline-block; background: #25D366; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px;">WhatsApp Customer</a>
          </div>
        </div>

        <div style="background: #F1F5F9; padding: 12px 20px; text-align: center; font-size: 12px; color: #94A3B8;">
          Sai International Couriers & Cargo · Kadapa, Andhra Pradesh · 24/7 Logistics Hub
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to: ALERT_RECIPIENT,
      subject: `🚨 New Pickup Booking [${awb}] - ${senderName} to ${destCountry}`,
      html: adminHtml,
    });

    console.log(`✉️ Booking alert email sent to ${ALERT_RECIPIENT} (MessageId: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error('Failed to send booking alert email:', err.message);
    return false;
  }
}

/**
 * Send New Contact / Inquiry Alert
 */
async function sendContactAlert(contact) {
  try {
    const {
      name,
      phone,
      email,
      branch,
      destCountry,
      shipmentCategory,
      parcelWeight,
      pickupAddress,
      message,
    } = contact;

    const adminHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #1E3446; padding: 20px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
          <p style="margin: 5px 0 0 0; font-size: 13px; color: #3C9290;">New Customer Inquiry / Rate Quote Request</p>
        </div>
        
        <div style="padding: 24px; color: #2D3748;">
          <table style="width: 100%; font-size: 14px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 8px 0; color: #718096; width: 140px;"><strong>Customer Name:</strong></td><td style="padding: 8px 0; color: #1A202C; font-weight: bold;">${name}</td></tr>
            <tr><td style="padding: 8px 0; color: #718096;"><strong>Phone Number:</strong></td><td style="padding: 8px 0; color: #1A202C;"><a href="tel:${phone}" style="color: #0056B3; text-decoration: none; font-weight: bold;">${phone}</a></td></tr>
            ${email ? `<tr><td style="padding: 8px 0; color: #718096;"><strong>Email Address:</strong></td><td style="padding: 8px 0; color: #1A202C;"><a href="mailto:${email}" style="color: #0056B3;">${email}</a></td></tr>` : ''}
            <tr><td style="padding: 8px 0; color: #718096;"><strong>Preferred Branch:</strong></td><td style="padding: 8px 0; color: #1A202C;">${branch || 'Kadapa Main'}</td></tr>
            <tr><td style="padding: 8px 0; color: #718096;"><strong>Destination Country:</strong></td><td style="padding: 8px 0; color: #1A202C; font-weight: bold; color: #0056B3;">${destCountry || 'General Inquiry'}</td></tr>
            ${shipmentCategory ? `<tr><td style="padding: 8px 0; color: #718096;"><strong>Shipment Category:</strong></td><td style="padding: 8px 0; color: #1A202C;">${shipmentCategory}</td></tr>` : ''}
            ${parcelWeight ? `<tr><td style="padding: 8px 0; color: #718096;"><strong>Estimated Weight:</strong></td><td style="padding: 8px 0; color: #1A202C;">${parcelWeight}</td></tr>` : ''}
            ${pickupAddress ? `<tr><td style="padding: 8px 0; color: #718096;"><strong>Pickup Address:</strong></td><td style="padding: 8px 0; color: #1A202C;">${pickupAddress}</td></tr>` : ''}
            ${message ? `<tr><td style="padding: 8px 0; color: #718096;"><strong>Message / Notes:</strong></td><td style="padding: 8px 0; color: #1A202C; background: #F8FAFC; padding: 10px; border-radius: 6px;">${message}</td></tr>` : ''}
          </table>

          <div style="background: #F8FAFC; border-radius: 8px; padding: 14px; text-align: center;">
            <a href="tel:${phone}" style="display: inline-block; background: #0056B3; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px; margin-right: 8px;">Call Customer (${phone})</a>
            <a href="https://wa.me/${phone.replace(/[^0-9]/g, '')}" style="display: inline-block; background: #25D366; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px;">WhatsApp Customer</a>
          </div>
        </div>

        <div style="background: #F1F5F9; padding: 12px 20px; text-align: center; font-size: 12px; color: #94A3B8;">
          Sai International Couriers & Cargo · Kadapa, Andhra Pradesh · 24/7 Logistics Hub
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to: ALERT_RECIPIENT,
      subject: `📬 New Website Inquiry from ${name} (${phone}) - To: ${destCountry || 'General'}`,
      html: adminHtml,
    });

    console.log(`✉️ Contact alert email sent to ${ALERT_RECIPIENT} (MessageId: ${info.messageId})`);

    // If customer provided their email, send them a courtesy receipt
    if (email && email.includes('@')) {
      const customerHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 550px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: #1E3446; padding: 20px; text-align: center; color: #ffffff;">
            <h2 style="margin: 0; font-size: 18px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
            <p style="margin: 5px 0 0 0; font-size: 12px; color: #3C9290;">Worldwide Express Courier & Cargo Solutions</p>
          </div>
          <div style="padding: 24px; color: #2D3748; line-height: 1.6;">
            <p>Dear <strong>${name}</strong>,</p>
            <p>Thank you for reaching out to Sai International Couriers & Cargo. We have successfully received your inquiry regarding international courier services to <strong>${destCountry || 'your destination'}</strong>.</p>
            <p>Our dedicated logistics manager will review your request and call you back at <strong>${phone}</strong> shortly to assist you with rates, documentation, and doorstep collection.</p>
            
            <div style="background: #F8FAFC; border-left: 4px solid #0056B3; padding: 12px 16px; margin: 20px 0; border-radius: 0 8px 8px 0;">
              <strong>Immediate Assistance:</strong><br />
              📞 Call: <a href="tel:+919059949365" style="color: #0056B3;">+91 90599 49365</a> | <a href="tel:+919000022821" style="color: #0056B3;">+91 90000 22821</a> | <a href="tel:+919000867874" style="color: #0056B3;">+91 90008 67874</a><br />
              💬 WhatsApp: <a href="https://wa.me/919059949365" style="color: #25D366;">+91 90599 49365</a><br />
              📍 Kadapa Main Hub: 41/1248, Ratna Sabhapathi Building, Co-operative Colony, Kadapa, AP
            </div>

            <p style="font-size: 13px; color: #718096;">Warm regards,<br /><strong>Customer Support Team</strong><br />Sai International Couriers & Cargo</p>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from: DEFAULT_FROM,
        to: email,
        subject: `Thank you for contacting Sai International Couriers & Cargo`,
        html: customerHtml,
      }).catch(e => console.warn('Customer receipt email error:', e.message));
    }

    return true;
  } catch (err) {
    console.error('Failed to send contact alert email:', err.message);
    return false;
  }
}

/**
 * Send Booking Invoice Email to Customer
 */
async function sendBookingInvoice(bookingData, customerEmail) {
  try {
    const {
      awb,
      senderName,
      senderPhone,
      senderAddress,
      branchZone,
      pickupDate,
      pickupTimeSlot,
      destCountry,
      receiverName,
      receiverPhone,
      itemCategory,
      estimatedWeight,
      specialInstructions,
    } = bookingData;

    const invoiceDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const customerHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #1E3446; padding: 24px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
          <p style="margin: 5px 0 0 0; font-size: 12px; color: #3C9290;">Worldwide Express Courier & Cargo Solutions</p>
        </div>

        <div style="padding: 24px; color: #2D3748;">
          <div style="text-align: center; margin-bottom: 20px;">
            <p style="font-size: 14px; color: #166534; font-weight: bold; background: #F0FDF4; display: inline-block; padding: 6px 16px; border-radius: 20px; border: 1px solid #BBF7D0;">✅ BOOKING CONFIRMED</p>
          </div>

          <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 16px 20px; margin-bottom: 20px; text-align: center;">
            <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Your Air Waybill (AWB)</span>
            <div style="font-size: 26px; font-weight: 800; color: #0056B3; margin-top: 6px; letter-spacing: 1px;">${awb}</div>
          </div>

          <p style="font-size: 13px; color: #64748B; margin-bottom: 20px; text-align: center;">Invoice Generated: ${invoiceDate}</p>

          <h3 style="font-size: 14px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 12px 0;">📦 Sender Details (Pickup Location)</h3>
          <table style="width: 100%; font-size: 13px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #718096; width: 140px;"><strong>Name:</strong></td><td style="padding: 6px 0; color: #1A202C;">${senderName}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Phone:</strong></td><td style="padding: 6px 0; color: #1A202C;">${senderPhone}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Pickup Address:</strong></td><td style="padding: 6px 0; color: #1A202C;">${senderAddress || 'As provided'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Branch Zone:</strong></td><td style="padding: 6px 0; color: #1A202C;">${branchZone || 'Kadapa Main'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Pickup Schedule:</strong></td><td style="padding: 6px 0; color: #1A202C;">${pickupDate || 'Earliest available'} (${pickupTimeSlot || 'Standard'})</td></tr>
          </table>

          <h3 style="font-size: 14px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 12px 0;">🌍 Shipment & Destination</h3>
          <table style="width: 100%; font-size: 13px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #718096; width: 140px;"><strong>Destination:</strong></td><td style="padding: 6px 0; color: #0056B3; font-weight: bold; font-size: 14px;">${destCountry}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Receiver Name:</strong></td><td style="padding: 6px 0; color: #1A202C;">${receiverName || '-'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Receiver Phone:</strong></td><td style="padding: 6px 0; color: #1A202C;">${receiverPhone || '-'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Item Category:</strong></td><td style="padding: 6px 0; color: #1A202C;">${itemCategory || 'NRI Food / Courier'}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Estimated Weight:</strong></td><td style="padding: 6px 0; color: #1A202C;">${estimatedWeight || 'Standard'}</td></tr>
            ${specialInstructions ? `<tr><td style="padding: 6px 0; color: #718096;"><strong>Special Notes:</strong></td><td style="padding: 6px 0; color: #1A202C;">${specialInstructions}</td></tr>` : ''}
          </table>

          <div style="background: #F8FAFC; border-left: 4px solid #0056B3; padding: 14px 18px; margin: 20px 0; border-radius: 0 8px 8px 0;">
            <strong style="font-size: 13px;">What happens next?</strong><br/>
            <ul style="margin: 8px 0 0 0; padding-left: 18px; font-size: 13px; color: #475569; line-height: 1.8;">
              <li>Our pickup executive will arrive at your address with digital weighing scales, export cartons, and vacuum sealing machine.</li>
              <li>Track your parcel any time on our website with your AWB number.</li>
              <li>For any queries, contact us immediately on the numbers below.</li>
            </ul>
          </div>

          <div style="background: #F8FAFC; border-radius: 8px; padding: 14px; text-align: center; margin-top: 20px;">
            <p style="margin: 0 0 10px 0; font-size: 12px; color: #64748B;">Need help? Contact us anytime:</p>
            <a href="tel:+919059949365" style="display: inline-block; background: #0056B3; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 13px; margin-right: 6px;">📞 Call: 90599 49365</a>
            <a href="https://wa.me/919059949365" style="display: inline-block; background: #25D366; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 13px;">💬 WhatsApp</a>
          </div>
        </div>

        <div style="background: #F1F5F9; padding: 14px 20px; text-align: center; font-size: 11px; color: #94A3B8; line-height: 1.6;">
          Sai International Couriers & Cargo · GSTIN: 37BOPPS1121H1Z5<br/>
          Kadapa, Andhra Pradesh · <a href="https://saiinternationalcouriers.com" style="color: #64748B;">saiinternationalcouriers.com</a>
        </div>
      </div>
    `;

    // Generate the PDF invoice
    const pdfBuffer = await generateBookingInvoicePDF(bookingData);

    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to: customerEmail,
      subject: `📄 Booking Invoice [${awb}] - Sai International Couriers & Cargo`,
      html: customerHtml,
      attachments: [
        {
          filename: `SAI_Invoice_${awb}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    console.log(`✉️ Booking invoice email sent to ${customerEmail} (MessageId: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error('Failed to send booking invoice email:', err.message);
    throw err;
  }
}

/**
 * Send New E-Commerce Order Alert to Admin
 */
async function sendOrderAlert(order) {
  try {
    const { orderNumber, customer, items, total, status } = order;

    const itemRows = items.map(item => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #E2E8F0; color: #1A202C;">${item.name}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #E2E8F0; color: #718096; text-align: center;">${item.shopName || '-'}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #E2E8F0; color: #1A202C; text-align: center;">${item.qty}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #E2E8F0; color: #0056B3; text-align: right; font-weight: bold;">₹${item.price.toFixed(2)}</td>
      </tr>
    `).join('');

    const adminHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #1E3446; padding: 20px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
          <p style="margin: 5px 0 0 0; font-size: 13px; color: #3C9290;">🛒 New E-Commerce Order Received</p>
        </div>
        
        <div style="padding: 24px; color: #2D3748;">
          <div style="background: #FEF3C7; border: 1px solid #FCD34D; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px;">
            <span style="font-size: 12px; color: #92400E; font-weight: bold; text-transform: uppercase;">Order Number:</span>
            <div style="font-size: 22px; font-weight: 800; color: #D97706; margin-top: 4px;">${orderNumber}</div>
          </div>

          <h3 style="font-size: 15px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 14px 0;">Customer Details</h3>
          <table style="width: 100%; font-size: 14px; margin-bottom: 20px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #718096; width: 120px;"><strong>Name:</strong></td><td style="padding: 6px 0; color: #1A202C; font-weight: bold;">${customer.name}</td></tr>
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Phone:</strong></td><td style="padding: 6px 0;"><a href="tel:${customer.phone}" style="color: #0056B3; text-decoration: none; font-weight: bold;">${customer.phone}</a></td></tr>
            ${customer.email ? `<tr><td style="padding: 6px 0; color: #718096;"><strong>Email:</strong></td><td style="padding: 6px 0;"><a href="mailto:${customer.email}" style="color: #0056B3;">${customer.email}</a></td></tr>` : ''}
            <tr><td style="padding: 6px 0; color: #718096;"><strong>Address:</strong></td><td style="padding: 6px 0; color: #1A202C;">${customer.address}</td></tr>
          </table>

          <h3 style="font-size: 15px; color: #1E3446; border-bottom: 2px solid #E2E8F0; padding-bottom: 6px; margin: 0 0 14px 0;">Order Items</h3>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin-bottom: 16px;">
            <thead>
              <tr style="background: #F8FAFC;">
                <th style="padding: 8px 12px; text-align: left; color: #64748B; border-bottom: 2px solid #E2E8F0;">Item</th>
                <th style="padding: 8px 12px; text-align: center; color: #64748B; border-bottom: 2px solid #E2E8F0;">Shop</th>
                <th style="padding: 8px 12px; text-align: center; color: #64748B; border-bottom: 2px solid #E2E8F0;">Qty</th>
                <th style="padding: 8px 12px; text-align: right; color: #64748B; border-bottom: 2px solid #E2E8F0;">Price</th>
              </tr>
            </thead>
            <tbody>
              ${itemRows}
            </tbody>
          </table>

          <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 14px 18px; text-align: right; margin-bottom: 20px;">
            <span style="font-size: 14px; color: #166534; font-weight: bold;">Total: ₹${total.toFixed(2)}</span>
          </div>

          <div style="background: #F8FAFC; border-radius: 8px; padding: 14px; text-align: center;">
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #64748B;">Contact customer to confirm order:</p>
            <a href="tel:${customer.phone}" style="display: inline-block; background: #0056B3; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px; margin-right: 8px;">Call Customer (${customer.phone})</a>
            <a href="https://wa.me/${customer.phone.replace(/[^0-9]/g, '')}" style="display: inline-block; background: #25D366; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px;">WhatsApp Customer</a>
          </div>
        </div>

        <div style="background: #F1F5F9; padding: 12px 20px; text-align: center; font-size: 12px; color: #94A3B8;">
          Sai International Couriers & Cargo · Kadapa, Andhra Pradesh · 24/7 Logistics Hub
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to: ALERT_RECIPIENT,
      subject: `🛒 New E-Commerce Order [${orderNumber}] - ${customer.name} (₹${total.toFixed(2)})`,
      html: adminHtml,
    });

    console.log(`✉️ Order alert email sent to ${ALERT_RECIPIENT} (MessageId: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error('Failed to send order alert email:', err.message);
    return false;
  }
}

/**
 * Send Shipment Created Notification
 */
async function sendShipmentCreatedEmail(shipmentData, senderEmail, receiverEmail) {
  try {
    const { awb, sender, receiver, destination, contents, carrier, origin } = shipmentData;
    
    const htmlTemplate = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #1E3446; padding: 24px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">SAI INTERNATIONAL COURIERS & CARGO</h2>
        </div>
        <div style="padding: 24px; color: #2D3748;">
          <h3 style="color: #3C9290;">Your Shipment has been Created!</h3>
          <p>Dear Customer,</p>
          <p>Your shipment <strong>${awb}</strong> has been successfully booked and is being processed.</p>
          <div style="background: #F1F5F9; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>AWB:</strong> ${awb}</p>
            <p style="margin: 5px 0;"><strong>Carrier:</strong> Sai International</p>
            <p style="margin: 5px 0;"><strong>Route:</strong> ${origin} &rarr; ${destination}</p>
            <p style="margin: 5px 0;"><strong>Sender:</strong> ${sender}</p>
            <p style="margin: 5px 0;"><strong>Receiver:</strong> ${receiver}</p>
            <p style="margin: 5px 0;"><strong>Contents:</strong> ${contents}</p>
          </div>
          <p>You can track your shipment anytime on our website using the AWB number above.</p>
          <p>Thank you for choosing Sai International Couriers & Cargo!</p>
        </div>
        <div style="background: #F1F5F9; padding: 12px 20px; text-align: center; font-size: 12px; color: #94A3B8;">
          Sai International Couriers & Cargo · Kadapa, Andhra Pradesh
        </div>
      </div>
    `;

    const recipients = [senderEmail, receiverEmail].filter(e => e && e.trim() !== '');
    if (recipients.length === 0) return false;

    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to: recipients.join(', '),
      subject: `📦 Shipment Confirmed - Tracking AWB: ${awb}`,
      html: htmlTemplate,
    });
    
    console.log(`✉️ Shipment created email sent to ${recipients.join(', ')} (MessageId: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error('Failed to send shipment created email:', err.message);
    return false;
  }
}

/**
 * Password reset link (valid 30 minutes). Never contains the password.
 */
async function sendPasswordResetEmail(to, name, link) {
  try {
    const safeName = String(name || 'Customer').replace(/[<>&"]/g, '');
    const info = await transporter.sendMail({
      from: DEFAULT_FROM,
      to,
      subject: 'Reset your Sai International password',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1E293B;">
          <h2 style="color: #1E3446;">Reset your password</h2>
          <p>Dear ${safeName},</p>
          <p>We received a request to reset the password for your Sai International account.</p>
          <p style="margin: 24px 0;">
            <a href="${link}" style="background: #1D4ED8; color: #fff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold;">Choose a new password</a>
          </p>
          <p>This link works for 30 minutes and only once. If you did not ask for this, you can ignore this email; your password stays the same.</p>
          <p style="color: #64748B; font-size: 12px;">Sai International Couriers &amp; Cargo · Kadapa, Andhra Pradesh</p>
        </div>`,
    });
    console.log(`✉️ Password reset email sent (MessageId: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error('Failed to send password reset email:', err.message);
    return false;
  }
}

module.exports = {
  transporter,
  sendPasswordResetEmail,
  verifySMTP,
  sendBookingAlert,
  sendContactAlert,
  sendBookingInvoice,
  sendOrderAlert,
  sendShipmentCreatedEmail,
};
