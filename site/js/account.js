// Account: the wallet's prepaid balance, what it was spent on, and its API keys.
import { post } from './api.js';
import * as wallet from './wallet.js';
import { esc, $, num, usd, ago, short, toast } from './ui.js';
import { shared, alive, avatar, requireWallet, act, pageSignal, openTopup, openSwap, loadAccount, modal, nav } from './app.js';
import { drawStatic } from './screen.js';

export async function account(view, t) {
  const gate = (title, text, label) => {
    view.innerHTML = `<section class="sec narrow"><div class="empty"><canvas class="px" data-static></canvas><div><b>${title}</b><p>${text}</p><button class="btn" id="ac-in">${label}</button></div></div></section>`;
    drawStatic(view.querySelector('canvas'));
    $('#ac-in').addEventListener('click', (e) => act(e.currentTarget, async () => { await requireWallet(); await wallet.signIn(); await loadAccount(); if (alive(t)) nav('/account'); }), { signal: pageSignal() });
  };
  if (!wallet.address()) return gate('CONNECT A WALLET', 'Your balance, your spending and your API keys belong to your wallet.', 'Connect wallet');
  if (!wallet.sessionToken()) return gate('SIGN IN', 'One free signed message proves the wallet is yours. No transaction, no fee.', 'Sign in');
  const a = await loadAccount();
  if (!alive(t)) return;
  if (!a) return gate('SIGN IN', 'Your session ended. Sign in again with one free message.', 'Sign in');
  const o = shared.rules?.siteUrl || location.origin;
  view.innerHTML = `<section class="sec narrow">
    <div class="sec-h"><h2>ACCOUNT</h2><span class="note">${esc(short(a.wallet))} · wallet holds ${(a.walletLamports / 1e9).toFixed(3)} SOL</span><div class="grow"></div><a class="btn ghost" href="/docs/balance" data-link>How it works</a></div>
    <div class="acg">
      <div class="pan pad ac-bal">
        <span class="lbl">BALANCE</span><b class="ac-n">${usd(a.balanceUsd)}</b>
        <i>${num(a.messagesLeft)} messages at $${a.usdPerMessage} each</i>
        <div class="two-btn"><button class="btn" id="ac-add">Add balance</button><button class="btn ghost" id="ac-swap">Swap</button></div>
        <p class="fine">${a.open ? 'Pays for messages on every model, on the site and through the API, and can be moved into any model\'s GPU budget. It cannot be withdrawn.' : 'Adding balance opens when GPU rental is connected.'}</p>
      </div>
      <div class="pan ac-st"><div><span>ADDED</span><b>${usd(a.addedUsd)}</b><i>${a.addedSol.toFixed(3)} SOL</i></div><div><span>SPENT</span><b>${usd(a.spentUsd)}</b><i>messages and GPU funding</i></div><div><span>API KEYS</span><b>${a.keys.length}<small> / ${a.maxKeys}</small></b><i>${num(a.keys.reduce((s, k) => s + k.calls, 0))} calls</i></div></div>
    </div>

    <div class="sec-h"><h2>API KEYS</h2><span class="note">one key reaches every model · ${shared.rules?.apiFreePerDay ?? 10} free calls a day, no balance needed</span><div class="grow"></div><a class="btn ghost" href="/docs/api" data-link>API docs</a></div>
    <div class="pan">
      <div class="key-new"><input id="k-label" maxlength="40" placeholder="Name for the key, e.g. my bot"><button class="btn" id="k-new">Create key</button></div>
      ${a.keys.length ? a.keys.map((k) => `<div class="row-l"><div class="key-i">KEY</div><div><b>${esc(k.label)}</b><span class="mono">${esc(k.prefix)}…</span></div><div class="r"><b>${num(k.calls)}</b><span>calls</span></div><div class="r"><b>${k.lastUsed ? ago(k.lastUsed) : 'never'}</b><span>last used</span></div><button class="btn ghost" data-del="${esc(k.id)}">Delete</button></div>`).join('') : '<div class="empty flat"><div><b>NO KEYS</b><p>Create a key to call models from your own code.</p></div></div>'}
    </div>
    <div class="dcode"><div class="dcode-h"><span>bash</span><button id="k-copy">copy</button></div><pre id="k-ex">curl ${esc(o)}/v1/chat/completions \\
  -H "Authorization: Bearer $OPENCOMPUTE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "model": "${esc((shared.state?.coins || [])[0]?.symbol || 'TICKER')}", "messages": [{ "role": "user", "content": "Hello" }] }'</pre></div>

    <div class="two-b">
      <div><div class="sec-h"><h2>SPENT ON</h2></div><div class="pan">${a.spend.length ? a.spend.map((s) => `<a class="row-l" href="/m/${s.mint}" data-link>${avatar(s, 36)}<div><b>${esc(s.name)}</b><span>${num(s.messages)} paid messages</span></div><div class="r"><b>${usd(s.usd)}</b><span>${ago(s.t)}</span></div></a>`).join('') : '<div class="empty flat"><div><b>NOTHING YET</b><p>Paid messages show up here, per model.</p></div></div>'}</div></div>
      <div><div class="sec-h"><h2>HISTORY</h2></div><div class="pan">${a.log.length ? a.log.map((l) => `<div class="row-l"><div class="key-i">${l.type === 'topup' ? 'IN' : 'OUT'}</div><div><b>${l.type === 'topup' ? 'Added balance' : `Funded ${esc(l.name || 'a model')}`}</b><span>${l.type === 'topup' ? `${(l.lamports / 1e9).toFixed(3)} SOL` : 'moved into its GPU budget'}</span></div><div class="r"><b class="${l.type === 'topup' ? 'up' : ''}">${l.type === 'topup' ? '+' : '−'}${usd(l.micro / 1e6)}</b><span>${ago(l.t)}</span></div></div>`).join('') : '<div class="empty flat"><div><b>NOTHING YET</b><p>Top-ups and GPU funding show up here.</p></div></div>'}</div></div>
    </div></section>`;
  const sig = { signal: pageSignal() };
  $('#ac-add').addEventListener('click', () => openTopup().catch((e) => toast(e.message, 'error')), sig);
  $('#ac-swap').addEventListener('click', () => openSwap(), sig);
  $('#k-copy').addEventListener('click', () => { navigator.clipboard?.writeText($('#k-ex').textContent); toast('Copied'); }, sig);
  $('#k-new').addEventListener('click', (e) => act(e.currentTarget, async () => {
    const out = await post('keynew', { session: await wallet.signIn(), label: $('#k-label').value });
    const box = modal(`<h3>Your new key</h3><p class="dim">Copy it now. It is shown once and cannot be recovered: only a hash is stored.</p><div class="keybox mono">${esc(out.key)}</div><button class="btn wide" id="kc">Copy key</button><button class="btn ghost wide" data-close>I saved it</button>`);
    box.querySelector('#kc').addEventListener('click', () => { navigator.clipboard?.writeText(out.key); toast('Key copied'); });
    // The page is redrawn (with the new key in the list) once the box is closed.
    new MutationObserver((_, ob) => { if (document.getElementById('modal').hidden) { ob.disconnect(); if (alive(t)) nav('/account'); } }).observe(document.getElementById('modal'), { attributes: true });
  }), sig);
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    act(b, async () => { await post('keydel', { session: await wallet.signIn(), id: b.dataset.del }); toast('Key deleted'); if (alive(t)) nav('/account'); });
  }, sig);
}
