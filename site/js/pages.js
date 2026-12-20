// Launch a model, how it works, and the connected wallet's own models.
import { get, post } from './api.js';
import * as wallet from './wallet.js';
import { esc, $, num, usd, score, toast } from './ui.js';
import { shared, alive, avatar, stateBadge, requireWallet, act, nav, refreshState, pageSignal, openTopup, loadAccount } from './app.js';
import { drawStatic } from './screen.js';

const IDEAS = [
  ['Solana dev expert', 'Become an expert assistant for Solana developers: explain accounts, programs, transactions, fees, PDAs and common errors clearly and correctly, with short code examples.'],
  ['Chess coach', 'Become a patient chess coach: explain openings, plans, tactics and typical mistakes for club players, always with concrete moves.'],
  ['Rust error doctor', 'Become the best explainer of Rust compiler errors: say what the error means, why it happens and show the smallest fix.'],
  ['Trading risk tutor', 'Teach risk management for crypto traders: position sizing, stop placement, liquidation maths and common psychological traps. Never give price predictions.'],
  ['SQL writer', 'Turn plain-language questions into correct PostgreSQL queries and explain each one in two sentences.'],
];

export async function launch(view, t) {
  const r = shared.rules || (await refreshState()).rules;
  if (!alive(t)) return;
  let image = '';
  view.innerHTML = `<section class="sec narrow">
    <div class="sec-h"><h2>LAUNCH A MODEL</h2><div class="seg" id="l-mode"><button data-m="coin" class="on">With a coin</button><button data-m="solo">Without a coin</button></div><span class="dim" id="l-sub">a pump.fun coin with its own AI model and its own GPU</span></div>
    <div class="lgrid" id="l-solo" hidden>
      <form class="pan pad form" id="sf">
        <label>What should this model become?<textarea id="s-goal" rows="4" maxlength="600" placeholder="Describe the one thing it should be great at. The teacher turns this into a curriculum and an exam."></textarea></label>
        <div class="quick" id="s-ideas">${IDEAS.map((x, i) => `<button type="button" data-i="${i}">${x[0]}</button>`).join('')}</div>
        <div class="two"><label>Model name<input id="s-name" maxlength="32" placeholder="Solana Sage"></label><label>Short handle<input id="s-sym" maxlength="10" placeholder="SAGE"></label></div>
        <label>Picture (optional)<div class="drop" id="s-drop"><input type="file" id="s-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><span id="s-drop-t">Click to choose a PNG, JPG, WEBP or GIF (under 2 MB)</span></div></label>
        <label>Start it with (USD from your balance, at least $${r.soloMinUsd})<input id="s-usd" inputmode="decimal" value="10"></label>
        <button class="btn wide" id="s-go">Create the model</button>
        <p class="fine">No coin is created and nothing goes on-chain. The amount moves from your account balance into this model's GPU budget (after a ${r.platformPct}% platform cut) and cannot be moved back. The model is public: anyone can watch it and talk to it, and their paid messages add to its budget.</p>
      </form>
      <aside class="pan pad">
        <div class="pan-h flat"><h3>YOUR BALANCE</h3></div>
        <div class="rows" id="s-cost"></div>
        <button class="btn ghost wide" id="s-add" type="button">Add balance</button>
        <div class="pan-h flat"><h3>WHAT HAPPENS NEXT</h3></div>
        <ol class="steps-l">
          <li><b>A machine is rented.</b> A ${r.minVramGb} GB GPU, never above $${r.maxDph.toFixed(2)}/hour, billed by the second from the model's budget.</li>
          <li><b>The model teaches itself.</b> Same training loop as every model here: exercises, an exam, and only better versions are kept.</li>
          <li><b>You keep it running.</b> Move more balance in at any time. Paid messages from other people add to the budget too.</li>
          <li><b>No budget, no GPU.</b> When it runs out the model sleeps with its progress saved, and wakes when it is funded again.</li>
        </ol>
      </aside>
    </div>
    <div class="lgrid" id="l-coin">
      <form class="pan pad form" id="lf">
        <label>What should this model become?<textarea id="l-goal" rows="4" maxlength="600" placeholder="Describe the one thing it should be great at. The teacher turns this into a curriculum and an exam."></textarea></label>
        <div class="quick" id="ideas"><span class="dim" id="l-count">0 / 600 · at least 20 characters</span>${IDEAS.map((x, i) => `<button type="button" data-i="${i}">${x[0]}</button>`).join('')}</div>
        <div class="two"><label>Model / coin name<input id="l-name" maxlength="32" placeholder="Solana Sage"></label><label>Ticker<input id="l-sym" maxlength="10" placeholder="SAGE"></label></div>
        <label>Picture<div class="drop" id="l-drop"><input type="file" id="l-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><span id="l-drop-t">Click to choose a PNG, JPG, WEBP or GIF (under 2 MB)</span></div></label>
        <label>Description (optional)<textarea id="l-desc" rows="2" maxlength="500" placeholder="Shown on pump.fun. Leave empty to use the goal."></textarea></label>
        <div class="three"><label>X link<input id="l-x" placeholder="https://x.com/…"></label><label>Telegram<input id="l-tg" placeholder="https://t.me/…"></label><label>Website<input disabled value="Its model page (automatic)" title="The coin's website on pump.fun is its model page here"></label></div>
        <div class="two"><label>Your first buy (SOL, optional)<input id="l-buy" inputmode="decimal" placeholder="0" value="0"></label><label>GPU fuel to start with (SOL, optional)<input id="l-fuel" inputmode="decimal" placeholder="0" value="0"></label></div>
        <button class="btn wide" id="l-go">Launch</button>
        <p class="fine">You sign one payment. The coin is created on pump.fun by a creator wallet the platform holds, so the coin's creator rewards can pay for its GPU. You do not receive those rewards: they all go to the model's GPU budget (after a ${r.platformPct}% platform cut). Tokens from your first buy are sent to your wallet.</p>
      </form>
      <aside class="pan pad">
        <div class="pan-h flat"><h3>WHAT YOU PAY</h3></div>
        <div class="rows" id="l-cost"></div>
        <div class="pan-h flat"><h3>WHAT HAPPENS NEXT</h3></div>
        <ol class="steps-l">
          <li><b>The coin goes live on pump.fun.</b> Anyone can trade it right away.</li>
          <li><b>Trading fills the GPU budget.</b> Creator rewards are collected every ${r.claimMinutes} minutes and turned into dollars of GPU time.</li>
          <li><b>A machine is rented at launch.</b> A 24 GB GPU, never above $${r.maxDph.toFixed(2)}/hour. It stays on while the coin keeps paying rewards; after ${r.idleMinutes || 60} minutes with no reward and no budget left it sleeps, and the next reward wakes it.</li>
          <li><b>The model teaches itself.</b> A teacher model writes exercises and an exam, the model looks up its weak topics online, and only versions that score no worse are kept. You can add links and text for it on its page.</li>
          <li><b>People use it.</b> It gets its own page, a full-screen chat and an API id. In chat it reads links and token addresses live.</li>
          <li><b>No rewards, no GPU.</b> When the coin stops paying rewards and the budget is empty, the model sleeps with its progress saved. It wakes when trading pays again.</li>
        </ol>
      </aside>
    </div></section>`;
  const cost = () => {
    const buy = Math.max(0, Number($('#l-buy').value) || 0), fuel = Math.max(0, Number($('#l-fuel').value) || 0), total = r.launchCostSol + buy + fuel, usdP = shared.solUsd || 0;
    $('#l-cost').innerHTML = `<div><span>Creating the coin (pump.fun + network)</span><b>${r.launchCostSol} SOL</b></div><div><span>Your first buy</span><b>${buy} SOL</b></div><div><span>GPU fuel${fuel && usdP ? ` (about ${(fuel * usdP * (1 - r.platformPct / 100) / 0.3).toFixed(0)} GPU hours at $0.30/h)` : ''}</span><b>${fuel} SOL</b></div><div class="tot"><span>Total</span><b>${total.toFixed(3)} SOL${usdP ? ` · ${usd(total * usdP)}` : ''}</b></div>`;
  };
  const sig = { signal: pageSignal() };
  // The button says what pressing it does and costs; the form is checked before the wallet is asked for anything.
  const label = () => { const b = $('#l-go'); if (!b || b.disabled) return; const total = r.launchCostSol + Math.max(0, Number($('#l-buy').value) || 0) + Math.max(0, Number($('#l-fuel').value) || 0); b.textContent = wallet.address() ? `Launch · ${total.toFixed(3)} SOL` : `Connect wallet and launch · ${total.toFixed(3)} SOL`; };
  const count = () => { const n = $('#l-goal').value.trim().length; $('#l-count').textContent = `${n} / 600${n < 20 ? ' · at least 20 characters' : ''}`; $('#l-count').classList.toggle('dn', n > 0 && n < 20); };
  const need = (el, message) => { el.focus(); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); throw new Error(message); };
  cost(); label();
  $('#l-goal').addEventListener('input', count, sig);
  $('#lf').addEventListener('input', label, sig);
  // ---- without a coin ----
  let soloImage = '';
  const soloCost = () => {
    const a = shared.account, want = Math.max(0, Number($('#s-usd').value) || 0), dph = shared.gpus?.cheapest || 0.3;
    $('#s-cost').innerHTML = `<div><span>Account balance</span><b>${a ? usd(a.balanceUsd) : wallet.address() ? 'sign in to see' : 'connect a wallet'}</b></div><div><span>Goes into the GPU budget</span><b>${usd(want * (1 - r.platformPct / 100))}</b></div><div><span>About</span><b>${(want * (1 - r.platformPct / 100) / dph).toFixed(0)} GPU hours at $${dph.toFixed(2)}/h</b></div><div class="tot"><span>Left in your balance</span><b>${a ? usd(Math.max(0, a.balanceUsd - want)) : '—'}</b></div>`;
  };
  $('#l-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const solo = b.dataset.m === 'solo';
    for (const x of $('#l-mode').children) x.classList.toggle('on', x === b);
    $('#l-solo').hidden = !solo; $('#l-coin').hidden = solo;
    $('#l-sub').textContent = solo ? 'no token: a model on its own GPU, paid from your account balance' : 'a pump.fun coin with its own AI model and its own GPU';
    if (solo) soloCost();
  }, sig);
  $('#s-usd').addEventListener('input', soloCost, sig);
  $('#s-ideas').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) $('#s-goal').value = IDEAS[b.dataset.i][1]; }, sig);
  $('#s-add').addEventListener('click', () => openTopup().then(soloCost).catch((er) => toast(er.message, 'error')), sig);
  $('#s-drop').addEventListener('click', () => $('#s-file').click(), sig);
  $('#s-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2_000_000) return toast('The image must be under 2 MB', 'error');
    $('#s-drop-t').textContent = 'Uploading…';
    try {
      const dataUrl = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = rej; rd.readAsDataURL(f); });
      soloImage = (await post('upload', { data: dataUrl })).url;
      $('#s-drop').style.backgroundImage = `url(${dataUrl})`; $('#s-drop').classList.add('has'); $('#s-drop-t').textContent = 'Picture uploaded. Click to change.';
    } catch (er) { $('#s-drop-t').textContent = 'Click to choose a picture'; toast(er.message, 'error'); }
  }, sig);
  $('#sf').addEventListener('submit', (e) => {
    e.preventDefault();
    act($('#s-go'), async (say) => {
      await requireWallet(); const session = await wallet.signIn();
      say('Creating…');
      const out = await post('solo', { session, goal: $('#s-goal').value, name: $('#s-name').value, handle: $('#s-sym').value, image: soloImage, usd: Number($('#s-usd').value) });
      await loadAccount(); toast('Created. A machine is rented as soon as one is free.');
      nav(`/m/${out.mint}`);
    });
  }, sig);
  $('#l-buy').addEventListener('input', cost, sig); $('#l-fuel').addEventListener('input', cost, sig);
  $('#ideas').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { $('#l-goal').value = IDEAS[b.dataset.i][1]; count(); } }, sig);
  $('#l-drop').addEventListener('click', () => $('#l-file').click(), sig);
  $('#l-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2_000_000) return toast('The image must be under 2 MB', 'error');
    $('#l-drop-t').textContent = 'Uploading…';
    try {
      const dataUrl = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = rej; rd.readAsDataURL(f); });
      image = (await post('upload', { data: dataUrl })).url;
      $('#l-drop').style.backgroundImage = `url(${dataUrl})`; $('#l-drop').classList.add('has'); $('#l-drop-t').textContent = 'Picture uploaded. Click to change.';
    } catch (er) { $('#l-drop-t').textContent = 'Click to choose a picture'; toast(er.message, 'error'); }
  }, sig);
  $('#lf').addEventListener('submit', (e) => {
    e.preventDefault();
    act($('#l-go'), async (say) => {
      if ($('#l-goal').value.trim().length < 20) need($('#l-goal'), 'Describe what the model should become (at least 20 characters)');
      if ($('#l-name').value.trim().length < 2) need($('#l-name'), 'Give the model a name');
      if (!/^\S{1,10}$/.test($('#l-sym').value.trim())) need($('#l-sym'), 'Give the coin a ticker (up to 10 characters, no spaces)');
      if (!image) { $('#l-drop').scrollIntoView({ behavior: 'smooth', block: 'center' }); throw new Error('Choose a picture for the coin'); }
      const wal = await requireWallet();
      say('Preparing…');
      const out = await post('launch', { wallet: wal, goal: $('#l-goal').value, name: $('#l-name').value, symbol: $('#l-sym').value, description: $('#l-desc').value, image, twitter: $('#l-x').value, telegram: $('#l-tg').value, devBuySol: Number($('#l-buy').value) || 0, prefundSol: Number($('#l-fuel').value) || 0 });
      say('Sign the payment in your wallet…');
      let signed;
      try { signed = await wallet.signTransaction(out.tx); } catch (er) { nav(`/m/${out.mint}`); throw er; }
      say('Creating the coin…');
      try { await post('pay', { mint: out.mint, tx: signed }); toast('Launched. A machine is being rented for its model.'); } catch (er) { toast(er.message, 'error'); }
      nav(`/m/${out.mint}`);
    });
  }, sig);
}


