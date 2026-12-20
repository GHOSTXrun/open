// The chat app: every model in a list on the left, one conversation filling the rest of the window.
import { get } from './api.js';
import * as wallet from './wallet.js';
import { esc, $, num, usd, score } from './ui.js';
import { shared, every, alive, avatar, stateBadge, openTopup, refreshState, nav } from './app.js';
import { mountChat } from './chat.js';

const LAST = 'oc-chat-last';
const rank = (c) => (c.model.awake ? 0 : c.model.gpu ? 1 : 2);

export async function chatPage(view, mint, t) {
  view.innerHTML = '<section class="sec"><div class="empty"><div><b>LOADING</b></div></div></section>';
  if (!shared.state) await refreshState().catch(() => {});
  if (!alive(t)) return;
  const all = () => [...(shared.state?.coins || [])].sort((a, b) => rank(a) - rank(b) || (b.model.best ?? -1) - (a.model.best ?? -1));
  if (!mint) {
    // No model chosen: the one talked to last, else the best one that is awake.
    let last = null; try { last = localStorage.getItem(LAST); } catch { /* no storage */ }
    const pick = all().find((c) => c.mint === last) || all()[0];
    if (!pick) { view.innerHTML = '<section class="sec"><div class="empty"><div><b>NO MODELS YET</b><p>Chat opens here as soon as the first model is launched.</p><a class="btn" href="/launch" data-link>Launch a model</a></div></div></section>'; return; }
    history.replaceState(null, '', `/chat/${pick.mint}`);
    mint = pick.mint;
  }
  const load = () => get('coin', { mint, session: wallet.sessionToken(), wallet: wallet.address() });
  let data = await load();
  if (!alive(t)) return;
  if (!data.coin) { view.innerHTML = `<section class="sec"><div class="empty"><div><b>NOT LIVE YET</b><p>This model has not launched yet.</p><a class="btn" href="/m/${esc(mint)}" data-link>Open its page</a></div></div></section>`; return; }
  let c = data.coin, filter = '';
  try { localStorage.setItem(LAST, mint); } catch { /* no storage */ }
  const price = shared.rules?.usdPerMessage ?? 0.005;
  const status = () => (c.model.awake ? `generation ${num(c.model.gen)} · exam ${score(c.model.best)} · answering` : c.model.gpu ? 'loading on its GPU' : 'asleep');
  const quota = () => `${c.me.freeLeft} free message${c.me.freeLeft === 1 ? '' : 's'} left today${c.me.credits ? ` · ${num(c.me.credits)} from burns` : ''}${c.me.balanceUsd ? ` · ${usd(c.me.balanceUsd)} balance` : ''} · then $${price.toFixed(3)} each`;
  const ideas = ['What are you trained to do?', 'What is the most important thing to know in your field?', 'Check this token: '];
  const side = () => {
    const rows = all().filter((x) => !filter || `${x.name} ${x.symbol}`.toLowerCase().includes(filter));
    return rows.length ? rows.map((x) => `<a href="/chat/${esc(x.mint)}" data-link class="${x.mint === mint ? 'on' : ''}">${avatar(x, 30)}<div><b>${esc(x.name)}</b><span>${x.model.awake ? `<i class="dot ok"></i>answering · exam ${score(x.model.best)}` : x.model.gpu ? '<i class="dot warm"></i>loading' : '<i class="dot"></i>asleep'}</span></div></a>`).join('') : '<p class="dim pad">No model with that name.</p>';
  };
  view.innerHTML = `<section class="cpw">
      <aside class="cp-side"><div class="cp-find"><input id="cp-q" placeholder="Find a model" autocomplete="off" spellcheck="false"></div><div class="cp-list" id="cp-list">${side()}</div><a class="btn ghost wide" href="/models" data-link>All models, use and cost</a></aside>
      <div class="cp">
        <header class="cp-h"><a class="cp-m" href="/m/${esc(mint)}" data-link>${avatar(c, 36)}<div><b>${esc(c.name)} <span class="tick">${c.solo ? '' : '$'}${esc(c.symbol)}</span></b><span id="cp-s"></span></div></a><span id="cp-badge">${stateBadge(c.model)}</span><span class="grow"></span><button class="btn ghost" id="cp-new">New chat</button><a class="btn ghost" href="/m/${esc(mint)}" data-link>Model page</a></header>
        <div class="cp-b" id="chat-b"></div>
        <form class="cp-f" id="chat-f"><div class="cp-in"><textarea id="chat-i" rows="1" maxlength="2000" placeholder="Message ${esc(c.name)}…"></textarea><button class="btn" id="chat-s">Send</button></div><p class="fine" id="chat-q"></p></form>
      </div>
    </section>`;
  const paint = () => { $('#cp-s').textContent = status(); $('#cp-badge').innerHTML = stateBadge(c.model); $('#chat-q').textContent = `${quota()} · paste a link or a token address and it reads it live`; };
  const wake = () => (c.model.gpu ? 'It is loading on its GPU. It answers as soon as it is ready, usually within a few minutes.' : c.solo ? 'It is asleep: it can only answer while its GPU is running. Fund it from an account balance on its page to wake it.' : 'It is asleep: it can only answer while its GPU is running. Trading its coin or adding GPU fuel on its page wakes it.');
  const chat = mountChat({
    box: $('#chat-b'), form: $('#chat-f'), input: $('#chat-i'), mint, alive: () => alive(t),
    empty: () => `<div class="chat-0 big">${avatar(c, 72)}<b>${esc(c.name.toUpperCase())}</b><p>${esc(c.goal)}</p><p class="dim">${c.model.awake ? 'It answers from the GPU that is training it. Give it a link or a Solana token address and it reads them before answering.' : wake()}</p>${c.model.awake ? `<div class="ideas">${ideas.map((q) => `<button type="button" data-ask="${esc(q)}">${esc(q)}${q.endsWith(': ') ? '<i>paste an address</i>' : ''}</button>`).join('')}</div>` : `<a class="btn" href="/m/${esc(mint)}" data-link>Open its page</a>`}</div>`,
    onQuota: (out) => { c.me.freeLeft = out.freeLeft; c.me.credits = out.credits; c.me.balanceUsd = wallet.sessionToken() ? out.balanceUsd : 0; paint(); },
    onPay: () => openTopup().then(async () => { data = await load(); if (data.coin && alive(t)) { c = data.coin; paint(); } }).catch(() => {}),
  });
  paint();
  if (matchMedia('(min-width: 900px)').matches) $('#chat-i').focus();
  $('#cp-new').addEventListener('click', () => chat.clear());
  $('#cp-q').addEventListener('input', (e) => { filter = e.target.value.trim().toLowerCase(); $('#cp-list').innerHTML = side(); });
  $('#chat-b').addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) chat.ask(b.dataset.ask); });
  every(15000, async () => {
    try {
      const [d] = await Promise.all([load(), refreshState().catch(() => {})]);
      if (!d.coin || !alive(t)) return;
      const was = c.model.awake; c = d.coin; paint();
      if (!$('#cp-q').value) $('#cp-list').innerHTML = side();
      if (was !== c.model.awake && !chat.size()) chat.clear();
    } catch { /* next time */ }
  });
}
export const openChat = (mint) => nav(`/chat/${mint}`);
