// Shell: navigation, wallet button, and the home page (hero, GPU market, model cards, latest events).
import { get, post, img } from './api.js';
import * as wallet from './wallet.js';
import { esc, $, short, num, compact, usd, score, runway, ago, avatarColor, toast } from './ui.js';
import { screenHTML, paintScreens, drawField, drawLoad } from './screen.js';

const view = $('#view');
export const shared = { state: null, rules: null, solUsd: 0, gpus: null, account: null };
let timers = [], token = 0, ctl = new AbortController();
/** Passed to listeners a page puts on the shared view, so they go away with the page. */
export const pageSignal = () => ctl.signal;

/** A repeating job that stops when the visitor leaves the page it belongs to. */
export function every(ms, fn) { const id = setInterval(() => { if (!document.hidden) fn(); }, ms); timers.push(id); return id; }
export function nav(path) { history.pushState(null, '', path); render(); }
export const alive = (t) => t === token;

// ---------- modal ----------
const modalEl = $('#modal');
export function modal(html) {
  modalEl.innerHTML = `<div class="modal-bg" data-close></div><div class="modal-box">${html}</div>`;
  modalEl.hidden = false;
  return modalEl.querySelector('.modal-box');
}
export function closeModal() { modalEl.hidden = true; modalEl.innerHTML = ''; }
modalEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ---------- wallet ----------
function connectModal(resolve) {
  const st = wallet.state();
  const box = modal(`<h3>Connect a wallet</h3><p class="dim">Your keys stay in your wallet. This site only asks it to sign.</p>
    <div class="wlist">${st.wallets.length ? st.wallets.map((w) => `<button class="wrow" data-w="${esc(w.name)}"><img src="${esc(w.icon)}" alt="">${esc(w.name)}</button>`).join('') : '<p class="dim">No Solana wallet found in this browser. Install one, then reload this page. On a phone, open this site inside the wallet app\'s own browser.</p><a class="wrow" href="https://phantom.com/download" target="_blank" rel="noopener">Get Phantom ↗</a><a class="wrow" href="https://solflare.com/download" target="_blank" rel="noopener">Get Solflare ↗</a>'}</div>
    <button class="btn ghost wide" data-close>Cancel</button>`);
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    try { const a = await wallet.connect(b.dataset.w); closeModal(); resolve?.(a); } catch (er) { toast(er.message, 'error'); }
  });
}
/** The connected address; opens the wallet list first if there is none. */
export function requireWallet() {
  const a = wallet.address();
  if (a) return Promise.resolve(a);
  return new Promise((resolve) => connectModal(resolve));
}
/** Runs a button's action once: disabled while it runs, the error shown as a toast. */
export async function act(btn, fn) {
  if (btn.disabled) return;
  const label = btn.innerHTML;
  btn.disabled = true; btn.classList.add('busy');
  try { await fn((text) => { btn.textContent = text; }); } catch (e) { toast(e.message || 'Something went wrong', 'error'); } finally { btn.disabled = false; btn.classList.remove('busy'); btn.innerHTML = label; }
}

