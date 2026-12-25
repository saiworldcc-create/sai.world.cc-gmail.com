import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { ChevronLeft, CheckCircle2, ArrowRight } from 'lucide-react';
import { cleanAwb, extractAwbFromText, formatAwb } from '../../utils/awbExtractor';
import '../../styles/customer-sky-theme.css';
import '../../styles/delivery-sky.css';

export default function DeliveryScanner() {
  const navigate = useNavigate();
  const [scanned, setScanned] = useState(null);
  const [manualAwb, setManualAwb] = useState('');

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      'dlv-reader',
      { fps: 15, qrbox: { width: 240, height: 240 }, aspectRatio: 1.0, showTorchButtonIfSupported: true },
      false
    );
    scanner.render(
      (decodedText) => {
        const awb = extractAwbFromText(decodedText);
        setScanned(formatAwb(awb));
        scanner.clear().catch(() => {});
        // Short buzz instead of a sound fetched from the internet
        if (navigator.vibrate) navigator.vibrate(80);
        setTimeout(() => navigate(`/delivery/task/${encodeURIComponent(awb)}`), 500);
      },
      () => { /* keep scanning */ }
    );
    return () => { scanner.clear().catch(() => {}); };
  }, [navigate]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const code = cleanAwb(manualAwb);
    if (code) navigate(`/delivery/task/${encodeURIComponent(code)}`);
  };

  return (
    <div className="apple-app-shell theme-sky dlv-app">
      <div className="dlv-screen">
        <header className="dlv-topbar">
          <button type="button" className="dlv-round-btn" onClick={() => navigate('/delivery')} aria-label="Back to my jobs">
            <ChevronLeft size={22} />
          </button>
          <div className="dlv-topbar-title"><strong>Scan parcel</strong></div>
          <span style={{ width: 44 }} aria-hidden="true" />
        </header>

        <section className="dlv-card dlv-scan-card">
          <p className="dlv-muted">Point the camera at the barcode or QR code on the parcel label.</p>
          <div className="dlv-reader-wrap">
            <div id="dlv-reader" />
            {scanned && (
              <div className="dlv-scan-ok"><CheckCircle2 size={36} /><span>Found {scanned}</span></div>
            )}
          </div>
        </section>

        <section className="dlv-card">
          <form onSubmit={handleManualSubmit}>
            <label className="dlv-field" htmlFor="dlv-manual-awb">
              <span>Or type the AWB number</span>
              <div className="dlv-input">
                <input
                  id="dlv-manual-awb"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  inputMode="text"
                  placeholder="e.g. 4257 5052 4197"
                  value={manualAwb}
                  onChange={(e) => setManualAwb(e.target.value)}
                />
                <button type="submit" className="dlv-icon-btn dlv-go" disabled={!manualAwb.trim()} aria-label="Open job">
                  <ArrowRight size={20} />
                </button>
              </div>
            </label>
          </form>
        </section>
      </div>
    </div>
  );
}
