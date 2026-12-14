import ReactGA from 'react-ga4';

const MEASUREMENT_ID = 'G-45S420QM0D';

// Starts Google Analytics only when the visitor chose "Accept" on the cookie banner
export function startAnalyticsIfAllowed() {
  try {
    if (localStorage.getItem('sai_cookie_consent') !== 'accepted' || ReactGA.isInitialized) return;
    ReactGA.initialize(MEASUREMENT_ID);
    ReactGA.send({ hitType: 'pageview', page: window.location.pathname, title: document.title });
  } catch {
    // analytics is optional; never break the page
  }
}