// ---------- account balance (prepaid, pays for messages on the site and through the API) ----------
const balChip = $('#bal-chip');
function paintBalance() {
  const a = shared.account;
  balChip.innerHTML = `BALANCE <b>${a ? usd(a.balanceUsd) : wallet.address() ? 'SIGN IN' : '—'}</b>`;
}
/** Loads the signed-in wallet's account (balance, keys, history); null when not signed in. */
export async function loadAccount() {
  const session = wallet.sessionToken();
  if (!session) { shared.account = null; paintBalance(); return null; }
  try { shared.account = await post('account', { session }); } catch (e) { if (e.status === 401) shared.account = null; }
  paintBalance();
  return shared.account;
}
/** Add balance: one SOL payment from the visitor's wallet, credited in dollars. */
export async function openTopup() {
  const wal = await requireWallet();
  try { await wallet.signIn(); await loadAccount(); } catch (e) { return toast(e.message, 'error'); }
  const r = shared.rules || {}, open = shared.state?.balanceOpen !== false, price = shared.solUsd || 0;
  const box = modal(`<h3>Add balance</h3>
    <p class="dim">One balance for every model, on the site and through the API. Each paid message costs $${r.usdPerMessage ?? 0.005} and goes to that model's GPU budget.</p>
    <div class="kv"><span>Balance now</span><b>${usd(shared.account?.balanceUsd || 0)}</b></div>
    <div class="quick" id="tu-q">${[0.05, 0.1, 0.25, 0.5, 1].map((v) => `<button type="button" data-v="${v}">${v} SOL</button>`).join('')}</div>
    <div class="inp"><input id="tu-a" inputmode="decimal" value="0.1"><span>SOL</span></div>
    <div class="kv"><span>You get</span><b id="tu-g">—</b></div>
    <button class="btn wide" id="tu-go" ${open ? '' : 'disabled'}>${open ? 'Add balance' : 'Opens with GPU rental'}</button>
    <p class="fine">A balance is a payment for messages: it cannot be withdrawn or refunded. The SOL goes from your wallet to the platform treasury in one transaction you sign. A message that fails is not charged.</p>
    <button class="btn ghost wide" data-close>Close</button>`);
  const amt = () => Math.max(0, Number(box.querySelector('#tu-a').value) || 0);
  const paint = () => { const v = amt() * price; box.querySelector('#tu-g').textContent = price ? `${usd(v)} · about ${num(Math.floor(v / (r.usdPerMessage || 0.005)))} messages` : '—'; };
  paint();
  box.querySelector('#tu-a').addEventListener('input', paint);
  box.querySelector('#tu-q').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { box.querySelector('#tu-a').value = b.dataset.v; paint(); } });
  box.querySelector('#tu-go').addEventListener('click', (e) => act(e.currentTarget, async (say) => {
    say('Preparing…'); const p = await post('topup', { wallet: wal, sol: amt() });
    say('Sign in your wallet…'); const signed = await wallet.signTransaction(p.tx);
    say('Sending…'); const out = await post('topupsend', { id: p.id, tx: signed });
    await loadAccount(); closeModal(); toast(`Added ${usd(out.addedUsd)}. Balance: ${usd(out.balanceUsd)}`);
    if (location.pathname === '/account') render();
  }));
}
/** Swap: buy or sell any model's coin with SOL. The trade is built for the visitor's wallet and signed there. */
export async function openSwap(preset) {
  const coins = (shared.state?.coins || []).filter((c) => !c.solo);
  if (!coins.length) { modal('<h3>Swap</h3><p class="dim">There is no model coin to trade yet. The first one appears here as soon as it is launched.</p><a class="btn wide" href="/launch" data-link data-close>Launch a model</a><button class="btn ghost wide" data-close>Close</button>'); return; }
  let side = 'buy';
  const box = modal(`<h3>Swap</h3>
    <label class="lab">Model coin<select id="sw-m">${coins.map((c) => `<option value="${c.mint}" ${c.mint === preset ? 'selected' : ''}>$${esc(c.symbol)} · ${esc(c.name)}</option>`).join('')}</select></label>
    <div class="seg wide" id="sw-s"><button data-s="buy" class="on">Buy with SOL</button><button data-s="sell">Sell for SOL</button></div>
    <div class="quick" id="sw-q"></div>
    <div class="inp"><input id="sw-a" inputmode="decimal" value="0.1"><span id="sw-u">SOL</span></div>
    <button class="btn wide" id="sw-go">Buy</button>
    <p class="fine">Traded on pump.fun from your own wallet. Every trade pays creator rewards, and here those rewards rent the model's GPU. Slippage limit 15%.</p>
    <button class="btn ghost wide" data-close>Close</button>`);
  const paint = () => {
    const c = coins.find((x) => x.mint === box.querySelector('#sw-m').value);
    box.querySelector('#sw-q').innerHTML = (side === 'buy' ? [0.1, 0.5, 1, 2] : [25, 50, 75, 100]).map((v) => `<button type="button" data-v="${v}">${v}${side === 'buy' ? ' SOL' : '%'}</button>`).join('');
    box.querySelector('#sw-u').textContent = side === 'buy' ? 'SOL' : '% of your tokens';
    box.querySelector('#sw-go').textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${c ? c.symbol : ''}`;
  };
  paint();
  box.querySelector('#sw-m').addEventListener('change', paint);
  box.querySelector('#sw-s').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; side = b.dataset.s; for (const x of box.querySelector('#sw-s').children) x.classList.toggle('on', x === b); box.querySelector('#sw-a').value = side === 'buy' ? '0.1' : '50'; paint(); });
  box.querySelector('#sw-q').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) box.querySelector('#sw-a').value = b.dataset.v; });
  box.querySelector('#sw-go').addEventListener('click', (e) => act(e.currentTarget, async (say) => {
    const wal = wallet.address(); if (!wal) throw new Error('Connect a wallet first (top right), then open Swap again.');
    const mint = box.querySelector('#sw-m').value, amount = Number(box.querySelector('#sw-a').value);
    say('Preparing…'); const { tx } = await post('trade', { mint, wallet: wal, side, amount, slippage: 15 });
    say('Sign in your wallet…'); const signed = await wallet.signTransaction(tx);
    say('Sending…'); const out = await post('tradesend', { mint, wallet: wal, tx: signed });
    closeModal(); toast(out.confirmed ? 'Trade confirmed.' : 'Trade sent. It should land in a few seconds.');
  }));
}
balChip.addEventListener('click', () => openTopup().catch((e) => toast(e.message, 'error')));
$('#swap-btn').addEventListener('click', () => openSwap());
$('#ft-swap').addEventListener('click', () => openSwap());

const walletBtn = $('#wallet-btn');
walletBtn.addEventListener('click', async () => {
  const a = wallet.address();
  if (!a) return connectModal();
  const acc = shared.account;
  const box = modal(`<h3>${esc(short(a))}</h3><p class="dim mono">${esc(a)}</p>
    <div class="kv"><span>Wallet</span><b>${acc ? `${(acc.walletLamports / 1e9).toFixed(3)} SOL` : '—'}</b></div>
    <div class="kv"><span>Account balance</span><b>${acc ? `${usd(acc.balanceUsd)} · ${num(acc.messagesLeft)} messages` : '<button class="lnk" id="w-in">sign in to see</button>'}</b></div>
    <div class="two-btn"><button class="btn" id="w-add">Add balance</button><button class="btn ghost" id="w-swap">Swap</button></div>
    <a class="btn ghost wide" href="/account" data-link data-close>Account and API keys</a>
    <a class="btn ghost wide" href="/me" data-link data-close>My models</a>
    <button class="btn ghost wide" id="w-copy">Copy address</button>
    <button class="btn ghost wide" id="wd">Disconnect</button>`);
  box.querySelector('#wd').addEventListener('click', async () => { await wallet.disconnect(); closeModal(); });
  box.querySelector('#w-add').addEventListener('click', () => openTopup().catch((e) => toast(e.message, 'error')));
  box.querySelector('#w-swap').addEventListener('click', () => openSwap());
  box.querySelector('#w-copy').addEventListener('click', () => navigator.clipboard?.writeText(a).then(() => toast('Address copied')));
  box.querySelector('#w-in')?.addEventListener('click', async () => { try { await wallet.signIn(); await loadAccount(); closeModal(); walletBtn.click(); } catch (e) { toast(e.message, 'error'); } });
});
wallet.onChange((s) => {
  walletBtn.textContent = s.address ? short(s.address) : 'Connect wallet'; walletBtn.classList.toggle('on', !!s.address);
  if (lastWallet !== s.address) { lastWallet = s.address; shared.account = null; loadAccount(); if (rendered) render(); } else paintBalance();
});
let lastWallet = null, rendered = false;

// ---------- search ----------
const findEl = $('#find'), findR = $('#find-r');
function findPaint() {
  const q = findEl.value.trim().toLowerCase(), coins = shared.state?.coins || [];
  const hit = q ? coins.filter((c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q) || c.mint.toLowerCase() === q || (c.goal || '').toLowerCase().includes(q)).slice(0, 7) : [];
  findR.hidden = !q;
  findR.innerHTML = hit.length ? hit.map((c) => `<a href="/m/${c.mint}" data-link><b>${c.solo ? '' : '$'}${esc(c.symbol)}</b><span>${esc(c.name)}</span><i>${score(c.model.best)}</i></a>`).join('') : `<p>${coins.length ? 'No model matches that.' : 'No models have been launched yet.'}</p>`;
}
findEl.addEventListener('input', findPaint);
findEl.addEventListener('focus', findPaint);
findEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = findR.querySelector('a'); if (a) { nav(a.getAttribute('href')); findEl.value = ''; findEl.blur(); findR.hidden = true; } } if (e.key === 'Escape') findEl.blur(); });
findEl.addEventListener('blur', () => setTimeout(() => { findR.hidden = true; }, 180));
document.addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); findEl.focus(); } });

// ---------- shared pieces ----------
export function avatar(c, size = 40) {
  const src = img(c.image);
  return src ? `<img class="av" style="width:${size}px;height:${size}px" src="${esc(src)}" alt="" loading="lazy">` : `<span class="av" style="width:${size}px;height:${size}px;background:${avatarColor(c.mint)}">${esc((c.symbol || '?').slice(0, 2))}</span>`;
}
export const gain = (m) => (m.best !== null && m.best !== undefined && m.base !== null && m.base !== undefined ? m.best - m.base : null);
export const gainHTML = (m) => { const g = gain(m); return g === null ? '<span class="dim">no exam yet</span>' : `<span class="${g >= 0 ? 'up' : 'dn'}">${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)} since untrained</span>`; };
const STATE = { training: 'TRAINING', booting: 'BOOTING', stopping: 'SAVING', asleep: 'ASLEEP', waiting: 'NEEDS FUEL' };
export const stateBadge = (m) => `<span class="badge ${m.state}">${STATE[m.state] || esc(m.state)}</span>`;

const db0 = (mint) => !!shared.state?.coins.find((c) => c.mint === mint)?.solo;
function eventLine(a) {
  const who = `<b>${a.type === 'solo' || db0(a.mint) ? '' : '$'}${esc(a.symbol || '?')}</b>`, sol = (l) => `${(l / 1e9).toFixed(3)} SOL`;
  switch (a.type) {
    case 'launch': return `${who} launched. Its model is waiting for its first GPU.`;
    case 'solo': return `${who} was created without a coin, paid from a balance`;
    case 'fund': return `${esc(a.owner || 'someone')} moved <i>+$${((a.micro || 0) / 1e6).toFixed(2)}</i> of GPU time into ${who} from a balance`;
    case 'rewards': return `${who} collected <i>${sol(a.lamports)}</i> creator rewards → <i>+$${((a.micro || 0) / 1e6).toFixed(2)}</i> GPU time`;
    case 'fuel': return `${esc(a.owner || 'someone')} added <i>${sol(a.lamports)}</i> to ${who}'s GPU`;
    case 'burn': return `${esc(a.owner || 'someone')} burned <i>${compact(Number(a.raw || 0) / 1e6)} ${esc(a.symbol || '')}</i> for ${num(a.messages)} messages`;
    case 'wake': return `${who} rented a ${esc(String(a.gpu || 'GPU'))} at $${Number(a.dph || 0).toFixed(3)}/h. Booting…`;
    case 'training': return `${who} is training on its ${esc(String(a.gpu || 'GPU'))}`;
    case 'sleep': return `${who} went to sleep: ${esc(a.reason || 'budget used up')}`;
    case 'bonded': return `${who} completed its bonding curve`;
    default: return `${who} ${esc(a.type)}`;
  }
}

