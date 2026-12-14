import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { calculateRates, calculateDomesticRates } from '../../services/api';

/**
 * Customer-facing service catalogue.
 *
 * Sai resells partner carriers. The customer app is WHITE-LABEL: only Sai
 * service names are shown — never the underlying carrier (`poweredBy`).
 * Keys are the `brand` values returned by POST /api/v1/rates/calculate.
 */
export const SAI_SERVICES = {
  'Sai Exp':      { name: 'Sai Express',  tagline: 'Fastest' },
  'Sai Priority': { name: 'Sai Priority', tagline: 'Best value' },
  'Sai Self':     { name: 'Sai Economy',  tagline: 'Lowest price' },
  // Domestic (within India) — prices set by the super admin
  'dom-express':  { name: 'Sai Domestic Express',  tagline: 'Fastest' },
  'dom-standard': { name: 'Sai Domestic Standard', tagline: 'Best value' },
};

export const PIN_RE = /^[1-9][0-9]{5}$/;

/** Booking country code -> name the rate engine knows (matches carrierRates.json countryMap). */
export const COUNTRY_API_NAME = {
  USA: 'USA', UK: 'United Kingdom', Canada: 'Canada', Australia: 'Australia', UAE: 'UAE',
  Germany: 'Germany', Singapore: 'Singapore', 'New Zealand': 'New Zealand',
};

/**
 * Services hidden from customers.
 * 'Sai Self' is hidden until its tariff is confirmed: the backend currently
 * reads per-kg slab rates as flat prices and falls back to "Zone-1" for
 * countries missing from the sheet (e.g. 5 kg USA quotes ₹816).
 */
export const HIDDEN_SERVICES = ['Sai Self'];

export const GST_RATE = 0.18;

/** Strip carrier details and keep only what the customer may see. */
export function toCustomerOptions(apiOptions = []) {
  return apiOptions
    .filter((o) => SAI_SERVICES[o.brand] && !HIDDEN_SERVICES.includes(o.brand))
    .map((o) => ({
      brand: o.brand,
      name: SAI_SERVICES[o.brand].name,
      tagline: SAI_SERVICES[o.brand].tagline,
      transit: (o.transit || '').replace('Business Days', 'working days') || 'Delivery time on call',
      price: o.totalCost,
    }))
    .sort((a, b) => a.price - b.price);
}

export const withGst = (price) => Math.round(price * (1 + GST_RATE));

/**
 * Live quote from the rate engine. Debounced so slider drags don't spam the API.
 */
export function useServiceQuote({ mode = 'abroad', country, fromPin, toPin, weight, length = 0, width = 0, height = 0, enabled = true }) {
  const [state, setState] = useState({ loading: false, error: '', options: [], chargeableWeight: null });

  useEffect(() => {
    const isIndia = mode === 'india';
    if (!enabled || !(Number(weight) > 0)) return undefined;
    if (isIndia && !(PIN_RE.test(fromPin || '') && PIN_RE.test(toPin || ''))) {
      setState({ loading: false, error: '', options: [], chargeableWeight: null, needsPins: true });
      return undefined;
    }
    if (!isIndia && !country) return undefined;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: '', needsPins: false }));
    const t = setTimeout(async () => {
      try {
        const res = isIndia
          ? await calculateDomesticRates({ fromPin, toPin, actualWeight: Number(weight), length, width, height })
          : await calculateRates({ country, actualWeight: Number(weight), length, width, height });
        if (cancelled) return;
        const options = toCustomerOptions(res?.options);
        setState({
          loading: false,
          error: options.length ? '' : 'No service available for this route yet. Please call us.',
          zone: res?.zone?.name || '',
          options,
          chargeableWeight: res?.chargeableWeight ?? null,
        });
      } catch (err) {
        if (cancelled) return;
        // The API explains route-specific problems (e.g. no domestic price set yet); otherwise show a generic message.
        const msg = /call us|PIN|weight/i.test(err?.message || '') ? err.message : 'Could not load prices. Check your connection and try again.';
        setState({ loading: false, error: msg, options: [], chargeableWeight: null });
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [mode, country, fromPin, toPin, weight, length, width, height, enabled]);

  return state;
}

/** Selectable list of services. */
export function ServiceOptionList({ quote, selected, onSelect, showGst = true }) {
  if (quote.loading && !quote.options.length) {
    return (
      <div className="sky-svc-list" aria-busy="true">
        {[0, 1].map((i) => <div key={i} className="sky-svc-skeleton" />)}
      </div>
    );
  }
  if (quote.needsPins) return <p className="sky-price-note">Enter both 6-digit PIN codes to see prices.</p>;
  if (quote.error) return <p className="sky-svc-error">{quote.error}</p>;

  return (
    <div className="sky-svc-list" role="radiogroup" aria-label="Choose a service">
      {quote.options.map((o) => {
        const isOn = selected === o.brand;
        return (
          <button
            type="button"
            key={o.brand}
            role="radio"
            aria-checked={isOn}
            className={`sky-svc-option${isOn ? ' is-selected' : ''}`}
            onClick={() => onSelect(o)}
          >
            {isOn ? <CheckCircle2 size={20} className="sky-svc-radio" /> : <Circle size={20} className="sky-svc-radio" />}
            <span className="sky-svc-main">
              <span className="sky-svc-name">{o.name}</span>
              <span className="sky-svc-eta"><em>{o.tagline}</em> {o.transit}</span>
            </span>
            <span className="sky-svc-price">
              ₹{(showGst ? withGst(o.price) : o.price).toLocaleString('en-IN')}
              {showGst && <small>incl. GST</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
