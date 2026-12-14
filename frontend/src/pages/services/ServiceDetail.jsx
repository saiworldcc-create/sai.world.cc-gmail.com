import { Link } from 'react-router-dom';
import usePageContent from '../../hooks/usePageContent';

/**
 * One layout for the service pages (Express courier, Air freight, Sea freight).
 * Text can be changed later in Admin → Page editor (page key = the `pageKey` prop).
 */
export default function ServiceDetail({ pageKey, crumb, eyebrow, title, lead, sections, steps, cta }) {
  const { content } = usePageContent(pageKey, {});
  const hero = content.hero || {};
  return (
    <main style={{ paddingTop: '80px' }}>
      <section className="page-hero-banner">
        <div className="container">
          <nav className="breadcrumb-trail" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span className="separator" aria-hidden="true"><i className="fa-solid fa-chevron-right"></i></span>
            <Link to="/services">Services</Link>
            <span className="separator" aria-hidden="true"><i className="fa-solid fa-chevron-right"></i></span>
            <span className="current">{crumb}</span>
          </nav>
          <div className="eyebrow-pill teal">{eyebrow}</div>
          <h1 className="page-hero-title">{hero.heading || title}</h1>
          <p className="page-hero-desc">{hero.lead || lead}</p>
        </div>
      </section>

      <section className="section section-white">
        <div className="container" style={{ maxWidth: '980px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            {sections.map(sec => (
              <article key={sec.title} style={{ background: 'var(--bg-card-tint)', border: '1px solid var(--border-light)', borderRadius: '14px', padding: '1.5rem' }}>
                <h2 style={{ fontSize: '1.2rem', margin: '0 0 0.75rem', color: 'var(--text-slate-dark)' }}>
                  <i className={`fa-solid ${sec.icon}`} style={{ color: 'var(--accent-teal)', marginRight: '0.5rem' }} aria-hidden="true"></i>{sec.title}
                </h2>
                <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-slate-muted)', lineHeight: 1.6 }}>
                  {sec.points.map(p => <li key={p}>{p}</li>)}
                </ul>
              </article>
            ))}
          </div>

          <h2 style={{ fontSize: '1.5rem', margin: '2.5rem 0 1rem', color: 'var(--text-slate-dark)' }}>How it works</h2>
          <ol style={{ display: 'grid', gap: '0.75rem', paddingLeft: '1.25rem', color: 'var(--text-slate-muted)', lineHeight: 1.6 }}>
            {steps.map(s => <li key={s}>{s}</li>)}
          </ol>

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '2rem' }}>
            {cta.map(c => (
              <Link key={c.to} to={c.to} className={`btn ${c.primary ? 'btn-coral' : 'btn-outline-slate'}`}>{c.label}</Link>
            ))}
            <a className="btn btn-outline-slate" href="https://wa.me/919059949365" target="_blank" rel="noopener noreferrer">WhatsApp 90599 49365</a>
          </div>
        </div>
      </section>
    </main>
  );
}