// ---------- home ----------
function card(c) {
  const m = c.model;
  return `<a class="card ${m.state}" href="/m/${c.mint}" data-link data-mint="${c.mint}">
    ${screenHTML(m)}
    <div class="card-b">
      <div class="who">${avatar(c, 42)}<div class="who-n"><b>${esc(c.name)}</b><span>${c.solo ? `${esc(c.symbol)} · no coin` : `$${esc(c.symbol)} · ${c.mcUsd ? usd(c.mcUsd) : 'new'}`}${c.chg24 ? ` <em class="${c.chg24 >= 0 ? 'up' : 'dn'}">${c.chg24 >= 0 ? '+' : ''}${c.chg24.toFixed(0)}%</em>` : ''}</span></div>
        <div class="sc"><b>${score(m.best)}</b><span>EXAM${m.level > 1 ? ` · L${m.level}` : ''}</span></div></div>
      <p class="goal">${esc(c.goal)}</p>
      <div class="facts"><div><span>IMPROVED</span>${gain(m) === null ? '—' : `<em class="up">+${Math.max(0, gain(m)).toFixed(1)}</em>`}</div><div><span>GEN</span>${num(m.gen)}</div><div><span>FUEL</span>${usd(Math.max(0, m.budgetUsd))}</div><div><span>CHATS</span>${compact(c.chats)}</div></div>
    </div></a>`;
}
let filter = 'all', sort = 'score';
function cardsHTML(st) {
  let list = st.coins.filter((c) => filter === 'all' || (filter === 'live' ? c.model.gpu : !c.model.gpu));
  const key = { score: (c) => c.model.best ?? -1, gain: (c) => gain(c.model) ?? -1, new: (c) => c.launchedAt, fuel: (c) => c.model.budgetUsd, cap: (c) => c.mcUsd }[sort];
  list = list.sort((a, b) => key(b) - key(a));
  if (!st.coins.length) return `<div class="empty"><canvas class="px" data-static></canvas><div><b>NO MODELS YET</b><p>The first coin launched here gets the first GPU. Pick a goal, launch the coin, and its model starts training as soon as trading (or you) fuels it.</p><a class="btn" href="/launch" data-link>Launch the first model</a></div></div>`;
  if (!list.length) return '<div class="empty"><div><b>NOTHING HERE</b><p>No model matches this filter right now.</p></div></div>';
  return list.map(card).join('');
}
const ZERO = { training: 0, models: 0, gpuHours: 0, gpuUsd: 0, examples: 0, generations: 0, messages: 0, burnedTokens: 0, rewardsSol: 0, fuelSol: 0 };
const avgGain = (coins) => { const g = coins.map((c) => gain(c.model)).filter((x) => x !== null); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : null; };
function teleHTML(s) {
  const cell = (label, value, sub, zero) => `<div><span>${label}</span><b class="${zero ? 'z' : ''}">${value}</b><i>${sub}</i></div>`;
  return cell('MACHINES ONLINE', `${num(s.training)}<small>/${num(s.models)}</small>`, 'models training right now', !s.training)
    + cell('GPU HOURS', compact(s.gpuHours), 'of training so far', !s.gpuHours)
    + cell('PAID TO GPUS', usd(s.gpuUsd), 'rented by the second', !s.gpuUsd)
    + cell('REWARDS COLLECTED', `${compact(s.rewardsSol)}<small> SOL</small>`, `+ ${compact(s.fuelSol)} SOL added by people`, !s.rewardsSol)
    + cell('EXERCISES LEARNED', compact(s.examples), `${compact(s.generations)} generations`, !s.examples)
    + cell('MESSAGES ANSWERED', compact(s.messages), `${compact(s.burnedTokens)} tokens burned`, !s.messages);
}
function loopHTML(st) {
  const s = st?.stats || ZERO, r = st?.rules || {}, g = st ? avgGain(st.coins) : null;
  const step = (n, title, text, value, label) => `<div class="lp"><span class="lp-n">0${n}</span><h4>${title}</h4><p>${text}</p><div class="lp-v">${value}<small>${label}</small></div></div>`;
  return step(1, 'LAUNCH', 'A pump.fun coin with a goal: the one thing its model should become great at.', num(s.launches || s.models), 'models launched')
    + step(2, 'TRADE', `Every trade pays creator rewards. They are collected every ${r.claimMinutes || 10} minutes.`, `${compact(s.rewardsSol)} SOL`, 'rewards collected')
    + step(3, 'RENT', 'The model gets its own 24 GB machine the moment the coin launches, and keeps it while the coin pays rewards.', usd(s.gpuUsd), 'paid to GPUs')
    + step(4, 'TRAIN', 'A teacher model writes exercises, the model studies and sits an exam. It also looks things up online by itself. Worse versions are thrown away.', compact(s.generations), 'generations trained')
    + step(5, 'IMPROVE', `Anyone talks to the best version. It reads links and token addresses live. ${r.freePerDay || 15} free messages a day.`, g === null ? '—' : `<em class="up">+${g.toFixed(1)}</em>`, 'average exam gain');
}
function rackHTML(st) {
  const on = st.coins.filter((c) => c.model.gpu);
  if (!on.length) return `<div class="rack-0">${st.open === false ? 'No machine is rented yet. GPU rental opens soon.' : 'No machine is rented right now. The next fuelled model lights this rack.'}</div>`;
  return on.slice(0, 8).map((c) => { const g = c.model.gpu; return `<a class="rk" href="/m/${c.mint}" data-link data-mint="${c.mint}"><div class="rk-t"><b>${c.solo ? '' : '$'}${esc(c.symbol)}</b><span>${g.util === null || g.util === undefined ? 'BOOT' : `${Math.round(g.util)}%`}</span></div><canvas class="px"></canvas><div class="rk-b"><span>${esc(String(g.name || 'GPU'))}</span><span>$${Number(g.dph || 0).toFixed(3)}/h</span></div></a>`; }).join('');
}
function marketHTML(g, rules) {
  const max = Math.max(...g.gpus.map((x) => x.free)), cap = rules?.maxDph || 0.45;
  return g.gpus.slice(0, 10).sort((a, b) => (a.minDph > cap) - (b.minDph > cap) || a.minDph - b.minDph).map((x) => `<div class="mg ${x.minDph <= cap ? 'in' : ''}"><div class="mg-t"><b>${esc(x.gpu)}</b><span>${x.vramGb} GB</span></div><div class="mg-p">$${x.minDph.toFixed(3)}<small>/hour</small></div><div class="mg-bar"><i style="width:${Math.max(4, (x.free / max) * 100)}%"></i></div><div class="mg-b"><span>${num(x.free)} free${x.geo ? ` · ${esc(x.geo.split(',').pop().trim())}` : ''}</span>${x.minDph <= cap ? '<em>in budget</em>' : '<span>over budget</span>'}</div></div>`).join('');
}
function boardHTML(st) {
  const list = st.coins.filter((c) => c.model.best !== null && c.model.best !== undefined).sort((a, b) => (gain(b.model) ?? -1) - (gain(a.model) ?? -1)).slice(0, 7);
  if (!list.length) return '<p class="dim">No model has sat an exam yet. The first one to beat its own untrained score takes the top row.</p>';
  return list.map((c, i) => { const m = c.model, g = gain(m); return `<a href="/m/${c.mint}" data-link><span class="lb-r">${String(i + 1).padStart(2, '0')}</span>${avatar(c, 34)}<div class="lb-n"><b>${esc(c.name)}</b><span>${c.solo ? '' : '$'}${esc(c.symbol)} · gen ${num(m.gen)}</span></div><div class="lb-bar"><i style="width:${Math.min(100, m.best)}%"></i><u style="width:${Math.min(100, m.base ?? 0)}%"></u></div><span class="lb-s">${score(m.best)}</span><span class="lb-g ${g === null ? 'dim' : 'up'}">${g === null ? '—' : `+${Math.max(0, g).toFixed(1)}`}</span></a>`; }).join('');
}

