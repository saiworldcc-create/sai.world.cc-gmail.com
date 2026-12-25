/** Stored form of a tracking number. "4257 5052 4197" and "4257-5052-4197" both become 425750524197; older SAI-... numbers stay as they are. */
export const cleanAwb = (value) => {
  const raw = String(value || '').trim().toUpperCase();
  const compact = raw.replace(/[\s\-.]/g, '');
  return /^\d{12}$/.test(compact) ? compact : raw.replace(/\s+/g, '');
};

/** Easier to read: 4257 5052 4197 */
export const formatAwb = (awb) => (/^\d{12}$/.test(String(awb)) ? String(awb).replace(/(\d{4})(?=\d)/g, '$1 ') : String(awb || ''));

/**
 * Gets the tracking number out of anything scanned or pasted: a plain number, our tracking link,
 * an older label's JSON code, or text that contains a number.
 */
export const extractAwbFromText = (text) => {
  if (!text) return '';
  let raw = String(text).trim();
  try { if (raw.includes('%')) raw = decodeURIComponent(raw); } catch { /* keep as scanned */ }

  // 1. Tracking link. Checked first, because a web address can itself contain "sai-"
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const v = url.searchParams.get('awb') || url.searchParams.get('tracking') || url.pathname.split('/').filter(Boolean).pop();
      if (v) return cleanAwb(v);
    } catch { /* not a proper link */ }
  }
  // 2. Older labels: {"awb":"..."}
  const json = raw.match(/"(?:awb|awbNumber|trackingNumber|orderNumber)"\s*:\s*"([^"]+)"/i);
  if (json) return cleanAwb(json[1]);
  // 3. A 12-digit number, with or without spaces (but not a +91 phone number, which also has 12)
  const digits = raw.match(/(?<![\d+])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/);
  if (digits) return cleanAwb(digits[0]);
  // 4. Older numbers and shop orders: SAI-IN-5I1MXK2, SAI202612-123456
  const old = raw.match(/\bSAI[A-Z0-9]*-[A-Z0-9-]+\b/i);
  if (old) return cleanAwb(old[0]);
  return cleanAwb(raw.replace(/[{}"\\]/g, ''));
};
