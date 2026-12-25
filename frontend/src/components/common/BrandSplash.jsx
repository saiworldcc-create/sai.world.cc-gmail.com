import { useEffect, useState } from 'react';
import '../../styles/brand-splash.css';

const APPS = {
  customer: { key: 'sai_splash_seen', name: 'Sai International', line: 'Couriers & Cargo', logo: '/assets/images/sai_logo_transparent.png' },
  driver: { key: 'sai_driver_splash_seen', name: 'Sai Delivery', line: 'For delivery partners', logo: '/assets/images/sai_logo_transparent.png' },
};
const SHOW_MS = 1200;

/** Opening screen of the customer and driver apps: once per visit, tap to skip. */
export default function BrandSplash({ app }) {
  const a = APPS[app];
  const [phase, setPhase] = useState(() => {
    try { return sessionStorage.getItem(a.key) ? 'gone' : 'show'; } catch { return 'gone'; }
  });

  useEffect(() => {
    if (phase === 'gone') return undefined;
    try { sessionStorage.setItem(a.key, '1'); } catch { /* storage blocked */ }
    const t = setTimeout(() => setPhase(phase === 'show' ? 'leaving' : 'gone'), phase === 'show' ? SHOW_MS : 250);
    return () => clearTimeout(t);
  }, [phase, a.key]);

  if (phase === 'gone') return null;
  return (
    <div className={`brand-splash is-${app}${phase === 'leaving' ? ' is-leaving' : ''}`} onClick={() => setPhase('gone')} role="status" aria-label={`${a.name} is opening`}>
      <img src={a.logo} alt="" className="brand-splash-logo" width="1024" height="439" />
      <p className="brand-splash-name">{a.name}</p>
      <p className="brand-splash-line">{a.line}</p>
      <span className="brand-splash-bar" aria-hidden="true"><span style={{ animationDuration: `${SHOW_MS}ms` }} /></span>
    </div>
  );
}