function faqHTML() {
  const r = shared.rules || {}, q = (title, text) => `<details><summary>${title}</summary><p>${text}</p></details>`;
  return q('What is this?', 'A launchpad where every coin comes with its own AI model on its own rented GPU. You give the model one goal. The coin\'s trading pays for the machine, and the machine keeps training the model toward that goal.')
    + q('Who pays for the GPU?', `Every trade on pump.fun pays creator rewards. Here those rewards are collected every ${r.claimMinutes || 10} minutes and become the model's GPU budget (after a ${r.platformPct ?? 10}% platform cut). Anyone can also add GPU fuel in SOL or from an account balance.`)
    + q('Does the launcher earn the creator rewards?', 'No. The coin is created by a wallet the platform holds, so the rewards can pay for the GPU. The launcher does not receive them. This is the main difference from a normal pump.fun launch. <a href="/docs/risks" data-link>Custody and risks</a>')
    + q('How does a model improve with nobody helping?', 'A larger teacher model on the same GPU writes exercises and an exam from the goal. The model practises, is marked, and trains on its mistakes. Every few generations it also looks up its weakest topics online and studies the pages that pass a check. A version is kept only if it scores no worse on the exam. <a href="/docs/training" data-link>How models train</a>')
    + q('Can a model get bigger, or does it stay small forever?', `It grows by itself. When a model stops improving at its size and its GPU budget covers the next one, a bigger model studies everything it learned from and takes over once it beats it on the same exam. There are ${(r.stages || []).length || 3} stages today, from ${r.stages?.[0]?.size || '1.5B'} to ${r.stages?.[(r.stages || []).length - 1]?.size || '7B'}. <a href="/docs/growth" data-link>Growth stages</a>`)
    + q('Can I take my model with me?', 'Yes. The wallet that created a model can download its files (the trained weights, the data it learned from and a script to run it) and run it on any computer. <a href="/docs/download" data-link>Running a model yourself</a>')
    + q('What happens when trading stops?', `The machine stays on while the coin keeps paying rewards. After ${r.idleMinutes || 60} minutes without a reward and with no budget left, the model saves a checkpoint and sleeps. The next reward or any fuel wakes it and it carries on from that checkpoint. Nothing it learned is lost.`)
    + q('Can it check real things, or does it only talk?', 'In chat, paste a link or a Solana token address. The page is read, or the token\'s on-chain and market data is fetched, before the model answers, and the answer shows what was used. A small model can still be wrong, so check what matters.')
    + q('Can I run a model without a coin?', `Yes. Start one from an account balance (from $${r.soloMinUsd ?? 5}). It trains the same way and is paid only from balances and its paid messages.`)
    + q('Can I use a model from my own app?', `Yes. Every model has its own id and answers through an API that works with common chat client libraries. ${r.freePerDay || 15} messages a day are free on the site and ${r.apiFreePerDay || 10} API calls a day are free with any key; after that a call costs $${(r.usdPerMessage ?? 0.005).toFixed(3)} from your balance. <a href="/docs/api" data-link>API docs</a>`);
}
const CA = 'FYoP8ir7bWTkeEaHSDXJCqMS2mNJoEhLdPrNs2ZgNt1H';      // the platform's own token
async function home(t) {
  view.innerHTML = `
  <section class="hx">
    <canvas class="hx-bg" id="field"></canvas>
    <div class="hx-in">
      <h1>EVERY COIN TRAINS<br>ITS OWN <em>AI</em><span class="blink">_</span></h1>
      <p>Launch a coin with a model and a goal. Its trading fees rent a GPU, and that GPU keeps teaching the model for as long as the coin trades. Watch the machine work, talk to the model, see every score it earns. No coin? Run a model from your balance.</p>
      <div class="hx-cta"><a class="btn" href="/launch" data-link>Launch a model</a><a class="btn ghost" href="/chat" data-link>Chat with a model</a><a class="btn ghost" href="/docs/loop" data-link>How it works</a></div>
      <div class="hx-ca"><span>CA</span><button data-ca="${CA}" title="Copy the contract address"><code>${CA}</code><i>⧉ copy</i></button><a href="https://solscan.io/token/${CA}" target="_blank" rel="noopener">Solscan ↗</a></div>
    </div>
  </section>
  <div class="rack" id="rack"><div class="rack-0">Connecting to the machines…</div></div>
  <div class="tele" id="tele">${teleHTML(ZERO)}</div>
  <section class="sec">
    <div class="sec-h"><h2>MODELS</h2><div class="seg" id="filt"><button data-f="all" class="on">All</button><button data-f="live">On a GPU</button><button data-f="off">Asleep</button></div>
      <div class="grow"></div><label class="sel">Sort <select id="sort"><option value="score">Exam score</option><option value="gain">Most improved</option><option value="new">Newest</option><option value="fuel">Most fuel</option><option value="cap">Market cap</option></select></label><a class="btn ghost" href="/models" data-link>All models, use and cost</a></div>
    <div class="cards" id="cards"><div class="empty"><div><b>LOADING</b></div></div></div>
  </section>
  <section class="sec"><div class="sec-h"><h2>THE LOOP</h2><span class="note">what happens to every coin launched here, with the totals so far</span></div><div class="loop" id="loop">${loopHTML(null)}</div></section>
  <section class="sec two-b">
    <div><div class="sec-h"><h2>MOST IMPROVED</h2><span class="note">exam score now vs untrained</span></div><div class="lb" id="board"><p class="dim">Loading…</p></div></div>
    <div><div class="sec-h"><h2>LATEST</h2><span class="note">rewards, rentals, burns</span></div><div class="feed" id="feed"><p class="dim">Nothing has happened yet.</p></div></div>
  </section>
  <section class="sec"><div class="sec-h"><h2>GPU MARKET</h2><span class="note" id="mkt-n">live rental prices for 24 GB+ machines</span></div><div class="mkt" id="mkt"><div class="mg"><span class="dim">Prices are loading…</span></div></div></section>
  <section class="sec"><div class="sec-h"><h2>QUESTIONS</h2><span class="note">the short answers · <a href="/docs" data-link>full docs</a></span></div><div class="faq">${faqHTML()}</div></section>`;

  let faqDone = false;
  const paint = () => {
    const st = shared.state; if (!st) return;
    if (!faqDone && shared.rules) { faqDone = true; document.querySelector('.faq').innerHTML = faqHTML(); }   // once, with the live numbers
    $('#tele').innerHTML = teleHTML({ ...ZERO, ...st.stats });
    $('#loop').innerHTML = loopHTML(st);
    $('#rack').innerHTML = rackHTML(st);
    for (const cv of $('#rack').querySelectorAll('canvas')) drawLoad(cv, st.coins.find((c) => c.mint === cv.closest('[data-mint]').dataset.mint)?.model.screen?.util || [], { rows: 5, cols: 30 });
    $('#board').innerHTML = boardHTML(st);
    $('#cards').innerHTML = cardsHTML(st);
    paintScreens($('#cards'), (cv) => st.coins.find((c) => c.mint === cv.closest('[data-mint]')?.dataset.mint)?.model.screen?.util);
    $('#feed').innerHTML = st.activity.length ? st.activity.slice(0, 14).map((a) => `<a href="/m/${a.mint}" data-link><time>${ago(a.t)}</time><span>${eventLine(a)}</span></a>`).join('') : '<p class="dim">Nothing has happened yet. Events show up here the moment a coin launches, collects rewards or its model beats its own score.</p>';
  };
  const wall = () => {
    const cv = $('#field'); if (!cv) return;
    const u = (shared.state?.coins || []).filter((c) => c.model.state === 'training').map((c) => c.model.gpu?.util ?? 50);
    drawField(cv, u.length ? (u.reduce((a, b) => a + b, 0) / u.length / 100) * Math.min(1, 0.4 + u.length / 6) : 0);
  };
  const load = async () => { try { await refreshState(); if (alive(t)) paint(); } catch (e) { if (!shared.state) $('#cards').innerHTML = `<div class="empty"><div><b>OFFLINE</b><p>${esc(e.message)}</p></div></div>`; } };
  $('#filt').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; for (const x of $('#filt').children) x.classList.toggle('on', x === b); paint(); });
  $('#sort').value = sort;
  $('#sort').addEventListener('change', (e) => { sort = e.target.value; paint(); });
  wall(); every(650, wall);
  await load(); every(5000, load);
  const down = () => { if (!alive(t)) return; $('#mkt').innerHTML = '<div class="mg"><span class="dim">GPU market prices are not reachable right now.</span></div>'; };
  loadGpus().then((g) => {
    if (!alive(t)) return;
    if (!g) return down();
    $('#mkt').innerHTML = marketHTML(g, shared.rules);
    $('#mkt-n').innerHTML = `live rental prices for 24 GB+ machines · <b>${num(g.free)}</b> free right now · $1 buys <b>${(1 / g.cheapest).toFixed(1)} h</b> on the cheapest`;
  }).catch(down);
}
export async function refreshState() {
  const st = await get('state');
  shared.state = st; shared.rules = st.rules; shared.solUsd = st.solUsd;
  paintShell();
  return st;
}
/** The status strip above the navbar and the footer's network column: the same live numbers on every page. */
function paintShell() {
  const st = shared.state, g = shared.gpus; if (!st) return;
  const s = st.stats, live = st.open !== false, on = st.coins.filter((c) => c.model.gpu).length;
  const status = live ? (on ? 'LIVE' : 'ONLINE · NO MACHINE RENTED') : 'PRE-LAUNCH';
  $('#st-status').innerHTML = `<i></i>${status}`; $('#st-status').className = `st-s ${live ? 'on' : 'pre'}`;
  const item = (k, v) => `<span>${k} <b>${v}</b></span>`;
  $('#st-data').innerHTML = item('MACHINES', `${num(on)}/${num(s.models)}`) + (g ? item('24GB GPU FROM', `$${g.cheapest.toFixed(3)}/H`) + item('FREE', num(g.free)) : '') + item('SOL', st.solUsd ? `$${st.solUsd.toFixed(2)}` : '—') + item('PAID TO GPUS', usd(s.gpuUsd)) + item('GPU HOURS', compact(s.gpuHours)) + item('MESSAGES', compact(s.messages)) + item('MSG PRICE', `$${st.rules.usdPerMessage}`);
  $('#ft-status').className = `ft-st ${live ? 'on' : 'pre'}`;
  $('#ft-status').innerHTML = `<i></i><span>${live ? (on ? `${num(on)} machine${on === 1 ? '' : 's'} online right now` : 'Online. No machine is rented right now.') : 'Pre-launch: launches and payments are closed'}</span>`;
  const row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  $('#ft-net').innerHTML = row('Machines online', `${num(on)} / ${num(s.models)}`) + row('Models awake', num(s.awake || 0)) + row('GPU hours', compact(s.gpuHours)) + row('Paid to GPUs', usd(s.gpuUsd)) + row('Messages answered', compact(s.messages)) + row('Cheapest 24 GB GPU', g ? `$${g.cheapest.toFixed(3)}/h` : '—') + row('SOL', st.solUsd ? `$${st.solUsd.toFixed(2)}` : '—');
  $('#foot-status').textContent = live ? st.poolNote || '' : 'GPU rental is not connected yet.';
}
/** The open GPU market (public prices), shared by the strip, the footer and the home page. */
export async function loadGpus() {
  if (shared.gpus && Date.now() - shared.gpus.got < 170_000) return shared.gpus;
  const g = await get('gpus');
  shared.gpus = g?.gpus?.length ? { ...g, got: Date.now() } : null;
  paintShell();
  return shared.gpus;
}

