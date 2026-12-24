import { Link, useLocation } from 'react-router-dom';
import useContactInfo from '../../hooks/useContactInfo';
import useScrollReveal from '../../hooks/useScrollReveal';

export default function Footer() {
  const { data: contactData } = useContactInfo();
  const branches = contactData?.branches || {};
  const globalContact = contactData?.global || { email: '', phones: [] };
  
  // Get head office and administrative office (or first two branches) for footer
  const headOffice = branches['kadapa-main'] || Object.values(branches)[0];
  const adminOffice = branches['admin-office'];
  const footerBranches = (headOffice && adminOffice)
    ? [headOffice, adminOffice]
    : Object.values(branches).slice(0, 2);
  const ctaRef = useScrollReveal();
  const { pathname } = useLocation();
  // No "Book a pickup" banner on the booking page itself
  const showCta = !['/book-pickup'].includes(pathname);
  const footerRef = useScrollReveal();

  return (
    <>
      {/* Final CTA */}
      {showCta && <div className="container" style={{ marginBottom: '5rem' }}>
        <section className="final-cta-container reveal-init" ref={ctaRef}>
          <div style={{ maxWidth: '620px' }}>
            <h2 style={{ fontSize: 'clamp(1.8rem, 3.2vw, 2.4rem)', marginBottom: '0.5rem', color: 'var(--text-slate-dark)' }}>
              Ready to Send Your Parcel Worldwide?
            </h2>
            <p style={{ fontSize: '1.05rem', color: 'var(--text-slate-muted)' }}>
              Book a free doorstep pickup and let SAI handle the journey from Andhra Pradesh to 195+ countries.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <Link to="/book-pickup" className="btn btn-coral btn-lg">
              <i className="fa-solid fa-truck-fast"></i> Book Free Pickup
            </Link>
            <a href="https://wa.me/919059949365?text=Hello%20Sai%20Couriers,%20I%20want%20to%20book%20a%20pickup." target="_blank" rel="noopener noreferrer" className="btn btn-teal btn-lg">
              <i className="fa-brands fa-whatsapp"></i> WhatsApp Us
            </a>
            <a href="tel:+919059949365" className="btn btn-outline-slate btn-lg">
              Call: 90599 49365
            </a>
          </div>
        </section>
      </div>}

      {/* Footer */}
      <footer className="site-footer-deep-slate reveal-init" id="footer-contact" ref={footerRef}>
        <div className="container footer-main-grid">

          {/* Col 1: Brand */}
          <div className="footer-col">
            <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--bg-card-tint)', padding: '6px 12px', borderRadius: '12px', boxShadow: '0 4px 15px rgba(0,0,0,0.2)' }}>
                <img
                  src="/assets/images/sai_logo_transparent.png"
                  alt="Sai International Couriers & Cargo"
                  style={{ height: '44px', width: 'auto', objectFit: 'contain', display: 'block' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#FFFFFF', letterSpacing: '-0.01em', lineHeight: 1.25 }}>
                  SAI International Couriers &amp; Cargo
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#38BDF8', letterSpacing: '0.6px', textTransform: 'uppercase', marginTop: '3px' }}>
                  Worldwide Air Cargo &amp; NRI Logistics
                </span>
              </div>
            </Link>
            <p style={{ fontSize: '0.88rem', color: '#C2D5E5', lineHeight: '1.6', marginTop: '0.25rem' }}>
              Managing Directors: <strong style={{ color: '#FFFFFF' }}>S. Chandra Babu</strong> &amp; <strong style={{ color: '#FFFFFF' }}>S. Junaid Mohuddin</strong><br />
              Serving 195+ international destinations with door-to-door express parcel delivery, specialized food/pickle packaging, and air cargo solutions.
            </p>
            <div style={{ fontSize: '0.85rem', color: '#9FB8CC' }}>
              GSTIN: <strong style={{ color: '#FFFFFF' }}>37BOPPS1122H1ZS</strong>
            </div>
            <div className="footer-social-icons-row">
              <a href="https://wa.me/919059949365" target="_blank" rel="noopener noreferrer" className="social-brand-btn wa" aria-label="WhatsApp"><i className="fa-brands fa-whatsapp"></i></a>
              {/* Facebook / Instagram / X appear once their page addresses are added in the website settings (VITE_SOCIAL_*) */}
              {import.meta.env.VITE_SOCIAL_FACEBOOK && <a href={import.meta.env.VITE_SOCIAL_FACEBOOK} target="_blank" rel="noopener noreferrer" className="social-brand-btn fb" aria-label="Facebook"><i className="fa-brands fa-facebook-f"></i></a>}
              {import.meta.env.VITE_SOCIAL_INSTAGRAM && <a href={import.meta.env.VITE_SOCIAL_INSTAGRAM} target="_blank" rel="noopener noreferrer" className="social-brand-btn ig" aria-label="Instagram"><i className="fa-brands fa-instagram"></i></a>}
              {import.meta.env.VITE_SOCIAL_X && <a href={import.meta.env.VITE_SOCIAL_X} target="_blank" rel="noopener noreferrer" className="social-brand-btn x" aria-label="X"><i className="fa-brands fa-x-twitter"></i></a>}
            </div>
          </div>

          {/* Col 2: Services */}
          <div className="footer-col">
            <h4 className="footer-col-title">Quick Services</h4>
            <div className="footer-links-list">
              <Link to="/services" className="footer-link-item">› International Courier</Link>
              <Link to="/services" className="footer-link-item">› International Air Cargo</Link>
              <Link to="/food-shipping" className="footer-link-item">› Pickles & Sweets Shipping</Link>
              <Link to="/services" className="footer-link-item">› University & Student Docs</Link>
              <Link to="/customs-guide" className="footer-link-item">› Customs & KYC Guide</Link>
              <Link to="/branches" className="footer-link-item">› Branch Network Directory</Link>
            </div>
          </div>

          {/* Col 3: Country Routes */}
          <div className="footer-col">
            <h4 className="footer-col-title">Top Country Routes</h4>
            <div className="footer-links-list">
              <Link to="/calculator" className="footer-link-item">› Courier to USA (4–5 Days)</Link>
              <Link to="/calculator" className="footer-link-item">› Courier to United Kingdom</Link>
              <Link to="/calculator" className="footer-link-item">› Courier to Canada</Link>
              <Link to="/calculator" className="footer-link-item">› Courier to Australia</Link>
              <Link to="/calculator" className="footer-link-item">› Courier to UAE & Dubai</Link>
              <Link to="/calculator" className="footer-link-item">› Courier to Germany & Europe</Link>
            </div>
          </div>

          {/* Col 4: Contact */}
          <div className="footer-col">
            <h4 className="footer-col-title">Branch Contact Info</h4>
            
            {footerBranches.length > 0 ? footerBranches.map((branch, i) => (
              <div key={i} className="footer-info-row">
                <i className="fa-solid fa-location-dot"></i>
                <div>
                  <strong style={{ color: '#FFFFFF' }}>{branch.title.split('(')[0]}:</strong><br />
                  {branch.addr}
                </div>
              </div>
            )) : (
              <div className="footer-info-row">
                <i className="fa-solid fa-circle-notch fa-spin"></i>
                <div>Loading branches...</div>
              </div>
            )}

            <div className="footer-info-row">
              <i className="fa-solid fa-phone"></i>
              <div>
                <strong>Phones:</strong><br />
                {globalContact.phones.length > 0 ? globalContact.phones.map((phone, i) => (
                  <span key={i}>
                    <a href={`tel:${phone.replace(/[^0-9+]/g, '')}`} style={{ color: '#F7A88B' }}>{phone}</a>
                    {i < globalContact.phones.length - 1 && ' | '}
                    {(i + 1) % 2 === 0 && <br />}
                  </span>
                )) : (
                  <>
                    <a href="tel:+919059949365" style={{ color: '#F7A88B' }}>+91 90599 49365</a> | <a href="tel:+919000022821" style={{ color: '#F7A88B' }}>+91 90000 22821</a> | <a href="tel:+919000867874" style={{ color: '#F7A88B' }}>+91 90008 67874</a>
                  </>
                )}
              </div>
            </div>
            <div className="footer-info-row">
              <i className="fa-solid fa-envelope"></i>
              <div>
                <strong>Email:</strong><br />
                <a href={`mailto:${globalContact.email || 'saiinternationalcouriers83@gmail.com'}`} style={{ color: '#C2D5E5' }}>
                  {globalContact.email || 'saiinternationalcouriers83@gmail.com'}
                </a>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="container footer-bottom-bar">
          <div>© 2026 <strong>Sai International Couriers & Cargo</strong>. All Rights Reserved. GSTIN: 37BOPPS1122H1ZS.</div>
          <div style={{ textAlign: 'center' }}>
            Built by <a href="http://www.mstechhive.org" target="_blank" rel="noopener noreferrer" className="glowing-text-link">MSTechHive</a>
          </div>
          <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <span style={{ color: 'var(--accent-teal)', fontWeight: '600' }}>
              <i className="fa-solid fa-lock" style={{ marginRight: '4px' }}></i> HTTPS SSL 256-Bit Protected
            </span>
            <Link to="/terms" style={{ color: '#9FB8CC' }} onMouseOver={(e) => e.target.style.color = '#38BDF8'} onMouseOut={(e) => e.target.style.color = '#9FB8CC'}>Terms &amp; Conditions</Link>
            <Link to="/privacy" style={{ color: '#9FB8CC' }} onMouseOver={(e) => e.target.style.color = '#38BDF8'} onMouseOut={(e) => e.target.style.color = '#9FB8CC'}>Privacy Policy</Link>
            <span style={{ color: '#4A6B82' }}>|</span>
            <Link to="/admin/login" style={{ color: '#9FB8CC' }} onMouseOver={(e) => e.target.style.color = 'var(--accent-coral)'} onMouseOut={(e) => e.target.style.color = '#9FB8CC'}>Admin Portal</Link>
            <Link to="/delivery/login" style={{ color: '#9FB8CC' }} onMouseOver={(e) => e.target.style.color = 'var(--accent-coral)'} onMouseOut={(e) => e.target.style.color = '#9FB8CC'}>Delivery Portal</Link>
          </div>
        </div>
      </footer>
    </>
  );
}
