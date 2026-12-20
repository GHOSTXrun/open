// Small helpers shared by every page: safe HTML, number and time formats, charts drawn as SVG.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');

export function num(v, digits = 0) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }); }
export function compact(v) {
  const n = Number(v || 0), a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return num(n);
}
export const usd = (v) => { const n = Number(v || 0); return n >= 1e4 ? `$${compact(n)}` : `$${num(n, n < 100 ? 2 : 0)}`; };
export const solAmt = (v) => { const n = Number(v || 0); return `${num(n, n < 10 ? 3 : 2)} SOL`; };
export const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Number(v || 0)).toFixed(1)}%`;
export const score = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(1));
/** "5d 23h", "14h 10m", "38m" from hours. */
export function runway(hours) {
  if (hours === null || hours === undefined) return '—';
  const m = Math.max(0, Math.round(hours * 60)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${String(h).padStart(2, '0')}h` : h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}
export function ago(t) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour12: false });
export function countdown(t) {
  const s = Math.max(0, Math.round((t - Date.now()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A coin's picture, or its initials on a colour picked from its address when there is none. */
export function avatarColor(seed) { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 85% 68%)`; }

/** A line through values (nulls skipped) as an SVG path string, in a w×h box, with lo/hi fixed or taken from the data. */
export function linePath(values, w, h, { lo = null, hi = null, pad = 2 } = {}) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);
  if (!pts.length) return '';
  const min = lo ?? Math.min(...pts.map((p) => p[1])), max = hi ?? Math.max(...pts.map((p) => p[1])), span = max - min || 1, n = Math.max(1, values.length - 1);
  return pts.map(([i, v], k) => `${k ? 'L' : 'M'}${(i / n * w).toFixed(1)} ${(h - pad - (v - min) / span * (h - 2 * pad)).toFixed(1)}`).join(' ');
}
export const sparkline = (values, w = 200, h = 46, stroke = 'currentColor') => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${linePath(values, w, h)}" fill="none" stroke="${stroke}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;

let toastTimer = null;
export function toast(message, kind = 'info') {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = message; el.dataset.kind = kind; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), kind === 'error' ? 6000 : 3500);
}