// ---------- router ----------
async function render() {
  const t = ++token;
  for (const id of timers) clearInterval(id);
  timers = [];
  ctl.abort(); ctl = new AbortController();
  closeModal();
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const m = path.match(/^\/m\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
  if (path === '/how') { history.replaceState(null, '', '/docs/loop'); return render(); }
  const d = path.match(/^\/docs(?:\/([a-z0-9-]+))?$/);
  const ch = path.match(/^\/chat(?:\/([1-9A-HJ-NP-Za-km-z]{32,44}))?$/);
  document.body.classList.toggle('chatmode', !!ch);
  const page = path === '/' ? 'home' : m ? 'model' : ch ? 'chat' : d ? 'docs' : ['/launch', '/me', '/account', '/models'].includes(path) ? path.slice(1) : '404';
  const tab = page === 'docs' && (d[1] || '').startsWith('api') ? 'api' : page;
  for (const a of document.querySelectorAll('[data-nav]')) a.classList.toggle('on', a.dataset.nav === tab);
  if (!location.hash) window.scrollTo(0, 0);
  rendered = true;
  try {
    if (page === 'home') await home(t);
    else if (page === 'model') await (await import('./model.js')).modelPage(view, m[1], t);
    else if (page === 'chat') await (await import('./chatpage.js')).chatPage(view, ch[1], t);
    else if (page === 'docs') await (await import('./docs.js')).docs(view, d[1] || 'introduction', t);
    else if (page === 'models') await (await import('./models.js')).models(view, t);
    else if (page === 'account') await (await import('./account.js')).account(view, t);
    else if (page === '404') view.innerHTML = '<section class="sec"><div class="empty"><div><b>404</b><p>That page does not exist.</p><a class="btn" href="/" data-link>Back to the models</a></div></div></section>';
    else await (await import('./pages.js'))[page](view, t);
  } catch (e) { console.error(e); if (alive(t)) view.innerHTML = `<section class="sec"><div class="empty"><div><b>ERROR</b><p>${esc(e.message)}</p><a class="btn" href="/" data-link>Back to the models</a></div></div></section>`; }
}
document.addEventListener('click', (e) => {
  const ca = e.target.closest('[data-ca]');
  if (ca) { navigator.clipboard?.writeText(ca.dataset.ca); toast('Contract address copied'); return; }
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  if (a.hasAttribute('data-close')) closeModal();
  nav(a.getAttribute('href'));
});
window.addEventListener('popstate', render);
wallet.restore();
render();
// The shell's numbers stay fresh on every page, not only on the home page.
if (!shared.state) refreshState().catch(() => {});
loadGpus().catch(() => {});
setInterval(() => { if (document.hidden) return; if (location.pathname !== '/') refreshState().catch(() => {}); loadGpus().catch(() => {}); }, 20_000);