export async function me(view, t) {
  const a = wallet.address();
  if (!a) {
    view.innerHTML = '<section class="sec narrow"><div class="empty"><canvas class="px" data-static></canvas><div><b>CONNECT A WALLET</b><p>Your launches and your paid messages show up here.</p><button class="btn" id="me-c">Connect wallet</button></div></div></section>';
    drawStatic(view.querySelector('canvas'));
    $('#me-c').addEventListener('click', () => requireWallet(), { signal: pageSignal() });
    return;
  }
  const d = await get('me', { wallet: a });
  if (!alive(t)) return;
  view.innerHTML = `<section class="sec narrow"><div class="sec-h"><h2>MY MODELS</h2><div class="grow"></div><a class="btn" href="/launch" data-link>+ Launch a model</a></div>
    <div class="pan">${d.launches.length ? d.launches.map((l) => `<a class="row-l" href="/m/${l.mint}" data-link>${avatar({ mint: l.mint, symbol: l.meta.symbol, image: l.meta.image }, 40)}<div><b>${esc(l.meta.name)} <span class="tick">$${esc(l.meta.symbol)}</span></b><span>${esc(l.goal.slice(0, 110))}</span></div>${l.model ? `<div class="r"><b>${score(l.model.best)}</b><span>exam · gen ${num(l.model.gen)}</span></div><div class="r"><b>${usd(Math.max(0, l.model.budgetUsd))}</b><span>GPU fuel</span></div>${stateBadge(l.model)}` : `<span class="badge ${l.status}">${l.status === 'awaiting_payment' ? 'NOT PAID' : l.status.toUpperCase()}</span>`}</a>`).join('') : '<div class="empty flat"><div><b>NOTHING YET</b><p>You have not launched a model with this wallet.</p></div></div>'}</div>
    <div class="sec-h"><h2>MY PAID MESSAGES</h2></div>
    <div class="pan">${d.credits.length ? d.credits.map((c) => `<a class="row-l" href="/m/${c.mint}" data-link>${avatar(c, 40)}<div><b>${esc(c.name)} <span class="tick">$${esc(c.symbol)}</span></b><span>from tokens you burned</span></div><div class="r"><b>${num(c.credits)}</b><span>messages left</span></div></a>`).join('') : '<div class="empty flat"><div><b>NONE</b><p>Burn a model\'s coin on its page to get more than the free daily messages.</p></div></div>'}</div></section>`;
}
