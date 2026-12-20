// Solana wallets through the Wallet Standard (Phantom, Solflare, Backpack and others register themselves).
// The site never sees a private key: it asks the wallet to sign a message or a transaction.
import { post } from './api.js';

const CHAIN = 'solana:mainnet';
const wallets = new Map();
const listeners = new Set();
let current = null;          // { wallet, account, address }
let session = null;          // token proving the address signed in (kept for this browser)

const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes) {
  const digits = [0];
  for (const b of bytes) { let carry = b; for (let i = 0; i < digits.length; i++) { carry += digits[i] << 8; digits[i] = carry % 58; carry = (carry / 58) | 0; } while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; } }
  let out = ''; for (const b of bytes) { if (b === 0) out += '1'; else break; }
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}

function register(...list) {
  for (const w of list) if (w?.features?.['standard:connect'] && w.features['solana:signTransaction'] && (w.chains || []).some((c) => c.startsWith('solana:'))) wallets.set(w.name, w);
  emit();
}
if (typeof window !== 'undefined') {
  const api = Object.freeze({ register });
  window.addEventListener('wallet-standard:register-wallet', (e) => { try { e.detail(api); } catch { /* a broken wallet must not break the page */ } });
  try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api })); } catch { /* ignore */ }
}

const emit = () => { for (const fn of listeners) { try { fn(state()); } catch (e) { console.error(e); } } };
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const state = () => ({ address: current?.address || null, walletName: current?.wallet.name || null, session: current && session?.wallet === current.address ? session.token : null, wallets: [...wallets.values()].map((w) => ({ name: w.name, icon: w.icon })) });
export const address = () => current?.address || null;
export const sessionToken = () => (current && session?.wallet === current.address ? session.token : null);

export async function connect(name, { silent = false } = {}) {
  const wallet = wallets.get(name);
  if (!wallet) throw new Error('That wallet is not installed in this browser');
  const res = await wallet.features['standard:connect'].connect(silent ? { silent: true } : undefined);
  const account = (res?.accounts || wallet.accounts || []).find((a) => (a.chains || []).some((c) => c.startsWith('solana:'))) || (res?.accounts || wallet.accounts || [])[0];
  if (!account) throw new Error('The wallet did not share an account');
  current = { wallet, account, address: account.address || base58(account.publicKey) };
  try { localStorage.setItem('wallet', name); } catch { /* private mode */ }
  try { const s = JSON.parse(localStorage.getItem('session') || 'null'); session = s && s.wallet === current.address && s.exp > Date.now() ? s : null; } catch { session = null; }
  wallet.features['standard:events']?.on('change', ({ accounts }) => {
    if (!current || current.wallet !== wallet || !accounts) return;
    const a = accounts[0];
    if (!a) { current = null; session = null; } else { current = { wallet, account: a, address: a.address || base58(a.publicKey) }; if (session?.wallet !== current.address) session = null; }
    emit();
  });
  emit();
  return current.address;
}
export async function disconnect() {
  try { await current?.wallet.features['standard:disconnect']?.disconnect(); } catch { /* ignore */ }
  current = null; session = null;
  try { localStorage.removeItem('wallet'); localStorage.removeItem('session'); } catch { /* ignore */ }
  emit();
}
/** Reconnects the wallet used last time, without a popup, once wallets have announced themselves. */
export function restore() {
  let name = null; try { name = localStorage.getItem('wallet'); } catch { /* ignore */ }
  if (!name) return;
  let tries = 0;
  const attempt = () => { if (current) return; if (wallets.has(name)) connect(name, { silent: true }).catch(() => {}); else if (++tries < 20) setTimeout(attempt, 250); };
  attempt();
}

function need() { if (!current) throw new Error('Connect a wallet first'); return current; }
const cancelled = (e) => /reject|denied|cancel|declin/i.test(String(e?.message || e));
/** Signs a base64 transaction built by this site → base64 signed transaction. */
export async function signTransaction(txB64) {
  const { wallet, account } = need();
  try {
    const [out] = await wallet.features['solana:signTransaction'].signTransaction({ account, transaction: unb64(txB64), chain: CHAIN });
    return b64(out.signedTransaction);
  } catch (e) { throw new Error(cancelled(e) ? 'You cancelled it in your wallet' : `Your wallet could not sign: ${String(e?.message || e).slice(0, 120)}`); }
}
async function signMessage(text) {
  const { wallet, account } = need();
  const f = wallet.features['solana:signMessage'];
  if (!f) throw new Error('This wallet cannot sign messages. Try Phantom or Solflare.');
  try {
    const [out] = await f.signMessage({ account, message: new TextEncoder().encode(text) });
    return b64(out.signature);
  } catch (e) { throw new Error(cancelled(e) ? 'You cancelled it in your wallet' : 'Your wallet could not sign the message'); }
}
/** Proves the wallet is yours with one free signed message (no transaction). Needed to teach a model, add material or use paid messages. */
export async function signIn() {
  const { address: wallet } = need();
  if (sessionToken()) return session.token;
  const { ts, text } = await post('signprep', { wallet });
  const sig = await signMessage(text);
  const out = await post('signin', { wallet, ts, sig });
  session = { wallet, token: out.session, exp: Date.now() + 6.5 * 86400_000 };
  try { localStorage.setItem('session', JSON.stringify(session)); } catch { /* ignore */ }
  emit();
  return session.token;
}
