// Calls to this site's own API.
async function call(name, { query, body } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== null && v !== undefined && v !== ''))}` : '';
  let r;
  try {
    r = await fetch(`/api/${name}${qs}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app': '1' }, body: JSON.stringify(body) } : undefined);
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  let j = null;
  try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw Object.assign(new Error(j?.error || `Request failed (${r.status})`), { status: r.status });
  return j;
}
export const get = (name, query) => call(name, { query });
export const post = (name, body) => call(name, { body });

/** A picture of a coin launched here, served from this site instead of a public IPFS gateway. */
export const img = (url) => { const m = /\/ipfs\/([A-Za-z0-9]+)$/.exec(url || ''); return m ? `/api/img?cid=${m[1]}` : ''; };
